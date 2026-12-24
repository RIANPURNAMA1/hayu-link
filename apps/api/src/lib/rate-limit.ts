import { RateLimiterMemory } from 'rate-limiter-flexible';
import { AppError } from './errors';

// Di memori: cukup selama API berjalan satu proses.
const MINUTE = 60;
export const limiters = {
  loginPerAccount: new RateLimiterMemory({ points: 5, duration: 15 * MINUTE }),
  loginPerIp: new RateLimiterMemory({ points: 50, duration: 15 * MINUTE }),
  forgotPerEmail: new RateLimiterMemory({ points: 3, duration: 60 * MINUTE }),
  forgotPerIp: new RateLimiterMemory({ points: 20, duration: 60 * MINUTE }),
  verifyPerUser: new RateLimiterMemory({ points: 5, duration: 60 * MINUTE }),
  signupPerIp: new RateLimiterMemory({ points: 10, duration: 60 * MINUTE }),
  reportPerIp: new RateLimiterMemory({ points: 10, duration: 60 * MINUTE }),
  tokenPerIp: new RateLimiterMemory({ points: 50, duration: 15 * MINUTE }),
};

export async function consume(limiter: RateLimiterMemory, key: string) {
  try {
    await limiter.consume(key);
  } catch {
    throw new AppError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.');
  }
}
