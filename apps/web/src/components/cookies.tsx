import { Cookie } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAnalytics } from '../lib/analytics';
import { onOpenCookieSettings, saveConsent, useConsent } from '../lib/consent';
import { Button } from './ui';

/** Pemberitahuan pertama kali, dan jendela pengaturan yang bisa dibuka lagi dari footer. */
export function CookieConsent() {
  useAnalytics();
  const consent = useConsent();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => onOpenCookieSettings(() => dialog.current?.showModal()), []);

  function choose(analytics: boolean) {
    saveConsent({ analytics });
    dialog.current?.close();
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    choose(new FormData(e.currentTarget).has('analytics'));
  }
  return (
    <>
      {!consent && (
        <section
          aria-labelledby="judul-cookie"
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 rounded-card bg-white p-5 text-ink shadow-[0_0_0_1px_rgb(11_60_110/0.1),0_24px_60px_-12px_rgb(11_60_110/0.45)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-w-md sm:p-6"
        >
          <h2 id="judul-cookie" className="flex items-center gap-2.5 text-lg font-semibold">
            <Cookie size={22} aria-hidden className="text-brand" />
            Kami memakai cookie
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Cookie penting membuat situs ini bekerja. Cookie analitik membantu kami tahu bagaimana situs ini dipakai, dan baru dipasang kalau kamu izinkan.{' '}
            <Link to="/privasi#cookie" className="text-brand-dark underline">
              Kebijakan privasi
            </Link>
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button onClick={() => choose(true)}>Terima semua</Button>
            <Button onClick={() => choose(false)}>Tolak</Button>
            <Button variant="secondary" className="col-span-2" onClick={() => dialog.current?.showModal()}>
              Atur pilihan
            </Button>
          </div>
        </section>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="judul-atur-cookie"
        data-lenis-prevent
        className="w-[calc(100%-1.5rem)] max-w-lg rounded-card bg-white p-0 text-ink shadow-float backdrop:bg-ink/50"
        // Klik di luar kotak menutup tanpa mengubah pilihan.
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        {/* Kuncinya ikut pilihan tersimpan, supaya centangnya selalu sesuai saat dibuka lagi. */}
        <form key={String(consent?.analytics)} onSubmit={submit} className="p-5 sm:p-7">
          <h2 id="judul-atur-cookie" className="text-2xl font-semibold">
            Pengaturan cookie
          </h2>
          <div className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
            <label className="flex items-start justify-between gap-5 py-4">
              <span>
                <span className="font-medium">Penting</span>
                <span className="mt-1 block text-sm text-ink-soft">Menjaga kamu tetap masuk dan mengamankan proses masuk dengan Google. Selalu aktif.</span>
              </span>
              <input type="checkbox" checked disabled className="mt-0.5 h-6 w-6 shrink-0 accent-brand" />
            </label>
            <label className="flex cursor-pointer items-start justify-between gap-5 py-4">
              <span>
                <span className="font-medium">Analitik</span>
                <span className="mt-1 block text-sm text-ink-soft">Google Analytics mencatat halaman yang dibuka, supaya kami tahu bagian mana yang perlu diperbaiki.</span>
              </span>
              <input type="checkbox" name="analytics" defaultChecked={consent?.analytics} className="mt-0.5 h-6 w-6 shrink-0 accent-brand" />
            </label>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => dialog.current?.close()}>
              Batal
            </Button>
            <Button type="submit">Simpan pilihan</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
