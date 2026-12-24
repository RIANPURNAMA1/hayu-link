import { Link2, MousePointerClick, Plus, Repeat2 } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LockDemo, SlugDemo, SourceDemo, TargetDemo } from '../components/feature-demos';
import { CountUp, LetterH, Reveal, Tilt, Words } from '../components/motion';
import { PlanCards } from '../components/plans';
import { PublicFooter, PublicHeader } from '../components/public';
import { ShortenBar } from '../components/shorten-bar';
import { linkButton } from '../components/ui';
import { useConfig } from '../lib/config';
import { formatNumber } from '../lib/format';
import { useHashScroll } from '../lib/hash';
import { useMe } from '../lib/me';
import { useScene, useSeen } from '../lib/motion';
import { pendingLink } from '../lib/pending';
import './landing.css';

const wrap = 'mx-auto max-w-[1000px] px-3 sm:px-6';
const heading = 'text-4xl font-medium leading-[1.05] sm:text-5xl';
const card = 'relative h-full overflow-hidden rounded-card bg-white p-5 shadow-card sm:p-6';

const CHANNELS = [
  ['Status WhatsApp', 412],
  ['Bio Instagram', 268],
  ['Brosur di kasir', 57],
] as const;
const TOTAL = CHANNELS.reduce((sum, [, clicks]) => sum + clicks, 0);

/** Potongan kabar yang melayang di depan kartu contoh. */
function Floating({ className, speed, delay, icon, title, text }: { className: string; speed: number; delay: number; icon: ReactNode; title: string; text: string }) {
  return (
    <div data-parallax={speed} className={`absolute z-10 hidden lg:block ${className}`}>
      <Reveal delay={delay}>
        <div className="flex items-center gap-3 rounded-md bg-ink py-2.5 pl-3 pr-5 text-sm text-white shadow-float">
          <span className="text-[#8FCFFF]">{icon}</span>
          <span>
            <span className="block font-medium">{title}</span>
            <span className="block text-white/75">{text}</span>
          </span>
        </div>
      </Reveal>
    </div>
  );
}

