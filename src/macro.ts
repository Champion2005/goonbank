import { normalizeWalletRef, type ClodEntry, type ClodWallet } from './clod.js';

export type MacroRegime =
  | 'expansionary'
  | 'high_issuance'
  | 'balanced'
  | 'contractionary'
  | 'dormant';

export interface MacroDailyFlow {
  date: string; // YYYY-MM-DD (UTC)
  outflow: number; // Treasury -> Economy (minting/payouts)
  inflow: number; // Economy -> Treasury (sinks/costs)
  netFlow: number; // outflow - inflow
  txCount: number;
}

export interface MacroTelemetrySnapshot {
  syncedAt: string;
  treasuryOwners: string[];
  treasuryBalance: number;
  circulatingSupply: number;
  totalSupply: number;
  bankVaultBalance: number;
  bankShareOfCirculationPct: number;
  walletsCount: number;
  activeOwners24h: number;
  activeOwners7d: number;
  treasuryOutflow24h: number;
  treasuryInflow24h: number;
  treasuryNetFlow24h: number;
  treasuryOutflow7d: number;
  treasuryInflow7d: number;
  treasuryNetFlow7d: number;
  inflation24hPct: number;
  inflation7dPct: number;
  treasuryRunwayDays: number | null;
  ledgerVolume24h: number;
  ledgerVolume7d: number;
  ledgerTxCount24h: number;
  ledgerTxCount7d: number;
  velocity24hPct: number;
  top1SharePct: number;
  top3SharePct: number;
  regime: MacroRegime;
  gaugePosition: number; // -100 (heavy sink) to +100 (heavy minting), 0 = balanced
  dailyFlows: MacroDailyFlow[]; // 7 UTC days oldest -> newest
}

