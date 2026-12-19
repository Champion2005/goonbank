import { fromUnits, toUnits } from './money.js';

export const RESERVE_LOCKUP_MS = 72 * 60 * 60 * 1000; // 72-hour lockup per stake lot
export const RESERVE_REDEMPTION_FEE_BPS = 50; // 0.50% exit fee retained in pool
export const RESERVE_MIN_REDEMPTION_RATIO = 1.2; // Post-redemption reserve ratio floor
export const RESERVE_MIN_STAKE = 10; // 10 CC minimum stake
export const RESERVE_BASE_SHARE_PRICE = 100; // 100.00 CC per share after 100:1 reverse split
export const RESERVE_SHARE_SPLIT_RATIO = 100;

export type ReserveShareSource = 'grandfathered' | 'wallet' | 'deposit';
export type BankRevenueSource =
  | 'bond_buy_spread'
  | 'bond_sell_spread'
  | 'xc_fee_share'
  | 'loan_interest'
  | 'goonpay_fee';

export interface ReservePoolSnapshot {
  vaultBalance: number | null;
  performingLoansPrincipal: number;
  totalDeposits: number;
  activeBondsBookValue: number;
  activeBondsFaceValue: number;
  totalCommittedLiabilities: number;
  reserveEquity: number | null;
  liquidFreeReserve: number | null;
  reserveRatio: number | null;
  reserveRatioPct: number | null;
  totalShares: number;
  sharePrice: number; // CC per share (2 decimal precision, 100.00 base)
  redemptionsOpen: boolean;
  redemptionGateReason: string | null;
  maxRedeemablePayout: number;
  lockupHours: number;
  redemptionFeeBps: number;
  minRedemptionRatio: number;
}

export interface ReserveRedemptionQuote {
  sharesToBurnUnits: number;
  sharesToBurn: number;
  grossAmountUnits: number;
  grossAmount: number;
  feeUnits: number;
  fee: number;
  netPayoutUnits: number;
  netPayout: number;
  sharePrice: number;
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 100) / 100;
  return r === 0 ? 0 : r;
}

function round4(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 10_000) / 10_000;
  return r === 0 ? 0 : r;
}

/**
 * Computes live GoonBank Reserve Pool equity, share price, and solvency-gated redemption capacity.
 *
 * Uses `performingLoansPrincipal` (so disbursing/repaying principal is NAV-neutral; only interest
 * lifts NAV and defaults reduce NAV) and `activeBondsBookValue` (so buying a 30d bond doesn't
 * cause an artificial day-0 NAV drop; the buy spread lifts NAV immediately).
 */
