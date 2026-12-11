import {
  DEFAULT_LOAN_CONFIG,
  type AppConfig,
  type LoanConfig,
  type WithdrawalRequestDirection,
} from '../config.js';
import {
  ClodApiError,
  normalizeWalletRef,
  type ClodClientLike,
  type ClodRequest,
} from '../clod.js';
import { toIsoUtc, type GoonBankDB } from '../db.js';
import { toUnits } from '../money.js';
import type { PollerHandle, WorkerStatus } from './deposits.js';
import { extractClodEntryId } from './outbox.js';

export interface WithdrawalPollResult {
  checked: number;
  completed: number;
  rejected: number;
  pending: number;
  reconciled: number;
  loansApproved: number;
  loansRejected: number;
  loansDefaulted: number;
}

const LOAN_MEMO_REGEX = /^\[?\s*loan\s*\]?(\b|:|-|$)/i;

const UNRELATED_BANK_TRANSFER_MEMO_PATTERNS = [
  /^Interest\s+\d{4}-\d{2}-\d{2}\b/i,
  /^Bond\s+#\d+\s+(matured|redeemed)\b/i,
  /^Loan\s+#\d+\b/i,
  /^Withdraw\s+\[gb:[0-9a-f]+\]/i,
  /\[gb:[0-9a-f]+\]/i,
  /^XC\s+Seizure\b/i,
  /wealth\s+tax/i,
  /\[for:[^\]]+\]/i,
];

function isUnrelatedBankTransferMemo(memo?: string | null): boolean {
  const trimmed = (memo ?? '').trim();
  if (!trimmed) return false;
  return UNRELATED_BANK_TRANSFER_MEMO_PATTERNS.some((re) => re.test(trimmed));
}

export function isLoanRequestMemo(memo?: string | null): boolean {
  const trimmed = (memo ?? '').trim();
  return Boolean(trimmed && LOAN_MEMO_REGEX.test(trimmed));
}

function isBankWallet(
  ref: { owner: string; name: string },
  bankClodOwner: string,
  bankWalletName: string,
): boolean {
  return (
    ref.owner.toLowerCase() === bankClodOwner.toLowerCase() &&
    ref.name.toLowerCase() === bankWalletName.toLowerCase()
  );
}

export function extractRequesterForBank(
  req: ClodRequest,
  bankClodOwner: string,
  bankWalletName: string,
  direction: WithdrawalRequestDirection,
): string | null {
  const from = normalizeWalletRef(req.from);
  const to = normalizeWalletRef(req.to);

  const fromIsBank = isBankWallet(from, bankClodOwner, bankWalletName);
  const toIsBank = isBankWallet(to, bankClodOwner, bankWalletName);

  // Ignore exact same-wallet self-requests or requests unrelated to the bank wallet.
  if (fromIsBank && toIsBank) return null;

  if (direction === 'from_bank') {
    return fromIsBank ? to.owner : null;
  }
  if (direction === 'to_bank') {
    return toIsBank ? from.owner : null;
  }
  // 'auto': match whichever side targets the specific bank wallet (preferring from === bank).
  if (fromIsBank) return to.owner;
  if (toIsBank) return from.owner;
  return null;
}

function isDefinitiveClientFailure(error: unknown): boolean {
  if (!(error instanceof ClodApiError)) return false;
  if (error.isNetworkError || error.isTimeout) return false;
  return error.status === 400 || error.status === 404 || error.status === 409 || error.status === 422;
}

export function isVaultShortError(error: unknown): boolean {
  if (!(error instanceof ClodApiError)) return false;
  if (error.isNetworkError || error.isTimeout) return false;
  if (error.status !== 400 && error.status !== 422) return false;
  return /insufficient|not enough|exceeds balance|short|balance/i.test(error.message);
}

