// Akun contoh untuk mencoba di komputer sendiri: npm run seed
// Passwordnya tertulis di sini, jadi skrip ini menolak berjalan di produksi dan tidak ikut dibundel.
import { db } from '@hayuk/db';
import { env, isProduction } from './env';
import { hashPassword } from './lib/crypto';

const ACCOUNTS = [
  { email: 'superadmin@hayuk.test', password: 'superadmin-lokal', name: 'Super Admin', role: 'SUPER_ADMIN' },
  { email: 'admin@hayuk.test', password: 'admin-lokal-saja', name: 'Admin', role: 'ADMIN' },
] as const;

const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
const isLocal = (url: string) => LOCAL.includes(new URL(url).hostname);

if (isProduction || !isLocal(env.WEB_URL) || !isLocal(env.DATABASE_URL)) {
  console.error('Seed hanya untuk komputer sendiri: NODE_ENV bukan production, WEB_URL dan DATABASE_URL harus localhost.');
  process.exitCode = 1;
} else {
  for (const { email, password, name, role } of ACCOUNTS) {
    // Dijalankan ulang berarti password dan perannya dikembalikan seperti di atas.
    const data = { name, role, passwordHash: await hashPassword(password), status: 'ACTIVE', emailVerifiedAt: new Date(), termsAcceptedAt: new Date() } as const;
    await db.user.upsert({ where: { email }, create: { email, ...data }, update: data });
    console.log(`${name}: ${email}`);
  }
  console.log(`\nPasswordnya ada di apps/api/src/seed.ts. Masuk di ${env.WEB_URL}/masuk`);
}
await db.$disconnect();
