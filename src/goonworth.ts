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
