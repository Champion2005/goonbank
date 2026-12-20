import type { AppConfig } from '../config.js';
import {
  ClodApiError,
  ClodClient,
  isTransientClodError,
  type ClodClientLike,
} from '../clod.js';
import type { GoonBankDB, PersistedVaultSnapshot } from '../db.js';
import { computeEconomyTelemetry, computeMacroSnapshot } from '../macro.js';
import {
  computeClodStreetTreasuryBand,
  CS_TREASURY_EMERGENCY_BUFFER,
  CS_TREASURY_MAX_RESERVE_SHARE_PCT,
  CS_TREASURY_MIN_GB_COVERAGE,
  CS_TREASURY_MIN_TRANSFER,
} from '../reserve.js';
import type { AuthCrypto } from '../web/auth.js';
import type { PollerHandle, WorkerStatus } from './deposits.js';

const CS_TREASURY_SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const CS_TREASURY_BUCKET_MS = 10 * 60 * 1000; // 10-minute idempotency bucket
let csTreasurySyncInFlight = false;
let lastCsTreasurySyncMs = 0;

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 100) / 100;
  return r === 0 ? 0 : r;
}

export interface ClodStreetTreasurySyncResult {
  action: 'none' | 'topup' | 'sweep' | 'skipped';
  amount: number;
  transferKey?: string;
  clodEntryId?: string | null;
  surplusRevenue?: number;
  reason?: string;
}

export interface ClodStreetTreasuryTelemetryPayload {
  brokerVaultBalance: number | null;
  committedLiabilities: number;
  freeRiskBuffer: number;
  globalGrossExposure: number;
  totalBorrowedNotional: number;
  volume24h?: number;
  revenueSharePct?: number | null;
  retainedRevenuePct?: number | null;
  pendingGoonBankRemittance?: number;
  lifetimeGoonBankRemitted?: number;
  brokerWalletName?: string | null;
  brokerClodOwner?: string | null;
}

/**
 * Pure computation for ClodStreet auto-treasury top-up / excess sweep action.
 */
export function computeClodStreetTreasuryDecision(params: {
  telemetry: ClodStreetTreasuryTelemetryPayload;
  gbVaultBalance: number | null;
  gbTotalCommittedLiabilities: number;
  gbReserveEquity: number | null;
  netDeployed: number;
}): {
  action: 'none' | 'topup' | 'sweep';
  amount: number;
  targetBuffer: number;
  floorBuffer: number;
  ceilingBuffer: number;
  emergencyLow: boolean;
  reason: string;
} {
  const tel = params.telemetry;
  const band = computeClodStreetTreasuryBand({
    globalGrossExposure: tel.globalGrossExposure,
    committedLiabilities: tel.committedLiabilities,
  });
  const brokerVaultBalance = tel.brokerVaultBalance ?? 0;
  const freeRiskBuffer = Math.max(0, round2(tel.freeRiskBuffer));
  const emergencyLow =
    tel.brokerVaultBalance !== null &&
    brokerVaultBalance < tel.committedLiabilities + CS_TREASURY_EMERGENCY_BUFFER;

  if (freeRiskBuffer < band.floorBuffer || emergencyLow) {
    if (params.gbVaultBalance === null || params.gbReserveEquity === null) {
      return {
        action: 'none',
        amount: 0,
        ...band,
        emergencyLow,
        reason: 'GoonBank live vault balance unavailable for top-up guardrails.',
      };
    }
    const desiredTopUp = round2(Math.max(0, band.targetBuffer - freeRiskBuffer));
    const maxByCoverage = Math.max(
      0,
      round2(params.gbVaultBalance - CS_TREASURY_MIN_GB_COVERAGE * params.gbTotalCommittedLiabilities),
    );
    const maxByReserveShare = Math.max(
      0,
      round2(CS_TREASURY_MAX_RESERVE_SHARE_PCT * params.gbReserveEquity - Math.max(0, params.netDeployed)),
    );
    const topUpAmount = round2(Math.min(desiredTopUp, maxByCoverage, maxByReserveShare));
    if (topUpAmount >= CS_TREASURY_MIN_TRANSFER) {
      return {
        action: 'topup',
        amount: topUpAmount,
        ...band,
        emergencyLow,
        reason: emergencyLow
          ? `Emergency buffer low (vault=${brokerVaultBalance}, liabilities=${tel.committedLiabilities}).`
          : `Free risk buffer (${freeRiskBuffer}) below floor (${band.floorBuffer}).`,
      };
    }
    return {
      action: 'none',
      amount: 0,
      ...band,
      emergencyLow,
      reason: `Top-up below minimum transfer (${CS_TREASURY_MIN_TRANSFER}) after guardrails (desired=${desiredTopUp}, maxCov=${maxByCoverage}, maxShare=${maxByReserveShare}).`,
    };
  }

  if (freeRiskBuffer > band.ceilingBuffer) {
    const desiredSweep = round2(Math.max(0, freeRiskBuffer - band.targetBuffer));
    if (desiredSweep >= CS_TREASURY_MIN_TRANSFER) {
      return {
        action: 'sweep',
        amount: desiredSweep,
        ...band,
        emergencyLow,
        reason: `Free risk buffer (${freeRiskBuffer}) above ceiling (${band.ceilingBuffer}).`,
      };
    }
  }

  return {
    action: 'none',
    amount: 0,
    ...band,
    emergencyLow,
    reason: 'ClodStreet free risk buffer within target band.',
  };
}

