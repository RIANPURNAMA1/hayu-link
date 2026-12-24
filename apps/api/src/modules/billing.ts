import { randomInt } from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { activePlan, db, type Order, type OrderStatus } from '@hayuk/db';
import { env } from '../env';
import { AppError } from '../lib/errors';
import { sendMail } from '../lib/mail';
import { idSchema } from '../lib/schemas';
import { requireUser } from '../lib/session';
import { getBank, getPlans } from '../lib/settings';

/** Pesanan yang tidak dibayar dibatalkan otomatis. */
export const ORDER_LIFETIME = 3 * 24 * 3600_000;
const OPEN: OrderStatus[] = ['PENDING', 'WAITING'];

export const billingRouter = Router();
billingRouter.use(['/billing', '/orders'], requireUser);

const publicOrder = ({ id, plan, months, amount, uniqueCode, status, note, createdAt, paidAt }: Order) => ({
  id,
  plan,
  months,
  amount,
  uniqueCode,
  status,
  note,
  createdAt,
  paidAt,
  payBefore: new Date(createdAt.getTime() + ORDER_LIFETIME),
});

billingRouter.get('/billing', async (req, res) => {
  const [linksUsed, orders, plans, bank] = await Promise.all([
    db.link.count({ where: { userId: req.user.id, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } } }),
    db.order.findMany({ where: { userId: req.user.id }, orderBy: { id: 'desc' }, take: 20 }),
    getPlans(),
    getBank(),
  ]);
  res.json({ plan: activePlan(req.user, plans), linksUsed, bank, orders: orders.map(publicOrder) });
});

billingRouter.post('/orders', async (req, res) => {
  const { plan, months } = z
    .object({
      plan: z.enum(['PRO', 'BISNIS'], { error: 'Pilih paketnya.' }),
      months: z.union([z.literal(1), z.literal(12)], { error: 'Pilih bulanan atau tahunan.' }),
    })
    .parse(req.body);
  const [plans, bank] = await Promise.all([getPlans(), getBank()]);
  if (!bank) throw new AppError(503, 'PAYMENT_CLOSED', 'Paket berbayar belum bisa dipesan.');
  if (req.user.role !== 'USER') throw new AppError(409, 'PLAN_UNLIMITED', 'Akun admin tidak perlu membeli paket.');
  if (req.user.plan !== 'FREE' && !req.user.planExpiresAt) {
    throw new AppError(409, 'PLAN_UNLIMITED', 'Paketmu berlaku tanpa batas waktu, jadi tidak perlu diperpanjang.');
  }
  const price = months === 12 ? plans[plan].yearly : plans[plan].monthly;
  const order = await db.$transaction(async (tx) => {
    // Mencegah dua pesanan terbuka dari klik ganda.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${req.user.id} FOR UPDATE`;
    if (await tx.order.count({ where: { userId: req.user.id, status: { in: OPEN } } })) {
      throw new AppError(409, 'ORDER_OPEN', 'Selesaikan atau batalkan dulu pesanan yang masih terbuka.');
    }
    // Kode unik membuat nominal tiap transfer berbeda, jadi mudah dicocokkan di mutasi rekening.
    const open = await tx.order.findMany({ where: { status: { in: OPEN } }, select: { amount: true } });
    const used = new Set(open.map((o) => o.amount));
    let uniqueCode = randomInt(1, 1000);
    for (let i = 0; i < 1000 && used.has(price + uniqueCode); i++) uniqueCode = (uniqueCode % 999) + 1;
    return tx.order.create({ data: { userId: req.user.id, plan, months, uniqueCode, amount: price + uniqueCode } });
  });
  res.status(201).json({ order: publicOrder(order) });
});

/** Perubahan status memakai syarat status asal, jadi tidak menimpa keputusan admin yang masuk bersamaan. */
async function move(req: Request, from: OrderStatus, data: { status: OrderStatus; senderName?: string }) {
  const id = idSchema.parse(req.params.id);
  const { count } = await db.order.updateMany({ where: { id, userId: req.user.id, status: from }, data });
  if (count !== 1) throw new AppError(409, 'ORDER_CHANGED', 'Status pesanan sudah berubah. Muat ulang halaman ini.');
  return db.order.findUniqueOrThrow({ where: { id } });
}

billingRouter.post('/orders/:id/confirm', async (req, res) => {
  const { senderName } = z
    .object({
      senderName: z.string({ error: 'Nama pengirim wajib diisi.' }).trim().min(1, 'Nama pengirim wajib diisi.').max(100, 'Nama maksimal 100 karakter.'),
    })
    .parse(req.body);
  const order = await move(req, 'PENDING', { status: 'WAITING', senderName });
  res.json({ order: publicOrder(order) });

  const plans = await getPlans();
  const admins = await db.user.findMany({ where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, status: 'ACTIVE' }, select: { email: true } });
  const amount = `Rp ${order.amount.toLocaleString('id-ID')}`;
  for (const { email } of admins) {
    await sendMail(
      email,
      `Cek transfer ${amount}, pesanan #${order.id}`,
      `${req.user.name} (${req.user.email}) mengaku sudah mentransfer ${amount} atas nama ${senderName} untuk paket ${plans[order.plan].name}.\n\nCocokkan dengan mutasi rekening, lalu aktifkan di:\n${env.WEB_URL}/pesanan`,
    );
  }
});

billingRouter.post('/orders/:id/cancel', async (req, res) => {
  await move(req, 'PENDING', { status: 'CANCELED' });
  res.status(204).end();
});
