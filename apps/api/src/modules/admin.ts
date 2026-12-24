import { Router } from 'express';
import { z } from 'zod';
import { db, extendPlan, linkState, type Prisma, type Role } from '@hayuk/db';
import { env, mustVerify } from '../env';
import { AppError } from '../lib/errors';
import { sendMail } from '../lib/mail';
import { emailSchema, idSchema, roleSchema } from '../lib/schemas';
import { requireAdmin, requireUser } from '../lib/session';
import { getPlans } from '../lib/settings';
import { issueToken } from '../lib/tokens';

export const adminRouter = Router();
adminRouter.use(requireUser, requireAdmin);

const ownerOnly = (message: string) => new AppError(403, 'FORBIDDEN', message);

const userFields = { id: true, email: true, name: true, role: true, status: true, plan: true, planExpiresAt: true, emailVerifiedAt: true, createdAt: true } as const;
const inviteFields = { id: true, email: true, role: true, expiresAt: true } as const;
const PAGE = 50;
const searchSchema = z.string().trim().max(200).default('').transform((s) => s.replace(/[\\%_]/g, '\\$&'));

adminRouter.get('/users', async (req, res) => {
  const q = searchSchema.parse(req.query.q);
  const where: Prisma.UserWhereInput = q ? { OR: [{ email: { contains: q } }, { name: { contains: q } }] } : {};
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({ where, select: userFields, orderBy: { id: 'desc' }, take: PAGE }),
  ]);
  res.json({ users, total });
});

adminRouter.patch('/users/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const data = z
    .object({
      role: roleSchema.optional(),
      status: z.enum(['ACTIVE', 'DISABLED']).optional(),
      plan: z.enum(['FREE', 'PRO', 'BISNIS']).optional(),
      /** null berarti tanpa batas waktu. */
      planExpiresAt: z.iso.datetime({ offset: true, error: 'Format waktu tidak valid.' }).transform((s) => new Date(s)).nullable().optional(),
    })
    .strict()
    .refine((d) => (d.plan === undefined) === (d.planExpiresAt === undefined), 'Paket dan masa berlakunya harus diisi bersama.')
    .transform((d) => (d.plan === 'FREE' ? { ...d, planExpiresAt: null } : d))
    .parse(req.body);
  // Sekaligus mencegah Super Admin terakhir mencabut aksesnya sendiri.
  if (id === req.user.id) throw new AppError(409, 'SELF_CHANGE', 'Kamu tidak bisa mengubah akunmu sendiri di sini.');

  const user = await db.$transaction(async (tx) => {
    // Dikunci supaya peran sasaran tidak berubah di antara pemeriksaan dan penyimpanan.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
    const target = await tx.user.findUnique({ where: { id } });
    if (!target) throw new AppError(404, 'NOT_FOUND', 'Pengguna tidak ditemukan.');
    if (req.user.role !== 'SUPER_ADMIN') {
      if (target.role !== 'USER') throw ownerOnly('Hanya Super Admin yang bisa mengubah akun admin.');
      if (data.role) throw ownerOnly('Hanya Super Admin yang bisa mengubah peran.');
    }
    // Tanpa verifikasi, akun itu bisa saja dibuat orang lain memakai email stafmu.
    if (data.role && data.role !== 'USER' && mustVerify(target)) {
      throw new AppError(409, 'EMAIL_UNVERIFIED', 'Pengguna ini belum memverifikasi emailnya, jadi belum bisa dijadikan admin.');
    }
    if (data.status === 'DISABLED') await tx.session.deleteMany({ where: { userId: id } });
    return tx.user.update({ where: { id }, data, select: userFields });
  });
  res.json({ user });
});

/** Admin biasa hanya mengurus undangan untuk pengguna biasa. */
const managedInvites = (role: Role) => (role === 'SUPER_ADMIN' ? {} : { role: 'USER' as const });

adminRouter.get('/invites', async (req, res) => {
  const invites = await db.userToken.findMany({
    where: { type: 'INVITE', usedAt: null, expiresAt: { gt: new Date() }, ...managedInvites(req.user.role) },
    select: inviteFields,
    orderBy: { createdAt: 'desc' },
  });
  res.json({ invites });
});

adminRouter.post('/invites', async (req, res) => {
  const { email, role } = z.object({ email: emailSchema, role: roleSchema.default('USER') }).parse(req.body);
  if (await db.user.findUnique({ where: { email } })) {
    throw new AppError(409, 'EMAIL_TAKEN', 'Email ini sudah punya akun.');
  }
  if (req.user.role !== 'SUPER_ADMIN') {
    if (role !== 'USER') throw ownerOnly('Hanya Super Admin yang bisa mengundang admin.');
    // Undangan baru membatalkan yang lama, jadi undangan admin tidak boleh tertimpa.
    if (await db.userToken.count({ where: { email, type: 'INVITE', usedAt: null, role: { not: 'USER' }, expiresAt: { gt: new Date() } } })) {
      throw ownerOnly('Email ini sudah diundang sebagai admin oleh Super Admin.');
    }
  }
  const { row, url } = await issueToken('INVITE', email, role);
  const emailSent = await sendMail(
    email,
    'Undangan bergabung di Hayu',
    `${req.user.name} mengundang kamu memakai Hayu.\n\nBuka link berikut untuk membuat akun. Link berlaku 7 hari.\n\n${url}`,
  );
  const { id, expiresAt } = row;
  res.status(201).json({ invite: { id, email, role, expiresAt }, url, emailSent });
});

adminRouter.delete('/invites/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  await db.userToken.deleteMany({ where: { id, type: 'INVITE', usedAt: null, ...managedInvites(req.user.role) } });
  res.status(204).end();
});

