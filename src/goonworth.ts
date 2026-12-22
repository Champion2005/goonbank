import type { DatabaseSync } from 'node:sqlite';
import type { ClodClientLike } from './clod.js';
import type { GoonBankDB } from './db.js';
import { fromUnits, MONEY_SCALE } from './money.js';

export type GoonWorthRange = '1d' | '7d' | '30d' | 'all';

export const DEFAULT_CLODSTREET_BASE_URL = 'https://clodstreet.apatel.xyz';
export const SNAPSHOT_MIN_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
export const SNAPSHOT_DELTA_THRESHOLD_UNITS = 100; // > 1.00 CC triggers immediate snapshot
const MAX_HISTORY_POINTS = 240;

const RANGE_SPAN_MS: Record<GoonWorthRange, number | null> = {
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
  all: null,
};

const initializedDbs = new WeakSet<DatabaseSync>();

function toSignedUnits(amount: number): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 0;
  const units = Math.round(amount * MONEY_SCALE);
  return units === 0 ? 0 : units;
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 100) / 100;
  return r === 0 ? 0 : r;
}

export function normalizeGoonWorthRange(raw: string | null | undefined): GoonWorthRange {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '1d' || normalized === '7d' || normalized === '30d' || normalized === 'all') {
    return normalized;
  }
  return '7d';
}

