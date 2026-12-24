import { db } from '@hayuk/db';
import { createRedirectApp } from './app';
import { env } from './env';
import { loadGeo } from './geo';
import { log } from './log';
import { ClickRecorder } from './recorder';

await loadGeo();
const recorder = new ClickRecorder();
const server = createRedirectApp(recorder).listen(env.REDIRECT_PORT, '127.0.0.1', (err?: Error) => {
  if (err) throw err;
  log.info(`Redirect berjalan di http://127.0.0.1:${env.REDIRECT_PORT}`);
});

async function finish() {
  const lost = await recorder.close();
  if (lost) log.error(`${lost} klik tidak sempat tertulis`);
  await db.$disconnect();
  process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void finish());
    server.closeIdleConnections();
    // Koneksi yang menggantung tidak boleh menahan penulisan klik.
    setTimeout(() => server.closeAllConnections(), 3000).unref();
  });
}
