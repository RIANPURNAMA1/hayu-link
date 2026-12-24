import nodemailer from 'nodemailer';
import { env } from '../env';
import { log } from './log';

const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    })
  : null;

/** Mengembalikan false bila email tidak terkirim; pemanggil yang memutuskan akibatnya. */
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  if (!transport) {
    // Isi email memuat token, jadi hanya boleh masuk log di komputer developer.
    if (env.NODE_ENV === 'development') log.info(`SMTP kosong. Email untuk ${to}:\n${text}`);
    else log.warn('SMTP belum diatur, email tidak dikirim');
    return false;
  }
  try {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject, text });
    return true;
  } catch (err) {
    log.error({ err }, 'gagal mengirim email');
    return false;
  }
}
