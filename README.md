# Hayu Short Link

Rancangan lengkap: [ANALISA-DAN-PERANCANGAN.md](ANALISA-DAN-PERANCANGAN.md).
Status: short link, analitik, pendaftaran umum, paket berbayar lewat transfer manual, laporan, blokir link, backup, pemantauan, dan uji beban sudah ada.
Belum: pemasangan di VPS. Cara menjaganya tetap hidup ada di [OPERASI.md](OPERASI.md).

## Sebelum dijual ke umum

- [ ] Isi `BUSINESS_NAME` dan `SUPPORT_EMAIL` di `.env`, lalu rekening di halaman Pengaturan.
- [ ] Isi SMTP. Tanpa email, orang tidak bisa mendaftar.
- [ ] Isi `GA_MEASUREMENT_ID` jika memakai Google Analytics. Skripnya hanya dimuat untuk pengunjung yang mengizinkan cookie analitik.
- [ ] Isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`, lalu terbitkan aplikasi OAuth-nya di Google.
- [ ] Isi `WEB_RISK_API_KEY` (Google Web Risk, layanan berbayar dengan kuota gratis; cek harganya). Tidak wajib, tetapi tanpa kunci ini URL tujuan tidak diperiksa, sementara siapa pun bisa mendaftar.
- [ ] Pastikan harga dan batas di halaman Pengaturan, termasuk apakah harga sudah mencakup PPN.
- [ ] Minta ahli hukum memeriksa `apps/web/src/pages/legal.tsx`, kewajiban PSE dan UU PDP, serta nama merek "Hayu".
- [ ] Tentukan domain pendek, lalu isi `BACKUP_REMOTE`, `BACKUP_PING_URL`, dan `MONITOR_PING_URL` menurut [OPERASI.md](OPERASI.md).

## Menjalankan di komputer

Butuh Node.js 20.11+ dan MySQL 8 atau MariaDB 10.4+ (bawaan XAMPP cukup).

1. Nyalakan MySQL.
2. `npm install`
3. Salin `.env.example` menjadi `.env`, sesuaikan `DATABASE_URL` bila perlu.
4. `npm run dev`, lalu buka http://localhost:5180
5. Akun Super Admin pertama: `npm run admin:invite -- email@kamu.id`, lalu buka link yang muncul.

Untuk mencoba tanpa undangan, `npm run seed` membuat satu akun Super Admin dan satu akun Admin. Email dan passwordnya ada di `apps/api/src/seed.ts`. Skrip ini menolak berjalan di produksi.

Pengguna lain mendaftar sendiri lewat `/daftar` jika `SIGNUP_OPEN=true`, atau diundang dari halaman Pengguna.
Pendaftar mengisi nama, email, dan password, lalu langsung masuk. Setelah SMTP diisi, email harus diverifikasi sebelum bisa membuat link atau dijadikan admin.
Tanpa SMTP (hanya saat development), verifikasi tidak diwajibkan dan linknya muncul di log API.

## Peran

| Peran | Akses |
|---|---|
| Pengguna | Link dan analitik miliknya, paket dan tagihan |
| Admin (staf) | Mengecek pembayaran, mengurus dan mengundang pengguna biasa, laporan, blokir link |
| Super Admin (pemilik) | Semua hak admin, ditambah Pemasukan, Pengaturan (harga, batas paket, rekening), dan peran admin |

`npm run admin:invite -- email` juga menjadikan akun yang sudah ada sebagai Super Admin, misalnya kalau akses pemilik hilang.
Harga di `packages/db/src/plans.ts` hanya nilai awal; begitu disimpan dari halaman Pengaturan, nilai di database yang berlaku. Rekening tujuan transfer hanya diisi dari halaman Pengaturan oleh Super Admin.

## Masuk dengan Google

1. Buka https://console.cloud.google.com, buat proyek, lalu isi layar persetujuan OAuth (nama aplikasi, email, dan tautan ke `/privasi` serta `/ketentuan`).
2. Buat kredensial OAuth client ID jenis Web application.
3. Isi Authorized redirect URI: `http://localhost:5180/api/v1/auth/google/callback`. Untuk produksi tambahkan alamat yang sama dengan `WEB_URL` produksi (HTTPS).
4. Salin Client ID dan Client secret ke `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di `.env`, lalu jalankan ulang.
5. Selama aplikasinya berstatus Testing, hanya email yang didaftarkan sebagai test user yang bisa masuk. Terbitkan aplikasinya sebelum dibuka untuk umum.

Akun lama otomatis terhubung jika emailnya Gmail atau Google Workspace. Selain itu pengguna tetap masuk dengan password.
Pengguna yang mendaftar lewat Google bisa membuat password dari halaman Lupa password.

## Alur penjualan

1. Pelanggan memilih paket di halaman Paket dan tagihan, lalu mentransfer nominal yang memuat kode unik.
2. Pelanggan menekan "Saya sudah transfer". Semua admin menerima email.
3. Admin mencocokkan nominal dengan mutasi rekening, lalu menekan Aktifkan di halaman Pesanan.
4. Paket yang habis otomatis kembali ke Gratis. Link lama tetap bekerja.

Pesanan yang tidak dibayar dibatalkan setelah 3 hari, tetapi masih bisa diaktifkan admin jika uangnya datang terlambat.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Migrasi database, lalu menjalankan API (4100), redirect (4200), dan web (5180) |
| `npm test` | Semua tes. Memakai dan mengosongkan `hayuk_api_test` dan `hayuk_redirect_test` |
| `npm run typecheck` | Pemeriksaan tipe |
| `npm run build` | Build produksi |
| `npm run backup`, `backup:check`, `monitor`, `test:load` | Lihat [OPERASI.md](OPERASI.md) |

## Struktur

- `apps/api`: API akun, link, dan analitik (Express)
- `apps/redirect`: membuka short link dan mencatat klik. Berjalan terpisah, jadi tetap hidup saat API mati
- `apps/web`: dashboard (React)
- `packages/db`: skema, migrasi (Prisma), serta isi dan harga awal paket
- `merek`: file logo (SVG dan PNG) untuk dipakai di luar aplikasi
- `ops`: backup, pemulihan, pemantauan, dan uji beban

## Catatan

- Tanpa SMTP, link undangan disalin dari dashboard. Link reset password hanya muncul di log API saat development, jadi di produksi SMTP harus diisi.
- Pembatas percobaan login dan password link disimpan di memori. Jalankan API dan redirect masing-masing satu proses saja.
- API meringkas klik hari-hari yang sudah lewat saat menyala dan tiap jam (`apps/api/src/lib/summary.ts`), supaya analitik tetap cepat. Hari ini selalu dihitung langsung.
- `SHORT_URL` harus final sebelum link pertama disebar.
- Lokasi memakai DB-IP City Lite (CC BY 4.0) dari paket npm. Tautan ke DB-IP.com di halaman analitik wajib dipertahankan. Perbarui datanya dengan `npm update @ip-location-db/dbip-city-mmdb`.
- Nginx harus meneruskan IP pengunjung lewat `X-Forwarded-For`; tanpa itu lokasi dan pengunjung unik salah.
- Font Inter dan Inter Tight (lisensi OFL) disajikan sendiri, tanpa Google Fonts. Warna merek ada di `apps/web/tailwind.config.ts` dan `apps/redirect/src/pages.ts`.
- Skill desain `ui-ux-pro-max` ada di `.claude/skills`, sumbernya tercatat di `SUMBER.txt`.
