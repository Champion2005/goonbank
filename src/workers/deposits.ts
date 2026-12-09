import type { AppConfig } from '../config.js';
import { normalizeWalletRef, type ClodClientLike } from '../clod.js';
import type { GoonBankDB } from '../db.js';

export interface DepositPollResult {
  checked: number;
  ingested: number;
  ingestedAmount: number;
  seeded: number;
  seededAmount: number;
  repayments: number;
  repaymentsAmount: number;
  garnishments: number;
  garnishmentsAmount: number;
  genesisResetDetected?: boolean;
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
const REPAY_MEMO_REGEX = /^\[?\s*(repay|loan[\s_-]*repay|payback)\s*\]?(\b|:|-|$)/i;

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

export function isRepaymentMemo(memo?: string | null): boolean {
  const trimmed = (memo ?? '').trim();
  return Boolean(trimmed && REPAY_MEMO_REGEX.test(trimmed));
}

export async function pollDepositsOnce(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'> & {
    treasuryOwners?: string[];
    defaultOutageGraceMs?: number;
  };
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<DepositPollResult> {
  const { db, clod, config, now = new Date(), logger = console } = deps;
  const graceMs = config.defaultOutageGraceMs ?? 30 * 60 * 1000;
  const outageGraceActive = clod.isOutageGraceActive?.(graceMs, now) ?? false;

  // Ensure any overdue loans flip to 'defaulted' before routing incoming deposits,
  // unless Clod is in an outage / post-outage recovery grace window.
  if (!outageGraceActive) {
    const defaulted = db.processOverdueLoans(now);
    for (const d of defaulted) {
      logger.warn(
        `[loans] Loan #${d.loanId} (${d.clodOwner}) defaulted past 7d deadline: seized=${d.seizedCollateral}, remainingOwed=${d.remainingOwed}`,
      );
    }
  }

  const entries = await clod.getEntries();

  // Genesis reset guard: pause ingestion if Clod's max numeric entry ID suddenly dropped.
  let maxNumericId = 0;
  for (const e of entries) {
    const num = typeof e.id === 'number' ? e.id : /^\d+$/.test(String(e.id)) ? Number(e.id) : 0;
    if (num > maxNumericId) maxNumericId = num;
  }
  if (maxNumericId > 0) {
    const guard = db.checkAndAdvanceMaxEntryId(maxNumericId);
    if (guard.genesisResetDetected) {
      logger.warn(
        `[deposits] GENESIS RESET DETECTED: Clod max entry id (${maxNumericId}) dropped below previous high-water mark (${guard.previousMaxId}) — pausing deposit ingestion until ledger reset.`,
      );
      return {
        checked: entries.length,
        ingested: 0,
        ingestedAmount: 0,
        seeded: 0,
        seededAmount: 0,
        repayments: 0,
        repaymentsAmount: 0,
        garnishments: 0,
        garnishmentsAmount: 0,
        genesisResetDetected: true,
      };
    }
  }

  let ingested = 0;
  let ingestedAmount = 0;
  let seeded = 0;
  let seededAmount = 0;
  let repayments = 0;
  let repaymentsAmount = 0;
  let garnishments = 0;
  let garnishmentsAmount = 0;

  const bankOwnerLower = config.bankClodOwner.toLowerCase();
  const bankWalletLower = config.bankWalletName.toLowerCase();

  // Process chronologically (oldest first) so repayments/deposits apply in exact ledger order.
  const orderedEntries = [...entries].sort((a, b) => Number(a.ts) - Number(b.ts));

  for (const entry of orderedEntries) {
    const to = normalizeWalletRef(entry.to);
    const from = normalizeWalletRef(entry.from);

    if (to.owner.toLowerCase() !== bankOwnerLower) continue;
    if (to.name.toLowerCase() !== bankWalletLower) continue;
    // Only ignore exact same-wallet self-transfers; allow the owner's other wallets to seed or deposit.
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

    // Partner sweep transfers (e.g., from clodstreet@Champion with memo "... [for:<discordId>]")
    // credit the target user rather than the bank owner's personal account.
    let creditOwner = from.owner;
    if (
      from.owner.toLowerCase() === bankOwnerLower &&
      from.name.toLowerCase() !== bankWalletLower &&
      typeof entry.memo === 'string'
    ) {
      const forMatch = entry.memo.match(/\[for:([^\]]+)\]/i);
      if (forMatch && forMatch[1]) {
        creditOwner = forMatch[1].trim();
      }
    }

    const outcome = db.ingestIncomingTransfer({
      clodOwner: creditOwner,
      clodEntryId: entryId,
      amount: entry.amount,
      isRepaymentMemo: isRepaymentMemo(entry.memo),
      createdAt: entry.ts,
    });

    if (outcome.action === 'skip') continue;

    if (outcome.action === 'deposited') {
      ingested += 1;
      ingestedAmount += outcome.amount;
      logger.info(
        `[deposits] Ingested deposit entry=${entryId} from=${from.owner} amount=${outcome.amount}`,
      );
    } else if (outcome.action === 'repaid') {
      repayments += 1;
      repaymentsAmount += outcome.applied;
      if (outcome.excessDeposited > 0) {
        ingested += 1;
        ingestedAmount += outcome.excessDeposited;
      }
      logger.info(
        `[loans] Repayment entry=${entryId} loan=#${outcome.loanId} from=${from.owner} applied=${outcome.applied} closed=${outcome.loanClosed} excessDeposited=${outcome.excessDeposited}`,
      );
    } else if (outcome.action === 'garnished') {
      garnishments += 1;
      garnishmentsAmount += outcome.applied;
      if (outcome.excessDeposited > 0) {
        ingested += 1;
        ingestedAmount += outcome.excessDeposited;
      }
      logger.warn(
        `[loans] Auto-garnished entry=${entryId} defaulted loan=#${outcome.loanId} from=${from.owner} applied=${outcome.applied} closed=${outcome.loanClosed} excessDeposited=${outcome.excessDeposited}`,
      );
    }
  }

  return {
    checked: entries.length,
    ingested,
    ingestedAmount,
    seeded,
    seededAmount,
    repayments,
    repaymentsAmount,
    garnishments,
    garnishmentsAmount,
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
      status.processedTotal += result.ingested + result.repayments + result.garnishments;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      status.lastError = message;
      if (!message.includes('circuit open')) {
        logger.error(`[deposits] Poll failed: ${message}`);
      }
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
