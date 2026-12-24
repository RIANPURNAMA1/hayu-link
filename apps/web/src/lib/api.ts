export type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type PlanCode = 'FREE' | 'PRO' | 'BISNIS';
export interface Plan {
  code: PlanCode;
  name: string;
  tagline: string;
  monthly: number;
  yearly: number;
  linksPerDay: number;
  historyDays: number;
  csv: boolean;
}
export interface Me {
  id: number;
  email: string;
  name: string;
  role: Role;
  plan: Plan;
  /** Kosong berarti tanpa batas waktu, atau paket Gratis. */
  planExpiresAt: string | null;
  /** Belum boleh membuat link sebelum link di emailnya dibuka. */
  mustVerifyEmail: boolean;
}
export interface AdminUser extends Omit<Me, 'plan' | 'mustVerifyEmail'> {
  emailVerifiedAt: string | null;
  plan: PlanCode;
  status: 'ACTIVE' | 'DISABLED';
  createdAt: string;
}
export interface Invite {
  id: number;
  email: string;
  role: Role;
  expiresAt: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = '',
  ) {
    super(message);
  }
}

export async function api<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Periksa koneksi internetmu.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.message ?? 'Server sedang bermasalah. Coba lagi.', data?.error?.code);
  return data as T;
}

export type LinkState = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'DISABLED' | 'ARCHIVED' | 'BLOCKED';
export interface ShortLink {
  id: number;
  slug: string;
  shortUrl: string;
  targetUrl: string;
  title: string | null;
  hasPassword: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  state: LinkState;
  blockedReason: string | null;
  clickCount: number;
  createdAt: string;
}
export interface LinkChange {
  id: number;
  oldUrl: string;
  newUrl: string;
  createdAt: string;
}
export interface Counts {
  clicks: number;
  visitors: number;
}
export type Ranked = Counts & { name: string | null };
export interface Stats {
  from: string;
  to: string;
  current: Counts;
  previous: Counts;
  daily: (Counts & { day: string })[];
  hourly: (Counts & { hour: number })[];
  sources: Ranked[];
  countries: Ranked[];
  cities: Ranked[];
  devices: Ranked[];
  os: Ranked[];
  browsers: Ranked[];
}
export type Overview = Stats & { topLinks: (Pick<ShortLink, 'id' | 'slug' | 'title' | 'state'> & { clicks: number })[] };

export interface Config {
  plans: Plan[];
  signupOpen: boolean;
  googleLogin: boolean;
  paymentReady: boolean;
  businessName: string;
  supportEmail: string | null;
  /** Google Analytics untuk situs ini. Hanya dimuat setelah pengunjung mengizinkan. */
  analyticsId: string | null;
  shortHost: string;
}
export interface Order {
  id: number;
  plan: PlanCode;
  months: number;
  amount: number;
  uniqueCode: number;
  status: 'PENDING' | 'WAITING' | 'PAID' | 'REJECTED' | 'CANCELED';
  note: string | null;
  createdAt: string;
  paidAt: string | null;
  payBefore: string;
}
export interface Billing {
  plan: Plan;
  linksUsed: number;
  bank: { name: string; account: string; holder: string } | null;
  orders: Order[];
}
export type AdminOrder = Omit<Order, 'payBefore'> & {
  senderName: string | null;
  user: { name: string; email: string };
  approvedBy: { name: string } | null;
};
export interface Settings {
  plans: Plan[];
  bank: Billing['bank'];
  /** Pesanan yang belum dibayar atau belum dicek. */
  openOrders: number;
  changes: { id: number; field: string; oldValue: string; newValue: string; createdAt: string; user: { name: string } }[];
}
export interface Revenue {
  /** Bulan ini lebih dulu. */
  months: { month: string; PRO: number; BISNIS: number; total: number; orders: number }[];
  allTime: number;
  waiting: { total: number; orders: number };
  customers: { PRO: number; BISNIS: number };
}
export interface AdminLink {
  id: number;
  slug: string;
  targetUrl: string;
  state: LinkState;
  blockedReason: string | null;
  owner: string;
}
export type ReportReason = 'PHISHING' | 'MALWARE' | 'SPAM' | 'ILLEGAL' | 'OTHER';
export interface Report {
  id: number;
  reason: ReportReason;
  note: string | null;
  reporterEmail: string | null;
  createdAt: string;
  link: { id: number; slug: string; targetUrl: string; status: string; user: { email: string } };
}
