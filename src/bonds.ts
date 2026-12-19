import {
  BOND_TERMS,
  getCurveRateForTerm,
  interpolateMarketBondRateBps,
  type BondTermDays,
  type FedRateDecision,
} from './fed.js';
import { fromUnits, toUnits } from './money.js';

export const BOND_EARLY_EXIT_SPREAD_BPS = 50; // 0.50% default / 1d-3d spread
export const BOND_MIN_PRINCIPAL = 10; // 10 ClodCoins minimum purchase
export const BOND_DAILY_YIELD_BUDGET_PCT = 0.15; // Max daily new committed yield = 15% of liquid free reserves
export const BOND_QUOTA_MIN_RESERVE_RATIO = 1.15; // New bond issuance pauses below 1.15x reserve ratio
export const BOND_POST_BUY_MIN_RESERVE_RATIO = 1.1; // Single purchase cannot push reserve ratio below 1.10x
export const BOND_TERM_QUOTA_SHARE: Record<BondTermDays, number> = {
  1: 0.5,
  3: 0.45,
  7: 0.4,
  30: 0.3,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function getBondBuySpreadBps(termDays: BondTermDays): number {
  if (termDays >= 30) return 100; // 1.00%
  if (termDays >= 7) return 50; // 0.50%
  if (termDays >= 3) return 35; // 0.35%
  return 25; // 0.25%
}

export function getBondEarlyExitSpreadBps(termDays: BondTermDays): number {
  if (termDays >= 30) return 150; // 1.50%
  if (termDays >= 7) return 100; // 1.00%
  return 50; // 0.50% for 1d & 3d
}

export interface BondPurchaseQuote {
  grossAmountUnits: number;
  grossAmount: number;
  buySpreadBps: number;
  buyFeeUnits: number;
  buyFee: number;
  netPrincipalUnits: number;
  netPrincipal: number;
  faceValueUnits: number;
  faceValue: number;
  committedYieldUnits: number;
  committedYield: number;
  profitOverGross: number;
}

export interface BondTermQuota {
  termDays: BondTermDays;
  buySpreadBps: number;
  earlyExitSpreadBps: number;
  dailyRateBps: number;
  yieldCap: number;
  yieldUsed: number;
  yieldRemaining: number;
  principalRemaining: number;
  paused: boolean;
}

export interface DailyBondQuotaSnapshot {
  runDate: string;
  paused: boolean;
  pauseReason: string | null;
  liquidFreeReserve: number;
  reserveRatio: number | null;
  totalYieldBudget: number;
  totalYieldUsed: number;
  totalYieldRemaining: number;
  terms: BondTermQuota[];
}

export type BondStatus = 'active' | 'matured' | 'redeemed_early';

export interface BondRecord {
  id: number;
  clodOwner: string;
  termDays: BondTermDays;
  principal: number;
  lockedDailyRateBps: number;
  faceValue: number;
  status: BondStatus;
  purchasedAt: string;
  maturityAt: string;
  settledAt: string | null;
  settlementPayout: number | null;
  settlementMarketRateBps: number | null;
}

export interface BondValuation {
  bondId: number;
  elapsedDays: number;
  remainingDays: number;
  progressPct: number;
  isMatured: boolean;
  bookValue: number; // Straight accrued value at locked rate: P * (1 + r_lock)^elapsed
  marketDiscountRateBps: number; // Live interpolated GoonFed curve rate for remainingDays
  rateDeltaBps: number; // lockedDailyRateBps - marketDiscountRateBps (+ means rates fell -> capital gain!)
  fairMarkToMarket: number; // Present value: F / (1 + r_mkt)^remainingDays
  rateGainPnl: number; // fairMarkToMarket - bookValue (pure duration gain/loss from GoonFed moves)
  earlyExitSpreadFee: number; // Term early-exit spread on fairMarkToMarket
  netBuybackPayout: number; // What GoonBank pays right now if redeemed early
  netPnlIfSoldNow: number; // netBuybackPayout - principal
  netPnlPctIfSoldNow: number;
  maturityProfit: number; // faceValue - principal
}

export interface EnrichedBondRecord extends BondRecord {
  valuation: BondValuation;
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 100) / 100;
  return r === 0 ? 0 : r;
}

export function computeBondFaceValueUnits(
  principalUnits: number,
  lockedDailyRateBps: number,
  termDays: BondTermDays,
): number {
  const daily = lockedDailyRateBps / 10_000;
  return Math.max(principalUnits, Math.round(principalUnits * Math.pow(1 + daily, termDays)));
}