export function initGoonWorthTables(sqlite: DatabaseSync): void {
  if (initializedDbs.has(sqlite)) return;
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS net_worth_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      clod_owner TEXT NOT NULL,
      net_worth INTEGER NOT NULL,
      wallet INTEGER NOT NULL,
      deposits INTEGER NOT NULL,
      bonds INTEGER NOT NULL,
      clodstreet INTEGER NOT NULL,
      loans INTEGER NOT NULL,
      captured_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_owner_captured
      ON net_worth_snapshots (clod_owner, captured_at);
  `);
  const cols = new Set(
    (sqlite.prepare('PRAGMA table_info(net_worth_snapshots)').all() as Array<{ name: string }>).map(
      (c) => c.name,
    ),
  );
  if (!cols.has('reserve_shares')) {
    sqlite.exec('ALTER TABLE net_worth_snapshots ADD COLUMN reserve_shares INTEGER NOT NULL DEFAULT 0');
  }
  initializedDbs.add(sqlite);
}

export interface ClodStreetEquityResult {
  connected: boolean;
  cash: number;
  positionsEquity: number;
  crossCollateralPledged: number;
  netClodStreetEquity: number;
  openPositionsCount: number;
  unrealizedPnl: number;
}

export async function fetchClodStreetUserEquity(params: {
  discordId: string;
  baseUrl?: string | null;
  bridgeSecret?: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ClodStreetEquityResult> {
  const empty: ClodStreetEquityResult = {
    connected: false,
    cash: 0,
    positionsEquity: 0,
    crossCollateralPledged: 0,
    netClodStreetEquity: 0,
    openPositionsCount: 0,
    unrealizedPnl: 0,
  };

  const secret = (params.bridgeSecret ?? process.env.GOONBANK_BRIDGE_SECRET ?? '').trim();
  const baseUrl = (params.baseUrl ?? process.env.CLODSTREET_BASE_URL ?? DEFAULT_CLODSTREET_BASE_URL)
    .trim()
    .replace(/\/+$/, '');

  if (!secret || !baseUrl || !params.discordId.trim()) {
    return empty;
  }

  const doFetch = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? 4_000;
  const endpoint = `${baseUrl}/api/internal/user-equity/${encodeURIComponent(params.discordId.trim())}`;

  try {
    const res = await doFetch(endpoint, {
      method: 'GET',
      headers: {
        'X-Bridge-Secret': secret,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return empty;
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || raw.ok !== true) return empty;

    const num = (v: unknown): number => {
      const n = Number(v);
      return Number.isFinite(n) ? round2(n) : 0;
    };

    return {
      connected: true,
      cash: num(raw.cash),
      positionsEquity: num(raw.positionsEquity),
      crossCollateralPledged: num(raw.crossCollateralPledged),
      netClodStreetEquity: num(raw.netClodStreetEquity),
      openPositionsCount:
        typeof raw.openPositionsCount === 'number' && Number.isFinite(raw.openPositionsCount)
          ? Math.max(0, Math.floor(raw.openPositionsCount))
          : 0,
      unrealizedPnl: num(raw.unrealizedPnl),
    };
  } catch {
    return empty;
  }
}

export interface NetWorthSnapshotInput {
  clodOwner: string;
  netWorth: number;
  wallet: number;
  deposits: number;
  bonds: number;
  clodStreet: number;
  loans: number;
  reserveShares?: number;
}

export interface NetWorthHistoryPoint {
  capturedAt: string;
  t: number;
  netWorth: number;
  wallet: number;
  deposits: number;
  bonds: number;
  clodStreet: number;
  loans: number;
  reserveShares: number;
}

interface RawSnapshotRow {
  id: number;
  clod_owner: string;
  net_worth: number;
  wallet: number;
  deposits: number;
  bonds: number;
  clodstreet: number;
  loans: number;
  reserve_shares?: number;
  captured_at: string;
}

export function recordNetWorthSnapshot(
  sqlite: DatabaseSync,
  snapshot: NetWorthSnapshotInput,
  opts?: { force?: boolean; now?: Date; clodStreetDegraded?: boolean },
): { recorded: boolean; id: number | null } {
  initGoonWorthTables(sqlite);

  const now = opts?.now ?? new Date();
  const nowMs = now.getTime();
  const netWorthUnits = toSignedUnits(snapshot.netWorth);
  const walletUnits = toSignedUnits(snapshot.wallet);
  const depositsUnits = toSignedUnits(snapshot.deposits);
  const bondsUnits = toSignedUnits(snapshot.bonds);
  const clodStreetUnits = toSignedUnits(snapshot.clodStreet);
  const loansUnits = toSignedUnits(snapshot.loans);
  const reserveSharesUnits = toSignedUnits(snapshot.reserveShares ?? 0);

  const last = sqlite
    .prepare(
      `SELECT id, net_worth, clodstreet, captured_at
       FROM net_worth_snapshots
       WHERE clod_owner = ?
       ORDER BY captured_at DESC, id DESC
       LIMIT 1`,
    )
    .get(snapshot.clodOwner) as
    | { id: number; net_worth: number; clodstreet: number; captured_at: string }
    | undefined;

  // Avoid recording a false dip when ClodStreet is transiently unreachable for a user with ClodStreet equity.
  if (last && opts?.clodStreetDegraded && !opts?.force && Number(last.clodstreet) !== 0) {
    return { recorded: false, id: null };
  }

  let shouldInsert = Boolean(opts?.force) || !last;
  if (!shouldInsert && last) {
    const lastMs = new Date(last.captured_at).getTime();
    const elapsedMs = Number.isFinite(lastMs) ? nowMs - lastMs : SNAPSHOT_MIN_INTERVAL_MS;
    const deltaUnits = Math.abs(netWorthUnits - Number(last.net_worth));
    if (elapsedMs >= SNAPSHOT_MIN_INTERVAL_MS || deltaUnits > SNAPSHOT_DELTA_THRESHOLD_UNITS) {
      shouldInsert = true;
    }
  }

  if (!shouldInsert) {
    return { recorded: false, id: null };
  }

  const info = sqlite
    .prepare(
      `INSERT INTO net_worth_snapshots (
        clod_owner, net_worth, wallet, deposits, bonds, clodstreet, loans, reserve_shares, captured_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      snapshot.clodOwner,
      netWorthUnits,
      walletUnits,
      depositsUnits,
      bondsUnits,
      clodStreetUnits,
      loansUnits,
      reserveSharesUnits,
      now.toISOString(),
    );

  return {
    recorded: true,
    id: typeof info.lastInsertRowid === 'bigint' ? Number(info.lastInsertRowid) : Number(info.lastInsertRowid),
  };
}

function mapSnapshotRow(row: RawSnapshotRow): NetWorthHistoryPoint {
  const t = new Date(row.captured_at).getTime();
  return {
    capturedAt: row.captured_at,
    t: Number.isFinite(t) ? t : 0,
    netWorth: fromUnits(Number(row.net_worth)),
    wallet: fromUnits(Number(row.wallet)),
    deposits: fromUnits(Number(row.deposits)),
    bonds: fromUnits(Number(row.bonds)),
    clodStreet: fromUnits(Number(row.clodstreet)),
    loans: fromUnits(Number(row.loans)),
    reserveShares: fromUnits(Number(row.reserve_shares ?? 0)),
  };
}

