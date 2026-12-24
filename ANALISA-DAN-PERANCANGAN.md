# Hayu Short Link: Analisa dan Perancangan Sistem

Tanggal: 24 Desember 2026 · Status: direvisi untuk penggunaan komersial

Acuan: s.id. Fokus tahap pertama: **short link** dan **analitik**. Fitur lain menyusul.

Nama domain `hayu.id` di dokumen ini hanya contoh. Ketersediaannya belum dicek.

## 1. Ringkasan keputusan

| Hal | Keputusan yang diusulkan |
|---|---|
| Lingkup tahap 1 | Buat dan kelola short link, redirect, analitik klik, login, panel admin sederhana |
| Model bisnis | Gratis dan paket berbayar, pendaftaran umum dengan verifikasi email, transfer bank yang dicek admin |
| Ditunda | QR Code, microsite, domain sendiri, API publik, payment gateway, formulir, toko, AI |
| Teknologi | TypeScript, Express, Prisma, MySQL 8, React + Vite. Sama dengan Workbase, jadi bisa memakai cara deploy yang sudah ada |
| Bentuk sistem | Dua proses terpisah: redirect dan API. Dashboard rusak atau sedang di-deploy tidak boleh mematikan link yang sudah tersebar |
| Domain | Domain pendek khusus untuk link, dashboard di subdomain `app.` |
| Privasi | Alamat IP pengunjung tidak disimpan di database |

## 2. Analisa s.id

Sumber: halaman beranda, shortener, analitik, harga, dan referensi API s.id, dibaca 24 Desember 2026. Dashboard setelah login tidak diperiksa.

### 2.1 Produk mereka

Short link, analitik, QR Code, microsite, toko produk digital, formulir, dan asisten AI. s.id menyebut 1,9 juta lebih pengguna terdaftar dan 150 juta lebih kunjungan per bulan.

### 2.2 Fitur short link

| Fitur s.id | Tahap 1 Hayu? | Catatan |
|---|---|---|
| Pendekkan URL, slug acak | Ya | Fungsi inti |
| Slug pilihan sendiri + cek ketersediaan | Ya | Fungsi inti |
| Judul link | Ya | Memudahkan pencarian |
| Ubah URL tujuan | Ya | Di s.id berbayar dan dibatasi 3 sampai 30 kali per bulan |
| Password | Ya | |
| Jadwal mulai dan berakhir | Ya | |
| Arsip dan pulihkan | Ya | |
| Buat link tanpa daftar akun | Tidak | Paling rawan dipakai untuk penipuan |
| Buat massal | Tahap 2 | Berbayar di s.id |
| Tujuan berbeda per perangkat atau negara | Tahap 3 | Berbayar di s.id |
| Pixel retargeting | Tahap 3 | Butuh persetujuan pengunjung |

### 2.3 Fitur analitik

| Data | Tahap 1 Hayu? | Catatan |
|---|---|---|
| Jumlah klik dan grafik waktu | Ya | |
| Estimasi pengunjung unik | Ya | Di s.id mulai paket Starter |
| Sumber trafik | Ya | |
| Negara | Ya | |
| Kota | Ya, berlabel "perkiraan" | Beranda s.id menjanjikan kota, tetapi halaman analitiknya hanya menyebut negara |
| Jenis perangkat, sistem operasi, browser | Ya | |
| Model HP | Tidak | Browser modern banyak yang menyembunyikan model HP |
| Ekspor CSV | Ya | Di s.id mulai paket Pro |

### 2.4 Paket s.id sebagai pembanding

| | Gratis | Starter | Pro | Bisnis | Ultimate |
|---|---|---|---|---|---|
| Harga per tahun | Rp 0 | Rp 449.999 | Rp 699.999 | Rp 1.999.999 | Rp 14.999.999 |
| Link baru per hari | 8 | 100 | 200 | 500 | 1.000 |
| Rentang tampilan analitik | 7 hari | 60 hari | 60 hari | 60 hari | 60 hari |
| Data analitik disimpan | 30 hari | 180 hari | 180 hari | 180 hari | 365 hari |

### 2.5 Paket Hayu

Usulan awal, harganya perlu dipastikan pemilik. Nilai awalnya di `packages/db/src/plans.ts`, lalu diatur Super Admin dari halaman Pengaturan.

