import { CronJob } from 'cron';
import type { AppConfig } from '../config.js';
import { normalizeWalletRef, type ClodClientLike, type ClodEntry } from '../clod.js';
import { getNewYorkDateString, INTEREST_TIMEZONE, type GoonBankDB } from '../db.js';
import { fromUnits, toUnits } from '../money.js';
import type { WorkerStatus } from './deposits.js';
import { extractClodEntryId } from './outbox.js';

export { getNewYorkDateString, INTEREST_TIMEZONE };

// Shared in-flight lock across both maturity settlement and manual early redemption (prevents double-payout races).
export const settlingBondIds = new Set<number>();

export interface LoanInterestTickResult {
  runDate: string;
  loansDefaulted: number;
  loansTicked: number;
  loansAccrued: number;
  loanInterestAdded: number;
  bondsMatured: number;
}

export interface InterestJobResult {
  executed: boolean;
  runDate: string;
  rateBps: number;
  totalPaid: number;
  accountsPaid: number;
  skippedUnbacked?: number;
  failedPayouts?: number;
  loansDefaulted: number;
  loansAccrued: number;
  loanInterestAdded: number;
  bondsMatured: number;
  underfundedWarning: boolean;
  totalLiabilities: number;
  liveVaultBalance: number | null;
}

export interface InterestSchedulerHandle {
  stop(): void;
  getNextRunIso(): string | null;
  runNow(): Promise<InterestJobResult>;
  tickLoansNow(): LoanInterestTickResult;
  getLoanTickerStatus(): WorkerStatus;
}

export interface SettledOnLedgerBond {
  bondId: number;
  clodOwner: string;
  termDays: number;
  principal: number;
  faceValue: number;
  walletPayout: number;
  garnishedAmount: number;
  settlementEntryId: string | null;
  creditPointsAwarded: number;
}

function findMatchingBankOutgoingEntry(
  entries: ClodEntry[],
  params: {
    bankClodOwner: string;
    bankWalletName: string;
    toOwner: string;
    amountUnits: number;
    exactMemo: string;
  },
): ClodEntry | undefined {
  const bankOwnerLower = params.bankClodOwner.toLowerCase();
  const bankWalletLower = params.bankWalletName.toLowerCase();
  const toOwnerLower = params.toOwner.toLowerCase();
  return entries.find((e) => {
    const from = normalizeWalletRef(e.from);
    const to = normalizeWalletRef(e.to);
    if (from.owner.toLowerCase() !== bankOwnerLower || from.name.toLowerCase() !== bankWalletLower) {
      return false;
    }
    if (to.owner.toLowerCase() !== toOwnerLower) return false;
    if (toUnits(e.amount) !== params.amountUnits) return false;
    return typeof e.memo === 'string' && e.memo.trim() === params.exactMemo;
  });
}

/**
 * Settles all matured GoonBank Bonds directly on-ledger to `wallet@<owner>` (garnishing any
 * defaulted loan first) without creating internal SQLite deposit IOUs.
 */
