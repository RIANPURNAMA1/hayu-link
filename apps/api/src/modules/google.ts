import { timingSafeEqual } from 'node:crypto';
import { Router, type CookieOptions } from 'express';
import { db } from '@hayuk/db';
import { env, google, isProduction, signupOpen } from '../env';
import { hashToken, newToken } from '../lib/crypto';
import { AppError } from '../lib/errors';
import { googleAuthUrl, googleIdentity } from '../lib/google';
import { log } from '../lib/log';
import { consume, limiters } from '../lib/rate-limit';
import { startSession } from '../lib/session';

export const googleRouter = Router();

/** Mengikat proses masuk ke browser yang memulainya. */
const STATE_COOKIE = isProduction ? '__Host-hayuk_google' : 'hayuk_google';
const cookieOptions: CookieOptions = { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' };

/** Pesan untuk tiap alasan ada di halaman masuk (apps/web/src/components/google.tsx). */
type Reason = 'belum-siap' | 'batal' | 'gagal' | 'email' | 'password' | 'tutup' | 'nonaktif' | 'sering';
class GoogleError extends Error {
  constructor(public reason: Reason) {
    super(reason);
  }
}
const loginPage = (reason: Reason) => `${env.WEB_URL}/masuk?google=${reason}`;

function reasonOf(err: unknown): Reason {
  if (err instanceof GoogleError) return err.reason;
  if (err instanceof AppError && err.status === 429) return 'sering';
  log.error({ err }, 'masuk dengan Google gagal');
  return 'gagal';
}

googleRouter.get('/auth/google', async (req, res) => {
  try {
    if (!google) throw new GoogleError('belum-siap');
    await consume(limiters.loginPerIp, req.ip ?? '');
    const [state, verifier] = [newToken(), newToken()];
    res.cookie(STATE_COOKIE, `${state}.${verifier}`, { ...cookieOptions, maxAge: 10 * 60_000 });
    res.redirect(googleAuthUrl(state, verifier));
  } catch (err) {
    res.redirect(loginPage(reasonOf(err)));
  }
});

googleRouter.get('/auth/google/callback', async (req, res) => {
  res.clearCookie(STATE_COOKIE, cookieOptions);
  try {
    if (!google) throw new GoogleError('belum-siap');
    const [state = '', verifier = ''] = String(req.cookies[STATE_COOKIE] ?? '').split('.');
    const { code, error, state: returned } = req.query;
    if (!state || typeof returned !== 'string' || !timingSafeEqual(Buffer.from(hashToken(state)), Buffer.from(hashToken(returned)))) {
      throw new GoogleError('gagal');
    }
    if (error === 'access_denied') throw new GoogleError('batal');
    if (typeof code !== 'string') throw new GoogleError('gagal');
    await startSession(res, await userIdFor(await googleIdentity(code, verifier), req.ip ?? ''));
    res.redirect(`${env.WEB_URL}/dasbor`);
  } catch (err) {
    res.redirect(loginPage(reasonOf(err)));
  }
});

/** Mencari akun yang cocok, menghubungkannya, atau membuat yang baru. */
async function userIdFor(who: Awaited<ReturnType<typeof googleIdentity>>, ip: string) {
  const user = (await db.user.findUnique({ where: { googleId: who.id } })) ?? (await db.user.findUnique({ where: { email: who.email } }));
  if (user) {
    if (user.googleId !== who.id) {
      if (user.googleId || !who.ownsEmail) throw new GoogleError('password');
      if (user.emailVerifiedAt) {
        await db.user.update({ where: { id: user.id }, data: { googleId: who.id } });
      } else {
        // Bisa jadi orang lain mendaftar memakai email ini. Pemilik yang sah mengambil alih: password dan sesi lama dihapus.
        await db.$transaction([
          db.session.deleteMany({ where: { userId: user.id } }),
          db.user.update({ where: { id: user.id }, data: { googleId: who.id, passwordHash: null, emailVerifiedAt: new Date() } }),
        ]);
      }
    }
    if (user.status !== 'ACTIVE') throw new GoogleError('nonaktif');
    return user.id;
  }
  if (!who.emailVerified) throw new GoogleError('email');
  if (!signupOpen) throw new GoogleError('tutup');
  await consume(limiters.signupPerIp, ip);
  // Persetujuan ketentuan tertulis tepat di bawah tombol Google.
  const created = await db.user.create({ data: { email: who.email, name: who.name, googleId: who.id, termsAcceptedAt: new Date(), emailVerifiedAt: new Date() } });
  return created.id;
}
