import { interpolateMarketBondRateBps, type BondTermDays, type FedRateDecision } from './fed.js';
import { fromUnits, toUnits } from './money.js';

export const BOND_EARLY_EXIT_SPREAD_BPS = 50; // 0.50% default / 1d-3d spread
export const BOND_MIN_PRINCIPAL = 10; // 10 ClodCoins minimum purchase
const DAY_MS = 24 * 60 * 60 * 1000;

export function getBondEarlyExitSpreadBps(termDays: BondTermDays): number {
  if (termDays >= 30) return 200; // 2.00%
  if (termDays >= 7) return 100; // 1.00%
  return 50; // 0.50% for 1d & 3d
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
  earlyExitSpreadFee: number; // 0.50% of fairMarkToMarket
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

export function computeBondFaceValueUnits(principalUnits: number, lockedDailyRateBps: number, termDays: BondTermDays): number {
  const daily = lockedDailyRateBps / 10_000;
  return Math.max(principalUnits, Math.round(principalUnits * Math.pow(1 + daily, termDays)));
}

/**
 * Computes exact live Mark-to-Market Present Value and Early Buyback Payout
 * for a fixed-rate GoonBond against today's live GoonFed yield curve.
 *
 * - Face Value at maturity: F = P * (1 + r_lock)^T
 * - Fair Present Value:     V_mtm = F / (1 + r_mkt(tau))^tau
 * - If GoonFed cuts rates (r_mkt < r_lock), V_mtm jumps above accrued book value -> capital gain!
 * - If GoonFed hikes rates (r_mkt > r_lock), V_mtm drops below book value -> duration loss if sold early,
 *   while holding to maturity still guarantees 100% of Face Value F.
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
  // Present value with positive discount rates cannot exceed face value;
  // during the first 24h, cap MTM upside at principal to prevent 11:58 PM -> 12:01 AM midnight rate-cut front-running.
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