| | Gratis | Pro | Bisnis |
|---|---|---|---|
| Harga per bulan | Rp 0 | Rp 39.000 | Rp 99.000 |
| Harga per tahun | Rp 0 | Rp 390.000 | Rp 990.000 |
| Link baru per 24 jam | 10 | 100 | 500 |
| Riwayat analitik | 30 hari | 180 hari | 13 bulan |
| Ekspor CSV | Tidak | Ya | Ya |

### 2.6 Celah yang bisa diambil

1. **Ubah tujuan link tanpa bayar.** Murah untuk kita sediakan, tetapi berbayar di s.id.
2. **Riwayat analitik lebih panjang.** Paket gratis s.id hanya menyimpan 30 hari.
3. **Domain sendiri untuk short link.** Tabel harga s.id menandai "Domain Pendek Kustom untuk Tautan" belum tersedia di semua paket, walaupun API mereka punya kolom `domain_alias`. Ini kandidat kuat tahap 3.

## 3. Pengguna dan hak akses

| Peran | Bisa melakukan |
|---|---|
| Pengunjung | Membuka short link, mengisi password link, melaporkan link berbahaya, mendaftar |
| Pengguna | Mengelola link miliknya dan melihat analitiknya |
| Admin | Mengecek transfer dan mengaktifkan paket, mengundang dan menonaktifkan pengguna biasa, melihat semua link, memblokir link, menangani laporan |
| Super Admin | Semua hak admin, ditambah harga, batas paket, rekening, pemasukan, dan peran admin |

## 4. Kebutuhan fungsional tahap 1

### 4.1 Akun
- **A1** Masuk dengan email dan password, keluar, lupa password.
- **A2** Akun dibuat lewat pendaftaran umum atau undangan admin. Pendaftar langsung mengisi nama, email, dan password lalu masuk. Email diverifikasi menyusul; sebelum itu akun belum bisa membuat link atau dijadikan admin.
- **A3** Pendaftar wajib menyetujui ketentuan layanan dan kebijakan privasi, dan waktunya dicatat.

### 4.1a Paket dan pembayaran
- **P1** Pelanggan memesan paket bulanan atau tahunan, dengan satu pesanan terbuka per akun.
- **P2** Nominal transfer memuat kode unik 1 sampai 999 supaya mudah dicocokkan.
- **P3** Admin mengaktifkan atau menolak dengan alasan. Satu pesanan hanya bisa diaktifkan sekali.
- **P4** Perpanjangan menambah sisa masa berlaku. Saat pindah paket, sisanya dikonversi menurut harga bulanan.
- **P5** Paket yang habis kembali ke Gratis, dan link yang sudah dibuat tetap bekerja.

### 4.2 Short link
- **L1** Tempel URL lalu dapat short link. Hanya menerima `http` dan `https`.
- **L2** Slug acak 6 karakter dari 31 huruf dan angka, tanpa yang mirip (`0 o 1 l i`). Tersedia sekitar 887 juta kombinasi.
- **L3** Slug pilihan sendiri: 3 sampai 50 karakter, huruf, angka, dan tanda hubung. Huruf besar dan kecil dianggap sama, supaya link di poster tidak salah ketik.
- **L4** Kata sistem dicadangkan, misalnya `app`, `api`, `admin`, `login`, `report`.
- **L5** Judul, password, waktu mulai, dan waktu berakhir bersifat opsional.
- **L6** URL tujuan bisa diubah kapan saja dan riwayat perubahannya dicatat.
- **L7** Slug tidak bisa diubah setelah dibuat, karena link yang sudah tersebar akan mati.
- **L8** Link bisa dinonaktifkan, diarsipkan, dan dipulihkan. Slug lama tidak pernah diberikan ke orang lain.
- **L9** Daftar link bisa dicari, disaring menurut status, dan diurutkan menurut tanggal atau klik.
- **L10** Tombol salin dalam satu klik.

### 4.3 Redirect
- **R1** Link aktif langsung diarahkan ke tujuan.
- **R2** Tersedia halaman untuk kondisi: tidak ditemukan, belum mulai, sudah berakhir, nonaktif, diblokir, dan minta password.
- **R3** Klik dicatat setelah pengunjung diarahkan, jadi pencatatan tidak memperlambat pengunjung.
- **R4** Klik pada link ber-password baru dihitung setelah password benar.

