import { createHash, randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const hashPassword = (password: string) => hash(password);

let dummyHash: Promise<string> | undefined;

/** Tanpa hash (email tidak terdaftar, atau akun yang hanya memakai Google) tetap menghitung, supaya lama respons tidak membocorkan email. */
export async function verifyPassword(stored: string | null | undefined, password: string) {
  dummyHash ??= hash(newToken());
  const ok = await verify(stored ?? (await dummyHash), password);
  return stored != null && ok;
}
