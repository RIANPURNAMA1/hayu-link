import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, extendPlan, PLANS } from '@hayuk/db';
import * as mail from '../src/lib/mail';
import { limiters } from '../src/lib/rate-limit';
import { app, clearDb, createUser, loginAs } from './helpers';

type Agent = Awaited<ReturnType<typeof loginAs>>;
let user: Agent;
let admin: Agent;
let userId: number;
const send = vi.spyOn(mail, 'sendMail').mockResolvedValue(true);
const DAY = 24 * 3600_000;

const order = async (plan = 'PRO', months = 1) => (await user.post('/api/v1/orders').send({ plan, months }).expect(201)).body.order;
const confirm = (id: number) => user.post(`/api/v1/orders/${id}/confirm`).send({ senderName: 'A' });
const approve = (id: number) => admin.post(`/api/v1/admin/orders/${id}/approve`);

beforeEach(async () => {
  await clearDb();
  send.mockClear();
  for (const k of ['::ffff:127.0.0.1', '127.0.0.1']) await limiters.reportPerIp.delete(k);
  userId = (await createUser('a@uji.test')).id;
  await createUser('admin@uji.test', 'ADMIN');
  user = await loginAs('a@uji.test');
  admin = await loginAs('admin@uji.test');
});
afterAll(() => db.$disconnect());

