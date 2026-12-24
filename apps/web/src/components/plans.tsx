import { Check } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Plan } from '../lib/api';
import { formatNumber, formatRupiah } from '../lib/format';

const history = (days: number) => (days >= 365 ? `${Math.round(days / 30.4)} bulan` : `${days} hari`);

const features = (p: Plan) => [
  `${formatNumber(p.linksPerDay)} link baru per hari`,
  `Riwayat analitik ${history(p.historyDays)}`,
  ...(p.csv ? ['Unduh data klik (CSV)'] : []),
  'Alamat pilihan sendiri, password, dan jadwal',
  'Ganti tujuan link kapan saja',
];

/** Hemat berapa bulan jika membayar tahunan, dihitung dari paket yang hematnya paling kecil. */
const monthsSaved = (plans: Plan[]) => Math.floor(Math.min(...plans.filter((p) => p.monthly > 0).map((p) => 12 - p.yearly / p.monthly)));

/** Kartu harga yang sama di halaman depan dan halaman paket. */
export function PlanCards({ plans, action }: { plans: Plan[]; action: (plan: Plan, months: 1 | 12) => ReactNode }) {
  const [months, setMonths] = useState<1 | 12>(12);
  const saved = monthsSaved(plans);
  return (
    <div>
      <div role="group" aria-label="Lama langganan" className="inline-flex rounded-full bg-white p-1 shadow-card">
        {([1, 12] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={months === m}
            className={`h-11 rounded-full px-4 text-sm font-medium ${months === m ? 'bg-ink text-white' : 'text-ink-soft hover:bg-brand-light'}`}
            onClick={() => setMonths(m)}
          >
            {m === 1 ? 'Bulanan' : `Tahunan${saved > 0 ? `, hemat ${saved} bulan` : ''}`}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <article key={p.code} className={`flex flex-col rounded-card bg-white p-5 lg:p-6 ${p.code === 'PRO' ? 'shadow-float ring-2 ring-brand' : 'shadow-card'}`}>
            <h3 className="text-xl font-semibold">{p.name}</h3>
            <p className="mt-1 text-sm text-ink-soft">{p.tagline}</p>
            <p className="mt-5">
              <span className="font-display text-4xl font-medium tracking-tight">{formatRupiah(months === 12 ? p.yearly : p.monthly)}</span>
              {p.monthly > 0 && <span className="text-sm text-ink-soft"> / {months === 12 ? 'tahun' : 'bulan'}</span>}
            </p>
            <p className="mt-1 min-h-5 text-sm text-ink-soft">{p.monthly > 0 && months === 12 && `Setara ${formatRupiah(Math.round(p.yearly / 12))} per bulan`}</p>
            <ul className="mb-6 mt-5 space-y-2.5 text-sm">
              {features(p).map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check size={18} className="shrink-0 text-brand" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-auto">{action(p, months)}</div>
          </article>
        ))}
      </div>
    </div>
  );
}