### 4.4 Analitik
- **N1** Ringkasan semua link: total klik, pengunjung unik, perbandingan dengan periode sebelumnya, link teratas.
- **N2** Detail per link: grafik klik, sumber, negara, kota, perangkat, sistem operasi, browser, dan jam ramai.
- **N3** Pilihan rentang: hari ini, 7, 30, 90 hari, atau tanggal bebas maksimal 90 hari.
- **N4** Bot dan pembuat pratinjau (WhatsApp, Telegram, Facebook) tidak masuk hitungan.
- **N5** Ekspor CSV sesuai rentang yang dipilih.
- **N6** Data baru tampil dalam waktu sekitar 5 detik.

### 4.5 Keamanan konten
- **S1** URL tujuan diperiksa ke layanan daftar situs berbahaya saat dibuat dan saat diubah, lalu link aktif diperiksa ulang berkala.
- **S2** Halaman publik untuk melaporkan link.
- **S3** Admin bisa memblokir link dan langsung berlaku.

## 5. Kebutuhan non-fungsional

Angka berikut adalah target awal, bukan hasil pengukuran.

| Aspek | Target |
|---|---|
| Kecepatan redirect | 95% permintaan diproses server di bawah 50 ms |
| Beban puncak | 100 redirect per detik, untuk kasus broadcast WhatsApp |
| Ketersediaan redirect | 99,9% per bulan |
| Volume awal | 1 juta klik per bulan |
| Backup | Database setiap hari, disalin ke luar VPS, dan pemulihannya diuji |
| Tampilan | Nyaman dipakai di HP, bahasa Indonesia |
| Zona waktu | Disimpan UTC, ditampilkan WIB |

## 6. Arsitektur

```
Pengunjung ── hayu.id/promo ──┐
                               ├─> Nginx (HTTPS)
Pengguna ──── app.hayu.id ────┘      │
                                      ├─ hayu.id          ─> proses REDIRECT ──┐
                                      ├─ app.hayu.id/api  ─> proses API ───────┼─> MySQL 8
                                      └─ app.hayu.id      ─> file React        │
                                                                                │
                       File GeoIP lokal (negara dan kota) <── proses REDIRECT ──┘
```

### Alur saat link diklik

1. Pengunjung membuka `hayu.id/promo`.
2. Proses redirect mencari slug di MySQL memakai indeks unik.
3. Status, jadwal, dan password diperiksa.
4. Pengunjung menerima **302** dengan `Cache-Control: no-store`.
5. Data klik masuk antrean di memori dan ditulis berkelompok ke MySQL setiap 1 detik atau setiap 100 klik.

### Alasan pilihan teknis

| Pilihan | Alasan |
|---|---|
| 302, bukan 301 | 301 bisa disimpan browser. Klik berikutnya tidak tercatat dan perubahan tujuan tidak berlaku |
| Tanpa Redis dan cache dulu | Pencarian lewat indeks unik sudah cepat, dan blokir atau perubahan tujuan langsung berlaku |
| Antrean klik di memori | Sederhana. Risikonya, sekitar 1 detik data klik bisa hilang jika proses mati mendadak. Saat restart normal antrean dihabiskan dulu |
| GeoIP dari file lokal | Tidak menunggu layanan luar dan IP pengunjung tidak dikirim ke pihak lain |

**Kapan ditingkatkan:** tambahkan Redis jika redirect melewati target 50 ms atau perlu lebih dari satu proses. Tabel ringkasan harian sudah ditambahkan karena uji beban menunjukkan kueri analitik melewati 500 ms.

## 7. Rancangan database

**users**: `id`, `email` (unik), `password_hash`, `name`, `role` (USER/ADMIN/SUPER_ADMIN), `status`, `created_at`

**plan_settings**, **payment_settings**: harga, batas, dan rekening yang diatur Super Admin. **setting_changes**: riwayat perubahannya

**sessions**: `id`, `user_id`, `token_hash`, `expires_at`

**user_tokens** (undangan, verifikasi email, dan reset password): `id`, `email`, `type`, `token_hash`, `expires_at`, `used_at`

**links**

| Kolom | Keterangan |
|---|---|
| `id` | INT UNSIGNED, kunci utama |
| `user_id` | Pemilik |
| `slug` | VARCHAR(50), unik, selalu huruf kecil |
| `target_url` | VARCHAR(2048) |
| `title` | Opsional |
| `password_hash` | Opsional |
| `starts_at`, `expires_at` | Opsional, UTC |
| `status` | ACTIVE, DISABLED, ARCHIVED, BLOCKED |
| `click_count` | Total sepanjang waktu, tetap ada setelah data rinci dihapus |
| `created_at`, `updated_at` | |

