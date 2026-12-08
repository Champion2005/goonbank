import fs from 'node:fs';
import path from 'node:path';

export type WithdrawalOrder = 'LIFO' | 'FIFO';
export type WithdrawalRequestDirection = 'auto' | 'from_bank' | 'to_bank';

export interface AppConfig {
  clodApiBaseUrl: string;
  clodApiToken: string;
  bankClodOwner: string;
  bankWalletName: string;
  withdrawalOrder: WithdrawalOrder;
  withdrawalRequestDirection: WithdrawalRequestDirection;
  pollIntervalMs: number;
  discordToken: string | null;
  discordClientId: string | null;
  discordGuildId: string | null;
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

  const bankClodOwner = (env.BANK_CLOD_OWNER ?? 'GoonBank').trim();
  if (!bankClodOwner) {
    throw new Error('BANK_CLOD_OWNER must not be empty');
  }

  const bankWalletName = (env.BANK_WALLET_NAME ?? 'wallet').trim();
  if (!bankWalletName) {
    throw new Error('BANK_WALLET_NAME must not be empty');
  }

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
  const port = parsePositiveInt(env.PORT, 'PORT', 3_000, 1, 65_535);
  const host = (env.HOST ?? '0.0.0.0').trim() || '0.0.0.0';
  const dbPath = (env.DB_PATH ?? '/data/goonbank.db').trim() || '/data/goonbank.db';

  const discordToken = env.DISCORD_TOKEN?.trim() || null;
  const discordClientId = env.DISCORD_CLIENT_ID?.trim() || null;
  const discordGuildId = env.DISCORD_GUILD_ID?.trim() || null;

  return {
    clodApiBaseUrl,
    clodApiToken,
    bankClodOwner,
    bankWalletName,
    withdrawalOrder: rawOrder,
    withdrawalRequestDirection: rawDir,
    pollIntervalMs,
    discordToken,
    discordClientId,
    discordGuildId,
    dbPath,
    port,
    host,
  };
}
