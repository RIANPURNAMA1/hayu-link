import { db, type Prisma, type Role, type TokenType } from '@hayuk/db';
import { env } from '../env';
import { hashToken, newToken } from './crypto';
import { AppError } from './errors';

const HOUR = 3600_000;
const LIFETIME: Record<TokenType, number> = { INVITE: 7 * 24 * HOUR, VERIFY_EMAIL: 24 * HOUR, RESET_PASSWORD: HOUR };
const PATH: Record<TokenType, string> = { INVITE: '/undangan', VERIFY_EMAIL: '/verifikasi-email', RESET_PASSWORD: '/reset-password' };

/** Membuat token baru dan membatalkan token sejenis yang belum dipakai untuk email yang sama. */
export async function issueToken(type: TokenType, email: string, role: Role = 'USER') {
  const token = newToken();
  const [, row] = await db.$transaction([
    db.userToken.deleteMany({ where: { email, type, usedAt: null } }),
    db.userToken.create({
      data: { email, type, role, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LIFETIME[type]) },
    }),
  ]);
  // Token ditaruh setelah '#' supaya tidak ikut terkirim ke log server atau header Referer.
  return { row, url: `${env.WEB_URL}${PATH[type]}#${token}` };
}

const invalid = () =>
  new AppError(410, 'TOKEN_INVALID', 'Link ini sudah tidak berlaku. Minta link yang baru.');

export async function findToken(types: TokenType[], token: string) {
  const row = await db.userToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || !types.includes(row.type) || row.usedAt || row.expiresAt <= new Date()) throw invalid();
  return row;
}

/** Menandai token terpakai secara atomik, sehingga dua permintaan bersamaan tidak bisa sama-sama lolos. */
export async function useToken(tx: Prisma.TransactionClient, id: number) {
  const now = new Date();
  const { count } = await tx.userToken.updateMany({
    where: { id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (count !== 1) throw invalid();
}