export function getNetWorthHistory(
  sqlite: DatabaseSync,
  clodOwner: string,
  range: GoonWorthRange,
  now: Date = new Date(),
): NetWorthHistoryPoint[] {
  initGoonWorthTables(sqlite);

  const spanMs = RANGE_SPAN_MS[range];
  if (spanMs === null) {
    const rows = sqlite
      .prepare(
        `SELECT id, clod_owner, net_worth, wallet, deposits, bonds, clodstreet, loans, reserve_shares, captured_at
         FROM net_worth_snapshots
         WHERE clod_owner = ?
         ORDER BY captured_at ASC, id ASC`,
      )
      .all(clodOwner) as unknown as RawSnapshotRow[];
    return rows.map(mapSnapshotRow);
  }

  const sinceIso = new Date(now.getTime() - spanMs).toISOString();
  const rows = sqlite
    .prepare(
      `SELECT id, clod_owner, net_worth, wallet, deposits, bonds, clodstreet, loans, reserve_shares, captured_at
       FROM net_worth_snapshots
       WHERE clod_owner = ? AND captured_at >= ?
       ORDER BY captured_at ASC, id ASC`,
    )
    .all(clodOwner, sinceIso) as unknown as RawSnapshotRow[];

  return rows.map(mapSnapshotRow);
}

function downsamplePoints(points: NetWorthHistoryPoint[], maxPoints: number): NetWorthHistoryPoint[] {
  if (points.length <= maxPoints) return points;
  const sampled: NetWorthHistoryPoint[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    const idx = i === maxPoints - 1 ? points.length - 1 : Math.round(i * step);
    sampled.push(points[idx]!);
  }
  return sampled;
}

async function resolvePersonalWalletBalance(
  db: GoonBankDB,
  clod: ClodClientLike | null | undefined,
  clodOwner: string,
): Promise<{ balance: number; live: boolean; displayName: string | null }> {
  const cachedDisplay = db.getKnownOwnersMap().get(clodOwner) ?? null;

  if (clod && clod.getHealth?.().circuitState !== 'open') {
    try {
      const wallets = await clod.getWallets();
      const targetLower = clodOwner.toLowerCase();
      const match = wallets.find(
        (w) =>
          w.name.toLowerCase() === 'wallet' &&
          (w.owner === clodOwner || w.owner.toLowerCase() === targetLower),
      );
      if (match && typeof match.balance === 'number' && Number.isFinite(match.balance)) {
        return {
          balance: round2(match.balance),
          live: true,
          displayName: match.username ?? match.display ?? cachedDisplay,
        };
      }
      return {
        balance: 0,
        live: true,
        displayName: cachedDisplay,
      };
    } catch {
      // Fall through to cached wallet balance when Clod API is temporarily unavailable.
    }
  }

  const cached = db.getKnownOwnerWalletBalance(clodOwner);
  return {
    balance: typeof cached === 'number' && Number.isFinite(cached) ? round2(cached) : 0,
    live: false,
    displayName: cachedDisplay,
  };
}

export interface ComputeGoonWorthParams {
  db: GoonBankDB;
  clodOwner: string;
  clod?: ClodClientLike | null;
  bridgeSecret?: string | null;
  clodStreetBaseUrl?: string | null;
  poolUtilizationCap?: number;
  range?: string | null;
  recordSnapshot?: boolean;
  forceSnapshot?: boolean;
  now?: Date;
  fetchImpl?: typeof fetch;
}

export interface GoonWorthPayload {
  clodOwner: string;
  displayName: string;
  capturedAt: string;
  range: GoonWorthRange;
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  debtRatioPct: number;
  wallet: number;
  walletLive: boolean;
  deposits: number;
  bonds: number;
  bondsPrincipal: number;
  bondsFaceValue: number;
  bondsCount: number;
  bondsRateGainPnl: number;
  clodStreet: number;
  clodStreetConnected: boolean;
  reserveShares: number;
  loans: number;
  loansPrincipal: number;
  loansAccruedInterest: number;
  activeLoansCount: number;
  hasDefaultedLoan: boolean;
  changeAmount: number;
  changePct: number;
  snapshotCount: number;
  breakdown: {
    depositsEligible: number;
    depositsLocked: number;
    depositsCollateral: number;
    depositsCrossCollateral: number;
    depositsWithdrawable: number;
    clodStreetCash: number;
    clodStreetPositionsEquity: number;
    clodStreetCrossCollateralPledged: number;
    clodStreetOpenPositionsCount: number;
    clodStreetUnrealizedPnl: number;
  };
  clodStreetBaseUrl: string;
  history: NetWorthHistoryPoint[];
}