describe('pesanan paket', () => {
  it('dari pesan sampai paket aktif', async () => {
    const o = await order('PRO', 12);
    expect(o.amount).toBe(390_000 + o.uniqueCode);
    expect(o.uniqueCode).toBeGreaterThan(0);
    await user.post('/api/v1/orders').send({ plan: 'BISNIS', months: 1 }).expect(409);
    await confirm(o.id).expect(200);
    await expect.poll(() => send.mock.calls.map((c) => c[0])).toEqual(['admin@uji.test']);
    expect((await admin.get('/api/v1/admin/orders')).body.orders).toHaveLength(1);
    expect((await user.get('/api/v1/me')).body.user.plan.code).toBe('FREE');

    await approve(o.id).expect(200);
    const { plan, planExpiresAt } = (await user.get('/api/v1/me')).body.user;
    expect(plan.code).toBe('PRO');
    expect((Date.parse(planExpiresAt) - Date.now()) / DAY).toBeCloseTo(365, -1);
    expect(send.mock.calls.at(-1)![0]).toBe('a@uji.test');
  });

  it('mengaktifkan hanya sekali walau admin menekan dua kali', async () => {
    const o = await order();
    await confirm(o.id);
    const both = await Promise.all([approve(o.id), approve(o.id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const { planExpiresAt } = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect((planExpiresAt!.getTime() - Date.now()) / DAY).toBeLessThan(32);
  });

  it('klik ganda hanya membuat satu pesanan', async () => {
    const both = await Promise.all([1, 2].map(() => user.post('/api/v1/orders').send({ plan: 'PRO', months: 1 })));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('menolak dengan alasan, lalu tetap bisa diaktifkan jika uang datang', async () => {
    const o = await order();
    await admin.post(`/api/v1/admin/orders/${o.id}/reject`).send({ note: 'x' }).expect(409);
    await confirm(o.id);
    await user.post(`/api/v1/orders/${o.id}/cancel`).expect(409);
    await admin.post(`/api/v1/admin/orders/${o.id}/reject`).send({}).expect(422);
    await admin.post(`/api/v1/admin/orders/${o.id}/reject`).send({ note: 'Dana belum masuk' }).expect(200);
    expect((await user.get('/api/v1/billing')).body.orders[0]).toMatchObject({ status: 'REJECTED', note: 'Dana belum masuk' });
    await approve(o.id).expect(200);
  });

  it('pelanggan tidak bisa mengatur harga, paket sendiri, atau pesanan orang lain', async () => {
    const o = await order();
    await user.post(`/api/v1/admin/orders/${o.id}/approve`).expect(403);
    await user.post('/api/v1/orders').send({ plan: 'FREE', months: 1 }).expect(422);
    await user.post('/api/v1/orders').send({ plan: 'PRO', months: 2 }).expect(422);
    await createUser('b@uji.test');
    const other = await loginAs('b@uji.test');
    await other.post(`/api/v1/orders/${o.id}/confirm`).send({ senderName: 'B' }).expect(409);
    await other.post(`/api/v1/orders/${o.id}/cancel`).expect(409);
    expect((await other.get('/api/v1/billing')).body.orders).toEqual([]);
    await request(app).get('/api/v1/billing').expect(401);
    await user.post(`/api/v1/orders/${o.id}/cancel`).expect(204);
  });

  it('admin memberi paket langsung, dengan atau tanpa batas waktu', async () => {
    const path = `/api/v1/admin/users/${userId}`;
    await admin.patch(path).send({ plan: 'PRO' }).expect(422);
    await admin.patch(path).send({ plan: 'PRO', planExpiresAt: null }).expect(200);
    await user.post('/api/v1/orders').send({ plan: 'PRO', months: 1 }).expect(409);
    await admin.patch(path).send({ plan: 'FREE', planExpiresAt: null }).expect(200);
    await order();
  });
});

describe('masa berlaku', () => {
  const at = (s: string) => new Date(`${s}T00:00:00Z`);
  const from = (plan: 'FREE' | 'PRO' | 'BISNIS', until: string | null) => ({ role: 'USER' as const, plan, planExpiresAt: until ? at(until) : null });

  it('memperpanjang dari sisa, mengonversi sisa saat ganti paket, dan aman di akhir bulan', () => {
    expect(extendPlan(from('FREE', null), 'PRO', 1, PLANS, at('2027-01-31'))).toEqual(at('2027-02-28'));
    expect(extendPlan(from('PRO', '2027-01-11'), 'PRO', 1, PLANS, at('2027-01-01'))).toEqual(at('2027-02-11'));
    expect(extendPlan(from('PRO', '2026-01-01'), 'PRO', 1, PLANS, at('2027-01-01'))).toEqual(at('2027-02-01'));
    // Sisa 99 hari Pro bernilai 39 hari Bisnis.
    expect(extendPlan(from('PRO', '2027-04-10'), 'BISNIS', 1, PLANS, at('2027-01-01'))).toEqual(at('2027-03-09'));
  });
});

describe('laporan dan blokir', () => {
  const report = (body: object) => request(app).post('/api/v1/reports').send(body);
  const makeLink = () => db.link.create({ data: { userId, slug: 'promo', targetUrl: 'https://x.test/' } });

  it('laporan publik masuk ke admin, blokir berlaku dan menutup laporannya', async () => {
    const link = await makeLink();
    for (const l of ['http://localhost:4200/Promo?x=1', 'localhost:4200/promo/', 'promo']) {
      await report({ link: l, reason: 'PHISHING', note: '', reporterEmail: '' }).expect(204);
    }
    await report({ link: 'tidakada', reason: 'SPAM' }).expect(404);
    await report({ link: 'promo' }).expect(422);
    expect((await admin.get('/api/v1/admin/reports')).body.reports).toHaveLength(3);
    await user.get('/api/v1/admin/reports').expect(403);

    await admin.post(`/api/v1/admin/links/${link.id}/block`).send({ reason: 'Penipuan' }).expect(204);
    expect((await admin.get('/api/v1/admin/reports')).body.reports).toHaveLength(0);
    expect((await user.get(`/api/v1/links/${link.id}`)).body.link).toMatchObject({ state: 'BLOCKED', blockedReason: 'Penipuan' });
    expect((await admin.get('/api/v1/admin/links')).body.links).toHaveLength(1);
    await admin.post(`/api/v1/admin/links/${link.id}/unblock`).expect(204);
    expect((await db.link.findUniqueOrThrow({ where: { id: link.id } })).status).toBe('ACTIVE');
  });

  it('mencari link lewat pemiliknya dan membatasi laporan berulang', async () => {
    await makeLink();
    expect((await admin.get('/api/v1/admin/links').query({ q: 'a@uji' })).body.links[0]).toMatchObject({ slug: 'promo', owner: 'a@uji.test' });
    for (let i = 0; i < 10; i++) await report({ link: 'promo', reason: 'SPAM' }).expect(204);
    await report({ link: 'promo', reason: 'SPAM' }).expect(429);
  });
});

it('konfigurasi publik memuat paket tanpa rekening', async () => {
  const { body } = await request(app).get('/api/v1/config').expect(200);
  expect(body.analyticsId).toBeNull();
  expect(body.plans).toHaveLength(3);
  expect(body).toMatchObject({ signupOpen: true, paymentReady: true, shortHost: 'localhost:4200' });
  expect(JSON.stringify(body)).not.toContain('000111');
});
