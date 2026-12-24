import { Router } from 'express';
import { z } from 'zod';
import { activePlan, db, Prisma, type User } from '@hayuk/db';
import { env, mustVerify, signupOpen } from '../env';
import { hashPassword, verifyPassword } from '../lib/crypto';
import { AppError } from '../lib/errors';
import { sendMail } from '../lib/mail';
import { consume, limiters } from '../lib/rate-limit';
import { emailSchema, newPasswordSchema, tokenSchema } from '../lib/schemas';
import { COOKIE, endSession, requireUser, startSession } from '../lib/session';
import { getPlans } from '../lib/settings';
import { findToken, issueToken, useToken } from '../lib/tokens';

export const authRouter = Router();

const publicUser = async (user: User) => {
  const { id, email, name, role, planExpiresAt } = user;
  const plan = activePlan(user, await getPlans());
  return { id, email, name, role, mustVerifyEmail: mustVerify(user), plan, planExpiresAt: plan.code === user.plan ? planExpiresAt : null };
};

authRouter.post('/auth/login', async (req, res) => {
  const { email, password } = z
    .object({ email: emailSchema, password: z.string({ error: 'Password wajib diisi.' }).min(1, 'Password wajib diisi.').max(200) })
    .parse(req.body);
  const accountKey = `${email}|${req.ip}`;
  await consume(limiters.loginPerIp, req.ip ?? '');
  await consume(limiters.loginPerAccount, accountKey);

  const user = await db.user.findUnique({ where: { email } });
  if (!(await verifyPassword(user?.passwordHash, password)) || !user) {
    throw new AppError(401, 'BAD_CREDENTIALS', 'Email atau password salah.');
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError(403, 'DISABLED', 'Akun ini dinonaktifkan. Hubungi admin.');
  }
  await limiters.loginPerAccount.delete(accountKey);
  await startSession(res, user.id);
  res.json({ user: await publicUser(user) });
});

authRouter.post('/auth/logout', async (req, res) => {
  await endSession(res, req.cookies[COOKIE]);
  res.status(204).end();
});

authRouter.get('/me', requireUser, async (req, res) => {
  res.json({ user: await publicUser(req.user) });
});

const newAccount = {
  name: z.string({ error: 'Nama wajib diisi.' }).trim().min(1, 'Nama wajib diisi.').max(100, 'Nama maksimal 100 karakter.'),
  password: newPasswordSchema,
  agree: z.literal(true, { error: 'Setujui ketentuan layanan dan kebijakan privasi dulu.' }),
};
const emailTaken = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' ? new AppError(409, 'EMAIL_TAKEN', 'Email ini sudah punya akun. Silakan masuk.') : err;

async function sendVerification({ email, name }: User) {
  const { url } = await issueToken('VERIFY_EMAIL', email);
  return sendMail(
    email,
    'Verifikasi email Hayu',
    `Halo ${name},\n\nBuka link berikut untuk memverifikasi emailmu. Link berlaku 24 jam.\n\n${url}\n\nAbaikan email ini jika kamu tidak mendaftar di Hayu.`,
  );
}

/** Akun langsung jadi dan langsung masuk. Email diverifikasi menyusul; sebelum itu akun belum bisa membuat link. */
authRouter.post('/auth/signup', async (req, res) => {
  if (!signupOpen) throw new AppError(403, 'SIGNUP_CLOSED', 'Pendaftaran belum dibuka.');
  const { email, name, password } = z.object({ email: emailSchema, ...newAccount }).parse(req.body);
  await consume(limiters.signupPerIp, req.ip ?? '');
  const user = await db.user
    .create({ data: { email, name, passwordHash: await hashPassword(password), termsAcceptedAt: new Date() } })
    .catch((err: unknown) => {
      throw emailTaken(err);
    });
  await startSession(res, user.id);
  res.status(201).json({ user: await publicUser(user) });
  await sendVerification(user);
});

authRouter.post('/auth/verify-email', async (req, res) => {
  await consume(limiters.tokenPerIp, req.ip ?? '');
  const { token } = z.object({ token: tokenSchema }).parse(req.body);
  const row = await findToken(['VERIFY_EMAIL'], token);
  await db.$transaction(async (tx) => {
    await useToken(tx, row.id);
    await tx.user.update({ where: { email: row.email }, data: { emailVerifiedAt: new Date() } });
  });
  res.status(204).end();
});

authRouter.post('/auth/verify-email/resend', requireUser, async (req, res) => {
  if (req.user.emailVerifiedAt) throw new AppError(409, 'VERIFIED', 'Emailmu sudah terverifikasi. Muat ulang halaman ini.');
  await consume(limiters.verifyPerUser, String(req.user.id));
  if (!(await sendVerification(req.user))) throw new AppError(502, 'MAIL_FAILED', 'Email belum bisa dikirim. Coba lagi beberapa saat lagi.');
  res.status(204).end();
});

authRouter.post('/auth/forgot', async (req, res) => {
  const { email } = z.object({ email: emailSchema }).parse(req.body);
  await consume(limiters.forgotPerIp, req.ip ?? '');
  await consume(limiters.forgotPerEmail, email);
  // Jawaban dikirim sebelum pencarian, jadi sama persis untuk email terdaftar maupun tidak.
  res.status(204).end();

  const user = await db.user.findUnique({ where: { email } });
  if (user?.status !== 'ACTIVE') return;
  const { url } = await issueToken('RESET_PASSWORD', email);
  await sendMail(
    email,
    'Atur ulang password Hayu',
    `Halo ${user.name},\n\nBuka link berikut untuk membuat password baru. Link berlaku 1 jam.\n\n${url}\n\nAbaikan email ini jika kamu tidak memintanya.`,
  );
});

authRouter.post('/auth/reset', async (req, res) => {
  await consume(limiters.tokenPerIp, req.ip ?? '');
  const { token, password } = z.object({ token: tokenSchema, password: newPasswordSchema }).parse(req.body);
  const row = await findToken(['RESET_PASSWORD'], token);
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await useToken(tx, row.id);
    const user = await tx.user.update({ where: { email: row.email }, data: { passwordHash, emailVerifiedAt: new Date() } });
    await tx.session.deleteMany({ where: { userId: user.id } });
  });
  res.status(204).end();
});

authRouter.post('/auth/invite-info', async (req, res) => {
  await consume(limiters.tokenPerIp, req.ip ?? '');
  const { token } = z.object({ token: tokenSchema }).parse(req.body);
  const { email } = await findToken(['INVITE'], token);
  res.json({ email });
});

authRouter.post('/auth/accept-invite', async (req, res) => {
  await consume(limiters.tokenPerIp, req.ip ?? '');
  const { token, name, password } = z
    .object({
      token: tokenSchema,
      ...newAccount,
    })
    .parse(req.body);
  const row = await findToken(['INVITE'], token);
  const passwordHash = await hashPassword(password);
  try {
    const user = await db.$transaction(async (tx) => {
      await useToken(tx, row.id);
      return tx.user.create({ data: { email: row.email, name, passwordHash, role: row.role, termsAcceptedAt: new Date(), emailVerifiedAt: new Date() } });
    });
    await startSession(res, user.id);
    res.status(201).json({ user: await publicUser(user) });
  } catch (err) {
    throw emailTaken(err);
  }
});