export async function computeGoonWorth(params: ComputeGoonWorthParams): Promise<GoonWorthPayload> {
  const {
    db,
    clodOwner,
    clod = null,
    bridgeSecret = null,
    clodStreetBaseUrl = null,
    poolUtilizationCap,
    recordSnapshot = true,
    forceSnapshot = false,
    now = new Date(),
    fetchImpl,
  } = params;

  initGoonWorthTables(db.sqlite);
  const range = normalizeGoonWorthRange(params.range);
  const resolvedClodStreetUrl = (
    clodStreetBaseUrl ??
    process.env.CLODSTREET_BASE_URL ??
    DEFAULT_CLODSTREET_BASE_URL
  )
    .trim()
    .replace(/\/+$/, '');

  // Fetch external live feeds concurrently (both fail-safe & bounded latency).
  const [walletRes, csRes] = await Promise.all([
    resolvePersonalWalletBalance(db, clod, clodOwner),
    fetchClodStreetUserEquity({
      discordId: clodOwner,
      baseUrl: resolvedClodStreetUrl,
      bridgeSecret,
      fetchImpl,
    }),
  ]);

  // Local GoonBank state (exact ledger deposits, active bonds MTM, active/defaulted loans).
  const balanceBreakdown = db.getBalanceBreakdown(clodOwner, now);
  const vaultSnap = db.getVaultSnapshot();
  const fedDecision = db.ensureFedDecisionForDate({
    now,
    liveVaultBalance: vaultSnap.vaultBalance,
    poolUtilizationCap,
  });

  const activeBonds = db
    .getBondsByOwner(clodOwner, fedDecision, now)
    .filter((b) => b.status === 'active');

  let bondsMtmUnits = 0;
  let bondsPrincipalUnits = 0;
  let bondsFaceUnits = 0;
  let bondsRateGainUnits = 0;
  for (const b of activeBonds) {
    bondsMtmUnits += toSignedUnits(b.valuation.fairMarkToMarket);
    bondsPrincipalUnits += toSignedUnits(b.principal);
    bondsFaceUnits += toSignedUnits(b.faceValue);
    bondsRateGainUnits += toSignedUnits(b.valuation.rateGainPnl);
  }

  const openLoans = db
    .getLoansByOwner(clodOwner, 100)
    .filter((l) => l.status === 'active' || l.status === 'defaulted');

  let loansPrincipalUnits = 0;
  let loansInterestUnits = 0;
  let hasDefaultedLoan = false;
  for (const l of openLoans) {
    loansPrincipalUnits += toSignedUnits(l.remainingPrincipal);
    loansInterestUnits += toSignedUnits(l.accruedInterest);
    if (l.status === 'defaulted') hasDefaultedLoan = true;
  }

  const walletUnits = toSignedUnits(walletRes.balance);
  const depositsUnits = toSignedUnits(balanceBreakdown.total);
  const clodStreetUnits = toSignedUnits(csRes.netClodStreetEquity);
  const reserveShares = db.getOwnerReserveShareNav(clodOwner, db.getVaultSnapshot().vaultBalance, now);
  const reserveSharesUnits = toSignedUnits(reserveShares);
  const loansUnits = loansPrincipalUnits + loansInterestUnits;

  // Exact Net Worth Formula (NO DOUBLE COUNTING):
  // XC-pledged deposits live inside `deposits`, while `clodStreet` excludes `crossMargin`.
  const totalAssetsUnits = walletUnits + depositsUnits + bondsMtmUnits + clodStreetUnits + reserveSharesUnits;
  const totalLiabilitiesUnits = loansUnits;
  const netWorthUnits = totalAssetsUnits - totalLiabilitiesUnits;

  const wallet = fromUnits(walletUnits);
  const deposits = fromUnits(depositsUnits);
  const bonds = fromUnits(bondsMtmUnits);
  const clodStreet = fromUnits(clodStreetUnits);
  const loans = fromUnits(loansUnits);
  const totalAssets = fromUnits(totalAssetsUnits);
  const totalLiabilities = fromUnits(totalLiabilitiesUnits);
  const netWorth = fromUnits(netWorthUnits);

  const debtRatioPct =
    totalAssets > 0
      ? round2((totalLiabilities / totalAssets) * 100)
      : totalLiabilities > 0
        ? 100
        : 0;

  const bridgeConfigured = Boolean((bridgeSecret ?? process.env.GOONBANK_BRIDGE_SECRET ?? '').trim());
  if (recordSnapshot) {
    recordNetWorthSnapshot(
      db.sqlite,
      {
        clodOwner,
        netWorth,
        wallet,
        deposits,
        bonds,
        clodStreet,
        loans,
        reserveShares,
      },
      {
        force: forceSnapshot,
        now,
        clodStreetDegraded: bridgeConfigured && !csRes.connected,
      },
    );
  }

  const storedHistory = getNetWorthHistory(db.sqlite, clodOwner, range, now);
  const livePoint: NetWorthHistoryPoint = {
    capturedAt: now.toISOString(),
    t: now.getTime(),
    netWorth,
    wallet,
    deposits,
    bonds,
    clodStreet,
    loans,
    reserveShares,
  };

  const historyRaw = storedHistory.slice();
  const lastStored = historyRaw[historyRaw.length - 1];
  if (
    !lastStored ||
    Math.abs(toSignedUnits(lastStored.netWorth) - netWorthUnits) > 0 ||
    now.getTime() - lastStored.t >= 60_000
  ) {
    historyRaw.push(livePoint);
  }

  const history = downsamplePoints(historyRaw, MAX_HISTORY_POINTS);
  const firstPoint = history[0] ?? livePoint;
  const startUnits = toSignedUnits(firstPoint.netWorth);
  const changeAmount = fromUnits(netWorthUnits - startUnits);
  const startAbs = Math.abs(firstPoint.netWorth);
  const changePct =
    history.length >= 2 && startAbs >= 0.005 ? round2((changeAmount / startAbs) * 100) : 0;

  return {
    clodOwner,
    displayName: walletRes.displayName ?? clodOwner,
    capturedAt: now.toISOString(),
    range,
    netWorth,
    totalAssets,
    totalLiabilities,
    debtRatioPct,
    wallet,
    walletLive: walletRes.live,
    deposits,
    bonds,
    bondsPrincipal: fromUnits(bondsPrincipalUnits),
    bondsFaceValue: fromUnits(bondsFaceUnits),
    bondsCount: activeBonds.length,
    bondsRateGainPnl: fromUnits(bondsRateGainUnits),
    clodStreet,
    clodStreetConnected: csRes.connected,
    reserveShares,
    loans,
    loansPrincipal: fromUnits(loansPrincipalUnits),
    loansAccruedInterest: fromUnits(loansInterestUnits),
    activeLoansCount: openLoans.length,
    hasDefaultedLoan,
    changeAmount,
    changePct,
    snapshotCount: storedHistory.length,
    breakdown: {
      depositsEligible: balanceBreakdown.eligible,
      depositsLocked: balanceBreakdown.locked,
      depositsCollateral: balanceBreakdown.collateralLocked,
      depositsCrossCollateral: balanceBreakdown.crossCollateralLocked,
      depositsWithdrawable: balanceBreakdown.withdrawable,
      clodStreetCash: csRes.cash,
      clodStreetPositionsEquity: csRes.positionsEquity,
      clodStreetCrossCollateralPledged: csRes.crossCollateralPledged,
      clodStreetOpenPositionsCount: csRes.openPositionsCount,
      clodStreetUnrealizedPnl: csRes.unrealizedPnl,
    },
    clodStreetBaseUrl: resolvedClodStreetUrl,
    history,
  };
}

