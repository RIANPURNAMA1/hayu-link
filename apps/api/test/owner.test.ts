import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, PLANS } from '@hayuk/db';
import * as mail from '../src/lib/mail';
import { app, clearDb, createUser, loginAs } from './helpers';

type Agent = Awaited<ReturnType<typeof loginAs>>;
let owner: Agent;
let staff: Agent;
let user: Agent;
let ids: Record<'owner' | 'staff' | 'staff2' | 'user', number>;
const send = vi.spyOn(mail, 'sendMail').mockResolvedValue(true);
const A = '/api/v1/admin';

beforeEach(async () => {
  await clearDb();
  send.mockClear();
  ids = {
    owner: (await createUser('owner@uji.test', 'SUPER_ADMIN')).id,
    staff: (await createUser('staf@uji.test', 'ADMIN')).id,
    staff2: (await createUser('staf2@uji.test', 'ADMIN')).id,
    user: (await createUser('a@uji.test')).id,
  };
  [owner, staff, user] = await Promise.all([loginAs('owner@uji.test'), loginAs('staf@uji.test'), loginAs('a@uji.test')]);
});
afterAll(() => db.$disconnect());

const limits = ({ linksPerDay, historyDays, csv }: (typeof PLANS)['FREE']) => ({ linksPerDay, historyDays, csv });
const plansBody = (pro: object = {}, free: object = {}) => ({
  FREE: { ...limits(PLANS.FREE), ...free },
  PRO: { ...limits(PLANS.PRO), monthly: 39_000, yearly: 390_000, ...pro },
  BISNIS: { ...limits(PLANS.BISNIS), monthly: 99_000, yearly: 990_000 },
});

describe('batas antara staf dan pemilik', () => {
  it('uang dan harga tertutup untuk staf, pengguna, dan tamu', async () => {
    for (const path of ['/settings', '/revenue']) {
      await staff.get(A + path).expect(403);
      await user.get(A + path).expect(403);
      await request(app).get(A + path).expect(401);
      await owner.get(A + path).expect(200);
    }
    await staff.put(`${A}/settings/plans`).send(plansBody({ monthly: 1000, yearly: 1000 })).expect(403);
    await staff.put(`${A}/settings/bank`).send({ name: 'X', account: '1', holder: 'X' }).expect(403);
    expect(await db.settingChange.count()).toBe(0);
  });

  it('staf mengurus pengguna biasa, tetapi tidak bisa menyentuh admin atau peran', async () => {
    for (const id of [ids.owner, ids.staff2]) {
      await staff.patch(`${A}/users/${id}`).send({ status: 'DISABLED' }).expect(403);
      await staff.patch(`${A}/users/${id}`).send({ role: 'USER' }).expect(403);
    }
    await staff.patch(`${A}/users/${ids.user}`).send({ role: 'ADMIN' }).expect(403);
    await staff.patch(`${A}/users/${ids.user}`).send({ status: 'DISABLED' }).expect(200);
    await staff.get(`${A}/orders`).expect(200);
    await staff.get(`${A}/reports`).expect(200);
  });

  it('staf hanya mengundang pengguna biasa dan tidak bisa membatalkan undangan admin', async () => {
    await staff.post(`${A}/invites`).send({ email: 'x@uji.test', role: 'ADMIN' }).expect(403);
    await staff.post(`${A}/invites`).send({ email: 'x@uji.test', role: 'SUPER_ADMIN' }).expect(403);
    await staff.post(`${A}/invites`).send({ email: 'b@uji.test' }).expect(201);
    const { body } = await owner.post(`${A}/invites`).send({ email: 'x@uji.test', role: 'ADMIN' }).expect(201);
    await staff.post(`${A}/invites`).send({ email: 'x@uji.test' }).expect(403);
    await staff.delete(`${A}/invites/${body.invite.id}`).expect(204);
    expect((await staff.get(`${A}/invites`)).body.invites).toHaveLength(1);
    expect((await owner.get(`${A}/invites`)).body.invites).toHaveLength(2);
  });

  it('pemilik mengangkat dan mencabut admin, langsung berlaku', async () => {
    await owner.patch(`${A}/users/${ids.user}`).send({ role: 'ADMIN' }).expect(200);
    await user.get(`${A}/orders`).expect(200);
    await owner.patch(`${A}/users/${ids.staff}`).send({ role: 'USER' }).expect(200);
    await staff.get(`${A}/orders`).expect(403);
    await owner.patch(`${A}/users/${ids.owner}`).send({ role: 'USER' }).expect(409);
  });
});

