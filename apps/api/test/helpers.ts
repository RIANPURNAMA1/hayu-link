import request from 'supertest';
import { db, type Role } from '@hayuk/db';
import { createApp } from '../src/app';
import { hashPassword } from '../src/lib/crypto';

export const app = createApp();
export const PASSWORD = 'password-uji-123';

export async function createUser(email: string, role: Role = 'USER') {
  return db.user.create({ data: { email, name: email, role, passwordHash: await hashPassword(PASSWORD), emailVerifiedAt: new Date() } });
}
export async function loginAs(email: string) {
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
  return agent;
}
export async function clearDb() {
  await db.report.deleteMany();
  await db.order.deleteMany();
  await db.click.deleteMany();
  await db.clickSummary.deleteMany();
  await db.summarizedDay.deleteMany();
  await db.linkChange.deleteMany();
  await db.link.deleteMany();
  await db.session.deleteMany();
  await db.userToken.deleteMany();
  await db.settingChange.deleteMany();
  await db.planSetting.deleteMany();
  await db.paymentSetting.deleteMany();
  await db.user.deleteMany();
  // Rekening uji, supaya paket berbayar bisa dipesan.
  await db.paymentSetting.create({ data: { id: 1, bankName: 'Bank Uji', bankAccount: '000111', bankHolder: 'PT Uji' } });
}
