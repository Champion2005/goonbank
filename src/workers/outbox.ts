import type { AppConfig } from '../config.js';
import {
  ClodApiError,
  ClodClient,
  isTransientClodError,
  type ClodClientLike,
} from '../clod.js';
import type { GoonBankDB, PersistedVaultSnapshot } from '../db.js';
import { computeEconomyTelemetry, computeMacroSnapshot } from '../macro.js';
import type { AuthCrypto } from '../web/auth.js';
import type { PollerHandle, WorkerStatus } from './deposits.js';

export function extractClodEntryId(entryField: unknown): string {
  if (typeof entryField === 'object' && entryField !== null) {
    const obj = entryField as { id?: unknown; entry?: unknown };
    if (obj.id !== undefined && obj.id !== null) {
      return String(obj.id);
    }
    if (obj.entry !== undefined && obj.entry !== null) {
      return extractClodEntryId(obj.entry);
    }
  }
  if (entryField === undefined || entryField === null || entryField === '') {
    throw new Error('Clod transfer response missing entry id');
  }
  return String(entryField);
}

export interface OutboxDrainResult {
  checked: number;
  completed: number;
  reconciled: number;
  failed: number;
  stillQueued: number;
}

export async function syncVaultSnapshotOnce(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'> & {
    treasuryOwners?: string[];
    bridgeSecret?: string | null;
  };
  accountUsername?: string | null;
  now?: Date;
}): Promise<PersistedVaultSnapshot> {
  const { db, clod, config, accountUsername = null, now = new Date() } = deps;
  const wallets = await clod.getWallets();
  const entries = await clod
    .getEntries({ limit: 2000, sinceMs: now.getTime() - 8 * 86_400_000, maxPages: 4 })
    .catch(() => null);

  const ownersToSave: Array<{
    clodOwner: string;
    displayName: string;
    walletBalance: number | null;
  }> = [];
  const primaryDisplay = new Map<string, string>();
  const personalWalletBal = new Map<string, number>();
  for (const w of wallets) {
    if (w.owner && w.name.toLowerCase() === 'wallet' && typeof w.balance === 'number') {
      personalWalletBal.set(w.owner, w.balance);
    }
    const label = w.username ?? w.display;
    if (w.owner && label) {
      if (w.name.toLowerCase() === 'wallet' || !primaryDisplay.has(w.owner)) {
        primaryDisplay.set(w.owner, label);
      }
    }
  }
  for (const [clodOwner, displayName] of primaryDisplay.entries()) {
    ownersToSave.push({
      clodOwner,
      displayName,
      walletBalance: personalWalletBal.has(clodOwner) ? personalWalletBal.get(clodOwner)! : null,
    });
  }
  db.upsertKnownOwners(ownersToSave, now);

  const ownerLower = config.bankClodOwner.toLowerCase();
  const nameLower = config.bankWalletName.toLowerCase();
  const displayTarget = `${nameLower}@${ownerLower}`;
  const bankWallet =
    wallets.find(
      (w) =>
        (w.owner.toLowerCase() === ownerLower && w.name.toLowerCase() === nameLower) ||
        (typeof (w.username ?? w.display) === 'string' && (w.username ?? w.display)!.toLowerCase() === displayTarget),
    ) ?? null;

  const resolvedUser = accountUsername ?? primaryDisplay.get(config.bankClodOwner) ?? null;
  const snapshot: PersistedVaultSnapshot = {
    vaultBalance: bankWallet ? bankWallet.balance : null,
    walletFound: Boolean(bankWallet),
    walletDisplay: `${config.bankWalletName}@${resolvedUser ?? bankWallet?.username ?? bankWallet?.display ?? config.bankClodOwner}`,
    accountUsername: resolvedUser,
    syncedAt: now.toISOString(),
  };

  db.saveVaultSnapshot(snapshot);

  if (entries !== null) {
    const macro = computeMacroSnapshot({
      wallets,
      entries,
      treasuryOwners: config.treasuryOwners ?? [],
      bankClodOwner: config.bankClodOwner,
      bankWalletName: config.bankWalletName,
      now,
    });
    db.saveMacroSnapshot(macro);
    const econ = computeEconomyTelemetry({
      wallets,
      entries,
      bankWalletName: config.bankWalletName,
      now,
    });
    db.upsertEconomySnapshots(econ.history, econ.gameBanksBreakdown);
    const persistedHistory = db.getEconomySnapshotHistory(120);
    db.saveEconomyTelemetry({
      ...econ,
      history: persistedHistory.length > 0 ? persistedHistory : econ.history,
    });
    // Ensure Reserve Shares are bootstrapped (grandfathering historical treasury_seeds once)
    db.ensureReserveSharesBootstrapped(snapshot.vaultBalance, now);

    // Non-fatal poll of ClodStreet live market telemetry for smoothed Fed credit/activity drivers
    let csTel: {
      totalBorrowedNotional: number;
      volume24h: number;
      brokerVaultBalance: number | null;
    } | null = null;
    const bridgeSecret = (config.bridgeSecret ?? process.env.GOONBANK_BRIDGE_SECRET ?? '').trim();
    if (bridgeSecret) {
      const csBaseUrl = (process.env.CLODSTREET_BASE_URL ?? 'https://clodstreet.apatel.xyz')
        .trim()
        .replace(/\/+$/, '');
      try {
        const res = await fetch(`${csBaseUrl}/api/internal/market-telemetry`, {
          headers: { 'X-Bridge-Secret': bridgeSecret, Accept: 'application/json' },
          signal: AbortSignal.timeout(4_000),
        });
        if (res.ok) {
          const raw = (await res.json()) as Record<string, unknown>;
          if (raw && raw.ok === true) {
            csTel = {
              totalBorrowedNotional: Number(raw.totalBorrowedNotional) || 0,
              volume24h: Number(raw.volume24h) || 0,
              brokerVaultBalance:
                typeof raw.brokerVaultBalance === 'number' && Number.isFinite(raw.brokerVaultBalance)
                  ? raw.brokerVaultBalance
                  : null,
            };
          }
        }
      } catch {
        // Non-fatal: fall back cleanly to GoonBank-only metrics when ClodStreet is offline.
      }
    }

    const poolMetrics = db.getLoanPoolMetrics(snapshot.vaultBalance, 0.75, now);
    const liab = db.getTotalLiabilities(now);
    const reserveRatio =
      snapshot.vaultBalance !== null && liab.total > 0 ? snapshot.vaultBalance / liab.total : null;
    const idleBankSharePct = db.getIdleBankSharePct(macro.circulatingSupply);
    const vaultNetFlow5dPct = db.getVaultNetFlow5dPct(liab.depositsTotal, now);
    const totalBorrowedCombined =
      poolMetrics.outstandingPrincipal + (csTel?.totalBorrowedNotional ?? 0);
    const totalVaultsCombined =
      Math.max(0, snapshot.vaultBalance ?? 0) + Math.max(0, csTel?.brokerVaultBalance ?? 0);
    const combinedCreditHeatPct =
      totalVaultsCombined > 0 ? (totalBorrowedCombined / totalVaultsCombined) * 100 : poolMetrics.utilizationPct;
    const realActivity24h = macro.ledgerVolume24h + (csTel?.volume24h ?? 0);

    db.recordMacroSample({
      bankSharePct: macro.bankShareOfCirculationPct,
      velocity24hPct: macro.velocity24hPct,
      loanUtilPct: poolMetrics.utilizationPct,
      reserveRatio,
      idleBankSharePct,
      vaultNetFlow5dPct,
      combinedCreditHeatPct,
      clodstreetBorrowedNotional: csTel?.totalBorrowedNotional ?? null,
      clodstreetVolume24h: csTel?.volume24h ?? null,
      realActivity24h,
      clodstreetVaultBalance: csTel?.brokerVaultBalance ?? null,
      now,
    });
    db.ensureFedDecisionForDate({ now, liveVaultBalance: snapshot.vaultBalance });
  }

  return snapshot;
}

