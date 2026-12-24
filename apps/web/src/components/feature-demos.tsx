import { Check, Lock, LockOpen } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useSeen, useTyped } from '../lib/motion';
import { CountUp } from './motion';

/** Panggung kecil tempat tiap fitur diperagakan. */
const stage = 'relative grid h-60 place-items-center overflow-hidden rounded-md bg-gradient-to-br from-[#cfe8ff] to-[#eef7ff] p-5 sm:h-72';
const chip = 'rounded-md bg-white px-4 py-3 shadow-[0_12px_28px_-14px_rgb(11_60_110/0.45)]';
const grow = 'transition-transform duration-1000 [transition-timing-function:var(--ease-out)]';

const SLUGS = ['menu-baru', 'promo-lebaran', 'kopi-wa'];
export function SlugDemo() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const slug = useTyped(SLUGS, seen);
  return (
    <div ref={ref} aria-hidden className={stage}>
      <p className={`${chip} w-full max-w-xs whitespace-nowrap font-display text-2xl font-medium tracking-tight sm:text-3xl`}>
        <span className="text-ink-muted">hayu/</span>
        {slug}
        <span className="caret ml-0.5 inline-block h-[0.9em] w-0.5 translate-y-[0.12em] bg-brand" />
      </p>
    </div>
  );
}

function Target({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div className={`${chip} flex items-center justify-between gap-1 !px-3 text-sm transition duration-500 ${on ? 'ring-2 ring-brand' : 'translate-y-1 opacity-70'}`}>
      {children}
      {on && <Check size={16} className="shrink-0 text-brand-dark" />}
    </div>
  );
}

/** Bisa dicoba sungguhan: tombolnya memindahkan tujuan. */
export function TargetDemo() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [second, setSecond] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(() => setSecond(true), 1100);
    return () => clearTimeout(timer);
  }, [seen]);
  return (
    <div ref={ref} className={stage}>
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <button type="button" className={`${chip} flex min-h-11 items-center gap-3 text-sm`} onClick={() => setSecond((s) => !s)}>
            <b className="font-display text-lg font-medium">hayu/kopi-wa</b>
            <span className="text-brand-dark underline">Ganti tujuan</span>
          </button>
        </div>
        <div aria-hidden>
          <svg viewBox="0 0 400 64" className="block w-full" fill="none" strokeWidth="3">
            {['M200 0C200 40 100 24 100 64', 'M200 0C200 40 300 24 300 64'].map((d, i) => (
              <g key={d}>
                <path d={d} className="stroke-white" />
                <path d={d} pathLength={1} data-on={seen && second === (i === 1)} className="link-line stroke-brand" />
              </g>
            ))}
          </svg>
          <div className="grid grid-cols-2 gap-3">
            <Target on={!second}>Kopi Gayo</Target>
            <Target on={second}>Kopi Toraja</Target>
          </div>
        </div>
      </div>
    </div>
  );
}

const HOURS = [18, 12, 22, 35, 52, 48, 64, 58, 72, 100, 84, 46];
const CITIES = [
  ['Bandung', 182],
  ['Jakarta', 96],
  ['Surabaya', 54],
] as const;
export function SourceDemo() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className={stage}>
      <div className="grid w-full max-w-sm gap-4">
        <div className={`${chip} flex h-24 items-end gap-1.5`}>
          {HOURS.map((h, i) => (
            <span key={i} className={`${grow} flex-1 origin-bottom rounded-t-sm bg-brand ${seen ? '' : 'scale-y-0'}`} style={{ height: `${h}%`, transitionDelay: `${i * 45}ms` }} />
          ))}
        </div>
        <ul className={`${chip} space-y-2 text-sm`}>
          {CITIES.map(([city, clicks], i) => (
            <li key={city} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3">
              {city}
              <span className={`${grow} h-2 origin-left rounded-full bg-brand ${seen ? '' : 'scale-x-0'}`} style={{ width: `${(clicks / 182) * 100}%`, transitionDelay: `${300 + i * 120}ms` }} />
              <b className="text-right font-semibold">
                <CountUp to={clicks} />
              </b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const PASSWORD = ['••••••••'];
export function LockDemo() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const typed = useTyped(PASSWORD, seen, 140);
  const open = typed === PASSWORD[0];
  const Icon = open ? LockOpen : Lock;
  return (
    <div ref={ref} aria-hidden className={stage}>
      <div className="grid w-full max-w-xs gap-4">
        <div className={`${chip} flex items-center gap-3`}>
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-md transition-colors duration-500 ${open ? 'bg-brand-light text-brand-dark' : 'bg-ink text-white'}`}>
            <Icon size={20} />
          </span>
          <span className="flex-1 text-lg tracking-widest">{typed}</span>
          <span className={`text-sm font-medium text-brand-dark transition-opacity duration-500 ${open ? '' : 'opacity-0'}`}>Terbuka</span>
        </div>
        <div className={`${chip} text-sm`}>
          <p className="flex justify-between">
            <span>24 Des</span>
            <span>31 Des</span>
          </p>
          <div className="mt-2 h-2 rounded-full bg-brand-light">
            <div className={`${grow} h-2 origin-left rounded-full bg-brand delay-300 ${seen ? '' : 'scale-x-0'}`} />
          </div>
          <p className="mt-2 text-ink-soft">Promo berjalan, lalu link berhenti sendiri.</p>
        </div>
      </div>
    </div>
  );
}
