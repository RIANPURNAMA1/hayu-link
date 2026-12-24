import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { formatNumber } from '../lib/format';
import { prefersReducedMotion, useSeen } from '../lib/motion';
import { LOGO_PATHS, LOGO_STROKE } from './ui';

const delayed = (delay: number) => ({ '--delay': `${delay}ms` }) as CSSProperties;

export function Reveal({ delay = 0, className = '', children }: { delay?: number; className?: string; children: ReactNode }) {
  return (
    <div data-reveal className={`reveal ${className}`} style={delayed(delay)}>
      {children}
    </div>
  );
}

/** Judul yang katanya naik satu per satu. */
export function Words({ as: Tag, text, delay = 0, className = '' }: { as: 'h1' | 'h2'; text: string; delay?: number; className?: string }) {
  return (
    <Tag data-reveal className={`words ${className}`} style={delayed(delay)}>
      {text.split(' ').flatMap((word, i) => [
        i > 0 && ' ',
        <span key={i} className="whitespace-nowrap">
          <span style={{ '--i': i } as CSSProperties}>{word}</span>
        </span>,
      ])}
    </Tag>
  );
}

/** Miring mengikuti kursor. Sentuhan tidak memicunya, supaya tidak mengganggu gulir di HP. */
export function Tilt({ className = '', children }: { className?: string; children: ReactNode }) {
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
    const set = (name: string, value: string) => e.currentTarget.style.setProperty(name, value);
    set('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
    set('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
    set('--gx', `${(x * 100).toFixed(1)}%`);
    set('--gy', `${(y * 100).toFixed(1)}%`);
    set('--glow', '1');
  }
  return (
    <div className={`tilt ${className}`} onPointerMove={move} onPointerLeave={(e) => ['--rx', '--ry', '--glow'].forEach((v) => e.currentTarget.style.removeProperty(v))}>
      {children}
    </div>
  );
}

/** Angka yang menghitung naik saat terlihat. Pembaca layar langsung mendapat angka akhirnya. */
export function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const [value, setValue] = useState(() => (prefersReducedMotion() ? to : 0));
  useEffect(() => {
    if (!seen || prefersReducedMotion()) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, now - start) / 1600);
      setValue(Math.round(to * (1 - (1 - t) ** 4)));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [seen, to]);
  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden>
        {formatNumber(value)}
        {suffix}
      </span>
      <span className="sr-only">
        {formatNumber(to)}
        {suffix}
      </span>
    </span>
  );
}

const LAYERS = 14;
/** Warna sisi depan untuk link panjang dan link pendek. */
const FRONT = [
  ['#FFFFFF', '#CDEAFF'],
  ['#C4E6FF', '#7CC4FF'],
] as const;
const mix = (from: number[], to: number[], t: number) => `rgb(${from.map((c, i) => Math.round(c + (to[i]! - c) * t))})`;

/** Logo sebagai benda 3D: lapisan yang ditumpuk ke arah kedalaman. */
export function LetterH({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`h3d pointer-events-none absolute ${className}`}>
      <div data-spin>
        {Array.from({ length: LAYERS }, (_, i) => {
          const front = i === LAYERS - 1;
          return (
            <svg key={i} viewBox="0 0 32 32" fill="none" strokeWidth={LOGO_STROKE} strokeLinecap="round" style={{ transform: `translateZ(${(i - LAYERS / 2) * 8}px)` }}>
              {front && (
                <defs>
                  {FRONT.map(([from, to], part) => (
                    <linearGradient key={part} id={`h-front-${part}`} gradientUnits="userSpaceOnUse" x1="8" y1="4" x2="24" y2="28">
                      <stop stopColor={from} />
                      <stop offset="1" stopColor={to} />
                    </linearGradient>
                  ))}
                </defs>
              )}
              {LOGO_PATHS.map((d, part) => (
                <path key={d} d={d} stroke={front ? `url(#h-front-${part})` : mix([32, 112, 200], [92, 172, 244], i / LAYERS)} />
              ))}
            </svg>
          );
        })}
      </div>
    </div>
  );
}
