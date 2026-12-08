import type { AppConfig, WithdrawalRequestDirection } from '../config.js';
import {
  ClodApiError,
  normalizeWalletRef,
  type ClodClientLike,
  type ClodRequest,
} from '../clod.js';
import { toIsoUtc, type GoonBankDB } from '../db.js';
import type { PollerHandle, WorkerStatus } from './deposits.js';

export interface WithdrawalPollResult {
  checked: number;
  completed: number;
  rejected: number;
  pending: number;
  reconciled: number;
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

export async function reconcilePendingWithdrawals(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'>;
  openRequests: ClodRequest[];
  missingCounts?: Map<string, number>;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<{ reconciled: number; stillPending: number; refunded: number }> {
  const { db, clod, config, openRequests, missingCounts, logger = console } = deps;
  const pendingRows = db.getPendingWithdrawals();
  if (pendingRows.length === 0) {
    return { reconciled: 0, stillPending: 0, refunded: 0 };
  }

  const entries = await clod.getEntries();
  const openById = new Map(openRequests.map((r) => [String(r.id), r]));

  // Candidate outgoing entries sent by the specific bank wallet.
  const outgoingEntries = entries
    .map((entry) => ({
      entry,
      from: normalizeWalletRef(entry.from),
      to: normalizeWalletRef(entry.to),
      isoTs: toIsoUtc(entry.ts),
    }))
    .filter((item) => isBankWallet(item.from, config.bankClodOwner, config.bankWalletName));

  const claimedEntryIds = new Set<string>();
  let reconciled = 0;
  let stillPending = 0;
  let refunded = 0;

  for (const pending of pendingRows) {
    // 1. Check whether the payment already settled in Clod /entries.
    const matched = outgoingEntries.find((item) => {
      const entryId = String(item.entry.id);
      if (claimedEntryIds.has(entryId)) return false;
      if (item.to.owner.toLowerCase() !== pending.clod_owner.toLowerCase()) return false;
      if (item.entry.amount !== pending.amount) return false;
      const memoMatches =
        typeof item.entry.memo === 'string' && item.entry.memo.includes(pending.clod_request_id);
      return memoMatches || item.isoTs >= pending.created_at;
    });

    if (matched) {
      claimedEntryIds.add(String(matched.entry.id));
      db.markWithdrawalCompleted(pending.clod_request_id);
      missingCounts?.delete(pending.clod_request_id);
      reconciled += 1;
      logger.info(
        `[withdrawals] Reconciled pending request=${pending.clod_request_id} via entry=${matched.entry.id}`,
      );
      continue;
    }

    // 2. If the request is still open on Clod, safely retry /request/pay using original request ID type.
    const openMatch = openById.get(pending.clod_request_id);
    if (openMatch) {
      missingCounts?.delete(pending.clod_request_id);
      try {
        await clod.payRequest(openMatch.id);
        db.markWithdrawalCompleted(pending.clod_request_id);
        reconciled += 1;
        logger.info(
          `[withdrawals] Completed pending retry for request=${pending.clod_request_id} user=${pending.clod_owner} amount=${pending.amount}`,
        );
      } catch (error) {
        if (isDefinitiveClientFailure(error)) {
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

    // 3. Absent from both /entries and /requests: wait 3 polls before refunding to guard against API lag.
    if (missingCounts) {
      const misses = (missingCounts.get(pending.clod_request_id) ?? 0) + 1;
      if (misses >= 3) {
        db.refundPendingWithdrawal(pending.clod_request_id);
        missingCounts.delete(pending.clod_request_id);
        refunded += 1;
        logger.warn(
          `[withdrawals] Refunded orphaned pending request=${pending.clod_request_id} after ${misses} polls with no matching Clod entry or open request`,
        );
      } else {
        missingCounts.set(pending.clod_request_id, misses);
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
  >;
  missingCounts?: Map<string, number>;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<WithdrawalPollResult> {
  const { db, clod, config, missingCounts, logger = console } = deps;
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

  for (const req of openRequests) {
    const requester = extractRequesterForBank(
      req,
      config.bankClodOwner,
      config.bankWalletName,
      config.withdrawalRequestDirection,
    );
    if (!requester) continue;
    const reqIdStr = String(req.id);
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
        `[withdrawals] Rejected request=${reqIdStr} user=${requester} requested=${req.amount} available=${reservation.available}`,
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
      await clod.payRequest(req.id);
      db.markWithdrawalCompleted(reqIdStr);
      completed += 1;
      logger.info(
        `[withdrawals] Paid request=${reqIdStr} user=${requester} amount=${req.amount} order=${config.withdrawalOrder}`,
      );
    } catch (error) {
      if (isDefinitiveClientFailure(error)) {
        db.refundPendingWithdrawal(reqIdStr, reservation.deductedLots);
        rejected += 1;
        logger.error(
          `[withdrawals] Pay request=${reqIdStr} rejected by Clod; balance restored: ${error instanceof Error ? error.message : String(error)}`,
        );
      } else {
        // Network timeout / transient 5xx / 401: keep pending and reconcile against /entries on next poll.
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
      status.processedTotal += result.completed + result.reconciled;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      status.lastError = message;
      logger.error(`[withdrawals] Poll failed: ${message}`);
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
