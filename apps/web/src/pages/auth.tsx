import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GoogleSignIn, useGoogleError } from '../components/google';
import { AuthCard, Button, ErrorText, Field } from '../components/ui';
import { api, type Me } from '../lib/api';
import { useConfig } from '../lib/config';
import { useMe } from '../lib/me';

const linkClass = 'text-sm font-medium text-brand-dark hover:underline';
const passwordHint = 'Minimal 10 karakter.';

function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
}

/** Token ada di belakang '#', jadi tidak pernah terkirim ke server lewat alamat halaman. */
const useLinkToken = () => useLocation().hash.slice(1);

/** Isian yang sama untuk pendaftaran umum dan undangan. `children` diletakkan di antara nama dan password. */
function NewAccountFields({ children }: { children?: ReactNode }) {
  return (
    <>
      <Field label="Nama" name="name" autoComplete="name" maxLength={100} required />
      {children}
      <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={10} hint={passwordHint} required />
      <label className="flex items-start gap-3 text-sm text-ink-soft">
        <input type="checkbox" name="agree" required className="mt-0.5 h-5 w-5 shrink-0 accent-brand" />
        <span>
          Saya menyetujui{' '}
          <a href="/ketentuan" target="_blank" className="text-brand-dark underline">
            ketentuan layanan
          </a>{' '}
          dan{' '}
          <a href="/privasi" target="_blank" className="text-brand-dark underline">
            kebijakan privasi
          </a>
          .
        </span>
      </label>
    </>
  );
}
const newAccount = ({ name, password, agree }: Record<string, string>) => ({ name, password, agree: agree === 'on' });

/** Halaman yang dituju sebelum diminta masuk. Hanya alamat di dalam aplikasi yang diterima. */
function useNext() {
  const { search } = useLocation();
  const next = new URLSearchParams(search).get('next') ?? '';
  return { to: /^\/(?![/\\])/.test(next) ? next : '/dasbor', search: next && search };
}

export function LoginPage() {
  const signupOpen = useConfig().data?.signupOpen;
  const me = useMe();
  const client = useQueryClient();
  const next = useNext();
  const googleError = useGoogleError();
  const resetDone = useLocation().state?.resetDone === true;
  const login = useMutation({
    mutationFn: (body: Record<string, string>) => api<{ user: Me }>('POST', '/auth/login', body),
    onSuccess: ({ user }) => client.setQueryData(['me'], user),
  });
  if (me.data) return <Navigate to={next.to} replace />;
  return (
    <AuthCard title="Masuk" note="Pilih cara masuk ke akunmu">
      {googleError && !login.error && (
        <div className="mb-5">
          <ErrorText error={googleError} />
        </div>
      )}
      <GoogleSignIn label="Masuk dengan Google" />
      <form className="space-y-4" onSubmit={(e) => login.mutate(values(e))}>
        {resetDone && !login.error && (
          <p role="status" className="rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-800">
            Password sudah diganti. Silakan masuk.
          </p>
        )}
        <Field label="Email" name="email" type="email" autoComplete="username" placeholder="nama@email.com" required />
        <div>
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          <Link to="/lupa-password" className={`ml-auto mt-1 block w-fit py-1.5 ${linkClass}`}>
            Lupa password?
          </Link>
        </div>
        <ErrorText error={login.error} />
        <Button type="submit" className="w-full" disabled={login.isPending}>
          {login.isPending ? 'Memeriksa…' : 'Masuk'}
        </Button>
      </form>
      {signupOpen && (
        <p className="mt-5 text-center text-sm text-ink-soft">
          Belum punya akun?{' '}
          <Link to={{ pathname: '/daftar', search: next.search }} className={linkClass}>
            Buat akun
          </Link>
        </p>
      )}
    </AuthCard>
  );
}

