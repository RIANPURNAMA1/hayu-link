import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@hayuk/db';
import { recheckLinks } from '../src/lib/url-check';
import { targetUrlSchema } from '../src/lib/link-input';
import { app, clearDb, createUser, loginAs } from './helpers';

let agent: Awaited<ReturnType<typeof loginAs>>;
let userId: number;
const url = 'https://contoh.test/halaman?a=1';
const create = (body: object) => agent.post('/api/v1/links').send(body);

// Pengganti Google Web Risk: apa pun yang memuat "jahat" dianggap berbahaya, "mati" membuat layanannya gagal.
vi.stubGlobal('fetch', async (input: string) => {
  if (input.includes('mati')) throw new Error('timeout');
  return new Response(JSON.stringify(input.includes('jahat') ? { threat: { threatTypes: ['MALWARE'] } } : {}));
});

beforeEach(async () => {
  await clearDb();
  userId = (await createUser('a@uji.test')).id;
  agent = await loginAs('a@uji.test');
});
afterAll(() => db.$disconnect());

describe('URL tujuan', () => {
  it.each([
    ['shopee.co.id/toko', 'https://shopee.co.id/toko'],
    [' http://a.id/x#y ', 'http://a.id/x#y'],
    ['https://a.id:8443/', 'https://a.id:8443/'],
  ])('menerima %s', (input, output) => expect(targetUrlSchema.parse(input)).toBe(output));

  it.each([
    'javascript:alert(1)', 'javascript://a.id/%0aalert(1)', 'data:text/html,x', 'mailto:a@b.id', 'ftp://a.id', 'https://bank.id@jahat.id',
    'http://localhost:4200/abc', 'localhost', '', 'bukan url', `https://a.id/${'x'.repeat(2048)}`,
  ])('menolak %s', (input) => expect(targetUrlSchema.safeParse(input).success).toBe(false));
});

describe('membuat link', () => {
  it('memberi slug acak tanpa huruf yang mirip', async () => {
    const { body } = await create({ targetUrl: url }).expect(201);
    expect(body.link.slug).toMatch(/^[2-9a-hjkmnp-z]{6}$/);
    expect(body.link).toMatchObject({ targetUrl: url, state: 'ACTIVE', hasPassword: false, clickCount: 0 });
    expect(body.link.shortUrl).toBe(`http://localhost:4200/${body.link.slug}`);
  });

  it('menyamakan huruf besar dan kecil, menolak slug terpakai dan slug sistem', async () => {
    expect((await create({ targetUrl: url, slug: 'Promo-Lebaran' }).expect(201)).body.link.slug).toBe('promo-lebaran');
    await create({ targetUrl: url, slug: 'PROMO-lebaran' }).expect(409);
    for (const slug of ['admin', 'ab', '-abc', 'abc-', 'a b c', 'prömo', 'x'.repeat(51)]) await create({ targetUrl: url, slug }).expect(422);
    const check = async (slug: string) => (await agent.get('/api/v1/links/availability').query({ slug })).body.available;
    expect(await check('promo-lebaran')).toBe(false);
    expect(await check('API')).toBe(false);
    expect(await check('promo-baru')).toBe(true);
  });

  it('tidak pernah mengembalikan hash password dan memeriksa jadwal', async () => {
    const { body } = await create({ targetUrl: url, password: 'rahasia' }).expect(201);
    expect(body.link.hasPassword).toBe(true);
    expect(JSON.stringify(body)).not.toContain('argon2');
    await create({ targetUrl: url, startsAt: '2027-01-02T00:00:00+07:00', expiresAt: '2027-01-01T00:00:00+07:00' }).expect(422);
    const later = await create({ targetUrl: url, startsAt: '2099-01-01T00:00:00+07:00' }).expect(201);
    expect(later.body.link).toMatchObject({ state: 'SCHEDULED', startsAt: '2098-12-31T17:00:00.000Z' });
  });

  it('membatasi link baru menurut paket', async () => {
    await db.link.createMany({ data: Array.from({ length: 10 }, (_, i) => ({ userId, slug: `s-${i}`, targetUrl: url })) });
    expect((await create({ targetUrl: url }).expect(403)).body.error.code).toBe('PLAN_LIMIT');
    const until = (ms: number) => db.user.update({ where: { id: userId }, data: { plan: 'PRO', planExpiresAt: new Date(Date.now() + ms) } });
    await until(60_000);
    await create({ targetUrl: url }).expect(201);
    // Paket yang habis langsung kembali ke batas Gratis.
    await until(-1000);
    await create({ targetUrl: url }).expect(403);
  });
});