export async function settleMaturedBondsOnLedger(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'>;
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<SettledOnLedgerBond[]> {
  const { db, clod, config, now = new Date(), logger = console } = deps;
  const matured = db.getMaturedUnsettledBonds(now);
  if (matured.length === 0) return [];

  const existingEntries = await clod.getEntries().catch(() => [] as ClodEntry[]);
  const settled: SettledOnLedgerBond[] = [];

  for (const bond of matured) {
    if (settlingBondIds.has(bond.id)) continue;
    settlingBondIds.add(bond.id);
    try {
      const preview = db.previewBondMaturity(bond.id, now);
      if (!preview.ok) continue;

      const memo = `Bond #${bond.id} matured`;
      let entryId: string | null = null;

      if (preview.walletSendUnits > 0) {
        const existing = findMatchingBankOutgoingEntry(existingEntries, {
          bankClodOwner: config.bankClodOwner,
          bankWalletName: config.bankWalletName,
          toOwner: bond.clodOwner,
          amountUnits: preview.walletSendUnits,
          exactMemo: memo,
        });
        if (existing) {
          entryId = String(existing.id);
        } else {
          try {
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: bond.clodOwner },
              amount: fromUnits(preview.walletSendUnits),
              memo,
            });
            entryId = extractClodEntryId(transfer);
          } catch (error) {
            logger.warn(
              `[bonds] Deferred on-ledger maturity payout for Bond #${bond.id} (${bond.clodOwner}, amount=${fromUnits(preview.walletSendUnits)}): ${error instanceof Error ? error.message : String(error)}`,
            );
            continue;
          }
        }
      }

      const fin = db.finalizeBondSettlement({
        bondId: bond.id,
        status: 'matured',
        payoutUnits: preview.payoutUnits,
        settlementMarketRateBps: bond.lockedDailyRateBps,
        settlementEntryId: entryId,
        garnishUnits: preview.garnishUnits,
        awardCreditPoints: true,
        now,
      });

      if (fin.ok) {
        logger.info(
          `[bonds] Matured ${bond.termDays}d GoonBank Bond #${bond.id} (${bond.clodOwner}): face=${bond.faceValue}, walletPayout=${fromUnits(preview.walletSendUnits)}, garnished=${fin.garnishedAmount}, entry=${entryId ?? 'none'} (+${fin.creditPointsAwarded} GoonScore pts)`,
        );
        settled.push({
          bondId: bond.id,
          clodOwner: bond.clodOwner,
          termDays: bond.termDays,
          principal: bond.principal,
          faceValue: bond.faceValue,
          walletPayout: fromUnits(preview.walletSendUnits),
          garnishedAmount: fin.garnishedAmount,
          settlementEntryId: entryId,
          creditPointsAwarded: fin.creditPointsAwarded,
        });
      }
    } finally {
      settlingBondIds.delete(bond.id);
    }
  }

  return settled;
}

export function tickLoanInterestOnce(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config?: { defaultOutageGraceMs?: number };
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): LoanInterestTickResult {
  const { db, clod = null, config = {}, now = new Date(), logger = console } = deps;
  const runDate = getNewYorkDateString(now);
  const graceMs = config.defaultOutageGraceMs ?? 30 * 60 * 1000;
  const outageGraceActive = clod?.isOutageGraceActive?.(graceMs, now) ?? false;

  // 1. Flip overdue active loans (> 7d) to 'defaulted' unless Clod is in an outage grace window.
  const defaults = outageGraceActive ? [] : db.processOverdueLoans(now);
  for (const d of defaults) {
    logger.warn(
      `[interest] Defaulted overdue loan #${d.loanId} (${d.clodOwner}): seized=${d.seizedCollateral}, remainingOwed=${d.remainingOwed}`,
    );
  }

  // 2. Continuously compound interest on all currently active & defaulted loans up to `now`.
  const loanInterest = db.accrueContinuousLoanInterest(now, runDate);

  // 3. Auto-settle matured GoonBank Bonds in offline mode only (when `clod` is live, matured
  //    bonds are paid directly on-ledger via `settleMaturedBondsOnLedger` with zero deposit IOUs).
  let bondsMatured = 0;
  if (!clod) {
    const maturedBonds = db.settleMaturedBonds(now);
    bondsMatured = maturedBonds.length;
    for (const b of maturedBonds) {
      logger.info(
        `[bonds] Matured ${b.termDays}d GoonBank Bond #${b.bondId} (${b.clodOwner}): principal=${b.principal} -> payout=${b.faceValue} (+${b.creditPointsAwarded} GoonScore pts)`,
      );
    }
  }

  return {
    runDate,
    loansDefaulted: defaults.length,
    loansTicked: loanInterest.loansTicked,
    loansAccrued: loanInterest.loansAccrued,
    loanInterestAdded: loanInterest.totalInterestAdded,
    bondsMatured,
  };
}

