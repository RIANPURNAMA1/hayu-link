// Memberi akses Super Admin dari terminal server: npm run admin:invite -- nama@perusahaan.id
import { db } from '@hayuk/db';
import { emailSchema } from './lib/schemas';
import { issueToken } from './lib/tokens';

const parsed = emailSchema.safeParse(process.argv[2]);
if (!parsed.success) {
  console.error('Cara pakai: npm run admin:invite -- nama@perusahaan.id');
  process.exitCode = 1;
} else if (await db.user.findUnique({ where: { email: parsed.data } })) {
  await db.user.update({ where: { email: parsed.data }, data: { role: 'SUPER_ADMIN' } });
  console.log(`Akun ${parsed.data} sudah ada dan sekarang menjadi Super Admin.`);
} else {
  const { url } = await issueToken('INVITE', parsed.data, 'SUPER_ADMIN');
  console.log(`Buka link ini untuk membuat akun Super Admin (berlaku 7 hari):\n${url}`);
}
await db.$disconnect();
