// Uji pemulihan : npm run backup:check
// Pemulihan asli: npm run backup:restore -- <file> <nama_database_baru>
import path from 'node:path';
import { countRows, directory, listBackups, restore } from './backup-lib.mjs';
import { database, query } from './lib.mjs';

const [mode, fileArg, target] = process.argv.slice(2);
try {
  if (mode === 'check') {
    const latest = (await listBackups()).at(-1);
    if (!latest) throw new Error(`Belum ada backup di ${directory}.`);
    const temporary = `${database}_cek_backup`;
    // Aman dihapus: nama ini hanya dibuat dan dipakai oleh pemeriksaan ini.
    await query(`DROP DATABASE IF EXISTS \`${temporary}\``);
    try {
      await restore(path.join(directory, latest), temporary);
      const [live, copy] = [await countRows(database), await countRows(temporary)];
      const missing = Object.keys(live).filter((t) => !(t in copy));
      console.log(`Isi ${latest} setelah dipulihkan:`);
      console.table(Object.fromEntries(Object.keys(live).map((t) => [t, { sekarang: live[t], backup: copy[t] ?? 'TIDAK ADA' }])));
      if (missing.length) throw new Error(`Tabel ini tidak ada di backup: ${missing.join(', ')}.`);
      const empty = ['users', 'links', '_prisma_migrations'].filter((t) => live[t] && !copy[t]);
      if (empty.length) throw new Error(`Tabel ini kosong di backup: ${empty.join(', ')}.`);
      console.log('Backup bisa dipulihkan. Selisih kecil wajar karena data terus bertambah; sessions dan daily_salts sengaja kosong.');
    } finally {
      await query(`DROP DATABASE IF EXISTS \`${temporary}\``);
    }
  } else if (mode === 'restore' && fileArg && target) {
    await restore(path.resolve(fileArg), target);
    console.table(await countRows(target));
    console.log(`Selesai. Arahkan DATABASE_URL ke "${target}", lalu jalankan ulang API dan redirect.`);
  } else {
    throw new Error('Cara pakai: npm run backup:restore -- <file> <nama_database_baru>');
  }
} catch (err) {
  console.error(`GAGAL: ${err.message}`);
  process.exitCode = 1;
}
