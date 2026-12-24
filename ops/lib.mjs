import { spawn } from 'node:child_process';
import path from 'node:path';

const url = new URL(process.env.DATABASE_URL ?? 'mysql://kosong');
export const database = decodeURIComponent(url.pathname.slice(1));
if (!database) throw new Error('DATABASE_URL belum diisi.');

/** Menjalankan mysql atau mysqldump. Password lewat lingkungan proses, supaya tidak terbaca di daftar proses. */
export function mysql(program, args, stdio) {
  const child = spawn(
    path.join(process.env.MYSQL_BIN_DIR || '', program),
    [`--host=${url.hostname}`, `--port=${url.port || 3306}`, `--user=${decodeURIComponent(url.username)}`, '--default-character-set=utf8mb4', ...args],
    { stdio, env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) } },
  );
  const done = new Promise((resolve, reject) => {
    child.on('error', (err) => reject(new Error(`${program} tidak bisa dijalankan: ${err.message}`)));
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${program} berhenti dengan kode ${code}.`))));
  });
  // Penanganan sebenarnya ada di pemanggil; ini mencegah peringatan bila gagal sebelum sempat ditunggu.
  done.catch(() => {});
  return { child, done };
}

export async function query(sql, name = '') {
  const { child, done } = mysql('mysql', ['--batch', '--skip-column-names', ...(name ? [name] : [])], ['pipe', 'pipe', 'inherit']);
  // Lewat stdin: panjang baris perintah di Windows terbatas. Galat tulis sudah tercakup oleh kode keluar mysql.
  child.stdin.on('error', () => {}).end(sql);
  let out = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => (out += chunk));
  await done;
  return out.trim() ? out.trim().split(/\r?\n/).map((line) => line.split('\t')) : [];
}

/**
 * Memberi kabar ke layanan pemantau gaya healthchecks.io: alamat dasar berarti sehat, "/fail" berarti gagal.
 * Layanan itu juga memberi peringatan jika kabar berhenti datang, misalnya karena server mati.
 */
export async function ping(target, ok, message) {
  if (!target) return;
  try {
    const res = await fetch(ok ? target : `${target.replace(/\/$/, '')}/fail`, { method: 'POST', body: message, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`status ${res.status}`);
  } catch (err) {
    console.error(`Kabar ke layanan pemantau gagal terkirim: ${err.message}`);
  }
}
