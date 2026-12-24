// Membuat backup, menyalinnya ke luar server, dan menghapus yang lama. Pemakaian: npm run backup
import { spawn } from 'node:child_process';
import { rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { createBackup, directory, listBackups } from './backup-lib.mjs';
import { database, ping } from './lib.mjs';

const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS || 30);
/** Tetap disimpan walau sudah lama, untuk berjaga-jaga jika backup sempat berhenti. */
const KEEP_MIN = 7;

function rclone(...args) {
  return new Promise((resolve, reject) => {
    spawn('rclone', args, { stdio: 'inherit' })
      .on('error', (err) => reject(new Error(`rclone tidak bisa dijalankan: ${err.message}`)))
      .on('close', (code) => (code === 0 ? resolve() : reject(new Error(`rclone berhenti dengan kode ${code}.`))));
  });
}

try {
  if (!(KEEP_DAYS >= 1)) throw new Error('BACKUP_KEEP_DAYS harus angka 1 atau lebih.');
  const { file, size } = await createBackup(database);
  const remote = process.env.BACKUP_REMOTE;
  if (remote) await rclone('copy', file, remote);

  // Penghapusan dilakukan terakhir, jadi backup lama aman jika langkah di atas gagal.
  const limit = Date.now() - KEEP_DAYS * 24 * 3600_000;
  for (const name of (await listBackups()).slice(0, -KEEP_MIN)) {
    const old = path.join(directory, name);
    if ((await stat(old)).mtimeMs < limit) await rm(old);
  }
  if (remote) await rclone('delete', remote, '--min-age', `${KEEP_DAYS}d`, '--include', 'hayuk-*.sql.gz');

  const message = `Backup selesai: ${path.basename(file)}, ${(size / 1024 / 1024).toFixed(2)} MB${remote ? ', tersalin ke luar server' : ''}.`;
  console.log(message);
  if (!remote) console.warn('BACKUP_REMOTE kosong: backup hanya ada di komputer ini dan ikut hilang jika disknya rusak.');
  await ping(process.env.BACKUP_PING_URL, true, message);
} catch (err) {
  console.error(`Backup GAGAL: ${err.message}`);
  await ping(process.env.BACKUP_PING_URL, false, err.message);
  process.exitCode = 1;
}
