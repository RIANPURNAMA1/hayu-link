// Memeriksa layanan lalu memberi kabar ke MONITOR_PING_URL. Dijalankan tiap 5 menit: npm run monitor
import { stat, statfs } from 'node:fs/promises';
import path from 'node:path';
import { connect } from 'node:tls';
import { directory, listBackups } from './backup-lib.mjs';
import { ping } from './lib.mjs';

const { SHORT_URL, WEB_URL, MONITOR_PING_URL } = process.env;
const MAX_BACKUP_HOURS = 26;
const MIN_FREE_PERCENT = 15;
const MIN_CERT_DAYS = 14;

/** Lewat alamat publik, jadi DNS, Nginx, dan sertifikat ikut teruji. */
async function reachable(url) {
  const started = performance.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`menjawab status ${res.status}`);
  return `${Math.round(performance.now() - started)} ms`;
}

function certificate(address) {
  const { protocol, hostname, port } = new URL(address);
  if (protocol !== 'https:') return 'dilewati, bukan https';
  return new Promise((resolve, reject) => {
    const socket = connect({ host: hostname, port: port || 443, servername: hostname, timeout: 10_000 }, () => {
      const days = Math.floor((Date.parse(socket.getPeerCertificate().valid_to) - Date.now()) / 86_400_000);
      socket.destroy();
      if (days < MIN_CERT_DAYS) reject(new Error(`habis ${days} hari lagi`));
      else resolve(`berlaku ${days} hari lagi`);
    });
    socket.on('error', reject);
    socket.on('timeout', () => socket.destroy(new Error('tidak menjawab')));
  });
}

async function diskSpace() {
  const { bavail, blocks } = await statfs('.');
  const free = Math.round((bavail / blocks) * 100);
  if (free < MIN_FREE_PERCENT) throw new Error(`sisa ${free}%`);
  return `sisa ${free}%`;
}

async function backupAge() {
  const latest = (await listBackups()).at(-1);
  if (!latest) throw new Error('belum ada');
  const hours = Math.round((Date.now() - (await stat(path.join(directory, latest))).mtimeMs) / 3600_000);
  if (hours > MAX_BACKUP_HOURS) throw new Error(`terakhir ${hours} jam lalu`);
  return `terakhir ${hours} jam lalu`;
}

const checks = {
  'Short link': () => reachable(`${SHORT_URL}/health`),
  API: () => reachable(`${WEB_URL}/api/v1/health`),
  Dashboard: () => reachable(WEB_URL),
  'Sertifikat short link': () => certificate(SHORT_URL),
  'Sertifikat dashboard': () => certificate(WEB_URL),
  Disk: diskSpace,
  Backup: backupAge,
};

const results = await Promise.all(
  Object.entries(checks).map(async ([name, check]) => {
    try {
      return { ok: true, line: `OK     ${name}: ${await check()}` };
    } catch (err) {
      return { ok: false, line: `GAGAL  ${name}: ${err.cause?.code ?? err.message}` };
    }
  }),
);
const ok = results.every((r) => r.ok);
const report = results.map((r) => r.line).join('\n');
console.log(report);
await ping(MONITOR_PING_URL, ok, report);
if (!ok) process.exitCode = 1;
