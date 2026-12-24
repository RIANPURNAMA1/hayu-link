import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { db } from '@hayuk/db';
import { env } from '../src/env';
import * as mail from '../src/lib/mail';
import { limiters } from '../src/lib/rate-limit';
import { issueToken } from '../src/lib/tokens';
import { app, clearDb, createUser, loginAs, PASSWORD } from './helpers';

const tokenOf = (url: string) => url.split('#')[1]!;

beforeEach(async () => {
  await clearDb();
  for (const l of Object.values(limiters)) for (const k of ['::ffff:127.0.0.1', '127.0.0.1', 'a@uji.test']) {
    await l.delete(k);
    await l.delete(`a@uji.test|${k}`);
  }
});
afterAll(() => db.$disconnect());

describe('login', () => {
  it('masuk, membaca profil, lalu keluar', async () => {
    await createUser('a@uji.test');
    const agent = await loginAs('A@Uji.test');
    const me = await agent.get('/api/v1/me').expect(200);
    expect(me.body.user).toMatchObject({ email: 'a@uji.test', role: 'USER' });
    expect(me.body.user).not.toHaveProperty('passwordHash');

    const cookie = (await db.session.findFirstOrThrow()).tokenHash;
    expect(cookie).toHaveLength(64);
    await agent.post('/api/v1/auth/logout').expect(204);
    await agent.get('/api/v1/me').expect(401);
    expect(await db.session.count()).toBe(0);
  });

  it('memberi jawaban sama untuk password salah dan email tak dikenal', async () => {
    await createUser('a@uji.test');
    const wrong = await request(app).post('/api/v1/auth/login').send({ email: 'a@uji.test', password: 'salah' });
    const unknown = await request(app).post('/api/v1/auth/login').send({ email: 'x@uji.test', password: 'salah' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('memblokir setelah 5 kali gagal', async () => {
    await createUser('a@uji.test');
    const attempt = (password: string) => request(app).post('/api/v1/auth/login').send({ email: 'a@uji.test', password });
    for (let i = 0; i < 5; i++) await attempt('salah').expect(401);
    await attempt(PASSWORD).expect(429);
  });

  it('menolak sesi kedaluwarsa', async () => {
    await createUser('a@uji.test');
    const agent = await loginAs('a@uji.test');
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await agent.get('/api/v1/me').expect(401);
  });

  it('menolak permintaan dari situs lain', async () => {
    await request(app).post('/api/v1/auth/logout').set('Origin', 'https://jahat.test').expect(403);
    await request(app).post('/api/v1/auth/logout').set('Origin', 'http://localhost:5180').expect(204);
  });

  it('menjawab 400 untuk JSON rusak', async () => {
    await request(app).post('/api/v1/auth/login').type('json').send('{rusak').expect(400);
  });
});

describe('undangan', () => {
  it('admin mengundang, penerima membuat akun sekali saja', async () => {
    await createUser('admin@uji.test', 'ADMIN');
    const admin = await loginAs('admin@uji.test');
    const res = await admin.post('/api/v1/admin/invites').send({ email: 'Baru@uji.test' }).expect(201);
    expect(res.body.emailSent).toBe(false);
    const token = tokenOf(res.body.url);

    const info = await request(app).post('/api/v1/auth/invite-info').send({ token }).expect(200);
    expect(info.body.email).toBe('baru@uji.test');

    const body = { token, name: 'Baru', password: PASSWORD, role: 'ADMIN', agree: true };
    await request(app).post('/api/v1/auth/accept-invite').send({ ...body, agree: false }).expect(422);
    const both = await Promise.all([1, 2].map(() => request(app).post('/api/v1/auth/accept-invite').send(body)));
    expect(both.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await db.user.findUniqueOrThrow({ where: { email: 'baru@uji.test' } })).role).toBe('USER');
    await request(app).post('/api/v1/auth/accept-invite').send(body).expect(410);
    await admin.post('/api/v1/admin/invites').send({ email: 'baru@uji.test' }).expect(409);
  });

  it('undangan ulang, dibatalkan, atau kedaluwarsa mematikan link', async () => {
    await createUser('admin@uji.test', 'ADMIN');
    const admin = await loginAs('admin@uji.test');
    const check = (url: string) => request(app).post('/api/v1/auth/invite-info').send({ token: tokenOf(url) });

    const first = await admin.post('/api/v1/admin/invites').send({ email: 'b@uji.test' });
    const second = await admin.post('/api/v1/admin/invites').send({ email: 'b@uji.test' });
    await check(first.body.url).expect(410);
    await check(second.body.url).expect(200);
    await admin.delete(`/api/v1/admin/invites/${second.body.invite.id}`).expect(204);
    await check(second.body.url).expect(410);

    const third = await admin.post('/api/v1/admin/invites').send({ email: 'b@uji.test' });
    await db.userToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await check(third.body.url).expect(410);
  });
});

describe('pendaftaran umum', () => {
  const signup = (body: object = {}) => request(app).post('/api/v1/auth/signup').send({ email: 'A@uji.test', name: 'A', password: PASSWORD, agree: true, ...body });
  const smtp = env.SMTP_HOST;
  let send: MockInstance<typeof mail.sendMail>;
  beforeEach(() => {
    send = vi.spyOn(mail, 'sendMail').mockResolvedValue(true);
    env.SMTP_HOST = 'smtp.uji.test';
  });
  afterEach(() => {
    send.mockRestore();
    env.SMTP_HOST = smtp;
  });

  it('akun langsung jadi dan masuk, lalu bisa membuat link setelah email diverifikasi', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/signup').send({ email: 'A@uji.test', name: 'A', password: PASSWORD, agree: true, role: 'SUPER_ADMIN' }).expect(201);
    expect(res.body.user).toMatchObject({ email: 'a@uji.test', role: 'USER', plan: { code: 'FREE' }, mustVerifyEmail: true });
    expect((await db.user.findFirstOrThrow()).termsAcceptedAt).toBeInstanceOf(Date);
    const create = () => agent.post('/api/v1/links').send({ targetUrl: 'https://x.test/' });
    expect((await create().expect(403)).body.error.code).toBe('EMAIL_UNVERIFIED');

    await expect.poll(() => send.mock.calls.length).toBe(1);
    expect(send.mock.calls[0]![0]).toBe('a@uji.test');
    const token = /#(\S+)/.exec(send.mock.calls[0]![2])![1]!;
    await request(app).post('/api/v1/auth/accept-invite').send({ token, name: 'A', password: PASSWORD, agree: true }).expect(410);
    await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(204);
    await request(app).post('/api/v1/auth/verify-email').send({ token }).expect(410);
    expect((await agent.get('/api/v1/me')).body.user.mustVerifyEmail).toBe(false);
    await create().expect(201);
    await agent.post('/api/v1/auth/verify-email/resend').expect(409);
  });

  it('menolak email yang sudah terdaftar tanpa mengubah akunnya, dan isian yang kurang', async () => {
    await createUser('a@uji.test');
    await signup({ password: 'password-lain-789' }).expect(409);
    await loginAs('a@uji.test');
    for (const bad of [{ name: ' ' }, { password: 'pendek' }, { agree: false }, { email: 'bukan-email' }]) await signup({ email: 'b@uji.test', ...bad }).expect(422);
    expect(await db.user.count()).toBe(1);
  });

  it('kirim ulang membatalkan link lama dan dibatasi', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/v1/auth/signup').send({ email: 'a@uji.test', name: 'A', password: PASSWORD, agree: true });
    await limiters.verifyPerUser.delete(String(body.user.id));
    await expect.poll(() => send.mock.calls.length).toBe(1);
    await agent.post('/api/v1/auth/verify-email/resend').expect(204);
    const old = /#(\S+)/.exec(send.mock.calls[0]![2])![1]!;
    await request(app).post('/api/v1/auth/verify-email').send({ token: old }).expect(410);
    for (let i = 0; i < 4; i++) await agent.post('/api/v1/auth/verify-email/resend').expect(204);
    await agent.post('/api/v1/auth/verify-email/resend').expect(429);
    await request(app).post('/api/v1/auth/verify-email/resend').expect(401);
  });

  it('akun yang emailnya belum terverifikasi tidak bisa dijadikan admin', async () => {
    const { body } = await signup().expect(201);
    await createUser('owner@uji.test', 'SUPER_ADMIN');
    const owner = await loginAs('owner@uji.test');
    await owner.patch(`/api/v1/admin/users/${body.user.id}`).send({ role: 'ADMIN' }).expect(409);
    await db.user.update({ where: { id: body.user.id }, data: { emailVerifiedAt: new Date() } });
    await owner.patch(`/api/v1/admin/users/${body.user.id}`).send({ role: 'ADMIN' }).expect(200);
  });
});

describe('reset password', () => {
  it('mengganti password dan mengeluarkan semua sesi', async () => {
    await createUser('a@uji.test');
    const agent = await loginAs('a@uji.test');
    const token = tokenOf((await issueToken('RESET_PASSWORD', 'a@uji.test')).url);
    await request(app).post('/api/v1/auth/reset').send({ token, password: 'pendek' }).expect(422);
    await request(app).post('/api/v1/auth/reset').send({ token, password: 'password-baru-456' }).expect(204);
    await agent.get('/api/v1/me').expect(401);
    await request(app).post('/api/v1/auth/login').send({ email: 'a@uji.test', password: PASSWORD }).expect(401);
    await request(app).post('/api/v1/auth/login').send({ email: 'a@uji.test', password: 'password-baru-456' }).expect(200);
    await request(app).post('/api/v1/auth/reset').send({ token, password: 'password-lain-789' }).expect(410);
  });

  it('token undangan dan token reset tidak bisa ditukar', async () => {
    await createUser('a@uji.test');
    const invite = tokenOf((await issueToken('INVITE', 'a@uji.test')).url);
    await request(app).post('/api/v1/auth/reset').send({ token: invite, password: PASSWORD }).expect(410);
  });

  it('tidak membocorkan apakah email terdaftar', async () => {
    await createUser('a@uji.test');
    await request(app).post('/api/v1/auth/forgot').send({ email: 'a@uji.test' }).expect(204);
    await request(app).post('/api/v1/auth/forgot').send({ email: 'tidakada@uji.test' }).expect(204);
    await expect.poll(() => db.userToken.count()).toBe(1);
  });
});

describe('admin', () => {
  it('menolak pengguna biasa dan tamu', async () => {
    await createUser('a@uji.test');
    const agent = await loginAs('a@uji.test');
    await agent.get('/api/v1/admin/users').expect(403);
    await agent.post('/api/v1/admin/invites').send({ email: 'z@uji.test' }).expect(403);
    await request(app).get('/api/v1/admin/users').expect(401);
  });

  it('menonaktifkan pengguna langsung memutus akses, tetapi tidak bisa ke diri sendiri', async () => {
    const me = await createUser('admin@uji.test', 'ADMIN');
    const other = await createUser('a@uji.test');
    const admin = await loginAs('admin@uji.test');
    const agent = await loginAs('a@uji.test');

    const res = await admin.patch(`/api/v1/admin/users/${other.id}`).send({ status: 'DISABLED' }).expect(200);
    expect(res.body.user).not.toHaveProperty('passwordHash');
    await agent.get('/api/v1/me').expect(401);
    await request(app).post('/api/v1/auth/login').send({ email: 'a@uji.test', password: PASSWORD }).expect(403);
    await admin.patch(`/api/v1/admin/users/${me.id}`).send({ role: 'USER' }).expect(409);
    await admin.patch('/api/v1/admin/users/999999999').send({ role: 'USER' }).expect(404);
  });
});
