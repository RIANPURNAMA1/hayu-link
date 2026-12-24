import { db, type Prisma } from '@hayuk/db';

export const CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

export async function clearDb() {
  await db.click.deleteMany();
  await db.link.deleteMany();
  await db.user.deleteMany();
  await db.user.create({ data: { id: 1, email: 'a@uji.test', name: 'A', passwordHash: '-' } });
}
export const makeLink = (data: Partial<Prisma.LinkUncheckedCreateInput> = {}) =>
  db.link.create({ data: { userId: 1, slug: 'promo', targetUrl: 'https://tujuan.test/x?a=1&b=2', ...data } });