export function SignupPage() {
  const me = useMe();
  const config = useConfig();
  const next = useNext();
  const client = useQueryClient();
  const signup = useMutation({
    mutationFn: (body: Record<string, string>) => api<{ user: Me }>('POST', '/auth/signup', { email: body.email, ...newAccount(body) }),
    onSuccess: ({ user }) => client.setQueryData(['me'], user),
  });
  if (me.data) return <Navigate to={next.to} replace />;
  if (config.isPending) return null;
  const login = (
    <p className="mt-5 text-center text-sm text-ink-soft">
      Sudah punya akun?{' '}
      <Link to={{ pathname: '/masuk', search: next.search }} className={linkClass}>
        Masuk
      </Link>
    </p>
  );
  if (!config.data?.signupOpen) {
    return (
      <AuthCard title="Pendaftaran belum dibuka">
        {config.error ? <ErrorText error={config.error} /> : <p className="text-center text-ink-soft">Untuk sekarang akun dibuat lewat undangan.</p>}
        {login}
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Daftar" note="Isi data akunmu di bawah ini">
      <GoogleSignIn label="Daftar dengan Google" />
      <form className="space-y-4" onSubmit={(e) => signup.mutate(values(e))}>
        <NewAccountFields>
          <Field label="Email" name="email" type="email" autoComplete="username" placeholder="nama@email.com" required />
        </NewAccountFields>
        <ErrorText error={signup.error} />
        <Button type="submit" className="w-full" disabled={signup.isPending}>
          {signup.isPending ? 'Membuat akun…' : 'Buat akun'}
        </Button>
      </form>
      {login}
    </AuthCard>
  );
}

export function VerifyEmailPage() {
  const token = useLinkToken();
  const client = useQueryClient();
  const verify = useQuery({
    queryKey: ['verify-email', token],
    queryFn: async () => {
      await api('POST', '/auth/verify-email', { token });
      await client.invalidateQueries({ queryKey: ['me'] });
      return true;
    },
    staleTime: Infinity,
  });
  if (verify.isPending) return null;
  return (
    <AuthCard title={verify.data ? 'Email terverifikasi' : 'Link tidak bisa dipakai'} note={verify.data ? 'Akunmu sudah bisa dipakai untuk membuat link.' : undefined}>
      <div className="space-y-5 text-center">
        <ErrorText error={verify.error} />
        {verify.error && <p className="text-sm text-ink-soft">Kalau emailmu belum terverifikasi, minta link baru dari dasbor.</p>}
        <Link to="/dasbor" className="btn-dark flex h-11 items-center justify-center rounded-full text-sm font-medium">
          Buka dasbor
        </Link>
      </div>
    </AuthCard>
  );
}

export function ForgotPage() {
  const forgot = useMutation({ mutationFn: (body: Record<string, string>) => api('POST', '/auth/forgot', body) });
  return (
    <AuthCard title="Lupa password">
      {forgot.isSuccess ? (
        <p role="status" className="mb-4 text-ink-soft">
          Jika {forgot.variables.email} terdaftar, link untuk membuat password baru dikirim ke email itu. Link berlaku 1 jam.
        </p>
      ) : (
        <form className="mb-4 space-y-4" onSubmit={(e) => forgot.mutate(values(e))}>
          <Field label="Email" name="email" type="email" autoComplete="username" required autoFocus />
          <ErrorText error={forgot.error} />
          <Button type="submit" className="w-full" disabled={forgot.isPending}>
            Kirim link
          </Button>
        </form>
      )}
      <Link to="/masuk" className={linkClass}>
        Kembali ke halaman masuk
      </Link>
    </AuthCard>
  );
}

export function ResetPage() {
  const token = useLinkToken();
  const navigate = useNavigate();
  const client = useQueryClient();
  const reset = useMutation({
    mutationFn: (body: Record<string, string>) => api('POST', '/auth/reset', { token, ...body }),
    onSuccess: () => {
      client.setQueryData(['me'], null);
      navigate('/masuk', { replace: true, state: { resetDone: true } });
    },
  });
  return (
    <AuthCard title="Buat password baru">
      <form className="mb-4 space-y-4" onSubmit={(e) => reset.mutate(values(e))}>
        <Field label="Password baru" name="password" type="password" autoComplete="new-password" minLength={10} hint={passwordHint} required autoFocus />
        <ErrorText error={reset.error} />
        <Button type="submit" className="w-full" disabled={reset.isPending}>
          Simpan password
        </Button>
      </form>
      <Link to="/lupa-password" className={linkClass}>
        Minta link baru
      </Link>
    </AuthCard>
  );
}

export function InvitePage() {
  const token = useLinkToken();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [accepted, setAccepted] = useState(false);
  const info = useQuery({
    queryKey: ['invite', token],
    queryFn: () => api<{ email: string }>('POST', '/auth/invite-info', { token }),
    enabled: !accepted,
  });
  const accept = useMutation({
    mutationFn: (body: Record<string, string>) => api<{ user: Me }>('POST', '/auth/accept-invite', { token, ...newAccount(body) }),
    onSuccess: ({ user }) => {
      setAccepted(true);
      client.setQueryData(['me'], user);
      navigate('/dasbor', { replace: true });
    },
  });
  if (info.isPending) return null;
  if (info.error) {
    return (
      <AuthCard title="Link tidak bisa dibuka">
        <div className="space-y-4">
          <ErrorText error={info.error} />
          <Link to="/masuk" className={linkClass}>
            Ke halaman masuk
          </Link>
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Buat akunmu">
      <form className="space-y-4" onSubmit={(e) => accept.mutate(values(e))}>
        <Field label="Email" type="email" autoComplete="username" value={info.data.email} readOnly disabled />
        <NewAccountFields />
        <ErrorText error={accept.error} />
        <Button type="submit" className="w-full" disabled={accept.isPending}>
          Buat akun
        </Button>
      </form>
    </AuthCard>
  );
}