export interface GoonWorthLeaderboardEntry {
  rank: number;
  clodOwner: string;
  displayName: string;
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  wallet: number;
  deposits: number;
  bonds: number;
  reserveShares: number;
  clodStreet: number;
  loans: number;
}

export interface GoonWorthLeaderboardPayload {
  capturedAt: string;
  totalRanked: number;
  entries: GoonWorthLeaderboardEntry[];
  callerEntry: GoonWorthLeaderboardEntry | null;
  walletLive: boolean;
  clodStreetConnected: boolean;
}

export interface ComputeGoonWorthLeaderboardParams {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  bridgeSecret?: string | null;
  clodStreetBaseUrl?: string | null;
  treasuryOwners?: string[];
  poolUtilizationCap?: number;
  limit?: number;
  callerDiscordId?: string | null;
  now?: Date;
  fetchImpl?: typeof fetch;
}

export interface ClodStreetBatchEquityResult {
  connected: boolean;
  notFound?: boolean;
  byOwner: Map<string, { netClodStreetEquity: number; displayName: string | null }>;
}

const MAX_FALLBACK_CANDIDATES = 30;
const FALLBACK_CONCURRENCY = 6;

async function fetchClodStreetEquitiesFallback(params: {
  candidateIds: string[];
  baseUrl: string;
  bridgeSecret: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{ connected: boolean; byOwner: Map<string, { netClodStreetEquity: number; displayName: string | null }> }> {
  const byOwner = new Map<string, { netClodStreetEquity: number; displayName: string | null }>();
  const targets = params.candidateIds.slice(0, MAX_FALLBACK_CANDIDATES);
  if (targets.length === 0) return { connected: false, byOwner };

  let anyConnected = false;
  let nextIdx = 0;
  const workerCount = Math.min(FALLBACK_CONCURRENCY, targets.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIdx < targets.length) {
      const idx = nextIdx++;
      const discordId = targets[idx]!;
      const res = await fetchClodStreetUserEquity({
        discordId,
        baseUrl: params.baseUrl,
        bridgeSecret: params.bridgeSecret,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
      });
      if (res.connected) {
        anyConnected = true;
        byOwner.set(discordId, {
          netClodStreetEquity: res.netClodStreetEquity,
          displayName: null,
        });
      }
    }
  });
  await Promise.all(workers);
  return { connected: anyConnected, byOwner };
}