Indeks: `slug` (unik), (`user_id`, `status`, `created_at`)

**link_changes**: `id`, `link_id`, `user_id`, `old_url`, `new_url`, `created_at`

**clicks**

| Kolom | Keterangan |
|---|---|
| `id` | BIGINT, kunci utama |
| `link_id` | |
| `clicked_at` | UTC |
| `visitor_hash` | Sidik harian, lihat bagian 8 |
| `referrer_host` | Hanya nama situs, tanpa alamat lengkap |
| `utm_source` | Dari `hayu.id/promo?utm_source=ig` |
| `country`, `city` | Perkiraan |
| `device`, `os`, `browser` | |
| `is_bot` | |

Indeks: (`link_id`, `clicked_at`), (`clicked_at`)

**daily_salts**: `day` (tanggal WIB), `salt`. Kunci acak untuk `visitor_hash`, dihapus setelah lewat dua hari

**reports**: `id`, `link_id`, `reason`, `note`, `reporter_email` (opsional), `created_at`, `resolved_at`

**orders**: `id`, `user_id`, `plan`, `months`, `amount`, `unique_code`, `status`, `sender_name`, `note`, `created_at`, `paid_at`, `approved_by_id`

Tambahan kolom: `users.plan`, `users.plan_expires_at`, `users.terms_accepted_at`, `links.blocked_reason`, `links.checked_at`

**Perkiraan ukuran:** dengan asumsi 250 byte per klik termasuk indeks, 1 juta klik per bulan memakai sekitar 250 MB per bulan, atau 3,3 GB untuk 13 bulan.

**Masa simpan:** data klik rinci disimpan 13 bulan, lalu dihapus bertahap.

## 8. Aturan perhitungan analitik

Aturan ini perlu disepakati sejak awal, karena mengubahnya nanti membuat angka lama dan baru tidak bisa dibandingkan.

- **Klik**: setiap redirect yang berhasil dan bukan bot. Permintaan `HEAD` dan prefetch browser tidak dihitung.
- **Pengunjung unik**: sidik dari IP + browser + link, dibuat dengan kunci acak yang diganti setiap hari. Orang yang sama pada dua hari dihitung dua, jadi labelnya **"unik harian (estimasi)"**.
- **Batas ketelitian unik**: beberapa orang di jaringan seluler atau Wi-Fi yang sama bisa terhitung satu jika browsernya identik.
- **Sumber**: `utm_source` jika ada, lalu situs asal, lalu "Langsung / tidak diketahui". Banyak klik dari WhatsApp tidak membawa situs asal, jadi pengguna perlu diarahkan membuat link berbeda per kanal.
- **Kota**: sering meleset untuk jaringan seluler, karena yang terbaca bisa lokasi gerbang operator.

## 9. API internal

Awalan `/api/v1`. Setiap akses link memeriksa kepemilikan di server.

| Metode | Alamat | Fungsi |
|---|---|---|
| GET | `/auth/google`, `/auth/google/callback` | Masuk dan daftar dengan Google |
| POST | `/auth/login`, `/auth/logout`, `/auth/verify-email/resend`, `/auth/forgot`, `/auth/reset`, `/auth/accept-invite` | Akun |
| GET | `/me` | Profil |
| GET, POST | `/links` | Daftar, buat |
| GET | `/links/availability?slug=` | Cek slug |
| GET, PATCH | `/links/:id` | Detail, ubah (termasuk status) |
| GET | `/links/:id/stats?from=&to=` | Analitik satu link |
| GET | `/links/:id/stats.csv?from=&to=` | Ekspor |
| GET | `/stats/overview?from=&to=` | Ringkasan semua link |
| GET | `/config` | Paket, status pendaftaran, identitas usaha (publik) |
| POST | `/auth/signup`, `/auth/verify-email`, `/reports` | Daftar, lapor link (publik) |
| GET | `/billing` | Paket, pemakaian, pesanan |
| POST | `/orders`, `/orders/:id/confirm`, `/orders/:id/cancel` | Pesan paket |
| GET, POST, PATCH | `/admin/users`, `/admin/orders`, `/admin/links`, `/admin/reports` | Admin |
| GET, PUT | `/admin/settings`, `/admin/settings/plans`, `/admin/settings/bank`, `/admin/revenue` | Super Admin |

Proses redirect melayani `GET /:slug`, `POST /:slug` untuk password, dan `/report`.

## 10. Halaman

