import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Page } from '../components/shell';
import { Button, cardClass, ErrorText, Field } from '../components/ui';
import { api, type Plan, type PlanCode, type Settings } from '../lib/api';
import { formatDateTime, formatNumber, formatRupiah } from '../lib/format';
import { planLabel } from '../lib/labels';

const FIELDS = {
  monthly: ['Harga per bulan', formatRupiah],
  yearly: ['Harga per tahun', formatRupiah],
  linksPerDay: ['Link baru per hari', formatNumber],
  historyDays: ['Riwayat analitik', (n: number) => `${n} hari`],
} as const;
type NumberKey = keyof typeof FIELDS;

/** Mengubah catatan seperti "PRO.monthly 39000 50000" menjadi kalimat. */
function describe(field: string, from: string, to: string) {
  if (field === 'bank') return { label: 'Rekening tujuan', from: from || 'belum ada', to: to || 'dikosongkan' };
  const [code, key] = field.split('.') as [PlanCode, NumberKey | 'csv'];
  const show = (value: string) => (key === 'csv' ? (value === 'true' ? 'ya' : 'tidak') : FIELDS[key][1](Number(value)));
  return { label: `${planLabel[code]}: ${key === 'csv' ? 'Unduh CSV' : FIELDS[key][0]}`, from: show(from), to: show(to) };
}

function useSave<T>(path: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: T) => api<Settings>('PUT', `/admin/settings/${path}`, body),
    onSuccess: (data) => {
      client.setQueryData(['settings'], data);
      for (const key of ['config', 'me', 'billing']) void client.invalidateQueries({ queryKey: [key] });
    },
  });
}

const Saved = () => (
  <p role="status" className="rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-800">
    Tersimpan dan sudah berlaku.
  </p>
);

type PlanValues = Record<NumberKey, number> & { csv: boolean };

function PlansForm({ plans }: { plans: Plan[] }) {
  const save = useSave<Record<string, PlanValues>>('plans');
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const body: Record<string, PlanValues> = {};
    const changes: string[] = [];
    for (const plan of plans) {
      const values = { csv: data.has(`${plan.code}.csv`) } as PlanValues;
      for (const key of Object.keys(FIELDS) as NumberKey[]) values[key] = Number(data.get(`${plan.code}.${key}`) ?? 0);
      body[plan.code] = values;
      for (const key of Object.keys(values) as (keyof PlanValues)[]) {
        if (values[key] === plan[key]) continue;
        const { label, from, to } = describe(`${plan.code}.${key}`, String(plan[key]), String(values[key]));
        changes.push(`${label}, dari ${from} menjadi ${to}`);
      }
    }
    if (changes.length && !confirm(`Simpan perubahan ini?\n\n${changes.join('\n')}`)) return;
    save.mutate(body);
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => (
          <fieldset key={plan.code} className={`${cardClass} min-w-0 space-y-4 p-4 sm:p-5`}>
            <legend className="float-left mb-4 w-full font-display text-xl font-semibold">{plan.name}</legend>
            {(Object.keys(FIELDS) as NumberKey[]).map((key) => {
              const price = key === 'monthly' || key === 'yearly';
              if (price && plan.code === 'FREE') return null;
              return (
                <Field
                  key={key}
                  label={price ? `${FIELDS[key][0]} (Rp)` : key === 'historyDays' ? 'Riwayat analitik (hari)' : FIELDS[key][0]}
                  name={`${plan.code}.${key}`}
                  type="number"
                  inputMode="numeric"
                  min={price ? 1000 : 1}
                  max={key === 'historyDays' ? 395 : undefined}
                  defaultValue={plan[key]}
                  required
                />
              );
            })}
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input type="checkbox" name={`${plan.code}.csv`} defaultChecked={plan.csv} className="h-5 w-5 accent-brand" />
              Bisa unduh CSV
            </label>
          </fieldset>
        ))}
      </div>
      <ErrorText error={save.error} />
      {save.isSuccess && <Saved />}
      <Button type="submit" disabled={save.isPending}>
        Simpan harga dan batas
      </Button>
    </form>
  );
}

function BankForm({ bank, openOrders }: Pick<Settings, 'bank' | 'openOrders'>) {
  const save = useSave<Record<string, unknown>>('bank');
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const next = body.account ? `${body.name} ${body.account} a.n. ${body.holder}` : 'Kosong, jadi paket berbayar tidak bisa dipesan';
    if (confirm(`Ganti rekening tujuan transfer?\n\n${next}`)) save.mutate(body);
  }
  return (
    <form onSubmit={submit} className={`${cardClass} space-y-4 p-4 sm:p-5`}>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Nama bank" name="name" maxLength={50} defaultValue={bank?.name} autoComplete="off" />
        <Field label="Nomor rekening" name="account" maxLength={50} inputMode="numeric" defaultValue={bank?.account} autoComplete="off" />
        <Field label="Nama pemilik rekening" name="holder" maxLength={100} defaultValue={bank?.holder} autoComplete="off" />
      </div>
      {!bank && <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">Rekening belum diisi, jadi paket berbayar belum bisa dipesan.</p>}
      {openOrders > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
          Ada {formatNumber(openOrders)} pesanan yang belum selesai. Pelanggannya mungkin sudah mencatat rekening lama, jadi tetap pantau rekening itu.
        </p>
      )}
      <ErrorText error={save.error} />
      {save.isSuccess && <Saved />}
      <Button type="submit" disabled={save.isPending}>
        Simpan rekening
      </Button>
    </form>
  );
}

function History({ changes }: Pick<Settings, 'changes'>) {
  if (!changes.length) return <p className={`${cardClass} p-5 text-ink-soft`}>Belum ada perubahan.</p>;
  return (
    <ul className={`${cardClass} divide-y divide-slate-200 text-sm`}>
      {changes.map((c) => {
        const { label, from, to } = describe(c.field, c.oldValue, c.newValue);
        return (
          <li key={c.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between sm:gap-6 sm:px-5">
            <p className="min-w-0 break-words">
              <span className="font-medium">{label}</span>
              <span className="block text-ink-soft">
                Dari {from} menjadi {to}
              </span>
            </p>
            <p className="shrink-0 text-ink-soft sm:text-right">
              {c.user.name}
              <span className="block">{formatDateTime(c.createdAt)}</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function SettingsPage() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('GET', '/admin/settings'), refetchOnWindowFocus: false });
  const data = settings.data;
  return (
    <Page title="Pengaturan">
      <ErrorText error={settings.error} />
      {data && (
        <>
          <section>
            <h2 className="text-lg font-semibold">Harga dan batas paket</h2>
            <p className="mb-4 mt-1 max-w-2xl text-sm text-ink-soft">
              Harga baru berlaku untuk pesanan berikutnya; pesanan yang sudah dibuat memakai harga lama. Batas link, riwayat, dan CSV langsung berlaku untuk semua pelanggan paket itu.
            </p>
            <PlansForm plans={data.plans} />
          </section>
          <section className="pt-4">
            <h2 className="mb-4 text-lg font-semibold">Rekening tujuan transfer</h2>
            <BankForm bank={data.bank} openOrders={data.openOrders} />
          </section>
          <section className="pt-4">
            <h2 className="mb-4 text-lg font-semibold">Riwayat perubahan</h2>
            <History changes={data.changes} />
          </section>
        </>
      )}
    </Page>
  );
}
