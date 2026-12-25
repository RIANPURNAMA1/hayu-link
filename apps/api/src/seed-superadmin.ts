// Membuat Super Admin langsung dari terminal server: npm run seed:superadmin -- nama@perusahaan.id
// Aman di produksi karena tidak ada password di kode: diambil dari SUPERADMIN_PASSWORD,
// atau dibuat acak dan ditampilkan sekali.
import { randomBytes } from 'node:crypto';
import { db } from '@hayuk/db';
import { env } from './env';
import { hashPassword } from './lib/crypto';
import { emailSchema, newPasswordSchema } from './lib/schemas';

async function main() {
  const email = emailSchema.safeParse(process.argv[2] ?? process.env.SUPERADMIN_EMAIL);
  if (!email.success) throw new Error('Cara pakai: npm run seed:superadmin -- nama@perusahaan.id');

  const given = process.env.SUPERADMIN_PASSWORD;
  if (given) {
    const check = newPasswordSchema.safeParse(given);
    if (!check.success) throw new Error(`SUPERADMIN_PASSWORD: ${check.error.issues[0]?.message}`);
  }

  const user = await db.user.findUnique({ where: { email: email.data } });
  // Password akun yang sudah ada hanya diganti kalau diminta lewat SUPERADMIN_PASSWORD.
  const password = given || (user?.passwordHash ? null : randomBytes(15).toString('base64url'));
  const data = {
    role: 'SUPER_ADMIN',
    status: 'ACTIVE',
    emailVerifiedAt: user?.emailVerifiedAt ?? new Date(),
    ...(password && { passwordHash: await hashPassword(password) }),
  } as const;

  if (user) {
    await db.user.update({ where: { id: user.id }, data });
    if (password) await db.session.deleteMany({ where: { userId: user.id } });
  } else {
    await db.user.create({ data: { ...data, email: email.data, name: 'Super Admin', termsAcceptedAt: new Date() } });
  }

  console.log(`Super Admin siap: ${email.data}`);
  if (!password) console.log('Akun sudah ada, passwordnya tidak diubah.');
  else if (given) console.log('Password: sesuai SUPERADMIN_PASSWORD.');
  else console.log(`Password: ${password}\nSimpan sekarang, tidak akan ditampilkan lagi.`);
  console.log(`Masuk di ${env.WEB_URL}/masuk`);
}

try {
  await main();
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
}
await db.$disconnect();
