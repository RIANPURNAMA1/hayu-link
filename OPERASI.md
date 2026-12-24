# Panduan operasi

Backup dan pemantauan sudah diuji di Windows (XAMPP). Jadwal otomatis di bawah ditulis untuk VPS Linux dan **belum pernah dijalankan di VPS sungguhan**; jalankan bagian "Setelah dipasang" sebelum dianggap beres.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run backup` | Membuat backup, menyalinnya ke luar server, lalu menghapus yang lama |
| `npm run backup:check` | Memulihkan backup terbaru ke database sementara, membandingkan isinya, lalu menghapus database sementara itu |
| `npm run backup:restore -- <file> <database_baru>` | Memulihkan ke database baru. Menolak database yang sudah berisi |
| `npm run monitor` | Memeriksa short link, API, dashboard, sertifikat, disk, dan umur backup |
| `npm run test:load` | Uji beban. Butuh `npm run build` dulu, sekitar 2 menit |

## Backup

- File ada di `BACKUP_DIR` (bawaan `./backup`), disimpan `BACKUP_KEEP_DAYS` hari. Tujuh file terbaru tidak pernah dihapus.
- `BACKUP_REMOTE` adalah tujuan [rclone](https://rclone.org) di luar VPS. **Tanpa ini, backup ikut hilang jika VPS rusak.** Pakai penyimpanan di penyedia lain, dan aktifkan enkripsi rclone (`crypt`): backup berisi email pelanggan dan hash password.
- Sesi masuk dan kunci sidik pengunjung sengaja tidak ikut. Setelah pemulihan semua orang perlu masuk lagi.
- File `.env` tidak ikut di-backup. Simpan salinannya di pengelola password.

## Pemantauan

Buat dua pemeriksaan di layanan seperti healthchecks.io, lalu isi alamatnya:

| Variabel | Jadwal | Batas terlambat |
|---|---|---|
| `MONITOR_PING_URL` | tiap 5 menit | 5 menit |
| `BACKUP_PING_URL` | tiap hari | 2 jam |

Layanan itu mengirim peringatan jika kabar gagal **atau berhenti datang**, jadi server yang mati total pun ketahuan. Pemantau menganggap gagal jika disk tersisa di bawah 15%, sertifikat habis kurang dari 14 hari lagi, atau backup lebih tua dari 26 jam.

## Jadwal di VPS

Contoh crontab untuk pengguna yang menjalankan Hayu (ganti foldernya; jam mengikuti zona waktu server):

```
*/5 * * * * cd /srv/hayuk && npm run --silent monitor >> monitor.log 2>&1
15 2 * * *  cd /srv/hayuk && npm run --silent backup >> backup.log 2>&1
45 2 1 * *  cd /srv/hayuk && npm run --silent backup:check >> backup.log 2>&1
```

Beri MySQL memori yang cukup, misalnya `innodb_buffer_pool_size = 512M` di VPS 2 GB. Bawaan XAMPP hanya 16 MB, dan dengan sejuta klik itu membuat database tersendat.

## Setelah dipasang

1. `npm run backup`, lalu `npm run backup:check`. File harus muncul di penyimpanan luar.
2. `npm run monitor`. Semua baris harus OK.
3. Matikan redirect sebentar, jalankan `npm run monitor`, dan pastikan peringatannya sampai ke HP atau email kamu.

## Jika server hilang

1. Pasang Hayu di server baru dengan `.env` yang tersimpan.
2. Ambil backup terbaru: `rclone copy <BACKUP_REMOTE>/<file> ./backup`
3. `npm run backup:restore -- backup/<file> hayuk_pulih`
4. Arahkan `DATABASE_URL` ke `hayuk_pulih`, lalu jalankan `npm run migrate:deploy -w @hayuk/db`.
5. Nyalakan redirect dulu supaya link hidup, baru API dan web. Arahkan DNS ke server baru.

Klik dan perubahan setelah backup terakhir tidak bisa dikembalikan, paling banyak sekitar satu hari.