export function computeBondPurchaseQuote(params: {
  grossAmountUnits: number;
  termDays: BondTermDays;
  lockedDailyRateBps: number;
}): BondPurchaseQuote {
  const grossAmountUnits = Math.max(0, Math.round(params.grossAmountUnits));
  const buySpreadBps = getBondBuySpreadBps(params.termDays);
  const buyFeeUnits = Math.round(grossAmountUnits * (buySpreadBps / 10_000));
  const netPrincipalUnits = Math.max(0, grossAmountUnits - buyFeeUnits);
  const faceValueUnits = computeBondFaceValueUnits(
    netPrincipalUnits,
    params.lockedDailyRateBps,
    params.termDays,
  );
  const committedYieldUnits = Math.max(0, faceValueUnits - netPrincipalUnits);
  return {
    grossAmountUnits,
    grossAmount: fromUnits(grossAmountUnits),
    buySpreadBps,
    buyFeeUnits,
    buyFee: fromUnits(buyFeeUnits),
    netPrincipalUnits,
    netPrincipal: fromUnits(netPrincipalUnits),
    faceValueUnits,
    faceValue: fromUnits(faceValueUnits),
    committedYieldUnits,
    committedYield: fromUnits(committedYieldUnits),
    profitOverGross: fromUnits(faceValueUnits - grossAmountUnits),
  };
}

export function computeBondBookValueUnits(
  bond: Pick<BondRecord, 'principal' | 'faceValue' | 'lockedDailyRateBps' | 'purchasedAt' | 'maturityAt'>,
  now: Date = new Date(),
): number {
  const principalUnits = toUnits(bond.principal);
  const faceUnits = toUnits(bond.faceValue);
  const startMs = new Date(bond.purchasedAt).getTime();
  const endMs = new Date(bond.maturityAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return principalUnits;
  }
  const elapsedMs = Math.max(0, Math.min(endMs - startMs, now.getTime() - startMs));
  const elapsedDays = elapsedMs / DAY_MS;
  const lockedDaily = Math.max(0, bond.lockedDailyRateBps) / 10_000;
  return Math.min(faceUnits, Math.max(principalUnits, Math.round(principalUnits * Math.pow(1 + lockedDaily, elapsedDays))));
}

export function computeDailyBondQuotas(params: {
  runDate: string;
  liquidFreeReserve: number | null;
  reserveRatio: number | null;
  usedYieldTodayTotal: number;
  usedYieldTodayByTerm: Partial<Record<BondTermDays, number>>;
  curve: Pick<FedRateDecision, 'bond1dRateBps' | 'bond3dRateBps' | 'bond7dRateBps' | 'bond30dRateBps'>;
}): DailyBondQuotaSnapshot {
  const liquidFreeReserve =
    params.liquidFreeReserve !== null && Number.isFinite(params.liquidFreeReserve)
      ? Math.max(0, round2(params.liquidFreeReserve))
      : 0;
  const reserveRatio =
    params.reserveRatio !== null && Number.isFinite(params.reserveRatio) ? params.reserveRatio : null;

  let paused = false;
  let pauseReason: string | null = null;
  if (params.liquidFreeReserve === null) {
    paused = true;
    pauseReason = 'Live vault balance unavailable.';
  } else if (reserveRatio !== null && reserveRatio < BOND_QUOTA_MIN_RESERVE_RATIO) {
    paused = true;
    pauseReason = `New bond issuance paused while reserve ratio (${round2(reserveRatio * 100)}%) is below 115%.`;
  } else if (liquidFreeReserve <= 0) {
    paused = true;
    pauseReason = 'No free vault reserves available for new bond yield.';
  }

  const totalYieldBudget = paused ? 0 : round2(liquidFreeReserve * BOND_DAILY_YIELD_BUDGET_PCT);
  const totalYieldUsed = round2(Math.max(0, params.usedYieldTodayTotal));
  const totalYieldRemaining = Math.max(0, round2(totalYieldBudget - totalYieldUsed));

  const terms: BondTermQuota[] = BOND_TERMS.map((termDays) => {
    const buySpreadBps = getBondBuySpreadBps(termDays);
    const earlyExitSpreadBps = getBondEarlyExitSpreadBps(termDays);
    const dailyRateBps = getCurveRateForTerm(params.curve, termDays);
    const yieldCap = paused ? 0 : round2(totalYieldBudget * BOND_TERM_QUOTA_SHARE[termDays]);
    const yieldUsed = round2(Math.max(0, params.usedYieldTodayByTerm[termDays] ?? 0));
    const yieldRemaining = paused
      ? 0
      : Math.max(0, round2(Math.min(totalYieldRemaining, yieldCap - yieldUsed)));

    const totalYieldFactor = Math.pow(1 + dailyRateBps / 10_000, termDays) - 1;
    const netPrincipalCap =
      !paused && totalYieldFactor > 0 ? yieldRemaining / totalYieldFactor : 0;
    const keepFrac = 1 - buySpreadBps / 10_000;
    const principalRemaining =
      !paused && keepFrac > 0 ? round2(netPrincipalCap / keepFrac) : 0;

    return {
      termDays,
      buySpreadBps,
      earlyExitSpreadBps,
      dailyRateBps,
      yieldCap,
      yieldUsed,
      yieldRemaining,
      principalRemaining,
      paused: paused || yieldRemaining <= 0,
    };
  });

  return {
    runDate: params.runDate,
    paused,
    pauseReason,
    liquidFreeReserve,
    reserveRatio: reserveRatio !== null ? round2(reserveRatio) : null,
    totalYieldBudget,
    totalYieldUsed,
    totalYieldRemaining,
    terms,
  };
}

