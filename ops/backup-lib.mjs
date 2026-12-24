import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { mysql, query } from './lib.mjs';

export const directory = path.resolve(process.env.BACKUP_DIR || 'backup');
const PATTERN = /^hayuk-\d{8}-\d{6}\.sql\.gz$/;
/** Hanya strukturnya yang disalin. Kunci sidik pengunjung wajib terhapus tiap hari, dan sesi cukup dibuat ulang dengan masuk lagi. */
const WITHOUT_DATA = ['daily_salts', 'sessions'];

/** Nama file berurutan menurut waktu, jadi yang terakhir adalah yang terbaru. */
export async function listBackups() {
  return existsSync(directory) ? (await readdir(directory)).filter((f) => PATTERN.test(f)).sort() : [];
}

export async function createBackup(database) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const file = path.join(directory, `hayuk-${stamp}.sql.gz`);
  const temporary = `${file}.belum-selesai`;
  // single-transaction: salinan konsisten tanpa mengunci tabel, jadi link tetap bisa dibuka selama backup.
  const common = ['--single-transaction', '--quick', '--no-tablespaces', '--skip-lock-tables'];
  async function* dump() {
    for (const args of [
      [...common, ...WITHOUT_DATA.map((t) => `--ignore-table=${database}.${t}`), database],
      [...common, '--no-data', database, ...WITHOUT_DATA],
    ]) {
      const { child, done } = mysql('mysqldump', args, ['ignore', 'pipe', 'inherit']);
      yield* child.stdout;
      await done;
    }
  }
  try {
    await pipeline(dump, createGzip(), createWriteStream(temporary, { mode: 0o600 }));
    await rename(temporary, file);
  } catch (err) {
    await rm(temporary, { force: true });
    throw err;
  }
  return { file, size: (await stat(file)).size };
}

/** Hanya mengisi database baru atau kosong, jadi tidak pernah menimpa data yang ada. */
export async function restore(file, target) {
  if (!/^\w+$/.test(target)) throw new Error('Nama database hanya boleh huruf, angka, dan garis bawah.');
  const [[tables]] = await query(`SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${target}'`);
  if (tables !== '0') throw new Error(`Database ${target} sudah berisi. Pulihkan ke nama database yang baru.`);
  await query(`CREATE DATABASE IF NOT EXISTS \`${target}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const { child, done } = mysql('mysql', [target], ['pipe', 'inherit', 'inherit']);
  await Promise.all([pipeline(createReadStream(file), createGunzip(), child.stdin), done]);
}

export async function countRows(database) {
  const tables = (await query(`SELECT table_name FROM information_schema.tables WHERE table_schema = '${database}' ORDER BY table_name`)).flat();
  const rows = await query(tables.map((t) => `SELECT '${t}', COUNT(*) FROM \`${t}\``).join(' UNION ALL '), database);
  return Object.fromEntries(rows.map(([table, n]) => [table, Number(n)]));
}
