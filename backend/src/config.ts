import { existsSync } from 'node:fs';

if (existsSync('.env')) {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* ignore */
  }
}

const env = process.env;

export interface Config {
  port: number;
  nodeEnv: string;
  publicUrl: string;
  databaseUrl: string | null;
  jwtSecret: string;
  adminToken: string | null;
  revenueCatWebhookAuth: string | null;
  revenueCatSecretKey: string | null;
  premiumEntitlement: string;
  /** where the generated single-file language packs are cached */
  packsDir: string;
  appName: string;
  companyName: string;
  companyAddress: string;
  contactEmail: string;
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const cfg: Config = {
    port: Number(env.PORT ?? 3000),
    nodeEnv,
    publicUrl: (env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
    databaseUrl: env.DATABASE_URL?.trim() || null,
    jwtSecret: env.JWT_SECRET ?? 'dev-only-secret-dev-only-secret-dev-only',
    adminToken: env.ADMIN_TOKEN?.trim() || null,
    revenueCatWebhookAuth: env.REVENUECAT_WEBHOOK_AUTH?.trim() || null,
    revenueCatSecretKey: env.REVENUECAT_SECRET_KEY?.trim() || null,
    premiumEntitlement: env.PREMIUM_ENTITLEMENT ?? 'premium',
    packsDir: env.PACKS_DIR ?? './data/packs',
    appName: env.APP_NAME ?? 'NoRot',
    companyName: env.COMPANY_NAME ?? 'Your Company Name',
    companyAddress: env.COMPANY_ADDRESS ?? 'Your address',
    contactEmail: env.CONTACT_EMAIL ?? 'support@example.com',
    ...overrides,
  };
  if (cfg.nodeEnv === 'production') {
    if (cfg.jwtSecret.length < 32 || cfg.jwtSecret.startsWith('dev-') || cfg.jwtSecret.startsWith('change-me')) {
      throw new Error('JWT_SECRET must be a long random string in production');
    }
    if (!cfg.databaseUrl) throw new Error('DATABASE_URL is required in production');
  }
  if (cfg.adminToken && cfg.adminToken.length < 16) {
    throw new Error('ADMIN_TOKEN must be at least 16 characters (or leave it empty to disable admin endpoints)');
  }
  return cfg;
}
