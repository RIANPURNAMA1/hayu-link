// Uji beban pada server database dan proses sementara; MySQL yang sedang dipakai tidak disentuh. Pemakaian: npm run test:load
// Mengukur target rancangan: 100 redirect per detik, 95% di bawah 50 ms, tanpa klik hilang.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { Agent, get } from 'node:http';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { startTemporaryDatabase } from './temporary-db.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const NAME = 'hayuk_uji_beban';
const [REDIRECT_PORT, API_PORT, DB_PORT] = [4291, 4191, 3391];
const LINKS = 1000;
const TARGET_P95 = 50;
/** Link 1 sampai 100 milik pengguna ramai (sekitar 100 ribu klik sebulan), sisanya milik pengguna sangat ramai. */
const BUSY_LINKS = 100;
const TARGET_STATS = 500;
const TARGET_STATS_EXTREME = 2500;
const AGENT = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

// Diisi setelah server sementara menyala, karena lib.mjs membaca DATABASE_URL saat dimuat.
let database;
let query;

const children = [];
function start(app) {
  const file = `${root}/apps/${app}/dist/server.js`;
  if (!existsSync(file)) throw new Error('Jalankan "npm run build" dulu.');
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    WEB_URL: 'http://localhost:5180',
    SHORT_URL: `http://localhost:${REDIRECT_PORT}`,
    REDIRECT_PORT: String(REDIRECT_PORT),
    API_PORT: String(API_PORT),
    // Jangan sampai uji ini mengirim email atau memanggil layanan berbayar.
    SMTP_HOST: '',
    WEB_RISK_API_KEY: '',
  };
  const child = spawn(process.execPath, [file], { cwd: `${root}/apps/${app}`, env, stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(child);
  // Galat dari server ikut ditampilkan (tingkat 50 ke atas), supaya kegagalan bisa ditelusuri.
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (/"level":[56]0/.test(line)) console.error(`[${app}] ${line.slice(0, 1500)}`);
  });
}
async function ready(url) {
  for (let i = 0; i < 100; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return;
    await sleep(100);
  }
  throw new Error(`${url} tidak menyala. Pastikan port itu tidak dipakai.`);
}

