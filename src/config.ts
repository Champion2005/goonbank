import fs from 'node:fs';
import path from 'node:path';

export type WithdrawalOrder = 'LIFO' | 'FIFO';
export type WithdrawalRequestDirection = 'auto' | 'from_bank' | 'to_bank';

export interface LoanConfig {
  dailyRateBps: number;
  defaultDailyRateBps: number;
  termDays: number;
  uncollateralizedCap: number;
  collateralMultiplier: number;
  poolUtilizationCap: number;
  minAmount: number;
}

export interface DiscordOAuthConfig {
  clientId: string | null;
  clientSecret: string | null;
  requiredGuildIds: string[];
  redirectUri: string;
  adminIds: string[];
  sessionSecret: string | null;
}

export interface AppConfig {
  clodApiBaseUrl: string;
  clodApiToken: string;
  bankClodOwner: string;
  bankWalletName: string;
  treasuryOwners: string[];
  withdrawalOrder: WithdrawalOrder;
  withdrawalRequestDirection: WithdrawalRequestDirection;
  pollIntervalMs: number;
  loanInterestTickMs: number;
  defaultOutageGraceMs: number;
  loans: LoanConfig;
  discord: DiscordOAuthConfig;
  bridgeSecret: string | null;
  dbPath: string;
  port: number;
  host: string;
}

function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envPath);
    } catch {
      // Ignore malformed/unreadable local .env; process.env still applies.
    }
  }
}

function parsePositiveInt(
  raw: string | undefined,
  name: string,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid ${name}: expected integer in [${min}, ${max}], got "${raw}"`);
  }
  return parsed;
}

function parseNumberInRange(
  raw: string | undefined,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid ${name}: expected number in [${min}, ${max}], got "${raw}"`);
  }
  return parsed;
}

