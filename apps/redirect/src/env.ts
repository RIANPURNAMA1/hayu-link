import { z } from 'zod';

export const env = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().min(1),
    WEB_URL: z.string().url().transform((u) => new URL(u).origin),
    REDIRECT_PORT: z.coerce.number().int().default(4200),
  })
  .parse(process.env);
