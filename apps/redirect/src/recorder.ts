import { createHmac, randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { db, wibDay, type Prisma } from '@hayuk/db';
import { locate } from './geo';
import { log } from './log';
import { clip, isBotAgent, parseAgent } from './visitor';

export interface RawClick {
  linkId: number;
  at: Date;
  ip: string;
  userAgent: string;
  referrerHost: string | null;
  utmSource: string | null;
}

const FLUSH_MS = 1000;
const FLUSH_SIZE = 100;
const BATCH = 500;
/** Batas memori kalau database mati lama. */
const MAX_QUEUE = 100_000;

const salts = new Map<string, string>();
async function saltFor(day: string) {
  let salt = salts.get(day);
  if (!salt) {
    // Disimpan di database supaya restart di tengah hari tidak menghitung ulang pengunjung.
    await db.dailySalt.createMany({ data: { day, salt: randomBytes(32).toString('hex') }, skipDuplicates: true });
    ({ salt } = await db.dailySalt.findUniqueOrThrow({ where: { day } }));
    salts.clear();
    salts.set(day, salt);
  }
  return salt;
}

async function toRow(click: RawClick): Promise<Prisma.ClickCreateManyInput> {
  const salt = await saltFor(wibDay(click.at));
  const { country, city } = locate(click.ip);
  return {
    linkId: click.linkId,
    clickedAt: click.at,
    visitorHash: createHmac('sha256', salt)
      .update(`${click.linkId}|${click.ip}|${click.userAgent}`)
      .digest('hex')
      .slice(0, 32),
    referrerHost: click.referrerHost,
    utmSource: click.utmSource,
    country,
    city: city && clip(city, 100),
    ...parseAgent(click.userAgent),
    isBot: isBotAgent(click.userAgent),
  };
}

async function write(batch: RawClick[]) {
  const rows: Prisma.ClickCreateManyInput[] = [];
  const counts = new Map<number, number>();
  for (const click of batch) {
    const row = await toRow(click);
    rows.push(row);
    if (!row.isBot) counts.set(click.linkId, (counts.get(click.linkId) ?? 0) + 1);
  }
  await db.$transaction([
    db.click.createMany({ data: rows }),
    // SQL langsung supaya updated_at tidak ikut berubah; urut id untuk menghindari deadlock.
    ...[...counts]
      .sort(([a], [b]) => a - b)
      .map(([id, n]) => db.$executeRaw`UPDATE links SET click_count = click_count + ${n} WHERE id = ${id}`),
  ]);
}

/** Antrean klik di memori yang ditulis berkelompok, supaya pengunjung tidak menunggu database. */
export class ClickRecorder {
  private queue: RawClick[] = [];
  private running: Promise<void> | null = null;
  /** Penulisan terakhir gagal; klik menumpuk di memori. */
  failing = false;
  private timer = setInterval(() => void this.flush(), FLUSH_MS).unref();

  constructor(private writeBatch = write) {}

  push(click: RawClick) {
    if (this.queue.length >= MAX_QUEUE) return;
    this.queue.push(click);
    if (this.queue.length === MAX_QUEUE) log.error('antrean klik penuh, klik baru tidak dicatat');
    if (this.queue.length >= FLUSH_SIZE && !this.failing) void this.flush();
  }

  /** Tidak pernah gagal: klik yang tidak tertulis tetap di antrean dan dicoba lagi. */
  flush(): Promise<void> {
    this.running ??= this.drain()
      .then(() => void (this.failing = false))
      .catch((err) => {
        this.failing = true;
        log.error({ err, menunggu: this.queue.length }, 'gagal menulis klik');
      })
      .finally(() => void (this.running = null));
    return this.running;
  }

  private async drain() {
    while (this.queue.length) {
      const batch = this.queue.slice(0, BATCH);
      await this.writeBatch(batch);
      this.queue.splice(0, batch.length);
    }
  }

  /** Dipanggil setelah server berhenti menerima permintaan. Mengembalikan jumlah klik yang gagal ditulis. */
  async close(retries = 5, delay = 1000) {
    clearInterval(this.timer);
    for (let i = 0; i < retries && this.queue.length; i++) {
      if (i) await sleep(delay);
      await this.flush();
    }
    return this.queue.length;
  }
}