export async function runDailyInterestOnce(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'> & { defaultOutageGraceMs?: number };
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<InterestJobResult> {
  const { db, clod = null, config, now = new Date(), logger = console } = deps;
  const runDate = getNewYorkDateString(now);
  const graceMs = config.defaultOutageGraceMs ?? 30 * 60 * 1000;
  const outageGraceActive = clod?.isOutageGraceActive?.(graceMs, now) ?? false;

  if (outageGraceActive) {
    logger.info('[interest] Outage grace window active — deferring 7d loan default transitions.');
  }

  // 1 & 2. Process overdue loan defaults (unless in outage grace) and bring continuous loan interest up to `now`.
  const loanTick = tickLoanInterestOnce({ db, clod, config, now, logger });
  if (loanTick.loansAccrued > 0) {
    logger.info(
      `[interest] Accrued ${loanTick.loanInterestAdded} continuous loan interest across ${loanTick.loansAccrued} loan(s) at ${runDate} check.`,
    );
  }

  // 2b. When Clod is live, settle any matured bonds directly on-ledger to `wallet@<owner>`.
  let bondsMatured = loanTick.bondsMatured;
  if (clod) {
    const settledBonds = await settleMaturedBondsOnLedger({ db, clod, config, now, logger });
    bondsMatured += settledBonds.length;
  }

  // 3. Publish today's GoonBank Federal Reserve daily policy rate & bond curve.
  const fedDecision = db.ensureFedDecisionForDate({ runDate, now });

  // Offline / unit-test path (no live Clod client): distribute 50% of previous ET day's bank revenue capped at Policy Rate.
  if (!clod) {
    const execution = db.executeDailyRevenueShare(runDate, now, {
      policyRateBps: fedDecision.policyDailyRateBps,
    });
    const liabilities = db.getTotalLiabilities(now).total;

    if (!execution.executed) {
      logger.info(`[interest] Depositor revenue share for ${runDate} already executed — skipping.`);
      return {
        executed: false,
        runDate,
        rateBps: execution.rateBps,
        totalPaid: 0,
        accountsPaid: 0,
        loansDefaulted: loanTick.loansDefaulted,
        loansAccrued: loanTick.loansAccrued,
        loanInterestAdded: loanTick.loanInterestAdded,
        bondsMatured,
        underfundedWarning: false,
        totalLiabilities: liabilities,
        liveVaultBalance: null,
      };
    }

    logger.info(
      `[interest] Executed offline revenue share ${runDate} (${execution.prevEtDate} rev=${execution.prevDayRevenue}, pool=${execution.poolAmount}, eff=${(execution.rateBps / 100).toFixed(2)}%/d${execution.cappedByPolicy ? ' capped' : ''}): credited ${execution.totalPaid} across ${execution.accountsPaid} account(s). Total liabilities: ${liabilities}.`,
    );

    return {
      executed: true,
      runDate,
      rateBps: execution.rateBps,
      totalPaid: execution.totalPaid,
      accountsPaid: execution.accountsPaid,
      loansDefaulted: loanTick.loansDefaulted,
      loansAccrued: loanTick.loansAccrued,
      loanInterestAdded: loanTick.loanInterestAdded,
      bondsMatured,
      underfundedWarning: false,
      totalLiabilities: liabilities,
      liveVaultBalance: null,
    };
  }

  // Live Clod path: pay nightly depositor revenue share (50% of previous ET day's bank revenue,
  // capped at Policy Rate) DIRECTLY on-ledger to `wallet@<owner>`, verifying vault liquidity first!
  const plan = db.computeDailyRevenueSharePayouts(runDate, now, {
    policyRateBps: fedDecision.policyDailyRateBps,
  });
  const liabilitiesSnap = db.getTotalLiabilities(now);

  if (plan.alreadyExecuted) {
    logger.info(`[interest] Depositor revenue share for ${runDate} already executed — skipping.`);
    return {
      executed: false,
      runDate,
      rateBps: plan.rateBps,
      totalPaid: 0,
      accountsPaid: 0,
      skippedUnbacked: 0,
      failedPayouts: 0,
      loansDefaulted: loanTick.loansDefaulted,
      loansAccrued: loanTick.loansAccrued,
      loanInterestAdded: loanTick.loanInterestAdded,
      bondsMatured,
      underfundedWarning: false,
      totalLiabilities: liabilitiesSnap.total,
      liveVaultBalance: null,
    };
  }

  // Zero-revenue day (or zero eligible deposits): finalize run immediately so it doesn't re-trigger.
  if (plan.payouts.length === 0) {
    db.finalizeInterestRun({ runDate, totalPaid: 0, rateBps: 0, now });
    logger.info(
      `[interest] Finalized ${runDate} depositor revenue share with 0 payout (${plan.prevEtDate} rev=${plan.prevDayRevenue}, pool=${plan.poolAmount}).`,
    );
    return {
      executed: true,
      runDate,
      rateBps: 0,
      totalPaid: 0,
      accountsPaid: 0,
      skippedUnbacked: 0,
      failedPayouts: 0,
      loansDefaulted: loanTick.loansDefaulted,
      loansAccrued: loanTick.loansAccrued,
      loanInterestAdded: loanTick.loanInterestAdded,
      bondsMatured,
      underfundedWarning: false,
      totalLiabilities: liabilitiesSnap.total,
      liveVaultBalance: null,
    };
  }

  let liveVaultBalance: number | null = null;
  try {
    const wallet = await clod.getBankWallet(config.bankClodOwner, config.bankWalletName);
    if (wallet) {
      liveVaultBalance = wallet.balance;
    } else {
      logger.warn(
        `[interest] Could not locate live Clod wallet ${config.bankClodOwner}/${config.bankWalletName} for reserve check.`,
      );
    }
  } catch (error) {
    logger.warn(
      `[interest] Failed to fetch live Clod balance — deferring ${runDate} interest run (no IOUs created): ${error instanceof Error ? error.message : String(error)}`,
    );
    return {
      executed: false,
      runDate,
      rateBps: plan.rateBps,
      totalPaid: 0,
      accountsPaid: 0,
      skippedUnbacked: 0,
      failedPayouts: 0,
      loansDefaulted: loanTick.loansDefaulted,
      loansAccrued: loanTick.loansAccrued,
      loanInterestAdded: loanTick.loanInterestAdded,
      bondsMatured,
      underfundedWarning: true,
      totalLiabilities: liabilitiesSnap.total,
      liveVaultBalance: null,
    };
  }

  const existingEntries = await clod.getEntries().catch(() => [] as ClodEntry[]);
  const totalLiabilitiesUnits = toUnits(liabilitiesSnap.total);
  let liveVaultUnits = liveVaultBalance !== null ? toUnits(liveVaultBalance) : null;
  let remainingSurplusUnits =
    liveVaultUnits !== null ? liveVaultUnits - totalLiabilitiesUnits : -1;
  let underfundedWarning = liveVaultUnits === null || remainingSurplusUnits < 0;

  if (underfundedWarning && liveVaultBalance !== null) {
    logger.warn(
      `[interest] RESERVE WARNING: Total liabilities (${liabilitiesSnap.total}) exceed live ${config.bankClodOwner}/${config.bankWalletName} balance (${liveVaultBalance}) by ${liabilitiesSnap.total - liveVaultBalance}!`,
    );
  }

  let totalPaidUnits = 0;
  let accountsPaid = 0;
  let skippedUnbacked = 0;
  let failedPayouts = 0;
  const memo = `Interest ${runDate}`;

  // Pro-rata equal scaling if free vault surplus is tighter than total scheduled interest (Law 1 equal treatment).
  const totalScheduledUnits = plan.payouts.reduce((sum, item) => sum + toUnits(item.payout), 0);
  const scaleFactor =
    liveVaultUnits === null || remainingSurplusUnits <= 0
      ? 0
      : remainingSurplusUnits < totalScheduledUnits && totalScheduledUnits > 0
        ? remainingSurplusUnits / totalScheduledUnits
        : 1;
  if (scaleFactor < 1 && totalScheduledUnits > 0) {
    underfundedWarning = true;
    logger.warn(
      `[interest] Pro-rata scaling ${runDate} savings interest to ${(scaleFactor * 100).toFixed(2)}% (${fromUnits(Math.max(0, remainingSurplusUnits))} surplus / ${fromUnits(totalScheduledUnits)} scheduled).`,
    );
  }

  for (const item of plan.payouts) {
    const rawPayoutUnits = toUnits(item.payout);
    if (rawPayoutUnits <= 0) continue;
    const payoutUnits =
      scaleFactor >= 1 ? rawPayoutUnits : Math.floor(rawPayoutUnits * scaleFactor);
    if (payoutUnits <= 0) {
      skippedUnbacked += 1;
      db.recordInterestPayout({
        runDate,
        clodOwner: item.clodOwner,
        eligibleBalance: item.eligibleBalance,
        interestAmount: fromUnits(rawPayoutUnits),
        clodEntryId: null,
        status: 'skipped_unbacked',
        now,
      });
      continue;
    }
    const effectivePayoutAmount = fromUnits(payoutUnits);

    // Crash-safe idempotency: check if this payout was already sent on Clod for this runDate.
    const existing = findMatchingBankOutgoingEntry(existingEntries, {
      bankClodOwner: config.bankClodOwner,
      bankWalletName: config.bankWalletName,
      toOwner: item.clodOwner,
      amountUnits: payoutUnits,
      exactMemo: memo,
    });
    if (existing) {
      const entryId = String(existing.id);
      db.recordInterestPayout({
        runDate,
        clodOwner: item.clodOwner,
        eligibleBalance: item.eligibleBalance,
        interestAmount: effectivePayoutAmount,
        clodEntryId: entryId,
        status: 'sent',
        now,
      });
      totalPaidUnits += payoutUnits;
      accountsPaid += 1;
      continue;
    }

    // Strict solvency check: never mint unbacked interest IOUs if vault surplus is tight!
    if (liveVaultUnits === null || remainingSurplusUnits < payoutUnits) {
      underfundedWarning = true;
      skippedUnbacked += 1;
      db.recordInterestPayout({
        runDate,
        clodOwner: item.clodOwner,
        eligibleBalance: item.eligibleBalance,
        interestAmount: effectivePayoutAmount,
        clodEntryId: null,
        status: 'skipped_unbacked',
        now,
      });
      logger.warn(
        `[interest] Skipped unbacked interest payout for ${item.clodOwner} (${effectivePayoutAmount} needed, ${fromUnits(Math.max(0, remainingSurplusUnits))} free vault surplus available).`,
      );
      continue;
    }

    try {
      const transfer = await clod.send({
        from: { name: config.bankWalletName, owner: config.bankClodOwner },
        to: { name: 'wallet', owner: item.clodOwner },
        amount: effectivePayoutAmount,
        memo,
      });
      const entryId = extractClodEntryId(transfer);
      liveVaultUnits -= payoutUnits;
      remainingSurplusUnits -= payoutUnits;
      liveVaultBalance = fromUnits(liveVaultUnits);
      totalPaidUnits += payoutUnits;
      accountsPaid += 1;
      db.recordInterestPayout({
        runDate,
        clodOwner: item.clodOwner,
        eligibleBalance: item.eligibleBalance,
        interestAmount: effectivePayoutAmount,
        clodEntryId: entryId,
        status: 'sent',
        now,
      });
    } catch (error) {
      failedPayouts += 1;
      db.recordInterestPayout({
        runDate,
        clodOwner: item.clodOwner,
        eligibleBalance: item.eligibleBalance,
        interestAmount: effectivePayoutAmount,
        clodEntryId: null,
        status: 'failed',
        now,
      });
      logger.error(
        `[interest] Failed direct wallet interest payout for ${item.clodOwner} (${effectivePayoutAmount}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  const totalPaid = fromUnits(totalPaidUnits);
  db.finalizeInterestRun({
    runDate,
    totalPaid,
    rateBps: plan.rateBps,
    now,
  });

  logger.info(
    `[interest] Executed ${runDate} @ ${(plan.rateBps / 100).toFixed(2)}%/day (GoonBank Federal Reserve ${fedDecision.stance}): sent ${totalPaid} direct to wallet across ${accountsPaid} account(s) (skippedUnbacked=${skippedUnbacked}, failed=${failedPayouts}). Total liabilities: ${liabilitiesSnap.total}.`,
  );

  return {
    executed: true,
    runDate,
    rateBps: plan.rateBps,
    totalPaid,
    accountsPaid,
    skippedUnbacked,
    failedPayouts,
    loansDefaulted: loanTick.loansDefaulted,
    loansAccrued: loanTick.loansAccrued,
    loanInterestAdded: loanTick.loanInterestAdded,
    bondsMatured,
    underfundedWarning,
    totalLiabilities: liabilitiesSnap.total,
    liveVaultBalance,
  };
}

export function startInterestScheduler(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config: AppConfig;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): InterestSchedulerHandle {
  const { db, clod = null, config, logger = console } = deps;
  const tickIntervalMs = config.loanInterestTickMs ?? config.pollIntervalMs;

  const job = CronJob.from({
    cronTime: '0 0 * * *',
    timeZone: INTEREST_TIMEZONE,
    start: true,
    onTick: () => {
      void runDailyInterestOnce({ db, clod, config, logger }).catch((error) => {
        logger.error(
          `[interest] Scheduled midnight job failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    },
  });

  let stopped = false;
  let bondSettleInFlight = false;
  const tickerStatus: WorkerStatus = {
    running: true,
    lastRunAt: null,
    lastSuccessAt: null,
    lastError: null,
    processedTotal: 0,
  };

  const triggerOnLedgerBondSettlement = (now: Date): void => {
    if (!clod || bondSettleInFlight || stopped) return;
    bondSettleInFlight = true;
    void settleMaturedBondsOnLedger({ db, clod, config, now, logger })
      .catch((error) => {
        logger.warn(
          `[bonds] Background on-ledger bond maturity check failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      })
      .finally(() => {
        bondSettleInFlight = false;
      });
  };

  const runLoanTick = (): LoanInterestTickResult => {
    const now = new Date();
    tickerStatus.lastRunAt = now.toISOString();
    try {
      const result = tickLoanInterestOnce({ db, clod, config, now, logger });
      tickerStatus.lastSuccessAt = new Date().toISOString();
      tickerStatus.lastError = null;
      tickerStatus.processedTotal += result.loansAccrued;
      triggerOnLedgerBondSettlement(now);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      tickerStatus.lastError = message;
      logger.error(`[interest] Continuous loan interest tick failed: ${message}`);
      throw error;
    }
  };

  // Run an initial catch-up tick immediately on startup, then tick continuously every interval.
  try {
    runLoanTick();
  } catch {
    // Error already logged in runLoanTick.
  }

  const loanTimer = setInterval(() => {
    if (stopped) return;
    try {
      runLoanTick();
    } catch {
      // Error already logged in runLoanTick.
    }
  }, tickIntervalMs);
  loanTimer.unref?.();

  const nextIso = job.nextDate().toISO();
  logger.info(
    `[interest] Scheduled GoonBank Federal Reserve daily savings at 00:00 ${INTEREST_TIMEZONE} (next: ${nextIso}) & continuous loan/bond ticker (${config.loans.dailyRateBps / 100}%/day active, ${config.loans.defaultDailyRateBps / 100}%/day default) every ${tickIntervalMs}ms`,
  );

  return {
    stop() {
      stopped = true;
      tickerStatus.running = false;
      clearInterval(loanTimer);
      job.stop();
    },
    getNextRunIso() {
      try {
        return job.nextDate().toISO();
      } catch {
        return null;
      }
    },
    async runNow() {
      return runDailyInterestOnce({ db, clod, config, logger });
    },
    tickLoansNow() {
      return runLoanTick();
    },
    getLoanTickerStatus() {
      return { ...tickerStatus };
    },
  };
}