export const DEFAULT_LOAN_CONFIG: LoanConfig = {
  dailyRateBps: 1200, // 12% effective daily rate, compounded continuously during 7-day term
  defaultDailyRateBps: 10000, // 100% effective daily rate, compounded continuously after 7-day term if unpaid
  termDays: 7,
  uncollateralizedCap: 50_000,
  collateralMultiplier: 5,
  poolUtilizationCap: 0.75,
  minAmount: 1,
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env === process.env) {
    loadDotEnvIfPresent();
  }

  const rawBaseUrl = (env.CLOD_API_BASE_URL ?? 'https://clod.boratto.ca').trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawBaseUrl);
  } catch {
    throw new Error(`Invalid CLOD_API_BASE_URL: "${rawBaseUrl}"`);
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(`Invalid CLOD_API_BASE_URL protocol: "${parsedUrl.protocol}"`);
  }
  const clodApiBaseUrl = rawBaseUrl.replace(/\/+$/, '');

  const clodApiToken = (env.CLOD_API_TOKEN ?? '').trim();
  if (env.STRICT_CONFIG === 'true' && !clodApiToken) {
    throw new Error('CLOD_API_TOKEN is required when STRICT_CONFIG=true');
  }

  const bankClodOwner = (env.BANK_CLOD_OWNER ?? '673358575506292746').trim();
  if (!bankClodOwner) {
    throw new Error('BANK_CLOD_OWNER must not be empty');
  }

  const bankWalletName = (env.BANK_WALLET_NAME ?? 'goonbank').trim();
  if (!bankWalletName) {
    throw new Error('BANK_WALLET_NAME must not be empty');
  }

  const treasuryOwners = (env.TREASURY_OWNERS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const rawOrder = (env.WITHDRAWAL_ORDER ?? 'LIFO').trim().toUpperCase();
  if (rawOrder !== 'LIFO' && rawOrder !== 'FIFO') {
    throw new Error(`Invalid WITHDRAWAL_ORDER: expected "LIFO" or "FIFO", got "${env.WITHDRAWAL_ORDER}"`);
  }

  const rawDir = (env.WITHDRAWAL_REQUEST_DIRECTION ?? 'auto').trim().toLowerCase();
  if (rawDir !== 'auto' && rawDir !== 'from_bank' && rawDir !== 'to_bank') {
    throw new Error(
      `Invalid WITHDRAWAL_REQUEST_DIRECTION: expected "auto", "from_bank", or "to_bank", got "${env.WITHDRAWAL_REQUEST_DIRECTION}"`,
    );
  }

  const pollIntervalMs = parsePositiveInt(env.POLL_INTERVAL_MS, 'POLL_INTERVAL_MS', 10_000, 1_000);
  const loanInterestTickMs = parsePositiveInt(
    env.LOAN_INTEREST_TICK_MS,
    'LOAN_INTEREST_TICK_MS',
    pollIntervalMs,
    1_000,
  );
  const defaultOutageGraceMs = parsePositiveInt(
    env.DEFAULT_OUTAGE_GRACE_MS,
    'DEFAULT_OUTAGE_GRACE_MS',
    30 * 60 * 1000,
    0,
  );
  const port = parsePositiveInt(env.PORT, 'PORT', 3_000, 1, 65_535);
  const host = (env.HOST ?? '0.0.0.0').trim() || '0.0.0.0';
  const dbPath = (env.DB_PATH ?? '/data/goonbank.db').trim() || '/data/goonbank.db';

  const loans: LoanConfig = {
    dailyRateBps: parsePositiveInt(
      env.LOAN_DAILY_RATE_BPS,
      'LOAN_DAILY_RATE_BPS',
      DEFAULT_LOAN_CONFIG.dailyRateBps,
      1,
      100_000,
    ),
    defaultDailyRateBps: parsePositiveInt(
      env.LOAN_DEFAULT_DAILY_RATE_BPS,
      'LOAN_DEFAULT_DAILY_RATE_BPS',
      DEFAULT_LOAN_CONFIG.defaultDailyRateBps,
      1,
      100_000,
    ),
    termDays: parsePositiveInt(
      env.LOAN_TERM_DAYS,
      'LOAN_TERM_DAYS',
      DEFAULT_LOAN_CONFIG.termDays,
      1,
      365,
    ),
    uncollateralizedCap: parseNumberInRange(
      env.LOAN_UNCOLLATERALIZED_CAP,
      'LOAN_UNCOLLATERALIZED_CAP',
      DEFAULT_LOAN_CONFIG.uncollateralizedCap,
      0,
      1e12,
    ),
    collateralMultiplier: parseNumberInRange(
      env.LOAN_COLLATERAL_MULTIPLIER,
      'LOAN_COLLATERAL_MULTIPLIER',
      DEFAULT_LOAN_CONFIG.collateralMultiplier,
      1,
      1000,
    ),
    poolUtilizationCap: parseNumberInRange(
      env.LOAN_POOL_UTILIZATION_CAP,
      'LOAN_POOL_UTILIZATION_CAP',
      DEFAULT_LOAN_CONFIG.poolUtilizationCap,
      0.01,
      1,
    ),
    minAmount: parseNumberInRange(
      env.LOAN_MIN_AMOUNT,
      'LOAN_MIN_AMOUNT',
      DEFAULT_LOAN_CONFIG.minAmount,
      0.01,
      1e12,
    ),
  };

  const discordClientId = env.DISCORD_CLIENT_ID?.trim() || null;
  const discordClientSecret = env.DISCORD_CLIENT_SECRET?.trim() || null;
  const discordRequiredGuildIds = (env.DISCORD_REQUIRED_GUILD_ID ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const publicBaseUrl = (env.PUBLIC_BASE_URL ?? 'https://goonbank.apatel.xyz')
    .trim()
    .replace(/\/+$/, '');
  const discordRedirectUri = (
    env.DISCORD_REDIRECT_URI?.trim() || `${publicBaseUrl}/auth/discord/callback`
  );
  const rawAdmins = (env.DISCORD_ADMIN_IDS ?? bankClodOwner)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const sessionSecret = env.SESSION_SECRET?.trim() || null;
  const bridgeSecret = env.GOONBANK_BRIDGE_SECRET?.trim() || null;

  return {
    clodApiBaseUrl,
    clodApiToken,
    bankClodOwner,
    bankWalletName,
    treasuryOwners,
    withdrawalOrder: rawOrder,
    withdrawalRequestDirection: rawDir,
    pollIntervalMs,
    loanInterestTickMs,
    defaultOutageGraceMs,
    loans,
    discord: {
      clientId: discordClientId,
      clientSecret: discordClientSecret,
      requiredGuildIds: discordRequiredGuildIds,
      redirectUri: discordRedirectUri,
      adminIds: rawAdmins,
      sessionSecret,
    },
    bridgeSecret,
    dbPath,
    port,
    host,
  };
}
