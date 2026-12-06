import 'dotenv/config';
import { fileURLToPath } from 'node:url';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET ?? '',
  databaseUrl: process.env.DATABASE_URL ?? '',
  lockTtlMinutes: Number(process.env.LOCK_TTL_MINUTES ?? 10),
  // Where links in emails point (password reset). Defaults to the first allowed web origin.
  webUrl: process.env.WEB_URL ?? (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',')[0]!.trim(),
  // Transactional email through Resend (https://resend.com). Unset: emails are printed to the API log.
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  mailFrom: process.env.MAIL_FROM ?? 'Abyssinia Booking <no-reply@abyssiniabooking.com>',
  // Mock payments confirm bookings without money changing hands: never on unless asked for in production.
  paymentMockEnabled: (process.env.PAYMENT_MOCK_ENABLED ?? (process.env.NODE_ENV === 'production' ? 'false' : 'true')) === 'true',
  openApiSpecPath: fileURLToPath(new URL('../../../specs/openapi/api.yaml', import.meta.url)),
};

export function assertRuntimeConfig(): void {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    console.warn(
      '[config] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set — auth and DB routes will fail until configured.',
    );
  }
}