describe('harga dan batas paket', () => {
  it('berlaku untuk pesanan berikutnya, sementara pesanan lama memakai harga lama', async () => {
    const before = (await user.post('/api/v1/orders').send({ plan: 'PRO', months: 1 }).expect(201)).body.order;
    const { body } = await owner.put(`${A}/settings/plans`).send(plansBody({ monthly: 50_000, yearly: 500_000 })).expect(200);
    expect(body.openOrders).toBe(1);
    expect(body.changes.map((c: { field: string; oldValue: string; newValue: string }) => [c.field, c.oldValue, c.newValue]).sort()).toEqual([
      ['PRO.monthly', '39000', '50000'],
      ['PRO.yearly', '390000', '500000'],
    ]);
    expect(body.changes[0].user.name).toBe('owner@uji.test');
    expect((await user.get('/api/v1/billing')).body.orders[0].amount).toBe(before.amount);
    await user.post(`/api/v1/orders/${before.id}/cancel`).expect(204);
    const after = (await user.post('/api/v1/orders').send({ plan: 'PRO', months: 12 }).expect(201)).body.order;
    expect(after.amount - after.uniqueCode).toBe(500_000);
    const config = await request(app).get('/api/v1/config');
    expect(config.body.plans.map((p: { code: string; monthly: number }) => [p.code, p.monthly])).toEqual([['FREE', 0], ['PRO', 50_000], ['BISNIS', 99_000]]);
  });

  it('batas link dan riwayat analitik langsung berlaku', async () => {
    await owner.put(`${A}/settings/plans`).send(plansBody({}, { linksPerDay: 1, historyDays: 7 })).expect(200);
    await db.link.create({ data: { userId: ids.user, slug: 'satu', targetUrl: 'https://x.test/' } });
    await user.post('/api/v1/links').send({ targetUrl: 'https://x.test/' }).expect(403);
    await user.get('/api/v1/stats/overview').expect(403);
  });

  it('menolak harga yang tidak masuk akal, dan tidak mencatat jika tidak ada yang berubah', async () => {
    for (const pro of [{ monthly: 0 }, { monthly: -1 }, { monthly: 39_000.5 }, { yearly: 500_000 }, { yearly: 20_000 }, { historyDays: 400 }, { linksPerDay: 0 }, { monthly: '39000' }]) {
      await owner.put(`${A}/settings/plans`).send(plansBody(pro)).expect(422);
    }
    await owner.put(`${A}/settings/plans`).send(plansBody()).expect(200);
    expect(await db.settingChange.count()).toBe(0);
  });
});

describe('rekening', () => {
  it('diganti pemilik, memberi tahu lewat email, dan bisa dikosongkan', async () => {
    expect((await user.get('/api/v1/billing')).body.bank.account).toBe('000111');
    const bank = { name: 'BCA', account: '123 456', holder: 'PT Baru' };
    await owner.put(`${A}/settings/bank`).send(bank).expect(200);
    expect((await user.get('/api/v1/billing')).body.bank).toEqual(bank);
    await expect.poll(() => send.mock.calls.map((c) => c[0])).toEqual(['owner@uji.test']);
    await owner.put(`${A}/settings/bank`).send(bank).expect(200);
    expect(await db.settingChange.count()).toBe(1);

    await owner.put(`${A}/settings/bank`).send({ ...bank, holder: ' ' }).expect(422);
    await owner.put(`${A}/settings/bank`).send({ name: '', account: '', holder: '' }).expect(200);
    expect((await request(app).get('/api/v1/config')).body.paymentReady).toBe(false);
    await user.post('/api/v1/orders').send({ plan: 'PRO', months: 1 }).expect(503);
  });
});

it('pemasukan dihitung per bulan WIB, hanya dari pesanan lunas', async () => {
  const now = new Date(Date.now() + 7 * 3600_000);
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
  // Tepat awal bulan ini di WIB, yang masih bulan lalu di UTC.
  const start = Date.UTC(year, month, 1) - 7 * 3600_000;
  const order = { userId: ids.user, months: 1, uniqueCode: 1 };
  await db.order.createMany({
    data: [
      { ...order, plan: 'PRO', amount: 39_001, status: 'PAID', paidAt: new Date(start) },
      { ...order, plan: 'BISNIS', amount: 99_002, status: 'PAID', paidAt: new Date(start) },
      { ...order, plan: 'PRO', amount: 39_003, status: 'PAID', paidAt: new Date(start - 1000) },
      { ...order, plan: 'PRO', amount: 39_004, status: 'PAID', paidAt: new Date(Date.UTC(year - 2, 0, 5)) },
      { ...order, plan: 'PRO', amount: 39_005, status: 'WAITING' },
      { ...order, plan: 'PRO', amount: 39_006, status: 'REJECTED' },
    ],
  });
  await db.user.update({ where: { id: ids.user }, data: { plan: 'PRO', planExpiresAt: new Date(Date.now() + 1e6) } });
  const { body } = await owner.get(`${A}/revenue`).expect(200);
  expect(body.months).toHaveLength(12);
  expect(body.months[0]).toMatchObject({ PRO: 39_001, BISNIS: 99_002, total: 138_003, orders: 2 });
  expect(body.months[1]).toMatchObject({ total: 39_003, orders: 1 });
  expect(body).toMatchObject({ allTime: 216_010, waiting: { total: 39_005, orders: 1 }, customers: { PRO: 1, BISNIS: 0 } });
});