export async function fetchAllClodStreetEquities(params: {
  baseUrl?: string | null;
  bridgeSecret?: string | null;
  candidateIds?: string[];
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ClodStreetBatchEquityResult> {
  const empty: ClodStreetBatchEquityResult = {
    connected: false,
    byOwner: new Map(),
  };

  const secret = (params.bridgeSecret ?? process.env.GOONBANK_BRIDGE_SECRET ?? '').trim();
  const baseUrl = (params.baseUrl ?? process.env.CLODSTREET_BASE_URL ?? DEFAULT_CLODSTREET_BASE_URL)
    .trim()
    .replace(/\/+$/, '');

  if (!secret || !baseUrl) {
    return empty;
  }

  const doFetch = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? 4_000;
  const endpoint = `${baseUrl}/api/internal/users-equity`;

  try {
    const res = await doFetch(endpoint, {
      method: 'GET',
      headers: {
        'X-Bridge-Secret': secret,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 404) {
      if (params.candidateIds && params.candidateIds.length > 0) {
        const fb = await fetchClodStreetEquitiesFallback({
          candidateIds: params.candidateIds,
          baseUrl,
          bridgeSecret: secret,
          timeoutMs,
          fetchImpl: doFetch,
        });
        return { connected: fb.connected, notFound: true, byOwner: fb.byOwner };
      }
      return { connected: false, notFound: true, byOwner: new Map() };
    }

    if (!res.ok) return empty;
    const raw = (await res.json()) as Record<string, unknown> | null;
    if (!raw || raw.ok !== true || !Array.isArray(raw.users)) return empty;

    const byOwner = new Map<string, { netClodStreetEquity: number; displayName: string | null }>();
    for (const item of raw.users) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const discordId = typeof row.discordId === 'string' ? row.discordId.trim() : '';
      if (!discordId) continue;
      const eqRaw = Number(row.netClodStreetEquity);
      const netClodStreetEquity = Number.isFinite(eqRaw) ? round2(eqRaw) : 0;
      const displayName =
        typeof row.displayName === 'string' && row.displayName.trim()
          ? row.displayName.trim()
          : null;
      byOwner.set(discordId, { netClodStreetEquity, displayName });
    }

    return { connected: true, byOwner };
  } catch {
    return empty;
  }
}

export async function computeGoonWorthLeaderboard(
  params: ComputeGoonWorthLeaderboardParams,
): Promise<GoonWorthLeaderboardPayload> {
  const {
    db,
    clod = null,
    bridgeSecret = null,
    clodStreetBaseUrl = null,
    treasuryOwners = [],
    poolUtilizationCap,
    callerDiscordId = null,
    now = new Date(),
    fetchImpl,
  } = params;

  initGoonWorthTables(db.sqlite);

  const rawLimit = Number(params.limit);
  const limit = Number.isInteger(rawLimit)
    ? Math.max(1, Math.min(20, rawLimit))
    : Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.max(1, Math.min(20, Math.floor(rawLimit)))
      : 10;

  // NEVER exclude bankClodOwner — Champion is a real player whose personal 'wallet' is distinct from 'goonbank'.
  const excludedOwners = new Set(
    treasuryOwners.map((o) => o.trim().toLowerCase()).filter(Boolean),
  );

  const resolvedClodStreetUrl = (
    clodStreetBaseUrl ??
    process.env.CLODSTREET_BASE_URL ??
    DEFAULT_CLODSTREET_BASE_URL
  )
    .trim()
    .replace(/\/+$/, '');

  const fetchAllPersonalWallets = async (): Promise<{
    walletMap: Map<string, number>;
    liveDisplayMap: Map<string, string>;
    walletLive: boolean;
  }> => {
    const walletMap = new Map<string, number>();
    const liveDisplayMap = new Map<string, string>();

    if (clod && clod.getHealth?.().circuitState !== 'open') {
      try {
        const wallets = await clod.getWallets();
        for (const w of wallets) {
          const owner = (w.owner ?? '').trim();
          if (!owner) continue;
          const isPersonalWallet = (w.name ?? '').trim().toLowerCase() === 'wallet';
          const label = (w.username ?? w.display ?? '').trim();
          if (label && (isPersonalWallet || !liveDisplayMap.has(owner))) {
            liveDisplayMap.set(owner, label);
          }
          if (isPersonalWallet && typeof w.balance === 'number' && Number.isFinite(w.balance)) {
            walletMap.set(owner, round2(w.balance));
          }
        }
        return { walletMap, liveDisplayMap, walletLive: true };
      } catch {
        // Fall through to cached known_owners balances.
      }
    }

    const cachedRows = db.sqlite
      .prepare(
        `SELECT clod_owner, display_name, wallet_balance
         FROM known_owners
         WHERE wallet_balance IS NOT NULL`,
      )
      .all() as Array<{ clod_owner: string; display_name: string; wallet_balance: number }>;
    for (const r of cachedRows) {
      const owner = (r.clod_owner ?? '').trim();
      if (!owner) continue;
      if (r.display_name && r.display_name.trim()) {
        liveDisplayMap.set(owner, r.display_name.trim());
      }
      walletMap.set(owner, fromUnits(Number(r.wallet_balance)));
    }
    return { walletMap, liveDisplayMap, walletLive: false };
  };

  const [walletRes, initialCsRes] = await Promise.all([
    fetchAllPersonalWallets(),
    fetchAllClodStreetEquities({
      baseUrl: resolvedClodStreetUrl,
      bridgeSecret,
      fetchImpl,
    }),
  ]);

  const { walletMap, liveDisplayMap, walletLive } = walletRes;
  let csRes = initialCsRes;

  // Assemble candidate owners from all asset/liability sources.
  const candidates = new Set<string>();
  const addCandidate = (rawOwner: string | null | undefined) => {
    const owner = (rawOwner ?? '').trim();
    if (!owner) return;
    if (excludedOwners.has(owner.toLowerCase())) return;
    candidates.add(owner);
  };

  for (const owner of walletMap.keys()) addCandidate(owner);

  const depositOwners = db.sqlite
    .prepare(`SELECT DISTINCT clod_owner FROM deposits WHERE remaining_amount > 0`)
    .all() as Array<{ clod_owner: string }>;
  for (const r of depositOwners) addCandidate(r.clod_owner);

  const bondOwners = db.sqlite
    .prepare(`SELECT DISTINCT clod_owner FROM bonds WHERE status = 'active'`)
    .all() as Array<{ clod_owner: string }>;
  for (const r of bondOwners) addCandidate(r.clod_owner);

  const loanOwners = db.sqlite
    .prepare(`SELECT DISTINCT clod_owner FROM loans WHERE status IN ('active', 'defaulted')`)
    .all() as Array<{ clod_owner: string }>;
  for (const r of loanOwners) addCandidate(r.clod_owner);

  const reserveRows = db.sqlite
    .prepare(
      `SELECT clod_owner, COALESCE(SUM(shares_units), 0) AS total
       FROM reserve_share_lots
       WHERE shares_units > 0
       GROUP BY clod_owner`,
    )
    .all() as Array<{ clod_owner: string; total: number }>;
  for (const r of reserveRows) addCandidate(r.clod_owner);

  for (const [owner, info] of csRes.byOwner.entries()) {
    if (info.netClodStreetEquity !== 0) {
      addCandidate(owner);
    }
  }

  // Graceful fallback when ClodStreet doesn't expose /api/internal/users-equity yet (404).
  if (csRes.notFound && candidates.size > 0) {
    csRes = await fetchAllClodStreetEquities({
      baseUrl: resolvedClodStreetUrl,
      bridgeSecret,
      candidateIds: Array.from(candidates),
      fetchImpl,
    });
  }

  // Shared bank state computed once outside the per-owner loop.
  const vaultSnap = db.getVaultSnapshot();
  const fedDecision = db.ensureFedDecisionForDate({
    now,
    liveVaultBalance: vaultSnap.vaultBalance,
    poolUtilizationCap,
  });
  const reserveSnap = db.getReservePoolSnapshotOnly(vaultSnap.vaultBalance, now);
  const knownOwnersMap = db.getKnownOwnersMap();

  const reserveSharesUnitsMap = new Map<string, number>();
  for (const r of reserveRows) {
    const sharesUnits = Number(r.total);
    if (sharesUnits > 0) {
      reserveSharesUnitsMap.set(r.clod_owner, Math.round(sharesUnits * reserveSnap.sharePrice));
    }
  }

  const ranked: GoonWorthLeaderboardEntry[] = [];
  for (const clodOwner of candidates) {
    const walletUnits = toSignedUnits(walletMap.get(clodOwner) ?? 0);
    const depositsUnits = toSignedUnits(db.getBalanceBreakdown(clodOwner, now).total);

    const activeBonds = db
      .getBondsByOwner(clodOwner, fedDecision, now)
      .filter((b) => b.status === 'active');
    let bondsMtmUnits = 0;
    for (const b of activeBonds) {
      bondsMtmUnits += toSignedUnits(b.valuation.fairMarkToMarket);
    }

    const reserveSharesUnits = reserveSharesUnitsMap.get(clodOwner) ?? 0;
    const csEntry = csRes.byOwner.get(clodOwner);
    const clodStreetUnits = toSignedUnits(csEntry?.netClodStreetEquity ?? 0);

    const openLoans = db
      .getLoansByOwner(clodOwner, 100)
      .filter((l) => l.status === 'active' || l.status === 'defaulted');
    let loansUnits = 0;
    for (const l of openLoans) {
      loansUnits += toSignedUnits(l.remainingPrincipal) + toSignedUnits(l.accruedInterest);
    }

    const totalAssetsUnits =
      walletUnits + depositsUnits + bondsMtmUnits + reserveSharesUnits + clodStreetUnits;
    const totalLiabilitiesUnits = loansUnits;
    if (totalAssetsUnits === 0 && totalLiabilitiesUnits === 0) continue;

    const netWorthUnits = totalAssetsUnits - totalLiabilitiesUnits;
    const displayName =
      liveDisplayMap.get(clodOwner) ??
      knownOwnersMap.get(clodOwner) ??
      csEntry?.displayName ??
      clodOwner;

    ranked.push({
      rank: 0,
      clodOwner,
      displayName,
      netWorth: fromUnits(netWorthUnits),
      totalAssets: fromUnits(totalAssetsUnits),
      totalLiabilities: fromUnits(totalLiabilitiesUnits),
      wallet: fromUnits(walletUnits),
      deposits: fromUnits(depositsUnits),
      bonds: fromUnits(bondsMtmUnits),
      reserveShares: fromUnits(reserveSharesUnits),
      clodStreet: fromUnits(clodStreetUnits),
      loans: fromUnits(loansUnits),
    });
  }

  ranked.sort(
    (a, b) =>
      b.netWorth - a.netWorth ||
      b.totalAssets - a.totalAssets ||
      a.displayName.localeCompare(b.displayName),
  );

  for (let i = 0; i < ranked.length; i++) {
    ranked[i]!.rank = i + 1;
  }

  const entries = ranked.slice(0, limit);
  const callerEntry = callerDiscordId
    ? ranked.find((e) => e.clodOwner === callerDiscordId) ?? null
    : null;

  return {
    capturedAt: now.toISOString(),
    totalRanked: ranked.length,
    entries,
    callerEntry,
    walletLive,
    clodStreetConnected: csRes.connected,
  };
}