export interface ComputeMacroSnapshotParams {
  wallets: ClodWallet[];
  entries: ClodEntry[];
  treasuryOwners: string[];
  bankClodOwner: string;
  bankWalletName: string;
  now?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const FUTURE_SKEW_MS = 60_000;

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

const EST_OFFSET_MS = 5 * 60 * 60 * 1000;

function toEstDateKey(ms: number): string {
  return new Date(ms - EST_OFFSET_MS).toISOString().slice(0, 10);
}

function toEstHourKey(ms: number): string {
  return new Date(ms - EST_OFFSET_MS).toISOString().slice(0, 13) + ':00';
}

function toEstLabel(ms: number, includeTime = true): string {
  const iso = new Date(ms - EST_OFFSET_MS).toISOString();
  return includeTime ? `${iso.slice(5, 10)} ${iso.slice(11, 16)} EST` : `${iso.slice(5, 10)} EST`;
}

function parseTimestampMs(input: string | number | Date | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (input instanceof Date) {
    const ms = input.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    const ms = input < 1e12 ? input * 1000 : input;
    return Number.isFinite(ms) && !Number.isNaN(new Date(ms).getTime()) ? ms : null;
  }
  const trimmed = String(input).trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return null;
    const ms = num < 1e12 ? num * 1000 : num;
    return Number.isFinite(ms) && !Number.isNaN(new Date(ms).getTime()) ? ms : null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

function toUtcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function computeMacroSnapshot(params: ComputeMacroSnapshotParams): MacroTelemetrySnapshot {
  const { wallets, entries, bankClodOwner, bankWalletName, now = new Date() } = params;

  const normalizedTreasuryOwners = Array.from(
    new Set((params.treasuryOwners ?? []).map((owner) => owner.trim()).filter(Boolean)),
  );
  const treasurySet = new Set(normalizedTreasuryOwners.map((owner) => owner.toLowerCase()));

  const bankOwnerLower = bankClodOwner.trim().toLowerCase();
  const bankWalletLower = bankWalletName.trim().toLowerCase();
  const bankDisplayTarget = `${bankWalletLower}@${bankOwnerLower}`;

  let rawTreasuryBalance = 0;
  let rawCirculatingSupply = 0;
  let rawBankVaultBalance = 0;
  let nonGodWalletsCount = 0;
  const nonBankOwnerBalances = new Map<string, number>();

  for (const w of wallets) {
    if (isGodWallet(w.name)) continue;
    nonGodWalletsCount += 1;
    const bal = typeof w.balance === 'number' && Number.isFinite(w.balance) ? Math.max(0, w.balance) : 0;
    const ownerLower = (w.owner ?? '').trim().toLowerCase();
    const nameLower = (w.name ?? '').trim().toLowerCase();
    const isBankWallet =
      (ownerLower === bankOwnerLower && nameLower === bankWalletLower) ||
      (typeof (w.username ?? w.display) === 'string' && (w.username ?? w.display)!.trim().toLowerCase() === bankDisplayTarget);

    if (isBankWallet) {
      rawBankVaultBalance += bal;
    }

    if (ownerLower && treasurySet.has(ownerLower)) {
      rawTreasuryBalance += bal;
    } else {
      rawCirculatingSupply += bal;
      if (!isBankWallet && ownerLower) {
        nonBankOwnerBalances.set(ownerLower, (nonBankOwnerBalances.get(ownerLower) ?? 0) + bal);
      }
    }
  }

  const treasuryBalance = round2(rawTreasuryBalance);
  const circulatingSupply = round2(rawCirculatingSupply);
  const totalSupply = round2(rawTreasuryBalance + rawCirculatingSupply);
  const bankVaultBalance = round2(rawBankVaultBalance);
  const bankShareOfCirculationPct =
    rawCirculatingSupply > 0 ? round2((rawBankVaultBalance / rawCirculatingSupply) * 100) : 0;

  const sortedOwnerBalances = Array.from(nonBankOwnerBalances.values()).sort((a, b) => b - a);
  const nonBankCirculating = Math.max(0, rawCirculatingSupply - rawBankVaultBalance);
  const top1Balance = sortedOwnerBalances[0] ?? 0;
  const top3Balance =
    (sortedOwnerBalances[0] ?? 0) +
    (sortedOwnerBalances[1] ?? 0) +
    (sortedOwnerBalances[2] ?? 0);
  const top1SharePct =
    nonBankCirculating > 0 ? Math.min(100, round2((top1Balance / nonBankCirculating) * 100)) : 0;
  const top3SharePct =
    nonBankCirculating > 0 ? Math.min(100, round2((top3Balance / nonBankCirculating) * 100)) : 0;

  const nowMs = now.getTime();
  const maxTsMs = nowMs + FUTURE_SKEW_MS;
  const cutoff24hMs = nowMs - DAY_MS;
  const cutoff7dMs = nowMs - 7 * DAY_MS;

  const estNowMs = nowMs - EST_OFFSET_MS;
  const estTodayMidnightUtcMs = Date.UTC(
    new Date(estNowMs).getUTCFullYear(),
    new Date(estNowMs).getUTCMonth(),
    new Date(estNowMs).getUTCDate(),
  ) + EST_OFFSET_MS;
  const dailyBuckets: MacroDailyFlow[] = [];
  const dailyBucketMap = new Map<string, MacroDailyFlow>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dateKey = toEstDateKey(estTodayMidnightUtcMs - offset * DAY_MS);
    const bucket: MacroDailyFlow = {
      date: dateKey,
      outflow: 0,
      inflow: 0,
      netFlow: 0,
      txCount: 0,
    };
    dailyBuckets.push(bucket);
    dailyBucketMap.set(dateKey, bucket);
  }

  let rawTreasuryOutflow24h = 0;
  let rawTreasuryInflow24h = 0;
  let rawTreasuryOutflow7d = 0;
  let rawTreasuryInflow7d = 0;
  let rawLedgerVolume24h = 0;
  let rawLedgerVolume7d = 0;
  let ledgerTxCount24h = 0;
  let ledgerTxCount7d = 0;
  const activeOwnersSet24h = new Set<string>();
  const activeOwnersSet7d = new Set<string>();
  const pairVolume24h = new Map<string, number>();
  const pairVolumeCap24h = Math.max(10_000, circulatingSupply * 0.05);
  const seedMemoRe = /^\[?\s*seed\s*\]?(\b|:|-|$)/i;

  for (const entry of entries) {
    const amount = typeof entry.amount === 'number' ? entry.amount : Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const tsMs = parseTimestampMs(entry.ts);
    if (tsMs === null || tsMs > maxTsMs) continue;

    const fromRef = normalizeWalletRef(entry.from);
    const toRef = normalizeWalletRef(entry.to);
    const fromOwnerLower = fromRef.owner.trim().toLowerCase();
    const toOwnerLower = toRef.owner.trim().toLowerCase();
    const fromIsTreasury = fromOwnerLower !== '' && treasurySet.has(fromOwnerLower);
    const toIsTreasury = toOwnerLower !== '' && treasurySet.has(toOwnerLower);
    const isSeedTransfer = seedMemoRe.test(String(entry.memo ?? '').trim());
    const isTreasuryOutflow = fromIsTreasury && !toIsTreasury && !isSeedTransfer;
    const isTreasuryInflow = toIsTreasury && !fromIsTreasury;
    const isSelfTransfer = fromOwnerLower !== '' && fromOwnerLower === toOwnerLower;

    const in7d = tsMs >= cutoff7dMs;
    const in24h = tsMs >= cutoff24hMs;

    if (in7d) {
      if (!isSelfTransfer) rawLedgerVolume7d += amount;
      ledgerTxCount7d += 1;
      if (fromOwnerLower && !fromIsTreasury) activeOwnersSet7d.add(fromOwnerLower);
      if (toOwnerLower && !toIsTreasury) activeOwnersSet7d.add(toOwnerLower);
      if (isTreasuryOutflow) {
        rawTreasuryOutflow7d += amount;
      } else if (isTreasuryInflow) {
        rawTreasuryInflow7d += amount;
      }
    }

    if (in24h) {
      if (!isSelfTransfer) {
        const pairKey = [fromOwnerLower, toOwnerLower].sort().join('|');
        const prevPairVol = pairVolume24h.get(pairKey) ?? 0;
        const allowed = Math.max(0, Math.min(amount, pairVolumeCap24h - prevPairVol));
        rawLedgerVolume24h += allowed;
        pairVolume24h.set(pairKey, prevPairVol + allowed);
      }
      ledgerTxCount24h += 1;
      if (fromOwnerLower && !fromIsTreasury) activeOwnersSet24h.add(fromOwnerLower);
      if (toOwnerLower && !toIsTreasury) activeOwnersSet24h.add(toOwnerLower);
      if (isTreasuryOutflow) {
        rawTreasuryOutflow24h += amount;
      } else if (isTreasuryInflow) {
        rawTreasuryInflow24h += amount;
      }
    }

    if (isTreasuryOutflow || isTreasuryInflow) {
      const bucket = dailyBucketMap.get(toEstDateKey(tsMs));
      if (bucket) {
        if (isTreasuryOutflow) {
          bucket.outflow += amount;
        } else {
          bucket.inflow += amount;
        }
        bucket.txCount += 1;
      }
    }
  }

  const dailyFlows: MacroDailyFlow[] = dailyBuckets.map((bucket) => {
    const outflow = round2(bucket.outflow);
    const inflow = round2(bucket.inflow);
    return {
      date: bucket.date,
      outflow,
      inflow,
      netFlow: round2(outflow - inflow),
      txCount: bucket.txCount,
    };
  });

  const treasuryOutflow24h = round2(rawTreasuryOutflow24h);
  const treasuryInflow24h = round2(rawTreasuryInflow24h);
  const treasuryNetFlow24h = round2(treasuryOutflow24h - treasuryInflow24h);
  const treasuryOutflow7d = round2(rawTreasuryOutflow7d);
  const treasuryInflow7d = round2(rawTreasuryInflow7d);
  const treasuryNetFlow7d = round2(treasuryOutflow7d - treasuryInflow7d);

  const inflation24hPct =
    circulatingSupply > 0 ? round2((treasuryNetFlow24h / circulatingSupply) * 100) : 0;
  const inflation7dPct =
    circulatingSupply > 0 ? round2((treasuryNetFlow7d / circulatingSupply) * 100) : 0;
  const avgDailyNetOutflow7d = treasuryNetFlow7d > 0 ? treasuryNetFlow7d / 7 : treasuryNetFlow24h;
  const treasuryRunwayDays =
    avgDailyNetOutflow7d > 0 && treasuryBalance > 0
      ? round1(treasuryBalance / avgDailyNetOutflow7d)
      : null;

  const ledgerVolume24h = round2(rawLedgerVolume24h);
  const ledgerVolume7d = round2(rawLedgerVolume7d);
  const velocity24hPct =
    circulatingSupply > 0 ? round2((ledgerVolume24h / circulatingSupply) * 100) : 0;

  const gross24h = treasuryOutflow24h + treasuryInflow24h;
  const gross7d = treasuryOutflow7d + treasuryInflow7d;

  let gaugePosition = 0;
  let regime: MacroRegime = 'dormant';

  if (gross24h > 0 || gross7d > 0) {
    const use24h = gross24h > 0;
    const activeOutflow = use24h ? treasuryOutflow24h : treasuryOutflow7d;
    const activeInflow = use24h ? treasuryInflow24h : treasuryInflow7d;
    const activeGross = use24h ? gross24h : gross7d;

    const ratio = (activeOutflow - activeInflow) / activeGross;
    const rawGauge = Math.round(Math.max(-100, Math.min(100, ratio * 100)));
    gaugePosition = rawGauge === 0 ? 0 : rawGauge;

    if (treasuryNetFlow24h === 0 && treasuryNetFlow7d === 0) {
      regime = 'balanced';
    } else if (gaugePosition >= 60 && inflation24hPct >= 5) {
      regime = 'high_issuance';
    } else if (gaugePosition > 15) {
      regime = 'expansionary';
    } else if (gaugePosition < -15) {
      regime = 'contractionary';
    } else {
      regime = 'balanced';
    }
  }

  return {
    syncedAt: now.toISOString(),
    treasuryOwners: normalizedTreasuryOwners,
    treasuryBalance,
    circulatingSupply,
    totalSupply,
    bankVaultBalance,
    bankShareOfCirculationPct,
    walletsCount: nonGodWalletsCount,
    activeOwners24h: activeOwnersSet24h.size,
    activeOwners7d: activeOwnersSet7d.size,
    treasuryOutflow24h,
    treasuryInflow24h,
    treasuryNetFlow24h,
    treasuryOutflow7d,
    treasuryInflow7d,
    treasuryNetFlow7d,
    inflation24hPct,
    inflation7dPct,
    treasuryRunwayDays,
    ledgerVolume24h,
    ledgerVolume7d,
    ledgerTxCount24h,
    ledgerTxCount7d,
    velocity24hPct,
    top1SharePct,
    top3SharePct,
    regime,
    gaugePosition,
    dailyFlows,
  };
}

export type EconomyComponentKey =
  | 'treasury'
  | 'minerBank'
  | 'goonbank'
  | 'clodstreet'
  | 'playerWallets'
  | 'gameBanks'
  | 'tax';

export interface EconomySnapshotPoint {
  bucketKey: string;
  tsIso: string;
  estLabel: string;
  treasury: number;
  minerBank: number;
  goonbank: number;
  clodstreet: number;
  playerWallets: number;
  gameBanks: number;
  tax: number;
  totalSupply: number;
}

export interface EconomyTelemetry {
  syncedAt: string;
  totalSupply: number;
  current: EconomySnapshotPoint;
  gameBanksBreakdown: Array<{ name: string; balance: number }>;
  history: EconomySnapshotPoint[];
}

export function isGodWallet(name: string | null | undefined): boolean {
  const lower = (name ?? '').trim().toLowerCase();
  return lower === 'god' || lower.includes('god_wallet') || lower === 'godwallet';
}

export function classifyEconomyWallet(
  wallet: { name: string; owner: string; balance?: number },
  bankWalletName = 'goonbank',
): EconomyComponentKey | null {
  const nameLower = (wallet.name ?? '').trim().toLowerCase();
  if (!nameLower || isGodWallet(nameLower)) return null;
  if (nameLower === 'treasury') return 'treasury';
  if (nameLower === 'miner' || nameLower.includes('miner')) return 'minerBank';
  if (nameLower === bankWalletName.toLowerCase() || nameLower === 'goonbank') return 'goonbank';
  if (nameLower === 'clodstreet') return 'clodstreet';
  if (nameLower === 'tax') return 'tax';
  if (nameLower === 'wallet') return 'playerWallets';
  return 'gameBanks';
}

function walletKey(owner: string, name: string): string {
  return `${owner.trim().toLowerCase()}:${name.trim().toLowerCase()}`;
}

export function computeEconomyTelemetry(params: {
  wallets: ClodWallet[];
  entries: ClodEntry[];
  bankWalletName?: string;
  now?: Date;
}): EconomyTelemetry {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const bankWalletName = (params.bankWalletName ?? 'goonbank').trim().toLowerCase();

  const balMap = new Map<string, number>();
  const metaMap = new Map<string, { name: string; owner: string; cat: EconomyComponentKey }>();
  const gameBanksMap = new Map<string, number>();

  for (const w of params.wallets) {
    const cat = classifyEconomyWallet(w, bankWalletName);
    if (!cat) continue;
    const bal = Math.max(0, Number.isFinite(w.balance) ? w.balance : 0);
    const key = walletKey(w.owner, w.name);
    balMap.set(key, bal);
    metaMap.set(key, { name: w.name, owner: w.owner, cat });
    if (cat === 'gameBanks') {
      const label = w.name.trim().toLowerCase();
      gameBanksMap.set(label, round2((gameBanksMap.get(label) ?? 0) + bal));
    }
  }

  const summarize = (bucketKey: string, tsMs: number, includeTime: boolean): EconomySnapshotPoint => {
    const totals: Record<EconomyComponentKey, number> = {
      treasury: 0,
      minerBank: 0,
      goonbank: 0,
      clodstreet: 0,
      playerWallets: 0,
      gameBanks: 0,
      tax: 0,
    };
    for (const [key, bal] of balMap.entries()) {
      const meta = metaMap.get(key);
      if (!meta) continue;
      totals[meta.cat] += Math.max(0, bal);
    }
    const treasury = round2(totals.treasury);
    const minerBank = round2(totals.minerBank);
    const goonbank = round2(totals.goonbank);
    const clodstreet = round2(totals.clodstreet);
    const playerWallets = round2(totals.playerWallets);
    const gameBanks = round2(totals.gameBanks);
    const tax = round2(totals.tax);
    return {
      bucketKey,
      tsIso: new Date(tsMs).toISOString(),
      estLabel: toEstLabel(tsMs, includeTime),
      treasury,
      minerBank,
      goonbank,
      clodstreet,
      playerWallets,
      gameBanks,
      tax,
      totalSupply: round2(treasury + minerBank + goonbank + clodstreet + playerWallets + gameBanks + tax),
    };
  };

  const current = summarize(toEstHourKey(nowMs), nowMs, true);
  const gameBanksBreakdown = Array.from(gameBanksMap.entries())
    .map(([name, balance]) => ({ name, balance }))
    .sort((a, b) => b.balance - a.balance);

  // Parse and sort entries descending by timestamp so we can replay backward cleanly
  const parsedEntries: Array<{ tsMs: number; fromKey: string; toKey: string; fromName: string; fromOwner: string; toName: string; toOwner: string; amount: number }> = [];
  for (const e of params.entries) {
    const tsMs = parseTimestampMs(e.ts);
    if (tsMs === null || tsMs > nowMs + FUTURE_SKEW_MS) continue;
    const amount = Number(e.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const from = normalizeWalletRef(e.from);
    const to = normalizeWalletRef(e.to);
    if (!from.owner || !from.name || !to.owner || !to.name) continue;
    parsedEntries.push({
      tsMs,
      fromKey: walletKey(from.owner, from.name),
      toKey: walletKey(to.owner, to.name),
      fromName: from.name,
      fromOwner: from.owner,
      toName: to.name,
      toOwner: to.owner,
      amount,
    });
  }
  parsedEntries.sort((a, b) => b.tsMs - a.tsMs);

  const history: EconomySnapshotPoint[] = [current];
  if (parsedEntries.length > 0) {
    const oldestMs = parsedEntries[parsedEntries.length - 1]!.tsMs;
    const spanMs = Math.max(60 * 60 * 1000, nowMs - oldestMs);
    const bucketMs =
      spanMs <= 72 * 60 * 60 * 1000
        ? 60 * 60 * 1000
        : spanMs <= 12 * DAY_MS
          ? 4 * 60 * 60 * 1000
          : DAY_MS;
    const includeTime = bucketMs < DAY_MS;
    const maxBuckets = 60;
    let entryIdx = 0;

    for (let step = 1; step <= maxBuckets; step += 1) {
      const targetMs = nowMs - step * bucketMs;
      while (entryIdx < parsedEntries.length && parsedEntries[entryIdx]!.tsMs > targetMs) {
        const ev = parsedEntries[entryIdx]!;
        entryIdx += 1;
        if (!metaMap.has(ev.fromKey)) {
          const cat = classifyEconomyWallet({ name: ev.fromName, owner: ev.fromOwner }, bankWalletName);
          if (cat) {
            metaMap.set(ev.fromKey, { name: ev.fromName, owner: ev.fromOwner, cat });
            balMap.set(ev.fromKey, 0);
          }
        }
        if (!metaMap.has(ev.toKey)) {
          const cat = classifyEconomyWallet({ name: ev.toName, owner: ev.toOwner }, bankWalletName);
          if (cat) {
            metaMap.set(ev.toKey, { name: ev.toName, owner: ev.toOwner, cat });
            balMap.set(ev.toKey, 0);
          }
        }
        if (metaMap.has(ev.fromKey)) {
          balMap.set(ev.fromKey, Math.max(0, (balMap.get(ev.fromKey) ?? 0) + ev.amount));
        }
        if (metaMap.has(ev.toKey)) {
          balMap.set(ev.toKey, Math.max(0, (balMap.get(ev.toKey) ?? 0) - ev.amount));
        }
      }
      const bKey = includeTime ? toEstHourKey(targetMs) : toEstDateKey(targetMs);
      history.push(summarize(bKey, targetMs, includeTime));
      if (targetMs <= oldestMs) break;
    }
    history.reverse();
  }

  return {
    syncedAt: now.toISOString(),
    totalSupply: current.totalSupply,
    current,
    gameBanksBreakdown,
    history,
  };
}
