import type { PlanCode, User } from '@prisma/client';

export interface Plan {
  code: PlanCode;
  name: string;
  tagline: string;
  /** Harga dalam rupiah. */
  monthly: number;
  yearly: number;
  linksPerDay: number;
  /** Seberapa jauh ke belakang analitik bisa dilihat. */
  historyDays: number;
  csv: boolean;
}

/** Isi dan harga bawaan. Super Admin bisa menggantinya dari halaman Pengaturan; yang berlaku dibaca lewat getPlans di apps/api. */
export const PLANS: Record<PlanCode, Plan> = {
  FREE: { code: 'FREE', name: 'Gratis', tagline: 'Untuk pemakaian pribadi', monthly: 0, yearly: 0, linksPerDay: 10, historyDays: 30, csv: false },
  PRO: { code: 'PRO', name: 'Pro', tagline: 'Untuk kreator dan toko online', monthly: 39_000, yearly: 390_000, linksPerDay: 100, historyDays: 180, csv: true },
  BISNIS: { code: 'BISNIS', name: 'Bisnis', tagline: 'Untuk tim dengan banyak kampanye', monthly: 99_000, yearly: 990_000, linksPerDay: 500, historyDays: 395, csv: true },
};

type PlanFields = Pick<User, 'role' | 'plan' | 'planExpiresAt'>;

/** Paket yang berlaku saat ini. Paket yang habis otomatis kembali ke Gratis; admin selalu memakai batas tertinggi. */
export function activePlan(user: PlanFields, plans: Record<PlanCode, Plan>, now = new Date()): Plan {
  if (user.role !== 'USER') return plans.BISNIS;
  return user.planExpiresAt && user.planExpiresAt <= now ? plans.FREE : plans[user.plan];
}

/** Masa berlaku setelah membeli `months` bulan. Sisa paket lama dikonversi menurut harga bulanannya. */
export function extendPlan(user: PlanFields, plan: PlanCode, months: number, plans: Record<PlanCode, Plan>, now = new Date()): Date {
  const left = user.plan !== 'FREE' && user.planExpiresAt ? Math.max(0, user.planExpiresAt.getTime() - now.getTime()) : 0;
  const until = new Date(now.getTime() + (left * plans[user.plan].monthly) / plans[plan].monthly);
  const day = until.getUTCDate();
  until.setUTCMonth(until.getUTCMonth() + months);
  // 31 Januari + 1 bulan menjadi akhir Februari, bukan awal Maret.
  if (until.getUTCDate() !== day) until.setUTCDate(0);
  return until;
}
