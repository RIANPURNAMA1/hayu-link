import { useSearchParams } from 'react-router-dom';
import { useConfig } from '../lib/config';

const REASONS: Record<string, string> = {
  'belum-siap': 'Masuk dengan Google belum disetel. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di .env, lalu jalankan ulang.',
  batal: 'Kamu membatalkan masuk dengan Google.',
  email: 'Email di akun Google itu belum terverifikasi. Verifikasi dulu di Google, atau daftar dengan email.',
  password: 'Email itu sudah punya akun Hayu. Masuk dengan password.',
  tutup: 'Akun Google itu belum terdaftar, dan pendaftaran belum dibuka.',
  nonaktif: 'Akun ini dinonaktifkan. Hubungi admin.',
  sering: 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.',
};

/** API mengembalikan pengguna ke halaman masuk dengan alasan jika proses Google tidak berhasil. */
export function useGoogleError() {
  const reason = useSearchParams()[0].get('google');
  return reason === null ? null : new Error(REASONS[reason] ?? 'Masuk dengan Google tidak berhasil. Coba lagi.');
}

/** Tombol Google beserta pemisah ke form email. Tidak tampil jika Google belum disetel di produksi. */
export function GoogleSignIn({ label }: { label: string }) {
  const config = useConfig().data;
  if (!config?.googleLogin) return null;
  return (
    <div className="mb-5">
      {/* Tautan biasa, bukan panggilan API: browser harus benar-benar pindah ke halaman Google. */}
      <a
        href="/api/v1/auth/google"
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-5 text-sm font-medium text-ink transition hover:border-slate-400 hover:bg-field hover:shadow-card"
      >
        <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {label}
      </a>
      {config.signupOpen && (
        <p className="mt-3 text-center text-xs leading-relaxed text-ink-muted">
          Akun baru lewat Google berarti kamu menyetujui{' '}
          <a href="/ketentuan" target="_blank" className="text-brand-dark underline">
            ketentuan layanan
          </a>{' '}
          dan{' '}
          <a href="/privasi" target="_blank" className="text-brand-dark underline">
            kebijakan privasi
          </a>
          .
        </p>
      )}
      <div className="mt-5 flex items-center gap-3 text-sm text-ink-muted before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">atau pakai email</div>
    </div>
  );
}
