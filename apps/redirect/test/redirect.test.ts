import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@hayuk/db';
import { createRedirectApp } from '../src/app';
import type { RawClick } from '../src/recorder';
import { CHROME, clearDb, makeLink } from './helpers';

let clicks: RawClick[];
let app: ReturnType<typeof createRedirectApp>;
const open = (path = '/promo') => request(app).get(path).set('User-Agent', CHROME);

beforeEach(async () => {
  await clearDb();
  clicks = [];
  app = createRedirectApp({ push: (c) => void clicks.push(c), failing: false });
});
afterAll(() => db.$disconnect());

describe('redirect', () => {
  it('mengarahkan tanpa cache dan mencatat sumber', async () => {
    const link = await makeLink();
    const res = await open('/PROMO?utm_source=IG').set('Referer', 'https://www.google.com/search?q=rahasia').expect(302);
    expect(res.headers.location).toBe('https://tujuan.test/x?a=1&b=2');
    expect(res.headers['cache-control']).toBe('no-store');
    // Situs tujuan harus tetap menerima Referer aslinya.
    expect(res.headers).not.toHaveProperty('referrer-policy');
    expect(clicks).toEqual([expect.objectContaining({ linkId: link.id, utmSource: 'ig', referrerHost: 'google.com', userAgent: CHROME })]);
  });

  it('tidak mencatat HEAD dan prefetch', async () => {
    await makeLink();
    await request(app).head('/promo').expect(302);
    await open().set('Sec-Purpose', 'prefetch;prerender').expect(503);
    expect(clicks).toHaveLength(0);
  });

  it('menyajikan font halaman status dan boleh disimpan browser', async () => {
    const res = await open('/_/inter-tight.woff2').expect(200);
    expect(res.headers['content-type']).toBe('font/woff2');
    expect(res.headers['cache-control']).toContain('max-age');
    expect(clicks).toHaveLength(0);
  });

  it('mengantar ke halaman lapor', async () => {
    for (const path of ['/lapor', '/report']) expect((await open(path).expect(302)).headers.location).toBe('http://localhost:5180/lapor');
    expect(clicks).toHaveLength(0);
  });

  it('melapor sakit ke pemantau saat klik gagal ditulis', async () => {
    await open('/health').expect(200, { ok: true });
    const failing = createRedirectApp({ push: () => {}, failing: true });
    await request(failing).get('/health').expect(503, { ok: false });
  });

  it('perubahan tujuan langsung berlaku', async () => {
    const { id } = await makeLink();
    await open();
    await db.link.update({ where: { id }, data: { targetUrl: 'https://baru.test/' } });
    expect((await open()).headers.location).toBe('https://baru.test/');
  });
});

describe('halaman status', () => {
  const past = new Date(Date.now() - 1000);
  const future = new Date('2099-03-01T02:00:00Z');
  it.each([
    [{ status: 'DISABLED' as const }, 410, 'tidak aktif'],
    [{ status: 'ARCHIVED' as const }, 410, 'tidak aktif'],
    [{ status: 'BLOCKED' as const }, 403, 'diblokir'],
    [{ expiresAt: past }, 410, 'sudah berakhir'],
    [{ startsAt: future }, 403, '1 Maret 2099'],
  ])('%o', async (data, status, text) => {
    await makeLink(data);
    const res = await open().expect(status);
    expect(res.text).toContain(text);
    expect(res.text).not.toContain('tujuan.test');
    expect(clicks).toHaveLength(0);
  });

  it('404 untuk slug asing, aneh, dan rusak', async () => {
    await makeLink();
    for (const path of ['/tidakada', '/pr%C3%B6mo', '/%E0%A4%A', '/a/b', '/favicon.ico']) await open(path).expect(404);
  });

  it('503 ramah saat database gagal', async () => {
    const spy = vi.spyOn(db.link, 'findUnique').mockRejectedValueOnce(new Error('mati'));
    expect((await open().expect(503)).text).toContain('Coba lagi');
    spy.mockRestore();
  });
});

describe('password', () => {
  const submit = (body: object, path = '/promo') => request(app).post(path).type('form').set('User-Agent', CHROME).send(body);
  beforeEach(async () => void (await makeLink({ passwordHash: await hash('rahasia') })));

  it('baru menghitung klik setelah password benar, dengan sumber asli', async () => {
    const page = await open('/promo?utm_source=wa').set('Referer', 'https://situs.test/').expect(200);
    expect(page.text).not.toContain('tujuan.test');
    expect(page.text).toContain('name="ref" value="situs.test"');
    await submit({ password: 'salah' }).expect(401);
    expect(clicks).toHaveLength(0);
    const res = await submit({ password: 'rahasia', ref: 'situs.test' }, '/promo?utm_source=wa').expect(303);
    expect(res.headers.location).toBe('https://tujuan.test/x?a=1&b=2');
    expect(clicks).toEqual([expect.objectContaining({ referrerHost: 'situs.test', utmSource: 'wa' })]);
  });

  it('memblokir tebakan berulang, juga saat dikirim bersamaan', async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => submit({ password: 'salah' })));
    expect(results.filter((r) => r.status === 429)).toHaveLength(2);
    await submit({ password: 'rahasia' }).expect(429);
  });

  it('meng-escape isian dari pengunjung', async () => {
    const res = await submit({ password: 'x', ref: '"><script>alert(1)</script>' }).expect(401);
    expect(res.text).not.toContain('<script>');
  });
});