export async function reconcilePendingWithdrawals(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'>;
  openRequests: ClodRequest[];
  missingCounts?: Map<string, number>;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<{ reconciled: number; stillPending: number; refunded: number }> {
  const { db, clod, config, openRequests, missingCounts, logger = console } = deps;
  // Skip ui-wdr-* (managed by outbox.ts) and br-wdr-* (synchronous bridge transfers to ClodStreet)
  // so reconcilePendingWithdrawals never auto-refunds them after 30s and causes double payouts!
  const pendingRows = db
    .getPendingWithdrawals()
    .filter((row) => !row.clod_request_id.startsWith('ui-wdr-') && !row.clod_request_id.startsWith('br-wdr-'));
  const pendingLoans = db.getPendingLoans();
  if (pendingRows.length === 0 && pendingLoans.length === 0) {
    return { reconciled: 0, stillPending: 0, refunded: 0 };
  }

  const entries = await clod.getEntries();
  const openById = new Map(openRequests.map((r) => [String(r.id), r]));
  const claimedInDb = db.getClaimedOutgoingEntryIds();

  // Candidate outgoing entries sent by the specific bank wallet.
  const outgoingEntries = entries
    .map((entry) => ({
      entry,
      from: normalizeWalletRef(entry.from),
      to: normalizeWalletRef(entry.to),
      isoTs: toIsoUtc(entry.ts),
    }))
    .filter((item) => isBankWallet(item.from, config.bankClodOwner, config.bankWalletName));

  const claimedEntryIds = new Set<string>(claimedInDb);
  let reconciled = 0;
  let stillPending = 0;
  let refunded = 0;

  for (const pending of pendingRows) {
    // If the Clod /request is STILL open, it has NOT been paid on-ledger yet — retry payRequest
    // directly instead of risking a false match against an unrelated same-amount outgoing transfer!
    const openMatch = openById.get(pending.clod_request_id);
    if (openMatch) {
      missingCounts?.delete(pending.clod_request_id);
      try {
        const payRes = await clod.payRequest(openMatch.id);
        const entryId = extractClodEntryId(payRes.entry);
        db.markWithdrawalCompleted(pending.clod_request_id, entryId);
        claimedEntryIds.add(entryId);
        reconciled += 1;
        logger.info(
          `[withdrawals] Completed pending retry for request=${pending.clod_request_id} user=${pending.clod_owner} amount=${pending.amount} entry=${entryId}`,
        );
      } catch (error) {
        if (isVaultShortError(error)) {
          // Vault temporarily short: release reservation & delete pending row so the still-open
          // /request is cleanly retried on future polls rather than permanently skipped!
          db.releasePendingWithdrawalForRetry(pending.clod_request_id);
          stillPending += 1;
          logger.warn(
            `[withdrawals] Vault short on pending retry for request=${pending.clod_request_id} — released for retry: ${error instanceof Error ? error.message : String(error)}`,
          );
        } else if (isDefinitiveClientFailure(error)) {
          db.refundPendingWithdrawal(pending.clod_request_id);
          refunded += 1;
          logger.warn(
            `[withdrawals] Refunded pending request=${pending.clod_request_id} after definitive Clod rejection: ${error instanceof Error ? error.message : String(error)}`,
          );
        } else {
          stillPending += 1;
          logger.warn(
            `[withdrawals] Retry failed (leaving pending) for request=${pending.clod_request_id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      continue;
    }

    // Request is no longer open in /requests — reconcile tightly against unclaimed, non-unrelated outgoing entries.
    const matched = outgoingEntries.find((item) => {
      const entryId = String(item.entry.id);
      if (claimedEntryIds.has(entryId)) return false;
      if (item.to.owner.toLowerCase() !== pending.clod_owner.toLowerCase()) return false;
      if (toUnits(item.entry.amount) !== toUnits(pending.amount)) return false;
      const memoMatches =
        typeof item.entry.memo === 'string' && item.entry.memo.includes(pending.clod_request_id);
      if (memoMatches) return true;
      if (isUnrelatedBankTransferMemo(item.entry.memo)) return false;
      return item.isoTs >= pending.created_at;
    });

    if (matched) {
      const entryId = String(matched.entry.id);
      claimedEntryIds.add(entryId);
      db.markWithdrawalCompleted(pending.clod_request_id, entryId);
      missingCounts?.delete(pending.clod_request_id);
      reconciled += 1;
      logger.info(
        `[withdrawals] Reconciled pending request=${pending.clod_request_id} via entry=${entryId}`,
      );
      continue;
    }

    if (missingCounts) {
      const misses = (missingCounts.get(pending.clod_request_id) ?? 0) + 1;
      if (misses >= 3) {
        db.refundPendingWithdrawal(pending.clod_request_id);
        missingCounts.delete(pending.clod_request_id);
        refunded += 1;
        logger.warn(
          `[withdrawals] Refunded orphaned pending request=${pending.clod_request_id} after ${misses} polls`,
        );
      } else {
        missingCounts.set(pending.clod_request_id, misses);
        stillPending += 1;
      }
    } else {
      stillPending += 1;
    }
  }

  // Reconcile any pending loan disbursements after a timeout/crash.
  for (const loan of pendingLoans) {
    const openMatch = openById.get(loan.clodRequestId);
    if (openMatch) {
      missingCounts?.delete(`loan:${loan.clodRequestId}`);
      try {
        const payRes = await clod.payRequest(openMatch.id);
        claimedEntryIds.add(extractClodEntryId(payRes.entry));
        db.activatePendingLoan(loan.clodRequestId);
        reconciled += 1;
        logger.info(`[loans] Completed pending retry for loan #${loan.id} (${loan.clodOwner})`);
      } catch (error) {
        if (isDefinitiveClientFailure(error)) {
          db.rejectPendingLoan(
            loan.clodRequestId,
            error instanceof Error ? error.message : String(error),
          );
          refunded += 1;
        } else {
          stillPending += 1;
        }
      }
      continue;
    }

    const isUiLoan = loan.clodRequestId.startsWith('ui-loan-');
    const expectedUiMemo = `Loan #${loan.id}`;
    const matched = outgoingEntries.find((item) => {
      const entryId = String(item.entry.id);
      if (claimedEntryIds.has(entryId)) return false;
      if (item.to.owner.toLowerCase() !== loan.clodOwner.toLowerCase()) return false;
      if (toUnits(item.entry.amount) !== toUnits(loan.principal)) return false;
      const memo = typeof item.entry.memo === 'string' ? item.entry.memo.trim() : '';
      if (isUiLoan) {
        return memo === expectedUiMemo;
      }
      if (memo && (memo.includes(loan.clodRequestId) || memo === expectedUiMemo)) {
        return true;
      }
      if (isUnrelatedBankTransferMemo(item.entry.memo)) return false;
      return item.isoTs >= loan.createdAt;
    });

    if (matched) {
      claimedEntryIds.add(String(matched.entry.id));
      db.activatePendingLoan(loan.clodRequestId, new Date(matched.isoTs));
      missingCounts?.delete(`loan:${loan.clodRequestId}`);
      reconciled += 1;
      logger.info(
        `[loans] Reconciled pending loan #${loan.id} (request=${loan.clodRequestId}) via entry=${matched.entry.id}`,
      );
      continue;
    }

    if (missingCounts) {
      const key = `loan:${loan.clodRequestId}`;
      const misses = (missingCounts.get(key) ?? 0) + 1;
      if (misses >= 3) {
        db.rejectPendingLoan(loan.clodRequestId, 'Loan request disappeared before settlement');
        missingCounts.delete(key);
        refunded += 1;
      } else {
        missingCounts.set(key, misses);
        stillPending += 1;
      }
    } else {
      stillPending += 1;
    }
  }

  return { reconciled, stillPending, refunded };
}

export async function pollWithdrawalsOnce(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<
    AppConfig,
    'bankClodOwner' | 'bankWalletName' | 'withdrawalOrder' | 'withdrawalRequestDirection'
  > & { loans?: LoanConfig; defaultOutageGraceMs?: number };
  now?: Date;
  missingCounts?: Map<string, number>;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<WithdrawalPollResult> {
  const { db, clod, config, now = new Date(), missingCounts, logger = console } = deps;
  const loanConfig = config.loans ?? DEFAULT_LOAN_CONFIG;
  const graceMs = config.defaultOutageGraceMs ?? 30 * 60 * 1000;
  const outageGraceActive = clod.isOutageGraceActive?.(graceMs, now) ?? false;

  // Enforce 7-day loan default deadlines & seize collateral unless Clod is in an outage grace window.
  const defaults = outageGraceActive ? [] : db.processOverdueLoans(now);
  for (const d of defaults) {
    logger.warn(
      `[loans] Loan #${d.loanId} (${d.clodOwner}) defaulted past 7d deadline: seized=${d.seizedCollateral}, remainingOwed=${d.remainingOwed}`,
    );
  }

  const openRequests = await clod.getRequests();

  const recon = await reconcilePendingWithdrawals({
    db,
    clod,
    config,
    openRequests,
    missingCounts,
    logger,
  });

  let completed = 0;
  let rejected = 0;
  let pending = recon.stillPending;
  let loansApproved = 0;
  let loansRejected = 0;

  let cachedVaultBalance: number | null | undefined = undefined;
  const getVaultBalance = async (): Promise<number | null> => {
    if (cachedVaultBalance !== undefined) return cachedVaultBalance;
    try {
      const wallet = await clod.getBankWallet(config.bankClodOwner, config.bankWalletName);
      cachedVaultBalance = wallet ? wallet.balance : null;
    } catch {
      cachedVaultBalance = null;
    }
    return cachedVaultBalance;
  };

  for (const req of openRequests) {
    const requester = extractRequesterForBank(
      req,
      config.bankClodOwner,
      config.bankWalletName,
      config.withdrawalRequestDirection,
    );
    if (!requester) continue;

    const reqIdStr = String(req.id);

    // ---- Route A: Loan Origination Request (memo starts with LOAN) ----
    if (isLoanRequestMemo(req.memo)) {
      if (db.hasLoanRequest(reqIdStr)) continue;

      const liveVaultBalance = await getVaultBalance();
      const reservation = db.underwriteAndReserveLoan({
        clodRequestId: reqIdStr,
        clodOwner: requester,
        amount: req.amount,
        liveVaultBalance,
        loanConfig,
        createdAt: req.ts,
        now,
      });

      if (reservation.action === 'skip') continue;

      if (reservation.action === 'rejected') {
        loansRejected += 1;
        logger.warn(
          `[loans] Rejected loan request=${reqIdStr} user=${requester} amount=${req.amount}: ${reservation.reason}`,
        );
        try {
          await clod.cancelRequest(req.id);
        } catch (error) {
          logger.error(
            `[loans] Failed to cancel rejected loan request=${reqIdStr}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        continue;
      }

      try {
        await clod.payRequest(req.id);
        db.activatePendingLoan(reqIdStr, now);
        loansApproved += 1;
        if (cachedVaultBalance !== null && cachedVaultBalance !== undefined) {
          cachedVaultBalance = Math.max(0, cachedVaultBalance - req.amount);
        }
        logger.info(
          `[loans] Disbursed loan #${reservation.loanId} request=${reqIdStr} user=${requester} principal=${req.amount} collateralLocked=${reservation.collateralRequired}`,
        );
      } catch (error) {
        if (isDefinitiveClientFailure(error)) {
          db.rejectPendingLoan(
            reqIdStr,
            error instanceof Error ? error.message : String(error),
            now,
          );
          loansRejected += 1;
          logger.error(
            `[loans] Loan pay request=${reqIdStr} rejected by Clod: ${error instanceof Error ? error.message : String(error)}`,
          );
        } else {
          pending += 1;
          logger.warn(
            `[loans] Loan pay request=${reqIdStr} uncertain (leaving pending for reconciliation): ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      continue;
    }

    // ---- Route B: Standard Withdrawal Request ----
    if (db.hasWithdrawal(reqIdStr)) continue;

    const reservation = db.reserveWithdrawal({
      clodRequestId: reqIdStr,
      clodOwner: requester,
      amount: req.amount,
      order: config.withdrawalOrder,
      createdAt: req.ts,
    });

    if (reservation.action === 'skip') continue;

    if (reservation.action === 'rejected') {
      rejected += 1;
      logger.warn(
        `[withdrawals] Rejected request=${reqIdStr} user=${requester} requested=${req.amount} available=${reservation.available} (${reservation.reason})`,
      );
      try {
        await clod.cancelRequest(req.id);
      } catch (error) {
        logger.error(
          `[withdrawals] Failed to cancel rejected request=${reqIdStr}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      continue;
    }

    try {
      const payRes = await clod.payRequest(req.id);
      const entryId = extractClodEntryId(payRes.entry);
      db.markWithdrawalCompleted(reqIdStr, entryId);
      completed += 1;
      if (cachedVaultBalance !== null && cachedVaultBalance !== undefined) {
        cachedVaultBalance = Math.max(0, cachedVaultBalance - req.amount);
      }
      logger.info(
        `[withdrawals] Paid request=${reqIdStr} user=${requester} amount=${req.amount} order=${config.withdrawalOrder} entry=${entryId}`,
      );
    } catch (error) {
      if (isVaultShortError(error)) {
        // Vault temporarily short: restore balance & remove withdrawal row so this open /request
        // is NEVER permanently skipped and retries automatically once vault liquidity recovers!
        db.releasePendingWithdrawalForRetry(reqIdStr, reservation.deductedLots);
        pending += 1;
        logger.warn(
          `[withdrawals] Vault temporarily short for request=${reqIdStr} (released for retry): ${error instanceof Error ? error.message : String(error)}`,
        );
      } else if (isDefinitiveClientFailure(error)) {
        db.refundPendingWithdrawal(reqIdStr, reservation.deductedLots);
        rejected += 1;
        logger.error(
          `[withdrawals] Pay request=${reqIdStr} rejected by Clod; balance restored: ${error instanceof Error ? error.message : String(error)}`,
        );
        if (error instanceof ClodApiError && error.status !== 404) {
          await clod.cancelRequest(req.id).catch(() => {});
        }
      } else {
        pending += 1;
        logger.warn(
          `[withdrawals] Pay request=${reqIdStr} uncertain (leaving pending for reconciliation): ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  return {
    checked: openRequests.length,
    completed,
    rejected,
    pending,
    reconciled: recon.reconciled,
    loansApproved,
    loansRejected,
    loansDefaulted: defaults.length,
  };
}

export function startWithdrawalPoller(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: AppConfig;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): PollerHandle {
  const { db, clod, config, logger = console } = deps;
  const missingCounts = new Map<string, number>();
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
      const result = await pollWithdrawalsOnce({ db, clod, config, missingCounts, logger });
      status.lastSuccessAt = new Date().toISOString();
      status.lastError = null;
      status.processedTotal += result.completed + result.reconciled + result.loansApproved;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      status.lastError = message;
      if (!message.includes('circuit open')) {
        logger.error(`[withdrawals] Poll failed: ${message}`);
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