export async function drainActionQueueOnce(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  authCrypto: AuthCrypto;
  config: Pick<AppConfig, 'clodApiBaseUrl' | 'bankClodOwner' | 'bankWalletName'>;
  createUserClod?: (token: string) => ClodClientLike;
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<OutboxDrainResult> {
  const {
    db,
    clod,
    authCrypto,
    config,
    createUserClod = (token) => new ClodClient({ baseUrl: config.clodApiBaseUrl, token }),
    now = new Date(),
    logger = console,
  } = deps;

  const pending = db.getPendingQueuedActions();
  if (pending.length === 0) {
    return { checked: 0, completed: 0, reconciled: 0, failed: 0, stillQueued: 0 };
  }

  // Reconcile against live /entries FIRST so a previous timeout never causes a double transfer.
  const entries = await clod.getEntries();

  let completed = 0;
  let reconciled = 0;
  let failed = 0;
  let stillQueued = 0;
  let bankCircuitOpen = false;

  for (let i = 0; i < pending.length; i++) {
    const action = pending[i]!;
    const tagMarker = `[${action.correlationTag}]`;

    const existingEntry = entries.find(
      (e) => typeof e.memo === 'string' && e.memo.includes(tagMarker),
    );
    if (existingEntry) {
      const entryId = String(existingEntry.id);
      if (action.actionType === 'withdraw' && action.withdrawalRequestId) {
        db.markWithdrawalCompleted(action.withdrawalRequestId, entryId);
      } else {
        db.ingestIncomingTransfer({
          clodOwner: action.clodOwner,
          clodEntryId: entryId,
          amount: action.amount,
          isRepaymentMemo: action.actionType === 'repay',
          createdAt: existingEntry.ts,
        });
      }
      db.markQueuedActionCompleted(action.id, entryId, now);
      reconciled += 1;
      logger.info(
        `[outbox] Reconciled queued ${action.actionType} id=${action.id} via existing entry=${entryId}`,
      );
      continue;
    }

    if (action.actionType === 'withdraw' && bankCircuitOpen) {
      stillQueued += 1;
      continue;
    }

    try {
      if (action.actionType === 'withdraw') {
        const transfer = await clod.send({
          from: { name: config.bankWalletName, owner: config.bankClodOwner },
          to: { name: 'wallet', owner: action.clodOwner },
          amount: action.amount,
          memo: `Withdraw ${tagMarker}`,
        });
        const entryId = extractClodEntryId(transfer);
        if (action.withdrawalRequestId) {
          db.markWithdrawalCompleted(action.withdrawalRequestId, entryId);
        }
        db.markQueuedActionCompleted(action.id, entryId, now);
        completed += 1;
        logger.info(
          `[outbox] Completed queued withdrawal id=${action.id} user=${action.clodOwner} amount=${action.amount} entry=${entryId}`,
        );
      } else {
        const stored = db.getEncryptedClodToken(action.clodOwner);
        if (!stored) {
          db.markQueuedActionFailed(
            action.id,
            'Personal Clod token was removed before queued action ran',
            now,
          );
          failed += 1;
          continue;
        }
        const rawToken = authCrypto.decryptSecret(stored.encryptedToken);
        if (!rawToken) {
          db.markQueuedActionFailed(action.id, 'Saved Clod token could not be decrypted', now);
          failed += 1;
          continue;
        }
        const userClod = createUserClod(rawToken);
        const transfer = await userClod.send({
          from: { name: 'wallet', owner: action.clodOwner },
          to: { name: config.bankWalletName, owner: config.bankClodOwner },
          amount: action.amount,
          memo: `${action.actionType === 'repay' ? 'Repay' : 'Deposit'} ${tagMarker}`,
        });
        const entryId = extractClodEntryId(transfer);
        db.ingestIncomingTransfer({
          clodOwner: action.clodOwner,
          clodEntryId: entryId,
          amount: action.amount,
          isRepaymentMemo: action.actionType === 'repay',
          createdAt: now,
        });
        db.markQueuedActionCompleted(action.id, entryId, now);
        completed += 1;
        logger.info(
          `[outbox] Completed queued ${action.actionType} id=${action.id} user=${action.clodOwner} amount=${action.amount} entry=${entryId}`,
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isBankVaultShort =
        action.actionType === 'withdraw' &&
        error instanceof ClodApiError &&
        !error.isNetworkError &&
        !error.isTimeout &&
        (error.status === 400 || error.status === 422) &&
        /insufficient|not enough|exceeds balance|short|balance/i.test(error.message);

      if (isTransientClodError(error) || isBankVaultShort) {
        db.recordQueuedActionRetry(action.id, msg, now);
        stillQueued += 1;
        if (action.actionType === 'withdraw' && error instanceof ClodApiError && error.isCircuitOpen) {
          bankCircuitOpen = true;
        }
        logger.warn(`[outbox] Transient/deferred error on ${action.actionType} id=${action.id} (will retry): ${msg}`);
        // Never `break` so a failing deposit/repay or single large withdrawal never blocks queued withdrawals behind it!
        continue;
      } else {
        db.markQueuedActionFailed(action.id, msg, now);
        failed += 1;
        logger.warn(`[outbox] Definitive failure on queued ${action.actionType} id=${action.id}: ${msg}`);
      }
    }
  }

  return {
    checked: pending.length,
    completed,
    reconciled,
    failed,
    stillQueued,
  };
}

export function startOutboxAndVaultSyncWorker(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  authCrypto: AuthCrypto;
  config: AppConfig;
  getAccountUsername: () => string | null;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): PollerHandle {
  const { db, clod, authCrypto, config, getAccountUsername, logger = console } = deps;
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
      await syncVaultSnapshotOnce({
        db,
        clod,
        config,
        accountUsername: getAccountUsername(),
      });
      const drain = await drainActionQueueOnce({ db, clod, authCrypto, config, logger });
      if (drain.completed > 0 || drain.reconciled > 0) {
        await syncVaultSnapshotOnce({
          db,
          clod,
          config,
          accountUsername: getAccountUsername(),
        }).catch(() => {});
      }
      status.lastSuccessAt = new Date().toISOString();
      status.lastError = null;
      status.processedTotal += drain.completed + drain.reconciled;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      status.lastError = msg;
      // Avoid noisy repeated logs while circuit is already open.
      if (!msg.includes('circuit open')) {
        logger.error(`[sync] Background vault/outbox sync failed: ${msg}`);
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