async function seed(tokens) {
  await new Promise((resolve, reject) =>
    spawn('npx prisma migrate deploy', { cwd: `${root}/packages/db`, shell: true, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' } })
      .on('error', reject)
      .on('close', (code) => (code ? reject(new Error('Migrasi gagal.')) : resolve())),
  );
  const sessions = tokens.map((token, i) => `(${i + 1}, '${createHash('sha256').update(token).digest('hex')}', NOW() + INTERVAL 2 DAY)`);
  const links = Array.from({ length: LINKS }, (_, i) => `(${i + 1}, ${i < BUSY_LINKS ? 1 : 2}, 'uji-${i + 1}', 'https://tujuan.example/', NOW())`);
  const clicks = Array.from({ length: LINKS }, (_, i) => `(${i + 1}, UTC_TIMESTAMP() - INTERVAL ${i * 7} MINUTE, MD5(${i}), 'mobile', 'Android', 'Chrome', 'ID', 'Jakarta', 0)`);
  const columns = 'link_id, clicked_at, visitor_hash, device, os, browser, country, city, is_bot';
  await query(
    [
      // Hanya mempercepat pengisian; dikembalikan ke setelan aman sebelum pengukuran.
      'SET GLOBAL innodb_flush_log_at_trx_commit = 0',
      `INSERT INTO users (id, email, password_hash, name, role) VALUES (1, 'uji1@example.com', '-', 'Uji', 'ADMIN'), (2, 'uji2@example.com', '-', 'Uji', 'ADMIN')`,
      `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ${sessions}`,
      `INSERT INTO links (id, user_id, slug, target_url, updated_at) VALUES ${links}`,
      `INSERT INTO clicks (${columns}) VALUES ${clicks}`,
      // Digandakan 10 kali menjadi sekitar 1 juta klik, tersebar dalam 30 hari terakhir.
      ...Array.from({ length: 10 }, () => `INSERT INTO clicks (${columns}) SELECT link_id, UTC_TIMESTAMP() - INTERVAL FLOOR(RAND() * 2592000) SECOND, MD5(RAND()), device, os, browser, country, city, 0 FROM clicks`),
      'SET GLOBAL innodb_flush_log_at_trx_commit = 1',
    ].join(';'),
    NAME,
  );
}

const agent = new Agent({ keepAlive: true });
const open = (slug) =>
  new Promise((resolve) => {
    const started = performance.now();
    get({ host: '127.0.0.1', port: REDIRECT_PORT, path: `/${slug}`, agent, headers: { 'user-agent': AGENT }, timeout: 10_000 }, (res) => {
      res.resume().on('end', () => resolve({ ok: res.statusCode === 302, ms: performance.now() - started }));
    })
      .on('timeout', function () {
        this.destroy(new Error('lambat'));
      })
      .on('error', () => resolve({ ok: false, ms: performance.now() - started }));
  });

/** Permintaan dikirim menurut jadwal, tidak menunggu yang sebelumnya selesai, seperti pengunjung sungguhan. */
async function load(rate, seconds) {
  const started = performance.now();
  const pending = [];
  for (let i = 0; i < rate * seconds; i++) {
    const wait = started + (i * 1000) / rate - performance.now();
    if (wait > 1) await sleep(wait);
    // 80% ke satu link, meniru satu broadcast WhatsApp.
    pending.push(open(`uji-${Math.random() < 0.8 ? 1 : 1 + Math.floor(Math.random() * LINKS)}`));
  }
  const results = await Promise.all(pending);
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const at = (p) => Math.round(times[Math.ceil(times.length * p) - 1] * 10) / 10;
  return { rate, total: results.length, failed: results.filter((r) => !r.ok).length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
}

const problems = [];
try {
  console.log('Menyiapkan 1.000 link dan sekitar 1 juta klik…');
  database = await startTemporaryDatabase(DB_PORT);
  process.env.DATABASE_URL = `${database.url}${NAME}`;
  ({ query } = await import('./lib.mjs'));
  const tokens = [1, 2].map(() => randomBytes(32).toString('base64url'));
  await seed(tokens);
  const total = async () => Number((await query('SELECT COUNT(*) FROM clicks', NAME))[0][0]);
  const before = await total();
  start('redirect');
  start('api');
  await Promise.all([ready(`http://127.0.0.1:${REDIRECT_PORT}/health`), ready(`http://127.0.0.1:${API_PORT}/health`)]);
  await load(20, 2);

  const runs = [await load(100, 12), await load(300, 6)];
  console.log(`\nRedirect, dengan ${before.toLocaleString('id-ID')} klik di database:`);
  console.table(Object.fromEntries(runs.map((r) => [`${r.rate} per detik`, { permintaan: r.total, gagal: r.failed, 'p50 ms': r.p50, 'p95 ms': r.p95, 'p99 ms': r.p99, 'terlama ms': r.max }])));
  if (runs[0].p95 >= TARGET_P95) problems.push(`95% redirect butuh ${runs[0].p95} ms, targetnya di bawah ${TARGET_P95} ms.`);
  if (runs.some((r) => r.failed)) problems.push('Ada permintaan yang gagal.');

  const expected = before + 40 + runs.reduce((n, r) => n + r.total - r.failed, 0);
  let recorded = 0;
  for (let i = 0; i < 20 && recorded < expected; i++) {
    await sleep(500);
    recorded = await total();
  }
  console.log(`Klik tercatat: ${recorded - before} dari ${expected - before}.`);
  if (recorded !== expected) problems.push('Jumlah klik tercatat tidak sama dengan redirect yang berhasil.');

  // API meringkas hari-hari yang sudah lewat saat menyala; pengukuran menunggu itu selesai.
  const summarizing = performance.now();
  const yesterday = `DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL 7 HOUR - INTERVAL 1 DAY, '%Y-%m-%d')`;
  while (!(await query(`SELECT 1 FROM summarized_days WHERE day = ${yesterday}`, NAME)).length) {
    if (performance.now() - summarizing > 180_000) throw new Error('Peringkasan klik tidak selesai dalam 3 menit.');
    await sleep(500);
  }
  console.log(`Peringkasan 30 hari selesai ${Math.round((performance.now() - summarizing) / 1000)} detik setelah uji redirect.`);
  const stats = {};
  for (const [label, path, token, limit] of [
    ['Satu link', 'links/1/stats', tokens[0], TARGET_STATS],
    ['Semua link, 100 ribu klik sebulan', 'stats/overview', tokens[0], TARGET_STATS],
    ['Semua link, 900 ribu klik sebulan', 'stats/overview', tokens[1], TARGET_STATS_EXTREME],
  ]) {
    const times = [];
    for (let i = 0; i < 3; i++) {
      const started = performance.now();
      const res = await fetch(`http://127.0.0.1:${API_PORT}/api/v1/${path}`, { headers: { cookie: `__Host-hayuk_session=${token}` } });
      await res.arrayBuffer();
      if (!res.ok) throw new Error(`Analitik menjawab status ${res.status}.`);
      times.push(performance.now() - started);
    }
    stats[label] = { 'tengah ms': Math.round(times.sort((a, b) => a - b)[1]), 'batas ms': limit };
    if (times[1] >= limit) problems.push(`Analitik "${label}" butuh ${Math.round(times[1])} ms, batasnya ${limit} ms.`);
  }
  console.table(stats);
} catch (err) {
  problems.push(err.message);
} finally {
  agent.destroy();
  await Promise.all(children.map((c) => c.exitCode ?? new Promise((resolve) => (c.once('close', resolve), c.kill()))));
  await database?.stop();
}
console.log(problems.length ? `\nBELUM MEMENUHI TARGET:\n- ${problems.join('\n- ')}` : '\nSemua target terpenuhi.');
if (problems.length) process.exitCode = 1;
