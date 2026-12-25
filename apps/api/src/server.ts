import { db, wibDay } from '@hayuk/db';
import { createApp } from './app';
import { env, signupBlockers, signupOpen } from './env';
import { log } from './lib/log';
import { summarizeClicks } from './lib/summary';
import { recheckLinks } from './lib/url-check';
import { ORDER_LIFETIME } from './modules/billing';

const server = createApp().listen(env.API_PORT, '127.0.0.1', (err?: Error) => {
  if (err) throw err;
  if (env.SIGNUP_OPEN && signupBlockers.length) log.warn(`Pendaftaran umum tetap ditutup. Belum diisi: ${signupBlockers.join(', ')}`);
  if (signupOpen && !env.WEB_RISK_API_KEY) log.warn('Pendaftaran terbuka tanpa WEB_RISK_API_KEY: URL tujuan tidak diperiksa. Pantau halaman moderasi.');
  log.info(`API berjalan di http://127.0.0.1:${env.API_PORT}`);
});

async function cleanUp() {
  const expired = { expiresAt: { lt: new Date() } };
  await db.session.deleteMany({ where: expired });
  await db.userToken.deleteMany({ where: expired });
  await db.order.updateMany({ where: { status: 'PENDING', createdAt: { lt: new Date(Date.now() - ORDER_LIFETIME) } }, data: { status: 'CANCELED' } });
  // Kunci sidik pengunjung hanya dibutuhkan hari itu; kemarin disisakan untuk antrean yang tertunda.
  await db.dailySalt.deleteMany({ where: { day: { lt: wibDay(new Date(Date.now() - 24 * 3600_000)) } } });

  // Klik rinci disimpan 13 bulan. Dihapus sedikit demi sedikit supaya tabel tidak terkunci lama.
  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 13);
  while ((await db.$executeRaw`DELETE FROM clicks WHERE clicked_at < ${cutoff} LIMIT 5000`) === 5000);
  await db.clickSummary.deleteMany({ where: { day: { lt: wibDay(cutoff) } } });
}
async function runCleanUp() {
  await summarizeClicks().catch((err) => log.error({ err }, 'gagal meringkas klik'));
  await cleanUp().catch((err) => log.error({ err }, 'gagal membersihkan data lama'));
  await recheckLinks().catch((err) => log.error({ err }, 'gagal memeriksa ulang link'));
}
void runCleanUp();
setInterval(runCleanUp, 3600_000).unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void db.$disconnect().then(() => process.exit(0)));
    server.closeIdleConnections();
  });
}