adminRouter.get('/orders', async (req, res) => {
  const { status } = z.object({ status: z.enum(['WAITING', 'ALL']).default('WAITING') }).parse(req.query);
  const orders = await db.order.findMany({
    where: status === 'ALL' ? {} : { status },
    include: { user: { select: { name: true, email: true } }, approvedBy: { select: { name: true } } },
    orderBy: { id: status === 'ALL' ? 'desc' : 'asc' },
    take: PAGE,
  });
  res.json({ orders });
});

/** Juga menerima pesanan yang ditolak atau kedaluwarsa, untuk transfer yang datang terlambat. */
adminRouter.post('/orders/:id/approve', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const plans = await getPlans();
  const { user, plan, until } = await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id } });
    if (!order) throw new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan.');
    // Dua pesanan milik orang yang sama diproses bergantian, supaya masa berlakunya tidak saling menimpa.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${order.userId} FOR UPDATE`;
    const { count } = await tx.order.updateMany({
      where: { id, status: { not: 'PAID' } },
      data: { status: 'PAID', paidAt: new Date(), approvedById: req.user.id, note: null },
    });
    if (count !== 1) throw new AppError(409, 'ALREADY_PAID', 'Pesanan ini sudah diaktifkan.');
    const owner = await tx.user.findUniqueOrThrow({ where: { id: order.userId } });
    if (owner.plan !== 'FREE' && !owner.planExpiresAt) {
      throw new AppError(409, 'PLAN_UNLIMITED', 'Akun ini memakai paket tanpa batas waktu. Ubah dulu paketnya di halaman Pengguna.');
    }
    const until = extendPlan(owner, order.plan, order.months, plans);
    return { until, plan: order.plan, user: await tx.user.update({ where: { id: owner.id }, data: { plan: order.plan, planExpiresAt: until } }) };
  });
  const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(until);
  const emailSent = await sendMail(
    user.email,
    `Paket ${plans[plan].name} sudah aktif`,
    `Halo ${user.name},\n\nPembayaranmu sudah kami terima. Paket ${plans[plan].name} aktif sampai ${date}.\n\n${env.WEB_URL}/paket`,
  );
  res.json({ emailSent });
});

adminRouter.post('/orders/:id/reject', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const { note } = z
    .object({ note: z.string({ error: 'Alasan wajib diisi.' }).trim().min(1, 'Alasan wajib diisi.').max(300, 'Alasan maksimal 300 karakter.') })
    .parse(req.body);
  const { count } = await db.order.updateMany({ where: { id, status: 'WAITING' }, data: { status: 'REJECTED', note } });
  if (count !== 1) throw new AppError(409, 'NOT_WAITING', 'Pesanan ini tidak sedang menunggu pengecekan.');
  const { user } = await db.order.findUniqueOrThrow({ where: { id }, include: { user: true } });
  const emailSent = await sendMail(
    user.email,
    `Pembayaran pesanan #${id} belum bisa dikonfirmasi`,
    `Halo ${user.name},\n\nPembayaran untuk pesanan #${id} belum bisa kami konfirmasi.\n\nAlasan: ${note}\n\n${env.WEB_URL}/paket`,
  );
  res.json({ emailSent });
});

adminRouter.get('/reports', async (_req, res) => {
  const reports = await db.report.findMany({
    where: { resolvedAt: null },
    include: { link: { select: { id: true, slug: true, targetUrl: true, status: true, user: { select: { email: true } } } } },
    orderBy: { id: 'asc' },
    take: PAGE,
  });
  res.json({ reports });
});

adminRouter.post('/reports/:id/dismiss', async (req, res) => {
  await db.report.updateMany({ where: { id: idSchema.parse(req.params.id), resolvedAt: null }, data: { resolvedAt: new Date() } });
  res.status(204).end();
});

adminRouter.get('/links', async (req, res) => {
  const q = searchSchema.parse(req.query.q);
  const links = await db.link.findMany({
    where: q
      ? { OR: [{ slug: { contains: q } }, { targetUrl: { contains: q } }, { user: { email: { contains: q } } }] }
      : { status: 'BLOCKED' },
    include: { user: { select: { email: true } } },
    orderBy: { id: 'desc' },
    take: PAGE,
  });
  res.json({
    links: links.map((l) => ({ id: l.id, slug: l.slug, targetUrl: l.targetUrl, state: linkState(l), blockedReason: l.blockedReason, owner: l.user.email })),
  });
});

adminRouter.post('/links/:id/block', async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const { reason } = z
    .object({ reason: z.string({ error: 'Alasan wajib diisi.' }).trim().min(1, 'Alasan wajib diisi.').max(200, 'Alasan maksimal 200 karakter.') })
    .parse(req.body);
  await db.$transaction(async (tx) => {
    const { count } = await tx.link.updateMany({ where: { id }, data: { status: 'BLOCKED', blockedReason: reason } });
    if (!count) throw new AppError(404, 'NOT_FOUND', 'Link tidak ditemukan.');
    await tx.report.updateMany({ where: { linkId: id, resolvedAt: null }, data: { resolvedAt: new Date() } });
  });
  res.status(204).end();
});

adminRouter.post('/links/:id/unblock', async (req, res) => {
  // checkedAt dikosongkan supaya URL-nya diperiksa ulang.
  await db.link.updateMany({
    where: { id: idSchema.parse(req.params.id), status: 'BLOCKED' },
    data: { status: 'ACTIVE', blockedReason: null, checkedAt: null },
  });
  res.status(204).end();
});
