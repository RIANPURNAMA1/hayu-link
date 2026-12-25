# Memasang Hayu di VPS, dari awal

Panduan untuk VPS **Ubuntu 24.04**, minimal 2 GB RAM. Belum pernah dijalankan di VPS sungguhan.

Ganti di semua perintah:

| Contoh | Ganti dengan |
|---|---|
| `IP_VPS` | alamat IP VPS |
| `domainmu.id` | domain link pendek |
| `app.domainmu.id` | domain dashboard |
| `PASSWORD_DB` | password database buatanmu (huruf dan angka saja) |

Jalankan perintah satu baris demi satu baris. Kalau ada yang error, berhenti dulu di situ.

## Langkah 1. Siapkan bahan

- [ ] VPS Ubuntu 24.04
- [ ] Domain
- [ ] Akun SMTP untuk kirim email (host, port, user, password)
- [ ] Kunci Google Web Risk (tidak wajib, sangat disarankan)
- [ ] Email bantuan dan nama usaha

Tanpa SMTP dan email bantuan, **pendaftaran umum tetap tertutup**. Tanpa kunci Web Risk, pendaftaran tetap bisa dibuka, tetapi URL tujuan tidak diperiksa.

## Langkah 2. Arahkan domain

Di pengaturan DNS domain, buat dua A record:

| Nama | Tipe | Isi |
|---|---|---|
| `@` | A | `IP_VPS` |
| `app` | A | `IP_VPS` |

Perubahan DNS bisa butuh beberapa menit sampai beberapa jam.

## Langkah 3. Masuk ke VPS dan periksa isinya

```bash
ssh root@IP_VPS
```

Semua perintah di panduan ini dijalankan sebagai `root`. Kalau VPS ini sudah dipakai aplikasi lain, periksa dulu supaya tidak bentrok:

```bash
ss -ltnp
ls /etc/nginx/sites-enabled/
node -v; mysql --version; pm2 list
```

- Port **4100** dan **4200** tidak boleh sudah dipakai. Kalau terpakai, ganti `API_PORT` atau `REDIRECT_PORT` di `.env` dan di konfigurasi Nginx.
- Jangan ubah atau hapus konfigurasi Nginx, database, dan aplikasi PM2 milik aplikasi lain.

## Langkah 4. Pasang perangkat lunak

Pasang hanya yang belum ada:

```bash
apt update
apt install -y nginx git certbot python3-certbot-nginx rclone
```

Kalau `mysql --version` tadi gagal (belum ada MySQL atau MariaDB):

```bash
apt install -y mysql-server
```

Kalau Node.js belum ada atau di bawah versi 20.11:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
```

Mengganti versi Node.js bisa memengaruhi aplikasi lain di server ini, jadi periksa dulu sebelum menjalankannya.

Kalau PM2 belum ada:

```bash
npm install -g pm2
```

Cek firewall dengan `ufw status`. Kalau `active`, cukup jalankan `ufw allow 'Nginx Full'`. Kalau `inactive`, biarkan dulu: menyalakannya tanpa daftar port yang lengkap bisa memutus aplikasi lain.

## Langkah 5. Buat database

```bash
mysql
```

Di dalam MySQL:

```sql
CREATE DATABASE hayuk CHARACTER SET utf8mb4;
CREATE USER 'hayuk'@'localhost' IDENTIFIED BY 'PASSWORD_DB';
GRANT ALL ON `hayuk%`.* TO 'hayuk'@'localhost';
EXIT;
```

Kalau MySQL ini khusus untuk Hayu, beri memori lebih. Restart MySQL memutus sebentar semua aplikasi yang memakainya.

```bash
printf '[mysqld]\ninnodb_buffer_pool_size = 512M\n' > /etc/mysql/mysql.conf.d/zz-hayu.cnf
systemctl restart mysql
```

## Langkah 6. Ambil kode dari GitHub

Buat kunci khusus untuk repository ini, supaya kunci lain di server tidak tertimpa:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/hayu_deploy -N ""
cat ~/.ssh/hayu_deploy.pub
```

Salin satu baris yang tampil. Di GitHub buka repository `hayu-link` → **Settings → Deploy keys → Add deploy key**, tempel, dan **jangan** centang "Allow write access".

Beri tahu SSH untuk memakai kunci itu:

```bash
printf 'Host github-hayu\n  HostName github.com\n  User git\n  IdentityFile ~/.ssh/hayu_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
```

Ambil kodenya. Folder `/var/www/hayu-link` harus kosong:

```bash
mkdir -p /var/www/hayu-link
cd /var/www/hayu-link
ls -A
git clone github-hayu:RIANPURNAMA1/hayu-link.git .
```

Saat ditanya `Are you sure you want to continue connecting`, ketik `yes`. Kalau `ls -A` menampilkan file, jangan dihapus dulu; periksa isinya.

## Langkah 7. Isi pengaturan `.env`

```bash
cd /var/www/hayu-link
cp .env.example .env
chmod 600 .env
nano .env
```

Ubah baris-baris ini:

```ini
NODE_ENV=production
DATABASE_URL=mysql://hayuk:PASSWORD_DB@127.0.0.1:3306/hayuk
WEB_URL=https://app.domainmu.id
SHORT_URL=https://domainmu.id
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM="Hayu <no-reply@domainmu.id>"
WEB_RISK_API_KEY=
SUPPORT_EMAIL=
BUSINESS_NAME=
```