export async function executeClodStreetTreasurySync(deps: {
  db: GoonBankDB;
  clod: ClodClientLike;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'> & { bridgeSecret?: string | null };
  telemetry: ClodStreetTreasuryTelemetryPayload;
  gbVaultBalance: number | null;
  csBaseUrl?: string;
  fetchImpl?: typeof fetch;
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<ClodStreetTreasurySyncResult> {
  const {
    db,
    clod,
    config,
    telemetry,
    gbVaultBalance,
    fetchImpl = fetch,
    now = new Date(),
    logger = console,
  } = deps;
  const bridgeSecret = (config.bridgeSecret ?? process.env.GOONBANK_BRIDGE_SECRET ?? '').trim();
  const csBaseUrl = (
    deps.csBaseUrl ??
    process.env.CLODSTREET_BASE_URL ??
    'https://clodstreet.apatel.xyz'
  )
    .trim()
    .replace(/\/+$/, '');

  const reserveSnap = db.getReservePoolSnapshotOnly(gbVaultBalance, now);
  const netDeployed = db.getClodStreetNetDeployed();
  const decision = computeClodStreetTreasuryDecision({
    telemetry,
    gbVaultBalance,
    gbTotalCommittedLiabilities: reserveSnap.totalCommittedLiabilities,
    gbReserveEquity: reserveSnap.reserveEquity,
    netDeployed,
  });

  if (decision.action === 'none') {
    return { action: 'none', amount: 0, reason: decision.reason };
  }

  const bucketId = Math.floor(now.getTime() / CS_TREASURY_BUCKET_MS);

  if (decision.action === 'topup') {
    const transferKey = `gbtop-${bucketId}`;
    if (db.hasClodStreetTreasuryTransfer(transferKey)) {
      return { action: 'skipped', amount: decision.amount, transferKey, reason: 'Already executed in this bucket.' };
    }
    const memo = `GB_TREASURY_TOPUP ${transferKey}`;
    const existingEntries = await clod.getEntries().catch(() => []);
    const existing = existingEntries.find(
      (e) => typeof e.memo === 'string' && e.memo.trim() === memo,
    );
    if (existing) {
      const entryId = String(existing.id);
      db.recordClodStreetTreasuryTransfer({
        transferKey,
        direction: 'topup',
        amount: existing.amount,
        clodEntryId: entryId,
        memo,
        status: 'completed',
        now,
      });
      return { action: 'topup', amount: existing.amount, transferKey, clodEntryId: entryId, reason: 'Reconciled existing transfer.' };
    }

    const brokerWalletName = (telemetry.brokerWalletName || 'clodstreet').trim();
    const brokerClodOwner = (telemetry.brokerClodOwner || config.bankClodOwner).trim();
    const transfer = await clod.send({
      from: { name: config.bankWalletName, owner: config.bankClodOwner },
      to: { name: brokerWalletName, owner: brokerClodOwner },
      amount: decision.amount,
      memo,
    });
    const entryId = extractClodEntryId(transfer);
    db.recordClodStreetTreasuryTransfer({
      transferKey,
      direction: 'topup',
      amount: decision.amount,
      clodEntryId: entryId,
      memo,
      status: 'completed',
      now,
    });
    logger.info(
      `[treasury] Auto top-up to ClodStreet key=${transferKey} amount=${decision.amount} entry=${entryId} (${decision.reason})`,
    );
    return { action: 'topup', amount: decision.amount, transferKey, clodEntryId: entryId, reason: decision.reason };
  }

  // Sweep excess buffer back from ClodStreet
  if (!bridgeSecret) {
    return { action: 'skipped', amount: 0, reason: 'Bridge secret missing for treasury sweep.' };
  }
  const sweepKey = `gbswp-${bucketId}`;
  if (db.hasClodStreetTreasuryTransfer(sweepKey)) {
    return { action: 'skipped', amount: decision.amount, transferKey: sweepKey, reason: 'Already executed in this bucket.' };
  }
  const res = await fetchImpl(`${csBaseUrl}/api/internal/treasury-sweep`, {
    method: 'POST',
    headers: {
      'X-Bridge-Secret': bridgeSecret,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ sweepKey, amount: decision.amount }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    logger.warn(`[treasury] ClodStreet sweep failed (${res.status}): ${errText.slice(0, 200)}`);
    return { action: 'skipped', amount: 0, transferKey: sweepKey, reason: `Sweep HTTP ${res.status}` };
  }
  const body = (await res.json()) as Record<string, unknown>;
  const sweptAmount =
    typeof body.amount === 'number' && Number.isFinite(body.amount) && body.amount > 0
      ? round2(body.amount)
      : decision.amount;
  const entryId =
    body.clodEntryId !== undefined && body.clodEntryId !== null
      ? String(body.clodEntryId)
      : body.entryId !== undefined && body.entryId !== null
        ? String(body.entryId)
        : null;
  const rec = db.recordClodStreetTreasuryTransfer({
    transferKey: sweepKey,
    direction: 'sweep',
    amount: sweptAmount,
    clodEntryId: entryId,
    memo: `CS_TREASURY_SWEEP ${sweepKey}`,
    status: 'completed',
    now,
  });
  logger.info(
    `[treasury] Auto sweep from ClodStreet key=${sweepKey} amount=${sweptAmount} entry=${entryId ?? 'none'} surplusRevenue=${rec.surplusAmount} (${decision.reason})`,
  );
  return {
    action: 'sweep',
    amount: sweptAmount,
    transferKey: sweepKey,
    clodEntryId: entryId,
    surplusRevenue: rec.surplusAmount,
    reason: decision.reason,
  };
}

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
    // and auto-treasury backing band management.
    let csTel: {
      totalBorrowedNotional: number;
      volume24h: number;
      brokerVaultBalance: number | null;
      committedLiabilities: number;
      freeRiskBuffer: number;
      globalGrossExposure: number;
      revenueSharePct: number | null;
      retainedRevenuePct: number | null;
      pendingGoonBankRemittance: number;
      lifetimeGoonBankRemitted: number;
      brokerWalletName: string | null;
      brokerClodOwner: string | null;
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
              committedLiabilities: Number(raw.committedLiabilities) || 0,
              freeRiskBuffer: Number(raw.freeRiskBuffer) || 0,
              globalGrossExposure: Number(raw.globalGrossExposure) || 0,
              revenueSharePct:
                typeof raw.revenueSharePct === 'number' && Number.isFinite(raw.revenueSharePct)
                  ? raw.revenueSharePct
                  : null,
              retainedRevenuePct:
                typeof raw.retainedRevenuePct === 'number' && Number.isFinite(raw.retainedRevenuePct)
                  ? raw.retainedRevenuePct
                  : null,
              pendingGoonBankRemittance: Number(raw.pendingGoonBankRemittance) || 0,
              lifetimeGoonBankRemitted: Number(raw.lifetimeGoonBankRemitted) || 0,
              brokerWalletName: typeof raw.brokerWalletName === 'string' ? raw.brokerWalletName : null,
              brokerClodOwner: typeof raw.brokerClodOwner === 'string' ? raw.brokerClodOwner : null,
            };
            const hasTreasuryFields =
              typeof raw.freeRiskBuffer === 'number' &&
              Number.isFinite(raw.freeRiskBuffer) &&
              typeof raw.committedLiabilities === 'number' &&
              Number.isFinite(raw.committedLiabilities);
            if (hasTreasuryFields) {
              db.recordClodStreetTreasuryTelemetry({
                brokerVaultBalance: csTel.brokerVaultBalance,
                committedLiabilities: csTel.committedLiabilities,
                freeRiskBuffer: csTel.freeRiskBuffer,
                globalGrossExposure: csTel.globalGrossExposure,
                totalBorrowedNotional: csTel.totalBorrowedNotional,
                revenueSharePct: csTel.revenueSharePct,
                retainedRevenuePct: csTel.retainedRevenuePct,
                pendingGoonBankRemittance: csTel.pendingGoonBankRemittance,
                lifetimeGoonBankRemitted: csTel.lifetimeGoonBankRemitted,
                brokerWalletName: csTel.brokerWalletName,
                brokerClodOwner: csTel.brokerClodOwner,
                polledAt: now.toISOString(),
              });

              // Throttled auto-treasury top-up / excess sweep loop (every 5 minutes with in-flight mutex)
              if (!csTreasurySyncInFlight && now.getTime() - lastCsTreasurySyncMs >= CS_TREASURY_SYNC_INTERVAL_MS) {
                csTreasurySyncInFlight = true;
                lastCsTreasurySyncMs = now.getTime();
                try {
                  await executeClodStreetTreasurySync({
                    db,
                    clod,
                    config,
                    telemetry: csTel,
                    gbVaultBalance: snapshot.vaultBalance,
                    csBaseUrl,
                    now,
                  });
                } catch (err) {
                  console.warn(
                    `[treasury] Auto-treasury sync error: ${err instanceof Error ? err.message : String(err)}`,
                  );
                } finally {
                  csTreasurySyncInFlight = false;
                }
              }
            }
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