/** Inti manfaat Hayu dalam satu contoh: satu tujuan, satu link per tempat promosi, lalu bandingkan. */
function Example() {
  const [bars, seen] = useSeen<HTMLUListElement>();
  return (
    <figure className="relative">
      <Floating className="-left-20 -top-9" speed={-0.16} delay={1300} icon={<MousePointerClick size={20} />} title="Klik baru dari Bandung" text="Lewat status WhatsApp" />
      <Floating className="-bottom-7 -right-20" speed={-0.1} delay={1550} icon={<Repeat2 size={20} />} title="Tujuan diganti" text="Link tetap sama" />
      <div data-unfold className="grid origin-top grid-cols-1 lg:origin-bottom gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Reveal delay={550} className="lg:row-span-3">
          <Tilt>
            <div className={`${card} flex flex-col`}>
              <span className="grid h-11 w-11 place-items-center rounded-md bg-brand-light text-brand-dark">
                <Link2 size={22} aria-hidden />
              </span>
              <p className="mt-6 font-display text-2xl font-medium tracking-tight">hayu/kopi-wa</p>
              <p className="mt-2 text-ink-soft">Dibagikan di status WhatsApp. Halaman tujuannya bisa diganti kapan saja, link-nya tetap.</p>
              <p className="mt-auto truncate border-t border-slate-200 pt-4 text-sm text-ink-soft max-lg:mt-6">Menuju tokokopi.example/arabika-gayo</p>
            </div>
          </Tilt>
        </Reveal>
        <Reveal delay={670} className="lg:row-span-2">
          <Tilt>
            <div className={card}>
              <p className="font-display text-xl font-medium">Dari WhatsApp</p>
              <p className="mt-4 font-display text-7xl font-medium tracking-tight">
                <CountUp to={Math.round((CHANNELS[0][1] / TOTAL) * 100)} suffix="%" />
              </p>
              <p className="mt-4 text-sm text-ink-soft">dari semua klik minggu ini</p>
            </div>
          </Tilt>
        </Reveal>
        <Reveal delay={790} className="sm:max-lg:col-span-2 lg:row-span-2">
          <Tilt>
            <div className={card}>
              <div aria-hidden className="dots absolute right-0 top-0 h-44 w-44" />
              <p className="relative font-display text-7xl font-medium tracking-tight">
                <CountUp to={TOTAL} />
              </p>
              <p className="relative mt-4 font-display text-xl font-medium">Klik dari tiga tempat</p>
              <p className="relative mt-1 text-sm text-ink-soft">Bot dan pratinjau chat tidak dihitung.</p>
            </div>
          </Tilt>
        </Reveal>
        <Reveal delay={910} className="sm:col-span-2">
          <ul ref={bars} className={`${card} grid gap-4 sm:grid-cols-3`}>
            {CHANNELS.map(([place, clicks], i) => (
              <li key={place}>
                <p className="flex justify-between gap-2 text-sm">
                  {place} <b className="font-semibold">{formatNumber(clicks)}</b>
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-light" aria-hidden>
                  <div
                    className={`h-2 origin-left rounded-full bg-brand transition-transform duration-1000 [transition-timing-function:var(--ease-out)] ${seen ? '' : 'scale-x-0'}`}
                    style={{ width: `${(clicks / CHANNELS[0][1]) * 100}%`, transitionDelay: `${900 + i * 140}ms` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
      <figcaption className="mt-8 text-center text-sm">Contoh: satu toko kopi menyebar produk yang sama di tiga tempat.</figcaption>
    </figure>
  );
}

const FEATURES = [
  ['Alamat yang kamu tentukan', 'Pilih kata yang mudah diingat dan diketik ulang dari brosur, atau biarkan Hayu membuatkan.', SlugDemo],
  ['Tujuan bisa diganti', 'Produk habis atau halaman pindah? Ganti tujuannya. Link yang sudah tersebar tetap sama.', TargetDemo],
  ['Asal klik kelihatan', 'Lihat sumber, perkiraan kota, perangkat, dan jam ramai. Bot tidak ikut dihitung.', SourceDemo],
  ['Password dan jadwal', 'Buka link hanya untuk yang punya password, atau hanya selama promo berjalan.', LockDemo],
] as const;

const QUESTIONS = [
  ['Apakah link mati kalau paket berbayar habis?', 'Tidak. Akunmu kembali ke paket Gratis dan semua link yang sudah dibuat tetap bekerja.'],
  ['Bagaimana cara membayar?', 'Pesan paket dari dalam akun, lalu transfer ke rekening yang ditampilkan. Paket aktif setelah transfer kami cocokkan. Tidak ada tagihan otomatis.'],
  ['Apakah alamat pendek bisa diganti?', 'Tidak, supaya link yang sudah tersebar tidak mati. Yang bisa diganti kapan saja adalah halaman tujuannya.'],
  ['Data apa yang dicatat dari orang yang mengklik?', 'Waktu, situs asal, perkiraan lokasi, dan jenis perangkat. Alamat IP tidak disimpan di database analitik.'],
];

export function LandingPage() {
  const me = useMe();
  const navigate = useNavigate();
  const config = useConfig().data;
  const signedIn = Boolean(me.data);
  const start = signedIn ? '/dasbor' : config?.signupOpen ? '/daftar' : '/masuk';
  const root = useRef<HTMLDivElement>(null);
  useScene(root, `${me.isPending} ${config !== undefined}`);
  useHashScroll(!me.isPending && config !== undefined);
  if (me.isPending) return null;
  const shorten = (
    <ShortenBar
      onSubmit={(url) => {
        pendingLink.save(url);
        navigate(start);
      }}
    >
      {signedIn ? 'Link ini siap dipendekkan di dasbormu.' : config?.signupOpen ? 'Daftar gratis dulu, lalu link ini langsung siap dipendekkan.' : 'Kamu akan diminta masuk dulu. Link yang ditempel tidak hilang.'}
    </ShortenBar>
  );
  return (
    <div ref={root} className="sky-deep [--card-radius:0.375rem]">
      <PublicHeader home />
      <main>
        {/* Naik ke balik menu yang melayang, supaya latarnya menyambung sampai tepi atas. */}
        <section className="relative -mt-20 overflow-clip pb-16 pt-32 sm:pt-44">
          <div className="sky-layer">
            <div data-parallax="0.45" className="cloud -left-[30%] top-0 h-[560px] w-[85%] opacity-60" />
            <div data-parallax="0.28" className="cloud -right-[25%] top-[45%] h-[520px] w-[80%]" />
          </div>
          <div data-parallax="0.22" className="absolute inset-0">
            <LetterH className="-right-24 top-[500px] h-[300px] w-[300px] sm:-right-24 sm:top-[250px] sm:h-[560px] sm:w-[560px] xl:right-[max(calc(50%-820px),-90px)]" />
          </div>
          <div className={`${wrap} relative`}>
            <div data-parallax="0.12" className="mx-auto max-w-3xl text-center">
              <Words as="h1" delay={150} text="Promosi mana yang benar-benar diklik?" className="text-balance text-[44px] font-medium leading-[1.02] text-white sm:text-7xl" />
              <Reveal delay={450}>
                <p className="mx-auto mt-5 max-w-lg text-lg text-white">Buat link pendek untuk tiap tempat kamu promosi, lalu bandingkan hasilnya.</p>
              </Reveal>
              <Reveal delay={560} className="mx-auto mt-8 max-w-xl">
                {shorten}
              </Reveal>
            </div>
            <div className="mt-36 sm:mt-20">
              <Example />
            </div>
          </div>
        </section>

        <section id="fitur" className={`${wrap} scroll-mt-24 pb-24 pt-16`}>
          <Words as="h2" text="Link yang tetap berguna setelah disebar" className={heading} />
          <div className="mt-10 space-y-8 sm:space-y-[14vh]">
            {FEATURES.map(([title, text, Demo], i) => (
              // Kartu berikutnya naik menutupi kartu ini; tepi atasnya disisakan sedikit supaya tumpukannya terlihat.
              <article key={title} data-stack className="sticky origin-top rounded-card bg-white p-3 shadow-card" style={{ top: 92 + i * 14 }}>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex flex-col justify-center p-3 sm:p-6">
                    <h3 className="text-3xl font-medium leading-tight sm:text-4xl">{title}</h3>
                    <p className="mt-3 text-ink-soft sm:text-lg">{text}</p>
                  </div>
                  <Demo />
                </div>
              </article>
            ))}
          </div>
        </section>

        {config && (
          <section id="harga" className="relative scroll-mt-24 overflow-clip py-20">
            <div className="sky-layer">
              <div data-parallax="0.25" className="cloud -left-[15%] top-10 h-[460px] w-[60%] opacity-70" style={{ background: 'radial-gradient(closest-side, #b9deff, transparent)' }} />
            </div>
            <div className={`${wrap} relative`}>
              <Words as="h2" text="Mulai gratis, naik saat perlu" className={`${heading} mb-8`} />
              <div data-reveal className="reveal-plans">
                <PlanCards
                  plans={config.plans}
                  action={(plan) => (
                    <Link to={signedIn ? '/paket' : start} className={`${linkButton} w-full ${plan.code === 'PRO' ? 'btn-dark' : 'btn-light'}`}>
                      {signedIn ? 'Lihat paketku' : config.signupOpen ? 'Mulai gratis' : 'Masuk'}
                    </Link>
                  )}
                />
              </div>
            </div>
          </section>
        )}

        <section id="tanya" className={`${wrap} scroll-mt-24 py-20`}>
          <Words as="h2" text="Yang sering ditanyakan" className={heading} />
          <Reveal className="faq mt-8">
            <div className="divide-y divide-slate-200 rounded-card bg-white px-5 shadow-card sm:px-6">
              {QUESTIONS.map(([question, answer]) => (
                <details key={question}>
                  <summary className="flex cursor-pointer items-center justify-between gap-4 py-5 font-display text-lg font-medium hover:text-brand-dark">
                    {question}
                    <Plus size={20} aria-hidden className="shrink-0" />
                  </summary>
                  <p className="max-w-2xl pb-6 text-ink-soft">{answer}</p>
                </details>
              ))}
            </div>
          </Reveal>
        </section>

        <section className={`${wrap} pb-16 pt-6`}>
          <Reveal>
            <div className="relative overflow-clip rounded-card bg-gradient-to-b from-[#1f78d3] to-[#4ba5f6] px-5 pb-60 pt-14 shadow-float sm:px-14 sm:py-24">
              <div data-parallax="0.15" className="absolute inset-0">
                <LetterH className="-bottom-6 -right-6 h-[260px] w-[260px] sm:-right-10 sm:-top-4 sm:bottom-auto sm:h-[440px] sm:w-[440px]" />
              </div>
              <div className="relative max-w-lg">
                <Words as="h2" text="Coba di promosi berikutnya" className={`${heading} text-white`} />
                <div className="mt-8">{shorten}</div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>
      <PublicFooter home />
    </div>
  );
}
