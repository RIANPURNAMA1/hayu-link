import { z } from 'zod';

export const emailSchema = z
  .string({ error: 'Email wajib diisi.' })
  .trim()
  .toLowerCase()
  .max(191, 'Email terlalu panjang.')
  .email('Format email tidak valid.');

export const newPasswordSchema = z
  .string({ error: 'Password wajib diisi.' })
  .min(10, 'Password minimal 10 karakter.')
  .max(200, 'Password maksimal 200 karakter.');

export const idSchema = z.coerce.number().int().positive().max(4294967295);
export const tokenSchema = z.string({ error: 'Token wajib diisi.' }).min(1).max(200);
export const roleSchema = z.enum(['USER', 'ADMIN', 'SUPER_ADMIN']);