export function computeReservePoolSnapshot(params: {
  vaultBalance: number | null;
  performingLoansPrincipal: number;
  totalDeposits: number;
  activeBondsBookValue: number;
  activeBondsFaceValue: number;
  totalSharesUnits: number;
}): ReservePoolSnapshot {
  const performingLoansPrincipal = Math.max(0, round2(params.performingLoansPrincipal));
  const totalDeposits = Math.max(0, round2(params.totalDeposits));
  const activeBondsBookValue = Math.max(0, round2(params.activeBondsBookValue));
  const activeBondsFaceValue = Math.max(0, round2(params.activeBondsFaceValue));
  const totalCommittedLiabilities = round2(totalDeposits + activeBondsFaceValue);
  const totalSharesUnits = Math.max(0, Math.round(params.totalSharesUnits));
  const totalShares = fromUnits(totalSharesUnits);

  const hasVault = typeof params.vaultBalance === 'number' && Number.isFinite(params.vaultBalance);
  const vaultBalance = hasVault ? round2(Math.max(0, params.vaultBalance!)) : null;

  const reserveEquity =
    vaultBalance !== null
      ? Math.max(0, round2(vaultBalance + performingLoansPrincipal - totalDeposits - activeBondsBookValue))
      : null;

  const liquidFreeReserve =
    vaultBalance !== null ? Math.max(0, round2(vaultBalance - totalCommittedLiabilities)) : null;

  const reserveRatio =
    vaultBalance !== null && totalCommittedLiabilities > 0
      ? round4(vaultBalance / totalCommittedLiabilities)
      : vaultBalance !== null && totalCommittedLiabilities === 0
        ? null
        : null;

  const reserveRatioPct = reserveRatio !== null ? round2(reserveRatio * 100) : null;

  const sharePrice =
    reserveEquity !== null && totalShares > 0
      ? Math.max(0.01, round2(reserveEquity / totalShares))
      : RESERVE_BASE_SHARE_PRICE;

  let maxRedeemablePayout = 0;
  let redemptionsOpen = false;
  let redemptionGateReason: string | null = null;

  if (vaultBalance === null) {
    redemptionGateReason = 'Live vault balance unavailable.';
  } else if (totalCommittedLiabilities === 0) {
    maxRedeemablePayout = vaultBalance;
    redemptionsOpen = vaultBalance > 0;
  } else {
    const ratioHeadroom = vaultBalance - RESERVE_MIN_REDEMPTION_RATIO * totalCommittedLiabilities;
    maxRedeemablePayout = Math.max(0, round2(Math.min(liquidFreeReserve ?? 0, ratioHeadroom)));
    if ((reserveRatio ?? 0) < RESERVE_MIN_REDEMPTION_RATIO) {
      redemptionGateReason = `Redemptions paused while reserve ratio (${reserveRatioPct ?? 0}%) is below ${Math.round(RESERVE_MIN_REDEMPTION_RATIO * 100)}%.`;
    } else if (maxRedeemablePayout <= 0) {
      redemptionGateReason = 'No liquid free reserves available above the 120% reserve floor.';
    } else {
      redemptionsOpen = true;
    }
  }

  return {
    vaultBalance,
    performingLoansPrincipal,
    totalDeposits,
    activeBondsBookValue,
    activeBondsFaceValue,
    totalCommittedLiabilities,
    reserveEquity,
    liquidFreeReserve,
    reserveRatio,
    reserveRatioPct,
    totalShares,
    sharePrice,
    redemptionsOpen,
    redemptionGateReason,
    maxRedeemablePayout,
    lockupHours: Math.round(RESERVE_LOCKUP_MS / (60 * 60 * 1000)),
    redemptionFeeBps: RESERVE_REDEMPTION_FEE_BPS,
    minRedemptionRatio: RESERVE_MIN_REDEMPTION_RATIO,
  };
}

/**
 * Computes how many reserve share units to mint for an incoming stake amount.
 */
export function computeStakeMintSharesUnits(amountUnits: number, sharePrice: number): number {
  const safeUnits = Math.max(0, Math.round(amountUnits));
  const safePrice = Number.isFinite(sharePrice) && sharePrice > 0 ? sharePrice : RESERVE_BASE_SHARE_PRICE;
  return Math.max(0, Math.round(safeUnits / safePrice));
}

/**
 * Quotes burning `sharesUnits` at `sharePrice`, retaining `RESERVE_REDEMPTION_FEE_BPS` inside the pool.
 */
export function computeRedemptionQuote(
  sharesUnits: number,
  sharePrice: number,
  feeBps: number = RESERVE_REDEMPTION_FEE_BPS,
): ReserveRedemptionQuote {
  const safeSharesUnits = Math.max(0, Math.round(sharesUnits));
  const safePrice = Number.isFinite(sharePrice) && sharePrice > 0 ? sharePrice : RESERVE_BASE_SHARE_PRICE;
  const grossAmountUnits = Math.max(0, Math.round(safeSharesUnits * safePrice));
  const feeUnits = Math.round(grossAmountUnits * (Math.max(0, feeBps) / 10_000));
  const netPayoutUnits = Math.max(0, grossAmountUnits - feeUnits);
  return {
    sharesToBurnUnits: safeSharesUnits,
    sharesToBurn: fromUnits(safeSharesUnits),
    grossAmountUnits,
    grossAmount: fromUnits(grossAmountUnits),
    feeUnits,
    fee: fromUnits(feeUnits),
    netPayoutUnits,
    netPayout: fromUnits(netPayoutUnits),
    sharePrice: round2(safePrice),
  };
}

export function sharesUnitsForTargetNetPayout(
  netPayout: number,
  sharePrice: number,
  feeBps: number = RESERVE_REDEMPTION_FEE_BPS,
): number {
  const netUnits = toUnits(netPayout);
  if (netUnits <= 0) return 0;
  const safePrice = Number.isFinite(sharePrice) && sharePrice > 0 ? sharePrice : RESERVE_BASE_SHARE_PRICE;
  const keepFrac = Math.max(0.01, 1 - Math.max(0, feeBps) / 10_000);
  const grossUnits = Math.ceil(netUnits / keepFrac);
  return Math.max(1, Math.ceil(grossUnits / safePrice));
}
