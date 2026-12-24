import { Check } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { PublicPage } from '../components/public';
import { useConfig } from '../lib/config';
import { openCookieSettings } from '../lib/consent';
import { useHashScroll } from '../lib/hash';

// Draf awal yang ditulis mengikuti cara kerja sistem. Wajib diperiksa ahli hukum sebelum layanan dijual,
// dan diperbarui setiap kali data yang dikumpulkan atau cara pembayaran berubah.
const UPDATED = '24 Desember 2026';

const idOf = (heading: string) => heading.toLowerCase().replaceAll(' ', '-');

/** Bagian yang sedang dibaca. Di dasar halaman beberapa bagian terlihat sekaligus, jadi yang terakhir diklik didahulukan. */
function useReading(ids: string[]) {
  const [current, setCurrent] = useState(ids[0]);
  useEffect(() => {
    function update() {
      const passed = ids.filter((id) => document.getElementById(id)!.getBoundingClientRect().top <= 130);
      const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const clicked = location.hash.slice(1);
      setCurrent(atEnd ? (ids.includes(clicked) ? clicked : ids.at(-1)) : (passed.at(-1) ?? ids[0]));
    }
    update();
    addEventListener('scroll', update, { passive: true });
    return () => removeEventListener('scroll', update);
  }, [ids.join()]);
  return current;
}