Isi bagian yang kosong dengan datamu. Simpan dengan `Ctrl+O`, `Enter`, lalu keluar dengan `Ctrl+X`.

`SHORT_URL` **tidak boleh diganti** setelah link pertama disebar.

## Langkah 8. Bangun aplikasi

```bash
cd /var/www/hayu-link
npm ci
npm run db:deploy
npm run build
```

## Langkah 9. Jalankan dengan PM2

```bash
nano /var/www/hayu-link/ecosystem.config.cjs
```

Isi:

```js
const app = (name, folder) => ({
  name,
  cwd: `/var/www/hayu-link/apps/${folder}`,
  script: 'dist/server.js',
  node_args: '--env-file=/var/www/hayu-link/.env',
  instances: 1,
  exec_mode: 'fork',
  kill_timeout: 10000,
});

module.exports = {
  apps: [app('hayu-api', 'api'), app('hayu-redirect', 'redirect')],
};
```

Nyalakan dan periksa:

```bash
pm2 start ecosystem.config.cjs
pm2 status
pm2 logs --lines 30 --nostream
curl http://127.0.0.1:4100/health
```

Kedua aplikasi harus `online`, dan `curl` menjawab `{"ok":true}`.

Agar menyala lagi setelah VPS restart:

```bash
pm2 startup
```

Kalau muncul satu baris perintah, salin dan jalankan. Lalu:

```bash
pm2 save
pm2 install pm2-logrotate
```

Jangan ubah `instances: 1` (pembatas percobaan login disimpan di memori) dan `kill_timeout: 10000` (waktu untuk menyimpan klik yang masih antre).

## Langkah 10. Atur Nginx

```bash
nano /etc/nginx/sites-available/hayu
```

Isi:

```nginx
server {
  listen 80;
  server_name app.domainmu.id;
  root /var/www/hayu-link/apps/web/dist;

  location /api/ {
    proxy_pass http://127.0.0.1:4100;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
  }
  location / {
    try_files $uri /index.html;
  }
}

server {
  listen 80;
  server_name domainmu.id;

  location / {
    proxy_pass http://127.0.0.1:4200;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
  }
}
```

Aktifkan:

```bash
ln -s /etc/nginx/sites-available/hayu /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

## Langkah 11. Pasang HTTPS

Lakukan setelah DNS di langkah 2 sudah mengarah ke VPS.

```bash
certbot --nginx -d app.domainmu.id -d domainmu.id
```

Ikuti pertanyaannya. Sertifikat diperpanjang otomatis.

## Langkah 12. Buat akun Super Admin

```bash
cd /var/www/hayu-link
npm run seed:superadmin -- emailmu@domain.com
```

Password acak tampil **sekali** di terminal; simpan di pengelola password. Masuk di `https://app.domainmu.id/masuk`, buka **Pengaturan**, isi rekening, dan periksa harga serta batas paket.

Mau menentukan password sendiri, atau menggantinya karena lupa (minimal 10 karakter):

```bash
read -rs SUPERADMIN_PASSWORD && export SUPERADMIN_PASSWORD
npm run seed:superadmin -- emailmu@domain.com
unset SUPERADMIN_PASSWORD
```

Setelah baris pertama, ketik password lalu tekan Enter. Ketikannya tidak tampil.

**Jangan** jalankan `npm run seed` di server.

## Langkah 13. Coba semuanya

- [ ] Buka `https://app.domainmu.id`
- [ ] Daftar akun baru, email verifikasi harus masuk
- [ ] Buat short link
- [ ] Buka link itu dari HP
- [ ] Klik tercatat di analitik
- [ ] Buat satu pesanan paket, rekening yang tampil benar

## Langkah 14. Backup dan pemantauan

1. Atur penyimpanan di luar VPS dengan `rclone config`.
2. Buat dua pemeriksaan di healthchecks.io (jadwalnya ada di [OPERASI.md](OPERASI.md)).
3. Isi `BACKUP_REMOTE`, `BACKUP_PING_URL`, dan `MONITOR_PING_URL` di `.env`.
4. Coba:

```bash
cd /var/www/hayu-link
npm run backup
npm run backup:check
npm run monitor
```

5. Pasang jadwal dengan `crontab -e`:

```
*/5 * * * * cd /var/www/hayu-link && npm run --silent monitor >> monitor.log 2>&1
15 2 * * *  cd /var/www/hayu-link && npm run --silent backup >> backup.log 2>&1
45 2 1 * *  cd /var/www/hayu-link && npm run --silent backup:check >> backup.log 2>&1
```

Simpan salinan `.env` di pengelola password. File itu tidak ikut di-backup.

## Memperbarui aplikasi

Setelah perubahan diunggah ke GitHub:

```bash
cd /var/www/hayu-link && git pull && npm ci && npm run db:deploy && npm run build && pm2 restart ecosystem.config.cjs
```

Kalau hanya `.env` yang berubah: `pm2 restart ecosystem.config.cjs`.

## Kalau bermasalah

| Gejala | Periksa |
|---|---|
| Halaman "502 Bad Gateway" | `pm2 status` lalu `pm2 logs --lines 50` |
| Aplikasi terus restart | Isi `.env`, terutama `DATABASE_URL` |
| Certbot gagal | DNS belum mengarah ke VPS, atau port 80 tertutup |
| Tidak bisa daftar | SMTP atau `SUPPORT_EMAIL` masih kosong |
| Email tidak masuk | Data SMTP, folder spam, dan `pm2 logs hayu-api` |
