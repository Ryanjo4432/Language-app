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
  /** how many proxies (hosting provider, nginx) stand in front of the server; decides which client address is believed */
  trustProxy: number;
  databaseUrl: string | null;
  jwtSecret: string;
  adminToken: string | null;
  /** development only: a premium login that is created at start-up */
  testPremiumEmail: string | null;
  testPremiumPassword: string | null;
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
    trustProxy: Number(env.TRUST_PROXY?.trim() || (nodeEnv === 'production' ? 1 : 0)),
    databaseUrl: env.DATABASE_URL?.trim() || null,
    jwtSecret: env.JWT_SECRET ?? 'dev-only-secret-dev-only-secret-dev-only',
    adminToken: env.ADMIN_TOKEN?.trim() || null,
    testPremiumEmail: env.TEST_PREMIUM_EMAIL?.trim() || null,
    testPremiumPassword: env.TEST_PREMIUM_PASSWORD?.trim() || null,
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
    if (cfg.adminToken && /^dev-|change-me/.test(cfg.adminToken)) {
      throw new Error('ADMIN_TOKEN must be a long random string in production (or empty)');
    }
    if (!cfg.databaseUrl) throw new Error('DATABASE_URL is required in production');
  }
  if (!Number.isInteger(cfg.trustProxy) || cfg.trustProxy < 0) throw new Error('TRUST_PROXY must be 0, 1, 2 ...');
  if (cfg.adminToken && cfg.adminToken.length < 16) {
    throw new Error('ADMIN_TOKEN must be at least 16 characters (or leave it empty to disable admin endpoints)');
  }
  return cfg;
}