function Contents({ headings }: { headings: string[] }) {
  const current = useReading(headings.map(idOf));
  return (
    <nav aria-label="Daftar isi" className="hidden self-start rounded-card bg-white/70 p-3 text-sm lg:sticky lg:top-24 lg:block">
      <ol>
        {headings.map((heading) => {
          const id = idOf(heading);
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={current === id ? 'true' : undefined}
                className={`flex min-h-10 items-center rounded-md px-3 py-2 leading-snug transition-colors ${current === id ? 'bg-ink font-medium text-white' : 'text-ink-soft hover:bg-white hover:text-ink'}`}
              >
                {heading}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const DOCUMENTS = [
  ['/ketentuan', 'Ketentuan'],
  ['/privasi', 'Privasi'],
] as const;

/** `brief`: isi terpenting dalam beberapa kalimat. Harus selalu sama artinya dengan bagian lengkapnya. */
function Document({ title, brief, sections }: { title: string; brief: string[]; sections: [heading: string, body: ReactNode][] }) {
  useHashScroll();
  return (
    <PublicPage
      title={title}
      top={
        <nav aria-label="Dokumen" className="bar-dark on-dark mt-8 flex w-fit p-1.5 text-sm max-sm:ml-2">
          {DOCUMENTS.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `flex h-11 items-center rounded-full px-5 ${isActive ? 'btn-light font-medium' : 'text-white/80 hover:text-white'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      }
      aside={<Contents headings={sections.map(([heading]) => heading)} />}
    >
      <p className="text-sm text-ink-soft">Terakhir diperbarui {UPDATED}</p>
      <section aria-labelledby="singkatnya" className="relative mt-5 overflow-clip rounded-card bg-brand-light p-5 sm:p-7">
        <div aria-hidden className="dots absolute inset-y-0 right-0 w-1/2" />
        <h2 id="singkatnya" className="relative text-2xl font-medium">
          Singkatnya
        </h2>
        <ul className="relative mt-4 space-y-3">
          {brief.map((point) => (
            <li key={point} className="flex gap-3">
              <Check size={20} aria-hidden className="mt-0.5 shrink-0 text-brand-dark" />
              {point}
            </li>
          ))}
        </ul>
      </section>
      <div className="mt-4 divide-y divide-slate-200">
        {sections.map(([heading, body]) => (
          <section key={heading} id={idOf(heading)} className="scroll-mt-20 py-8 last:pb-0">
            <h2 className="text-2xl font-medium sm:text-[28px]">{heading}</h2>
            <div className="mt-3 max-w-[62ch] space-y-3 leading-relaxed text-ink-soft [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_li]:marker:text-brand [&_ul]:space-y-2">{body}</div>
          </section>
        ))}
      </div>
    </PublicPage>
  );
}

function Contact() {
  const email = useConfig().data?.supportEmail;
  if (!email) return <>Hubungi kami lewat admin yang memberimu akses.</>;
  return (
    <>
      Hubungi kami di{' '}
      <a href={`mailto:${email}`} className="text-brand-dark underline">
        {email}
      </a>
      .
    </>
  );
}

export function TermsPage() {
  const name = useConfig().data?.businessName ?? 'Hayu';
  return (
    <Document
      title="Ketentuan layanan"
      brief={['Link yang sudah dibuat tetap bekerja setelah paket habis.', 'Paket dibayar di muka, tanpa tagihan otomatis.', 'Link untuk penipuan, virus, spam, atau hal yang melanggar hukum bisa kami blokir.']}
      sections={[
        ['Tentang layanan', <p>Hayu adalah layanan pemendek link dan analitik klik yang dikelola {name}. Dengan membuat akun, kamu menyetujui ketentuan ini.</p>],
        ['Akunmu', <p>Pakai email yang aktif dan jaga kerahasiaan password. Kamu bertanggung jawab atas semua link yang dibuat dari akunmu.</p>],
        [
          'Yang tidak boleh',
          <>
            <p>Link tidak boleh dipakai untuk:</p>
            <ul>
              <li>penipuan, pencurian data, atau menyamar sebagai pihak lain;</li>
              <li>menyebarkan virus atau aplikasi berbahaya;</li>
              <li>spam;</li>
              <li>konten yang melanggar hukum di Indonesia, termasuk perjudian dan eksploitasi anak.</li>
            </ul>
            <p>Kami bisa memblokir link atau menonaktifkan akun yang melanggar, termasuk secara otomatis jika URL tujuannya tercatat berbahaya.</p>
          </>,
        ],
        [
          'Paket dan pembayaran',
          <ul>
            <li>Batas tiap paket tercantum di halaman harga.</li>
            <li>Paket berbayar dibayar di muka lewat transfer bank dan aktif setelah pembayaran kami cocokkan.</li>
            <li>Tidak ada penagihan otomatis. Setelah masa berlaku habis, akun kembali ke paket Gratis.</li>
            <li>Link yang sudah dibuat tetap bekerja setelah paket habis.</li>
            <li>Untuk pertanyaan soal pembayaran atau pengembalian dana, hubungi kami.</li>
          </ul>,
        ],
        ['Ketersediaan', <p>Kami berusaha menjaga layanan tetap berjalan, tetapi tidak menjamin bebas gangguan. Angka pengunjung unik dan lokasi adalah perkiraan.</p>],
        ['Perubahan', <p>Ketentuan ini bisa berubah. Tanggal pembaruan terakhir selalu ada di bagian atas halaman ini.</p>],
        ['Kontak', <p><Contact /></p>],
      ]}
    />
  );
}

export function PrivacyPage() {
  const name = useConfig().data?.businessName ?? 'Hayu';
  return (
    <Document
      title="Kebijakan privasi"
      brief={['Kami tidak menjual data dan tidak memakai cookie iklan.', 'Alamat IP pengunjung link tidak disimpan di database analitik.', 'Kamu bisa meminta salinan, perbaikan, atau penghapusan datamu.']}
      sections={[
        ['Siapa yang mengelola datamu', <p>Data di layanan Hayu dikelola {name}.</p>],
        [
          'Data pemilik akun',
          <ul>
            <li>Nama, email, dan password dalam bentuk acak satu arah.</li>
            <li>Jika kamu masuk dengan Google: nama, email, dan ID akun Google. Kami tidak menerima password Google-mu.</li>
            <li>Link yang kamu buat beserta riwayat perubahannya.</li>
            <li>Pesanan paket, nominal, dan nama pengirim transfer.</li>
          </ul>,
        ],
        [
          'Data orang yang membuka link',
          <>
            <p>Saat link dibuka, kami mencatat waktu, situs asal, perkiraan negara dan kota, jenis perangkat, sistem operasi, dan browser.</p>
            <p>Alamat IP dipakai sesaat untuk memperkirakan lokasi dan menghitung pengunjung unik, tetapi tidak disimpan di database analitik. Sidik pengunjung dibuat dengan kunci yang berganti setiap hari, lalu kuncinya dihapus.</p>
            <p>Pemilik link hanya melihat data ini tanpa identitas pengunjung.</p>
          </>,
        ],
        ['Berapa lama disimpan', <p>Data klik rinci disimpan 13 bulan, lalu dihapus. Data akun dan link disimpan selama akunmu ada. Salinan cadangan disimpan paling lama sekitar 30 hari sejak dibuat.</p>],
        [
          'Pihak lain',
          <p>URL tujuan link bisa kami kirim ke Google Web Risk untuk diperiksa keamanannya. Email dikirim lewat penyedia layanan email. Jika kamu mengizinkan cookie analitik, Google Analytics menerima data kunjunganmu ke situs Hayu. Kami tidak menjual data.</p>,
        ],
        [
          'Cookie',
          <>
            <p>Cookie penting selalu dipakai: satu untuk menjaga kamu tetap masuk, dan satu cookie sementara selama proses masuk dengan Google.</p>
            <p>Cookie analitik dari Google Analytics hanya dipasang jika kamu mengizinkannya, untuk mencatat halaman Hayu yang dibuka. Tidak ada cookie iklan. Pilihanmu disimpan di browser ini.</p>
            <p>
              <button type="button" onClick={openCookieSettings} className="text-brand-dark underline">
                Ubah pengaturan cookie
              </button>
            </p>
          </>,
        ],
        ['Hakmu', <p>Kamu bisa meminta salinan, perbaikan, atau penghapusan datamu. <Contact /></p>],
        ['Laporan link', <p>Jika kamu melaporkan link, isi laporan dan emailmu hanya dipakai untuk menangani laporan itu.</p>],
      ]}
    />
  );
}
