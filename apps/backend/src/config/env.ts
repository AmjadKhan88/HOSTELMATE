import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const booleanFromString = z
  .string()
  .optional()
  .transform((value) => value === 'true' || value === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI must point to a MongoDB replica set such as MongoDB Atlas'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .default('dev-only-access-secret-change-me-before-production'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:8081,http://localhost:19006,exp://127.0.0.1:8081'),
  PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),
  APP_LINK_BASE: z.string().url().default('https://hostelmate.app/join'),
  APP_TIMEZONE: z.string().default('Asia/Karachi'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  UPLOAD_DRIVER: z.enum(['auto', 'cloudinary', 'local']).default('auto'),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('HostelMate <no-reply@hostelmate.app>'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ENABLE_DEADLINE_JOB: booleanFromString,
  PUSH_ENABLED: booleanFromString,
  RATE_LIMIT_DISABLED: booleanFromString,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  const secret = raw.JWT_ACCESS_SECRET;
  if (secret.includes('dev-only') || secret.includes('change-me') || secret.length < 40) {
    // eslint-disable-next-line no-console
    console.error('Refusing to start: set a strong JWT_ACCESS_SECRET in production.');
    process.exit(1);
  }
  if (raw.RATE_LIMIT_DISABLED) {
    // eslint-disable-next-line no-console
    console.error('Refusing to start: RATE_LIMIT_DISABLED must be false in production.');
    process.exit(1);
  }
}

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  isDevelopment: raw.NODE_ENV === 'development',
  corsOrigins: raw.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  limitDisabled: raw.RATE_LIMIT_DISABLED || raw.NODE_ENV === 'test',
  deadlineJobEnabled:
    raw.NODE_ENV === 'development' || raw.NODE_ENV === 'production' ? raw.ENABLE_DEADLINE_JOB : false,
  pushEnabled: raw.NODE_ENV === 'test' ? false : raw.PUSH_ENABLED,
  cloudinaryEnabled: Boolean(
    raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET,
  ),
  uploadDriver:
    raw.UPLOAD_DRIVER === 'auto'
      ? raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET
        ? ('cloudinary' as const)
        : ('local' as const)
      : raw.UPLOAD_DRIVER,
};

export type AppEnv = typeof env;
