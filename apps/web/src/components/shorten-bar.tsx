import type { FormEvent, ReactNode } from 'react';

/** Kotak pemendek link yang sama di halaman depan dan dasbor. */
export function ShortenBar({ onSubmit, busy, defaultValue, children }: { onSubmit: (url: string, form: HTMLFormElement) => void; busy?: boolean; defaultValue?: string; children: ReactNode }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(String(new FormData(e.currentTarget).get('targetUrl')), e.currentTarget);
  }
  return (
    <div>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:rounded-full sm:bg-white sm:p-1.5 sm:shadow-[0_0_0_1px_#b9d3ea] sm:focus-within:shadow-[0_0_0_2px_#0b5cad]">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Link panjang</span>
          <input
            name="targetUrl"
            inputMode="url"
            autoComplete="off"
            required
            defaultValue={defaultValue}
            placeholder="Tempel link panjang di sini"
            className="h-[52px] w-full rounded-full border border-slate-300 bg-white px-5 text-base text-ink placeholder:text-ink-muted sm:h-12 sm:border-0 sm:outline-none"
          />
        </label>
        <button type="submit" disabled={busy} className="btn-dark h-[52px] rounded-full px-7 text-base font-medium disabled:opacity-60 sm:h-12">
          Pendekkan
        </button>
      </form>
      <div className="mt-3 text-sm">{children}</div>
    </div>
  );
}
