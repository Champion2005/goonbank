import type { AppConfig } from '../config.js';
import { normalizeWalletRef, type ClodClientLike } from '../clod.js';
import type { GoonBankDB } from '../db.js';

export interface DepositPollResult {
  checked: number;
  ingested: number;
  ingestedAmount: number;
  seeded: number;
  seededAmount: number;
}

export interface WorkerStatus {
  running: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  processedTotal: number;
}

export interface PollerHandle {
  stop(): void;
  getStatus(): WorkerStatus;
  triggerNow(): Promise<void>;
}

const SEED_MEMO_REGEX = /^\[?\s*seed\s*\]?(\b|:|-|$)/i;

export function isTreasurySeedEntry(params: {
  fromOwner: string;
  memo?: string | null;
  treasuryOwners?: string[];
}): boolean {
  const memo = (params.memo ?? '').trim();
  if (memo && SEED_MEMO_REGEX.test(memo)) {
    return true;
  }
  const owners = params.treasuryOwners ?? [];
  return owners.some((owner) => owner.toLowerCase() === params.fromOwner.toLowerCase());
}

export async function pollDepositsOnce(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'> & { treasuryOwners?: string[] };
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<DepositPollResult> {
  const { db, clod, config, logger = console } = deps;
  const entries = await clod.getEntries();

  let ingested = 0;
  let ingestedAmount = 0;
  let seeded = 0;
  let seededAmount = 0;
  const bankOwnerLower = config.bankClodOwner.toLowerCase();
  const bankWalletLower = config.bankWalletName.toLowerCase();

  for (const entry of entries) {
    const to = normalizeWalletRef(entry.to);
    const from = normalizeWalletRef(entry.from);

    if (to.owner.toLowerCase() !== bankOwnerLower) continue;
    if (to.name.toLowerCase() !== bankWalletLower) continue;
    // Only ignore exact same-wallet self-transfers; allow the owner's other wallets (e.g., personal wallet) to seed or deposit.
    if (
      from.owner.toLowerCase() === bankOwnerLower &&
      from.name.toLowerCase() === bankWalletLower
    ) {
      continue;
    }

    const entryId = String(entry.id);

    if (
      isTreasurySeedEntry({
        fromOwner: from.owner,
        memo: entry.memo,
        treasuryOwners: config.treasuryOwners,
      })
    ) {
      const insertedSeed = db.insertTreasurySeedIfNew({
        clodOwner: from.owner,
        clodEntryId: entryId,
        amount: entry.amount,
        memo: entry.memo,
        createdAt: entry.ts,
      });
      if (insertedSeed) {
        seeded += 1;
        seededAmount += entry.amount;
        logger.info(
          `[deposits] Recorded treasury seed entry=${entryId} from=${from.owner} amount=${entry.amount} memo=${JSON.stringify(entry.memo ?? '')}`,
        );
      }
      continue;
    }

    const inserted = db.insertDepositIfNew({
      clodOwner: from.owner,
      clodEntryId: entryId,
      amount: entry.amount,
      createdAt: entry.ts,
    });

    if (inserted) {
      ingested += 1;
      ingestedAmount += entry.amount;
      logger.info(
        `[deposits] Ingested deposit entry=${entryId} from=${from.owner} amount=${entry.amount}`,
      );
    }
  }

  return {
    checked: entries.length,
    ingested,
    ingestedAmount,
    seeded,
    seededAmount,
  };
}

export function startDepositPoller(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: AppConfig;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): PollerHandle {
  const { db, clod, config, logger = console } = deps;
  let inFlight = false;
  let stopped = false;

  const status: WorkerStatus = {
    running: true,
    lastRunAt: null,
    lastSuccessAt: null,
    lastError: null,
    processedTotal: 0,
  };

  const tick = async (): Promise<void> => {
    if (inFlight || stopped) return;
    inFlight = true;
    status.lastRunAt = new Date().toISOString();
    try {
      const result = await pollDepositsOnce({ db, clod, config, logger });
      status.lastSuccessAt = new Date().toISOString();
      status.lastError = null;
      status.processedTotal += result.ingested;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      status.lastError = message;
      logger.error(`[deposits] Poll failed: ${message}`);
    } finally {
      inFlight = false;
    }
  };

  void tick();
  const timer = setInterval(() => {
    void tick();
  }, config.pollIntervalMs);
  timer.unref?.();

  return {
    stop() {
      stopped = true;
      status.running = false;
      clearInterval(timer);
    },
    getStatus() {
      return { ...status };
    },
    async triggerNow() {
      await tick();
    },
  };
}
