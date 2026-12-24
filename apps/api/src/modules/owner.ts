import { Router } from 'express';
import { z } from 'zod';
import { db, type Prisma } from '@hayuk/db';
import { env } from '../env';
import { sendMail } from '../lib/mail';
import { requireSuperAdmin, requireUser } from '../lib/session';
import { getBank, getPlans, type Bank } from '../lib/settings';

/** Uang dan harga: hanya untuk Super Admin. */
export const ownerRouter = Router();
ownerRouter.use(['/settings', '/revenue'], requireUser, requireSuperAdmin);

async function readSettings() {
  const [plans, bank, openOrders, changes] = await Promise.all([
    getPlans(),
    getBank(),
    db.order.count({ where: { status: { in: ['PENDING', 'WAITING'] } } }),
    db.settingChange.findMany({
      select: { id: true, field: true, oldValue: true, newValue: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { id: 'desc' },
      take: 30,
    }),
  ]);
  return { plans: Object.values(plans), bank, openOrders, changes };
}

ownerRouter.get('/settings', async (_req, res) => {
  res.json(await readSettings());
});

const whole = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label} harus berupa angka.` })
    .int(`${label} harus bilangan bulat.`)
    .min(min, `${label} minimal ${min.toLocaleString('id-ID')}.`)
    .max(max, `${label} maksimal ${max.toLocaleString('id-ID')}.`);
const limits = {
  linksPerDay: whole('Batas link', 1, 100_000),
  // Data klik rinci hanya disimpan 13 bulan.
  historyDays: whole('Riwayat analitik', 1, 395),
  csv: z.boolean(),
};
const paid = z
  .object({ monthly: whole('Harga bulanan', 1_000, 100_000_000), yearly: whole('Harga tahunan', 1_000, 1_000_000_000), ...limits })
  .refine((p) => p.yearly >= p.monthly, 'Harga tahunan tidak boleh lebih murah dari harga satu bulan.')
  .refine((p) => p.yearly <= p.monthly * 12, 'Harga tahunan tidak boleh lebih mahal dari 12 kali harga bulanan.');
const plansSchema = z.object({ FREE: z.object(limits), PRO: paid, BISNIS: paid });

/** Kunci baris supaya dua penyimpanan bersamaan diproses bergantian dan riwayatnya tetap benar. */
const lock = (tx: Prisma.TransactionClient, userId: number) => tx.$queryRaw`SELECT id FROM users WHERE role = 'SUPER_ADMIN' OR id = ${userId} ORDER BY id FOR UPDATE`;

ownerRouter.put('/settings/plans', async (req, res) => {
  const input = plansSchema.parse(req.body);
  await db.$transaction(async (tx) => {
    await lock(tx, req.user.id);
    const before = await getPlans(tx);
    for (const code of ['FREE', 'PRO', 'BISNIS'] as const) {
      const data = { monthly: 0, yearly: 0, ...input[code] };
      const changes = (Object.keys(data) as (keyof typeof data)[])
        .filter((key) => before[code][key] !== data[key])
        .map((key) => ({ userId: req.user.id, field: `${code}.${key}`, oldValue: String(before[code][key]), newValue: String(data[key]) }));
      if (!changes.length) continue;
      await tx.planSetting.upsert({ where: { code }, create: { code, ...data }, update: data });
      await tx.settingChange.createMany({ data: changes });
    }
  });
  res.json(await readSettings());
});

const bankText = (bank: Bank | null) => (bank ? `${bank.name} ${bank.account} a.n. ${bank.holder}` : '');
const bankSchema = z
  .object({
    name: z.string().trim().max(50, 'Nama bank maksimal 50 karakter.'),
    account: z.string().trim().max(50, 'Nomor rekening maksimal 50 karakter.').regex(/^[\d\s.-]*$/, 'Nomor rekening hanya boleh berisi angka.'),
    holder: z.string().trim().max(100, 'Nama pemilik maksimal 100 karakter.'),
  })
  .refine((b) => [b.name, b.account, b.holder].every(Boolean) || ![b.name, b.account, b.holder].some(Boolean), 'Isi nama bank, nomor, dan nama pemilik. Kosongkan ketiganya untuk menutup pemesanan.');

ownerRouter.put('/settings/bank', async (req, res) => {
  const { name: bankName, account: bankAccount, holder: bankHolder } = bankSchema.parse(req.body);
  const change = await db.$transaction(async (tx) => {
    await lock(tx, req.user.id);
    const oldValue = bankText(await getBank(tx));
    const data = { bankName, bankAccount, bankHolder };
    await tx.paymentSetting.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    const newValue = bankText(await getBank(tx));
    if (oldValue === newValue) return null;
    return tx.settingChange.create({ data: { userId: req.user.id, field: 'bank', oldValue, newValue } });
  });
  res.json(await readSettings());

  // Rekening adalah tujuan uang masuk, jadi semua pemilik diberi tahu kalau ada yang menggantinya.
  if (!change) return;
  const owners = await db.user.findMany({ where: { role: 'SUPER_ADMIN', status: 'ACTIVE' }, select: { email: true } });
  for (const { email } of owners) {
    await sendMail(
      email,
      'Rekening pembayaran Hayu diganti',
      `${req.user.name} (${req.user.email}) mengganti rekening tujuan transfer.\n\nLama: ${change.oldValue || 'belum ada'}\nBaru: ${change.newValue || 'dikosongkan, pemesanan ditutup'}\n\nJika ini bukan perubahan yang kamu kenal, segera periksa:\n${env.WEB_URL}/pengaturan`,
    );
  }
});

const MONTHS = 12;

/** Uang dari pesanan yang sudah diaktifkan, menurut bulan pembayaran dicocokkan (WIB). Kode unik ikut dihitung karena ikut masuk ke rekening. */
ownerRouter.get('/revenue', async (_req, res) => {
  const now = new Date();
  const [rows, waiting, active] = await Promise.all([
    db.$queryRaw<{ month: string; plan: 'PRO' | 'BISNIS'; total: unknown; orders: unknown }[]>`
      SELECT DATE_FORMAT(paid_at + INTERVAL 7 HOUR, '%Y-%m') AS month, plan, SUM(amount) AS total, COUNT(*) AS orders
      FROM orders WHERE status = 'PAID' AND paid_at IS NOT NULL GROUP BY month, plan`,
    db.order.aggregate({ where: { status: 'WAITING' }, _sum: { amount: true }, _count: true }),
    db.user.groupBy({ by: ['plan'], where: { role: 'USER', status: 'ACTIVE', plan: { not: 'FREE' }, OR: [{ planExpiresAt: null }, { planExpiresAt: { gt: now } }] }, _count: true }),
  ]);
  const local = new Date(now.getTime() + 7 * 3600_000);
  const months = Array.from({ length: MONTHS }, (_, i) => {
    const month = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    const of = (plan: string) => rows.find((r) => r.month === month && r.plan === plan);
    const [pro, bisnis] = [of('PRO'), of('BISNIS')];
    return {
      month,
      PRO: Number(pro?.total ?? 0),
      BISNIS: Number(bisnis?.total ?? 0),
      total: Number(pro?.total ?? 0) + Number(bisnis?.total ?? 0),
      orders: Number(pro?.orders ?? 0) + Number(bisnis?.orders ?? 0),
    };
  });
  const customers = (plan: string) => active.find((a) => a.plan === plan)?._count ?? 0;
  res.json({
    months,
    allTime: rows.reduce((sum, r) => sum + Number(r.total), 0),
    waiting: { total: waiting._sum.amount ?? 0, orders: waiting._count },
    customers: { PRO: customers('PRO'), BISNIS: customers('BISNIS') },
  });
});
