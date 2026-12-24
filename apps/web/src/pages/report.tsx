import { useMutation } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { PublicPage } from '../components/public';
import { Button, ErrorText, Field } from '../components/ui';
import { api } from '../lib/api';
import { useConfig } from '../lib/config';
import { reasonLabel } from '../lib/labels';

export function ReportPage() {
  const host = useConfig().data?.shortHost;
  const report = useMutation({ mutationFn: (body: object) => api('POST', '/reports', body) });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    report.mutate(Object.fromEntries(new FormData(e.currentTarget)));
  }
  if (report.isSuccess) {
    return (
      <PublicPage title="Laporan terkirim">
        <p role="status" className="text-ink-soft">
          Terima kasih. Kami akan memeriksanya dan memblokir link itu jika terbukti melanggar.
        </p>
      </PublicPage>
    );
  }
  return (
    <PublicPage title="Laporkan link berbahaya">
      <p className="text-ink-soft">Jangan masukkan password, kode OTP, atau data kartu di halaman yang mencurigakan.</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <Field label="Alamat link" name="link" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={host && `${host}/contoh`} required />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">Apa masalahnya?</legend>
          {Object.entries(reasonLabel).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3 text-sm sm:min-h-9">
              <input type="radio" name="reason" value={value} required className="h-5 w-5 accent-brand" />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="block text-sm font-medium text-ink">
          Penjelasan (opsional)
          <textarea name="note" rows={4} maxLength={1000} className="mt-1.5 w-full rounded-xl border border-slate-300 p-3.5 text-base font-normal text-ink sm:text-sm" />
        </label>
        <Field label="Emailmu (opsional)" name="reporterEmail" type="email" autoComplete="email" hint="Hanya dipakai jika kami perlu bertanya soal laporan ini." />
        <ErrorText error={report.error} />
        <Button type="submit" disabled={report.isPending}>
          Kirim laporan
        </Button>
      </form>
    </PublicPage>
  );
}