describe('pemeriksaan URL', () => {
  it('menolak situs berbahaya saat dibuat dan saat tujuan diganti', async () => {
    expect((await create({ targetUrl: 'https://jahat.test' }).expect(422)).body.error.code).toBe('UNSAFE_URL');
    const { id } = (await create({ targetUrl: url }).expect(201)).body.link;
    await agent.patch(`/api/v1/links/${id}`).send({ targetUrl: 'https://jahat.test' }).expect(422);
    expect((await db.link.findUniqueOrThrow({ where: { id } })).targetUrl).toBe(url);
  });

  it('tetap membuat link saat pemeriksa mati, lalu memblokirnya bila ternyata berbahaya', async () => {
    const { id } = (await create({ targetUrl: 'https://mati.test' }).expect(201)).body.link;
    const read = () => db.link.findUniqueOrThrow({ where: { id } });
    expect((await read()).checkedAt).toBeNull();
    await recheckLinks();
    expect(await read()).toMatchObject({ status: 'ACTIVE', checkedAt: null });
    await db.link.update({ where: { id }, data: { targetUrl: 'https://jahat.test/' } });
    await recheckLinks();
    expect((await read()).status).toBe('BLOCKED');
  });
});

describe('mengelola link', () => {
  it('mencatat riwayat perubahan tujuan dan tidak mengizinkan ganti slug', async () => {
    const { id } = (await create({ targetUrl: url, password: 'rahasia' })).body.link;
    const path = `/api/v1/links/${id}`;
    await agent.patch(path).send({ title: 'Judul' }).expect(200);
    const res = await agent.patch(path).send({ targetUrl: 'https://baru.test/' }).expect(200);
    expect(res.body.link).toMatchObject({ targetUrl: 'https://baru.test/', title: 'Judul', hasPassword: true });
    expect((await agent.patch(path).send({ password: null })).body.link.hasPassword).toBe(false);
    await agent.patch(path).send({ slug: 'lain' }).expect(422);
    await agent.patch(path).send({ status: 'BLOCKED' }).expect(422);
    const { changes } = (await agent.get(path)).body;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ oldUrl: url, newUrl: 'https://baru.test/' });
  });

  it('mencari, menyaring, mengurutkan, mengarsipkan, dan memulihkan', async () => {
    const a = (await create({ targetUrl: url, slug: 'satu', title: 'Katalog' })).body.link;
    await create({ targetUrl: url, slug: 'dua' });
    await db.link.update({ where: { id: a.id }, data: { clickCount: 9 } });
    const list = async (query: object) => (await agent.get('/api/v1/links').query(query).expect(200)).body.links.map((l: { slug: string }) => l.slug);
    expect(await list({})).toEqual(['dua', 'satu']);
    expect(await list({ sort: 'clicks' })).toEqual(['satu', 'dua']);
    expect(await list({ q: 'katalog' })).toEqual(['satu']);
    await agent.patch(`/api/v1/links/${a.id}`).send({ status: 'ARCHIVED' }).expect(200);
    expect(await list({})).toEqual(['dua']);
    expect(await list({ status: 'ARCHIVED' })).toEqual(['satu']);
    await create({ targetUrl: url, slug: 'satu' }).expect(409);
    await agent.patch(`/api/v1/links/${a.id}`).send({ status: 'ACTIVE' }).expect(200);
    expect(await list({ q: '%' })).toEqual([]);
  });

  it('menutup link dari pengguna lain, termasuk admin lewat jalur ini, dan dari tamu', async () => {
    const { id } = (await create({ targetUrl: url })).body.link;
    await createUser('b@uji.test', 'ADMIN');
    const other = await loginAs('b@uji.test');
    await other.get(`/api/v1/links/${id}`).expect(404);
    await other.patch(`/api/v1/links/${id}`).send({ targetUrl: 'https://jahat.test' }).expect(404);
    expect((await other.get('/api/v1/links')).body.total).toBe(0);
    await request(app).get('/api/v1/links').expect(401);
    await agent.get('/api/v1/links/abc').expect(404);
  });

  it('link yang diblokir tidak bisa diaktifkan pemiliknya', async () => {
    const { id } = (await create({ targetUrl: url })).body.link;
    await db.link.update({ where: { id }, data: { status: 'BLOCKED' } });
    await agent.patch(`/api/v1/links/${id}`).send({ status: 'ACTIVE' }).expect(403);
  });
});
