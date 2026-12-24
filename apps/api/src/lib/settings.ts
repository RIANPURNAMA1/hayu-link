import { db, PLANS, type Plan, type PlanCode, type Prisma } from '@hayuk/db';

export type Plans = Record<PlanCode, Plan>;
export interface Bank {
  name: string;
  account: string;
  holder: string;
}

/** Harga dan batas yang berlaku: yang disimpan Super Admin, atau bawaan dari packages/db/src/plans.ts. */
export async function getPlans(tx: Prisma.TransactionClient = db): Promise<Plans> {
  const plans = { ...PLANS };
  for (const row of await tx.planSetting.findMany()) plans[row.code] = { ...plans[row.code], ...row };
  return plans;
}

/** Rekening tujuan transfer, hanya diatur Super Admin. Null berarti paket berbayar belum bisa dipesan. */
export async function getBank(tx: Prisma.TransactionClient = db): Promise<Bank | null> {
  const row = await tx.paymentSetting.findUnique({ where: { id: 1 } });
  return row?.bankAccount ? { name: row.bankName, account: row.bankAccount, holder: row.bankHolder } : null;
}
