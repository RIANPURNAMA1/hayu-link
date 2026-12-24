import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@hayuk/db';
import { limiters } from '../src/lib/rate-limit';
import { app, clearDb, createUser, PASSWORD } from './helpers';

beforeEach(async () => {
  await clearDb();
  for (const l of Object.values(limiters)) for (const k of ['::ffff:127.0.0.1', '127.0.0.1']) await l.delete(k);
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => db.$disconnect());

const CLAIMS = {
  iss: 'https://accounts.google.com',
  aud: 'klien-uji',
  exp: Math.floor(Date.now() / 1000) + 3600,
  sub: 'g-1',
  email: 'Baru@gmail.com',
  email_verified: true,
  name: 'Baru Sekali',
};

function mockGoogle(claims: object = {}) {
  const token = `x.${Buffer.from(JSON.stringify({ ...CLAIMS, ...claims })).toString('base64url')}.x`;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ id_token: token }));
}

async function start() {
  const agent = request.agent(app);
  const res = await agent.get('/api/v1/auth/google').expect(302);
  return { agent, url: new URL(res.headers.location!) };
}
async function signIn(claims: object = {}) {
  mockGoogle(claims);
  const { agent, url } = await start();
  const res = await agent.get('/api/v1/auth/google/callback').query({ code: 'kode', state: url.searchParams.get('state') }).expect(302);
  return { agent, location: res.headers.location };
}
const DASHBOARD = 'http://localhost:5180/dasbor';
const failed = (reason: string) => `http://localhost:5180/masuk?google=${reason}`;

describe('masuk dengan Google', () => {
  it('mengirim ke Google dengan state dan PKCE, lalu menukar kodenya', async () => {
    const send = mockGoogle();
    const { agent, url } = await start();
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5180/api/v1/auth/google/callback');
    expect(url.searchParams.get('code_challenge')).toHaveLength(43);
    await agent.get('/api/v1/auth/google/callback').query({ code: 'kode', state: url.searchParams.get('state') });
    const body = send.mock.calls[0]![1]!.body as URLSearchParams;
    expect(body.get('code')).toBe('kode');
    expect(body.get('code_verifier')).toHaveLength(43);
  });

  it('membuat akun baru sekali, lalu mengenalinya meski email Google berganti', async () => {
    const first = await signIn();
    expect(first.location).toBe(DASHBOARD);
    const me = await first.agent.get('/api/v1/me').expect(200);
    expect(me.body.user).toMatchObject({ email: 'baru@gmail.com', name: 'Baru Sekali', role: 'USER', plan: { code: 'FREE' } });
    expect(me.body.user).not.toHaveProperty('googleId');
    expect((await db.user.findFirstOrThrow()).termsAcceptedAt).toBeInstanceOf(Date);
    expect((await signIn({ email: 'ganti@gmail.com' })).location).toBe(DASHBOARD);
    expect(await db.user.count()).toBe(1);
    // Akun tanpa password tidak bisa dimasuki lewat form biasa.
    await request(app).post('/api/v1/auth/login').send({ email: 'baru@gmail.com', password: PASSWORD }).expect(401);
  });

  it('menghubungkan akun lama hanya jika Google menjamin emailnya', async () => {
    await createUser('lama@toko.test');
    expect((await signIn({ email: 'lama@toko.test' })).location).toBe(failed('password'));
    expect((await signIn({ email: 'lama@toko.test', hd: 'toko.test' })).location).toBe(DASHBOARD);
    expect((await signIn({ email: 'lama@toko.test', hd: 'toko.test', sub: 'g-2' })).location).toBe(failed('password'));
    expect(await db.user.count()).toBe(1);
    await request(app).post('/api/v1/auth/login').send({ email: 'lama@toko.test', password: PASSWORD }).expect(200);
  });

  it('pemilik email mengambil alih akun yang didaftarkan orang lain memakai emailnya', async () => {
    const intruder = request.agent(app);
    await intruder.post('/api/v1/auth/signup').send({ email: 'baru@gmail.com', name: 'Bukan Pemilik', password: PASSWORD, agree: true }).expect(201);
    expect((await signIn()).location).toBe(DASHBOARD);
    await intruder.get('/api/v1/me').expect(401);
    await request(app).post('/api/v1/auth/login').send({ email: 'baru@gmail.com', password: PASSWORD }).expect(401);
    expect(await db.user.count()).toBe(1);
  });

  it('menolak akun nonaktif, email belum terverifikasi, dan token milik aplikasi lain', async () => {
    const user = await createUser('baru@gmail.com');
    await db.user.update({ where: { id: user.id }, data: { status: 'DISABLED' } });
    expect((await signIn()).location).toBe(failed('nonaktif'));
    expect((await signIn({ email: 'x@uji.test', sub: 'g-9', email_verified: false })).location).toBe(failed('email'));
    expect((await signIn({ aud: 'aplikasi-lain' })).location).toBe(failed('gagal'));
    expect((await signIn({ exp: 1 })).location).toBe(failed('gagal'));
    expect(await db.session.count()).toBe(0);
  });

  it('menolak jawaban yang tidak dimulai dari browser ini, dan menangani pembatalan', async () => {
    const send = mockGoogle();
    const { agent, url } = await start();
    const state = url.searchParams.get('state');
    const callback = (who: ReturnType<typeof request.agent>, query: object) => who.get('/api/v1/auth/google/callback').query(query);
    expect((await callback(request.agent(app), { code: 'kode', state })).headers.location).toBe(failed('gagal'));
    expect((await callback(agent, { error: 'access_denied', state })).headers.location).toBe(failed('batal'));
    // State hanya berlaku sekali.
    expect((await callback(agent, { code: 'kode', state })).headers.location).toBe(failed('gagal'));
    expect(send).not.toHaveBeenCalled();
  });
});
