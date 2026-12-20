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
  wealthTaxRuns?: number;
  wealthTaxPassedThrough?: number;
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
const CS_REV_SHARE_MEMO_REGEX = /^(CS_REV_SHARE|XC_FEE_SHARE)\b/i;
const CS_TREASURY_SWEEP_MEMO_REGEX = /^CS_TREASURY_SWEEP(?:\s+(\S+))?/i;
const GB_TREASURY_TOPUP_MEMO_REGEX = /^GB_TREASURY_TOPUP\b/i;
const RESERVE_STAKE_MEMO_REGEX = /^RESERVE_STAKE\b/i;
const WEALTH_TAX_MEMO_REGEX = /wealth\s+tax/i;
const WEALTH_TAX_REFUND_MEMO_REGEX = /wealth\s+tax\s+refund/i;

export function isWealthTaxEntry(memo?: string | null): boolean {
  const trimmed = (memo ?? '').trim();
  return Boolean(trimmed && WEALTH_TAX_MEMO_REGEX.test(trimmed));
}

export function isWealthTaxRefundEntry(memo?: string | null): boolean {
  const trimmed = (memo ?? '').trim();
  return Boolean(trimmed && WEALTH_TAX_REFUND_MEMO_REGEX.test(trimmed));
}

function parseEntryTsMs(ts: string | number): number {
  if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
  const num = Number(ts);
  if (Number.isFinite(num)) return num < 1e12 ? num * 1000 : num;
  const parsed = Date.parse(ts);
  return Number.isFinite(parsed) ? parsed : 0;
}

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
  let wealthTaxRuns = 0;
  let wealthTaxPassedThrough = 0;

  const bankOwnerLower = config.bankClodOwner.toLowerCase();
  const bankWalletLower = config.bankWalletName.toLowerCase();

  let cachedPersonalWalletBalances: Map<string, number> | null = null;
  const getPersonalWalletBalances = async (): Promise<Map<string, number>> => {
    if (cachedPersonalWalletBalances) return cachedPersonalWalletBalances;
    const wallets = await clod.getWallets();
    const map = new Map<string, number>();
    for (const w of wallets) {
      if (!w.owner || typeof w.balance !== 'number' || !Number.isFinite(w.balance) || w.balance <= 0) {
        continue;
      }
      const wNameLower = w.name.trim().toLowerCase();
      const wOwnerLower = w.owner.toLowerCase();
      // Count strictly personal `wallet` balances per documented formula (exclude game/service banks)
      if (wNameLower !== 'wallet') {
        continue;
      }
      map.set(w.owner, (map.get(w.owner) ?? 0) + w.balance);
      if (wOwnerLower !== w.owner) {
        map.set(wOwnerLower, (map.get(wOwnerLower) ?? 0) + w.balance);
      }
    }
    cachedPersonalWalletBalances = map;
    return map;
  };

  // Process chronologically (oldest first) so repayments/deposits/wealth tax apply in exact ledger order.
  const orderedEntries = [...entries].sort((a, b) => parseEntryTsMs(a.ts) - parseEntryTsMs(b.ts));

  for (const entry of orderedEntries) {
    const to = normalizeWalletRef(entry.to);
    const from = normalizeWalletRef(entry.from);
    const fromIsBank =
      from.owner.toLowerCase() === bankOwnerLower && from.name.toLowerCase() === bankWalletLower;
    const toIsBank =
      to.owner.toLowerCase() === bankOwnerLower && to.name.toLowerCase() === bankWalletLower;

    // Ignore exact same-wallet self-transfers.
    if (fromIsBank && toIsBank) {
      continue;
    }

    const entryId = String(entry.id);

    // Ignore outgoing GoonBank -> ClodStreet auto-treasury top-ups (never a user withdrawal).
    if (fromIsBank && typeof entry.memo === 'string' && GB_TREASURY_TOPUP_MEMO_REGEX.test(entry.memo.trim())) {
      continue;
    }

    // Outgoing Clod 1% Wealth Tax entry from bank vault -> exact personal-threshold pass-through.
    if (fromIsBank && isWealthTaxEntry(entry.memo)) {
      if (!db.hasWealthTaxRun(entryId)) {
        const personalWalletBalances = await getPersonalWalletBalances();
        const taxRes = db.applyWealthTaxPassThrough({
          clodEntryId: entryId,
          bankTaxAmount: entry.amount,
          personalWalletBalances,
          createdAt: entry.ts,
        });
        if (taxRes.applied) {
          wealthTaxRuns += 1;
          wealthTaxPassedThrough = Math.round((wealthTaxPassedThrough + taxRes.passedThroughAmount) * 100) / 100;
          logger.info(
            `[wealth-tax] Processed entry=${entryId} date=${taxRes.runDate} bankTax=${taxRes.bankTaxAmount} passedThrough=${taxRes.passedThroughAmount} reserveAbsorbed=${taxRes.reserveAbsorbedAmount} depositorsTaxed=${taxRes.depositorsTaxed}`,
          );
        } else if (taxRes.duplicateForDate) {
          logger.warn(
            `[wealth-tax] Skipped duplicate same-day pass-through entry=${entryId} date=${taxRes.runDate} bankTax=${taxRes.bankTaxAmount} (already taxed on ${taxRes.runDate})`,
          );
        }
      }
      continue;
    }

    if (!toIsBank) continue;

    // ClodStreet auto-treasury excess sweep (CS_TREASURY_SWEEP <key>) -> record idempotently, NEVER a deposit!
    if (typeof entry.memo === 'string' && CS_TREASURY_SWEEP_MEMO_REGEX.test(entry.memo.trim())) {
      const tel = db.getClodStreetTreasuryTelemetry();
      const expectedWallet = (tel?.brokerWalletName ?? 'clodstreet').toLowerCase();
      const expectedOwner = (tel?.brokerClodOwner ?? config.bankClodOwner).toLowerCase();
      if (from.name.toLowerCase() === expectedWallet && from.owner.toLowerCase() === expectedOwner) {
        const m = entry.memo.trim().match(CS_TREASURY_SWEEP_MEMO_REGEX);
        const sweepKey = m?.[1]?.trim() || `entry-${entryId}`;
        const sweepRes = db.recordClodStreetTreasuryTransfer({
          transferKey: sweepKey,
          direction: 'sweep',
          amount: entry.amount,
          clodEntryId: entryId,
          memo: entry.memo.trim(),
          status: 'completed',
          now: new Date(parseEntryTsMs(entry.ts) || now.getTime()),
        });
        if (sweepRes.inserted) {
          logger.info(
            `[treasury] Recorded ClodStreet sweep key=${sweepKey} entry=${entryId} amount=${entry.amount} surplusRevenue=${sweepRes.surplusAmount}`,
          );
        }
        continue;
      }
    }

    // ClodStreet revenue share remittance (CS_REV_SHARE or legacy XC_FEE_SHARE) -> record directly in bank revenue ledger (never a deposit!).
    if (typeof entry.memo === 'string' && CS_REV_SHARE_MEMO_REGEX.test(entry.memo.trim())) {
      const insertedRev = db.recordBankRevenueEvent({
        source: 'clodstreet_revenue_share',
        amountUnits: Math.round(entry.amount * 100),
        clodEntryId: entryId,
        detail: entry.memo.trim(),
        now: new Date(parseEntryTsMs(entry.ts) || now.getTime()),
      });
      if (insertedRev) {
        logger.info(
          `[deposits] Recorded ClodStreet revenue share entry=${entryId} from=${from.owner} amount=${entry.amount} memo=${JSON.stringify(entry.memo ?? '')}`,
        );
      }
      continue;
    }

    // GoonPay fee transfer -> record directly in bank revenue ledger (never a deposit liability!).
    if (typeof entry.memo === 'string' && /^GoonPay\s+fee\b/i.test(entry.memo.trim())) {
      const insertedFee = db.recordBankRevenueEvent({
        source: 'goonpay_fee',
        amountUnits: Math.round(entry.amount * 100),
        clodEntryId: entryId,
        detail: entry.memo.trim(),
        now: new Date(parseEntryTsMs(entry.ts) || now.getTime()),
      });
      if (insertedFee) {
        logger.info(
          `[deposits] Recorded GoonPay fee revenue entry=${entryId} from=${from.owner} amount=${entry.amount}`,
        );
      }
      continue;
    }

    // Reserve Pool stake transfer (memo starts with RESERVE_STAKE) -> mint Reserve Shares directly.
    if (typeof entry.memo === 'string' && RESERVE_STAKE_MEMO_REGEX.test(entry.memo.trim())) {
      const stakeRes = db.stakeReserveSharesFromWalletEntry({
        clodOwner: from.owner,
        amount: entry.amount,
        clodEntryId: entryId,
        memo: entry.memo.trim(),
        now: new Date(parseEntryTsMs(entry.ts) || now.getTime()),
      });
      if (stakeRes.ok && !stakeRes.duplicate) {
        seeded += 1;
        seededAmount += entry.amount;
        logger.info(
          `[reserve] Minted ${stakeRes.sharesMinted} Reserve Shares for ${from.owner} from entry=${entryId} amount=${entry.amount}${stakeRes.overflowDeposited ? ` (overflowDeposited=${stakeRes.overflowDeposited})` : ''}`,
        );
      }
      continue;
    }

    if (isWealthTaxRefundEntry(entry.memo)) {
      const insertedRefundSeed = db.insertTreasurySeedIfNew({
        clodOwner: from.owner,
        clodEntryId: entryId,
        amount: entry.amount,
        memo: entry.memo,
        createdAt: entry.ts,
      });
      if (insertedRefundSeed) {
        seeded += 1;
        seededAmount += entry.amount;
        logger.info(
          `[wealth-tax] Recorded Clod wealth tax refund entry=${entryId} from=${from.owner} amount=${entry.amount} memo=${JSON.stringify(entry.memo ?? '')}`,
        );
      }
      const wtReconcile = db.reconcileDuplicateWealthTaxRuns(now);
      if (wtReconcile.refundedCount > 0) {
        logger.info(
          `[wealth-tax] Auto-refunded duplicate wealth tax charges: count=${wtReconcile.refundedCount} total=${wtReconcile.totalRefunded}`,
        );
      }
      continue;
    }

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
        // Also mint Reserve Shares so SEED transfers automatically join the Reserve Pool.
        db.stakeReserveSharesFromWalletEntry({
          clodOwner: from.owner,
          amount: entry.amount,
          clodEntryId: entryId,
          memo: entry.memo ?? 'SEED',
          now: new Date(parseEntryTsMs(entry.ts) || now.getTime()),
        });
        logger.info(
          `[deposits] Recorded reserve seed entry=${entryId} from=${from.owner} amount=${entry.amount} memo=${JSON.stringify(entry.memo ?? '')}`,
        );
      }
      continue;
    }

    // Partner sweep transfers (e.g., from clodstreet@Champion with memo "... [for:<discordId>]")
    // and GoonPay transfers/fees route to the target user rather than the sender/bank owner.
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
    } else if (typeof entry.memo === 'string') {
      const trimmedMemo = entry.memo.trim();
      if (/^GoonPay\b/i.test(trimmedMemo)) {
        const forMatch = trimmedMemo.match(/\[for:([^\]]+)\]/i);
        if (forMatch && forMatch[1]) {
          creditOwner = forMatch[1].trim();
        }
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
    wealthTaxRuns,
    wealthTaxPassedThrough,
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
