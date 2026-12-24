import Lenis from 'lenis';
import { useEffect, useRef, useState, type RefObject } from 'react';

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Gulir halus dan semua gerak yang mengikuti gulir atau kursor di dalam `root`:
 * - data-reveal: diberi data-in saat pertama terlihat (animasinya di landing.css)
 * - data-parallax="0.2": bergerak lebih lambat dari halaman; angka negatif berarti lebih cepat, jadi terasa lebih dekat
 * - data-unfold: rebah ke belakang, lalu tegak saat digulir masuk
 * - data-stack: mengecil saat ditumpuk kartu berikutnya
 * - data-spin: benda 3D yang berputar mengikuti gulir dan kursor
 * Tidak melakukan apa pun jika pengguna meminta gerak minim. `version` diganti saat isi halaman bertambah.
 */
export function useScene(root: RefObject<HTMLElement | null>, version: unknown) {
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const all = (name: string) => [...el.querySelectorAll<HTMLElement>(`[data-${name}]`)];

    const seen = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          target.setAttribute('data-in', '');
          seen.unobserve(target);
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    all('reveal').forEach((n) => seen.observe(n));

    const lenis = new Lenis({ anchors: true, lerp: 0.1 });
    let height = innerHeight;
    let strength = 1;
    // offsetTop tidak terpengaruh transform, jadi posisi asal cukup diukur saat ukuran halaman berubah.
    const track = (n: HTMLElement) => ({ n, amount: Number(n.dataset.parallax), top: 0, size: 0 });
    const layers = all('parallax').map(track);
    const spins = all('spin').map(track);
    const unfolds = all('unfold').map(track);
    const stack = all('stack');
    function measure() {
      height = innerHeight;
      strength = innerWidth < 768 ? 0.5 : 1;
      for (const item of [...layers, ...spins, ...unfolds]) {
        item.top = 0;
        for (let p: HTMLElement | null = item.n; p; p = p.offsetParent as HTMLElement | null) item.top += p.offsetTop;
        item.size = item.n.offsetHeight;
      }
    }

    const pointer = { x: 0, y: 0 };
    const eased = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = (e.clientY / height) * 2 - 1;
    };

    function draw(scroll: number) {
      const tops = stack.map((n) => n.getBoundingClientRect().top);
      for (const { n, amount, top, size } of layers) {
        // Benda di layar pertama berangkat dari posisi aslinya; sisanya tepat di posisi asli saat berada di tengah layar.
        const from = top < height ? 0 : top + size / 2 - height / 2;
        n.style.transform = `translate3d(0, ${((scroll - from) * amount * strength).toFixed(1)}px, 0)`;
      }
      for (const { n, top, size } of spins) {
        // Benda di luar layar tidak perlu digambar ulang.
        if (top + size * 1.5 < scroll || top - size > scroll + height) continue;
        const seenAt = clamp((scroll + height / 2 - (top + size / 2)) / height, -1.2, 1.2);
        n.style.transform = `rotateX(${(14 - eased.y * 8 + seenAt * 16).toFixed(2)}deg) rotateY(${(-26 + eased.x * 14 + seenAt * 34).toFixed(2)}deg) rotateZ(${(8 - seenAt * 8).toFixed(2)}deg)`;
      }
      for (const { n, top } of unfolds) {
        const open = clamp((scroll + height * 1.1 - top) / (height * 0.7));
        n.style.transform = open === 1 ? 'none' : `perspective(1400px) rotateX(${((1 - open) * 32 * strength).toFixed(2)}deg)`;
      }
      stack.forEach((n, i) => {
        const next = tops[i + 1];
        const covered = next === undefined ? 0 : clamp(1 - (next - tops[i]!) / n.offsetHeight);
        n.style.transform = `scale(${(1 - covered * 0.05).toFixed(4)})`;
      });
    }

    let drawnAt = -1;
    let frame = requestAnimationFrame(function tick(time) {
      frame = requestAnimationFrame(tick);
      lenis.raf(time);
      const moving = Math.abs(pointer.x - eased.x) + Math.abs(pointer.y - eased.y) > 0.002;
      if (scrollY === drawnAt && !moving) return;
      eased.x = lerp(eased.x, pointer.x, 0.07);
      eased.y = lerp(eased.y, pointer.y, 0.07);
      drawnAt = scrollY;
      draw(scrollY);
    });
    const resized = new ResizeObserver(() => {
      measure();
      drawnAt = -1;
    });
    resized.observe(el);
    addEventListener('resize', measure);
    addEventListener('pointermove', onPointer, { passive: true });
    measure();
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      seen.disconnect();
      resized.disconnect();
      removeEventListener('resize', measure);
      removeEventListener('pointermove', onPointer);
    };
  }, [root, version]);
}

/** Bernilai true sejak elemen pertama kali terlihat. */
export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watcher = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { threshold: 0.4 });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** Mengetik kata satu per satu, lalu berhenti di kata terakhir. */
export function useTyped(words: readonly string[], active: boolean, speed = 75) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!active) return;
    const last = words.at(-1)!;
    if (prefersReducedMotion()) return setText(last);
    // Semua langkah disusun lebih dulu: mengetik, diam sebentar, lalu menghapus sebelum kata berikutnya.
    const steps = words.flatMap((w) => {
      const typing = Array.from(w, (_, i) => w.slice(0, i + 1));
      return w === last ? typing : [...typing, ...Array<string>(12).fill(w), ...typing.slice(0, -1).reverse(), ''];
    });
    let i = 0;
    const timer = setInterval(() => {
      setText(steps[i]!);
      if (++i === steps.length) clearInterval(timer);
    }, speed);
    return () => clearInterval(timer);
  }, [active, words, speed]);
  return text;
}