/**
 * Computes exact live Mark-to-Market Present Value and Early Buyback Payout
 * for a fixed-rate GoonBond against today's live GoonFed yield curve.
 */
export function evaluateBondMarkToMarket(
  bond: BondRecord,
  currentCurve: Pick<FedRateDecision, 'bond1dRateBps' | 'bond3dRateBps' | 'bond7dRateBps' | 'bond30dRateBps'>,
  now: Date = new Date(),
  spreadBps: number = getBondEarlyExitSpreadBps(bond.termDays),
): BondValuation {
  const nowMs = now.getTime();
  const startMs = new Date(bond.purchasedAt).getTime();
  const endMs = new Date(bond.maturityAt).getTime();
  const totalMs = Math.max(1, endMs - startMs);
  const remainingMs = Math.max(0, endMs - nowMs);
  const elapsedMs = Math.max(0, Math.min(totalMs, nowMs - startMs));

  const remainingDays = remainingMs / DAY_MS;
  const elapsedDays = elapsedMs / DAY_MS;
  const progressPct = round2(Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100)));
  const isMatured = remainingMs <= 0;

  const principalUnits = toUnits(bond.principal);
  const faceUnits = toUnits(bond.faceValue);
  const lockedDaily = bond.lockedDailyRateBps / 10_000;

  const marketDiscountRateBps = interpolateMarketBondRateBps(currentCurve, remainingDays);
  const rateDeltaBps = round2(bond.lockedDailyRateBps - marketDiscountRateBps);

  if (isMatured) {
    const maturityProfit = fromUnits(faceUnits - principalUnits);
    return {
      bondId: bond.id,
      elapsedDays: bond.termDays,
      remainingDays: 0,
      progressPct: 100,
      isMatured: true,
      bookValue: bond.faceValue,
      marketDiscountRateBps,
      rateDeltaBps,
      fairMarkToMarket: bond.faceValue,
      rateGainPnl: 0,
      earlyExitSpreadFee: 0,
      netBuybackPayout: bond.faceValue,
      netPnlIfSoldNow: maturityProfit,
      netPnlPctIfSoldNow: bond.principal > 0 ? round2((maturityProfit / bond.principal) * 100) : 0,
      maturityProfit,
    };
  }

  const bookUnits = Math.round(principalUnits * Math.pow(1 + lockedDaily, elapsedDays));
  const marketDaily = Math.max(0.0001, marketDiscountRateBps / 10_000);
  const fairMtmUnitsRaw = Math.round(faceUnits / Math.pow(1 + marketDaily, remainingDays));
  // During the first 24h, cap MTM upside at principal to prevent 11:58 PM -> 12:01 AM front-running.
  const maxEarlyMtmUnits = elapsedMs < DAY_MS ? Math.min(faceUnits, principalUnits) : faceUnits;
  const fairMtmUnits = Math.max(1, Math.min(maxEarlyMtmUnits, fairMtmUnitsRaw));

  const spreadUnits = Math.round(fairMtmUnits * (Math.max(0, spreadBps) / 10_000));
  const netBuybackUnits = Math.max(1, fairMtmUnits - spreadUnits);

  const bookValue = fromUnits(bookUnits);
  const fairMarkToMarket = fromUnits(fairMtmUnits);
  const earlyExitSpreadFee = fromUnits(spreadUnits);
  const netBuybackPayout = fromUnits(netBuybackUnits);
  const rateGainPnl = fromUnits(fairMtmUnits - bookUnits);
  const netPnlIfSoldNow = fromUnits(netBuybackUnits - principalUnits);
  const netPnlPctIfSoldNow = bond.principal > 0 ? round2((netPnlIfSoldNow / bond.principal) * 100) : 0;
  const maturityProfit = fromUnits(faceUnits - principalUnits);

  return {
    bondId: bond.id,
    elapsedDays: round2(elapsedDays),
    remainingDays: round2(remainingDays),
    progressPct,
    isMatured: false,
    bookValue,
    marketDiscountRateBps,
    rateDeltaBps,
    fairMarkToMarket,
    rateGainPnl,
    earlyExitSpreadFee,
    netBuybackPayout,
    netPnlIfSoldNow,
    netPnlPctIfSoldNow,
    maturityProfit,
  };
}

export function isValidBondTermDays(value: number): value is BondTermDays {
  return value === 1 || value === 3 || value === 7 || value === 30;
}
