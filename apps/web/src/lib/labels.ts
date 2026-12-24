import type { Order, PlanCode, ReportReason, Role } from './api';

export const planLabel: Record<PlanCode, string> = { FREE: 'Gratis', PRO: 'Pro', BISNIS: 'Bisnis' };

export const roleLabel: Record<Role, string> = { USER: 'Pengguna', ADMIN: 'Admin', SUPER_ADMIN: 'Super Admin' };

export const orderLabel: Record<Order['status'], [label: string, className: string]> = {
  PENDING: ['Menunggu transfer', 'bg-amber-50 text-amber-800'],
  WAITING: ['Sedang dicek', 'bg-brand-light text-brand-dark'],
  PAID: ['Lunas', 'bg-green-50 text-green-800'],
  REJECTED: ['Belum terkonfirmasi', 'bg-red-50 text-red-700'],
  CANCELED: ['Dibatalkan', 'bg-slate-100 text-slate-600'],
};

export const reasonLabel: Record<ReportReason, string> = {
  PHISHING: 'Penipuan atau pencurian data',
  MALWARE: 'Virus atau aplikasi berbahaya',
  SPAM: 'Spam',
  ILLEGAL: 'Konten melanggar hukum',
  OTHER: 'Lainnya',
};
