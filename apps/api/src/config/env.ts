import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';

loadEnv({ path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')] });

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DTK_DATABASE_URL: z.string().optional(),
  DTK_BASE_URL: z.string().url().default('http://localhost:8000'),
  DTK_API_KEY: z.string().optional(),
  JWT_SECRET: z.string().min(16).default('dev-only-change-me-please-32chars'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  REPORT_TIMEZONE: z.string().default('Asia/Ho_Chi_Minh'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@local.test'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('admin12345'),
  ALERT_WEBHOOK_URL: z.string().url().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  // Serverless platforms must not run the in-process cron scheduler.
  ENABLE_SCHEDULER: z
    .enum(['true', 'false'])
    .default(process.env.VERCEL ? 'false' : 'true'),
  // Postgres pool size per process; keep it small behind a pooler (Neon/pgBouncer).
  DB_POOL_MAX: z.coerce.number().int().positive().default(process.env.VERCEL ? 3 : 10),
});

export type Env = z.infer<typeof EnvSchema>;

export const env: Env = EnvSchema.parse(process.env);

export const isProduction = env.NODE_ENV === 'production';