1. **Masuk**, daftar, verifikasi email, lupa password, terima undangan
2. **Dasbor**: kolom tempel URL di paling atas, ringkasan klik, link teratas
3. **Link saya**: tabel, pencarian, filter, tombol salin
4. **Buat / ubah link**: URL dan slug terlihat langsung, pengaturan lain di bagian "Lanjutan"
5. **Detail link**: analitik, pilihan rentang, ekspor CSV
6. **Admin**: pesanan, pengguna, laporan. **Super Admin**: pemasukan, pengaturan
7. **Halaman publik**: beranda singkat, status link, password, lapor link

## 11. Risiko dan penanganan

| Risiko | Penanganan |
|---|---|
| Link dipakai untuk penipuan sehingga seluruh domain diblokir browser atau WhatsApp | Verifikasi email, cek URL, halaman lapor, blokir langsung berlaku |
| Domain utama perusahaan ikut tercemar | Jangan memakai `mendunia.id` atau subdomainnya sebagai domain pendek |
| Password link ditebak berulang | Hash password, batasi percobaan per IP dan per link |
| Spam pembuatan link | Batas link per 24 jam menurut paket |
| Alamat berbahaya seperti `javascript:` atau link berputar ke domain sendiri | Ditolak saat validasi |
| Rumus berbahaya di file CSV | Isi yang diawali `=`, `+`, `-`, `@` dinetralkan |
| VPS mati, semua link mati | Pemantauan dari luar, backup harian, prosedur pemulihan tertulis |
| Kewajiban hukum | Siapkan kebijakan privasi dan ketentuan layanan. Sebelum dibuka untuk umum, cek kewajiban UU Pelindungan Data Pribadi dan pendaftaran PSE dengan pihak yang paham hukum |

Lisensi layanan pemeriksa URL perlu dicek sebelum dipakai (Google membedakan Safe Browsing untuk nonkomersial dan Web Risk untuk komersial). Database GeoIP yang dipakai adalah DB-IP City Lite, berlisensi CC BY 4.0 dan mewajibkan tautan ke DB-IP.com.

## 12. Tahapan pengerjaan

Per 24 Desember 2026, langkah 1 sampai 5 di tahap 1 selesai. Dari langkah 6, cek URL, lapor, blokir, backup, pemantauan, dan uji beban selesai di komputer pengembangan; pemasangan di VPS belum. Pendaftaran umum serta paket dengan transfer manual dimajukan karena Hayu dipakai komersial.

### Tahap 1: short link dan analitik

| Langkah | Isi | Selesai jika |
|---|---|---|
| 1. Fondasi | Struktur proyek, database, login, undangan | Pengguna undangan bisa masuk |
| 2. Short link | Buat, daftar, ubah, arsip | L1 sampai L10 berjalan dan pengguna tidak bisa membuka link milik orang lain |
| 3. Redirect | Redirect, halaman status, password, jadwal | R1 sampai R4 berjalan, API dimatikan pun link tetap bisa dibuka |
| 4. Pencatatan klik | Antrean, bot, GeoIP, perangkat | Pratinjau WhatsApp tidak menambah klik, restart normal tidak menghilangkan klik |
| 5. Dashboard analitik | Ringkasan, detail, ekspor | Angka dashboard, CSV, dan database sama |
| 6. Keamanan dan rilis | Cek URL, lapor, admin, backup, pemantauan | Uji beban 100 redirect per detik lolos dan pemulihan backup berhasil |

### Tahap 2: perluasan
QR Code (dengan penanda klik dari QR), kampanye atau tag, pembuatan massal.

### Tahap 3: monetisasi dan integrasi
Domain sendiri, API publik, payment gateway (Midtrans atau Xendit), tujuan berbeda per perangkat.

### Tahap 4: produk baru
Microsite atau bio link, formulir, toko digital, asisten AI.

## 13. Yang perlu diputuskan

| # | Pertanyaan | Usulan | Dampak jika berbeda |
|---|---|---|---|
| 1 | Dipakai internal dulu atau langsung umum? | **Diputuskan: komersial untuk umum** | Pemeriksaan hukum dan langkah 6 harus selesai sebelum dibuka |
| 2 | Domain pendek apa? | Domain baru yang pendek dan khusus | Harus final sebelum link pertama disebar, karena link lama mati jika domain lama tidak terus diperpanjang dan dilayani |
| 3 | VPS yang sudah ada atau baru? | VPS terpisah jika anggaran ada | Jika bergabung, gangguan aplikasi lain bisa ikut mematikan link |
