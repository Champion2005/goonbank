import { fromUnits, toUnits } from './money.js';

export const RESERVE_LOCKUP_MS = 72 * 60 * 60 * 1000; // 72-hour lockup per stake lot
export const RESERVE_REDEMPTION_FEE_BPS = 50; // 0.50% exit fee retained in pool
export const RESERVE_MIN_STAKE = 10; // 10 CC minimum stake
export const RESERVE_BASE_SHARE_PRICE = 100; // 100.00 CC per share after 100:1 reverse split
export const RESERVE_SHARE_SPLIT_RATIO = 100;

// Managed Reserve Share Supply & Solvency Redemption Floor
export const RESERVE_TARGET_MIN_EQUITY = 60_000_000; // ¢60M base floor
export const RESERVE_TARGET_LIABILITIES_PCT = 0.25; // 25% of totalCommittedLiabilities
export const RESERVE_TARGET_MACRO_PCT = 0.08; // 8% of macro circulating supply
export const RESERVE_REDEMPTION_FLOOR_MIN = 30_000_000; // ¢30M minimum equity floor
export const RESERVE_REDEMPTION_FLOOR_LIABILITIES_PCT = 0.05; // 5% of totalCommittedLiabilities

// ClodStreet Auto-Treasury Band & Guardrails
export const CS_TREASURY_FLOOR_MIN = 15_000_000;
export const CS_TREASURY_TARGET_MIN = 30_000_000;
export const CS_TREASURY_CEILING_MIN = 50_000_000;
export const CS_TREASURY_MIN_TRANSFER = 10_000;
export const CS_TREASURY_EMERGENCY_BUFFER = 5_000_000;
export const CS_TREASURY_MIN_GB_COVERAGE = 1.05;
export const CS_TREASURY_MAX_RESERVE_SHARE_PCT = 0.4;

export type ReserveShareSource = 'grandfathered' | 'wallet' | 'deposit';
export type BankRevenueSource =
  | 'bond_buy_spread'
  | 'bond_sell_spread'
  | 'clodstreet_revenue_share'
  | 'xc_fee_share'
  | 'loan_interest'
  | 'goonpay_fee';

export interface ReservePoolSnapshot {
  vaultBalance: number | null;
  performingLoansPrincipal: number;
  clodStreetBacking: number;
  totalDeposits: number;
  activeBondsBookValue: number;
  activeBondsFaceValue: number;
  totalCommittedLiabilities: number;
  reserveEquity: number | null;
  liquidFreeReserve: number | null;
  reserveRatio: number | null;
  reserveRatioPct: number | null;
  targetReserveEquity: number;
  redemptionEquityFloor: number;
  availableOfferingCapacity: number;
  availableSharesToMint: number;
  authorizedShares: number;
  offeringOpen: boolean;
  offeringStatus: 'open' | 'full';
  macroCirculatingSupply: number | null;
  extraOfferingCapacity: number;
  totalShares: number;
  sharePrice: number; // CC per share (2 decimal precision, 100.00 base)
  redemptionsOpen: boolean;
  redemptionGateReason: string | null;
  maxRedeemablePayout: number;
  maxRedeemableShares: number;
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

export interface ClodStreetTreasuryBand {
  targetBuffer: number;
  floorBuffer: number;
  ceilingBuffer: number;
}

/**
 * Computes ClodStreet Free Risk Buffer target band from live exposure and committed liabilities.
 */
export function computeClodStreetTreasuryBand(params: {
  globalGrossExposure: number;
  committedLiabilities: number;
}): ClodStreetTreasuryBand {
  const gross = Math.max(0, round2(params.globalGrossExposure));
  const comm = Math.max(0, round2(params.committedLiabilities));
  return {
    targetBuffer: round2(Math.max(CS_TREASURY_TARGET_MIN, 1.5 * gross, 0.75 * comm)),
    floorBuffer: round2(Math.max(CS_TREASURY_FLOOR_MIN, 1.2 * gross, 0.5 * comm)),
    ceilingBuffer: round2(Math.max(CS_TREASURY_CEILING_MIN, 2.5 * gross, 1.25 * comm)),
  };
}

/**
 * Computes live GoonBank Reserve Pool equity, share price, managed share offering capacity,
 * and solvency-gated redemption capacity.
 *
 * Uses `performingLoansPrincipal` (so disbursing/repaying principal is NAV-neutral; only interest
 * lifts NAV and defaults reduce NAV), `clodStreetBacking` (so auto-treasury top-ups/sweeps to
 * ClodStreet are NAV-neutral), and `activeBondsBookValue` (so buying a 30d bond doesn't cause an
 * artificial day-0 NAV drop; the buy spread lifts NAV immediately).
 */
export function computeReservePoolSnapshot(params: {
  vaultBalance: number | null;
  performingLoansPrincipal: number;
  clodStreetBacking?: number;
  totalDeposits: number;
  activeBondsBookValue: number;
  activeBondsFaceValue: number;
  totalSharesUnits: number;
  macroCirculatingSupply?: number | null;
  extraOfferingCapacity?: number;
}): ReservePoolSnapshot {
  const performingLoansPrincipal = Math.max(0, round2(params.performingLoansPrincipal));
  const clodStreetBacking = Math.max(0, round2(params.clodStreetBacking ?? 0));
  const totalDeposits = Math.max(0, round2(params.totalDeposits));
  const activeBondsBookValue = Math.max(0, round2(params.activeBondsBookValue));
  const activeBondsFaceValue = Math.max(0, round2(params.activeBondsFaceValue));
  const totalCommittedLiabilities = round2(totalDeposits + activeBondsFaceValue);
  const totalSharesUnits = Math.max(0, Math.round(params.totalSharesUnits));
  const totalShares = fromUnits(totalSharesUnits);
  const macroCirculatingSupply =
    typeof params.macroCirculatingSupply === 'number' && Number.isFinite(params.macroCirculatingSupply)
      ? Math.max(0, round2(params.macroCirculatingSupply))
      : null;
  const extraOfferingCapacity = Math.max(0, round2(params.extraOfferingCapacity ?? 0));

  const hasVault = typeof params.vaultBalance === 'number' && Number.isFinite(params.vaultBalance);
  const vaultBalance = hasVault ? round2(Math.max(0, params.vaultBalance!)) : null;

  const reserveEquity =
    vaultBalance !== null
      ? Math.max(
          0,
          round2(
            vaultBalance +
              performingLoansPrincipal +
              clodStreetBacking -
              totalDeposits -
              activeBondsBookValue,
          ),
        )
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

  const targetReserveEquity = round2(
    Math.max(
      RESERVE_TARGET_MIN_EQUITY,
      totalCommittedLiabilities * RESERVE_TARGET_LIABILITIES_PCT,
      (macroCirculatingSupply ?? 0) * RESERVE_TARGET_MACRO_PCT,
    ) + extraOfferingCapacity,
  );
  const availableOfferingCapacity =
    reserveEquity !== null ? Math.max(0, round2(targetReserveEquity - reserveEquity)) : 0;
  const availableSharesToMint =
    sharePrice > 0 ? Math.floor((availableOfferingCapacity / sharePrice) * 100) / 100 : 0;
  const authorizedShares = round2(totalShares + availableSharesToMint);
  const offeringOpen = vaultBalance !== null && availableOfferingCapacity >= RESERVE_MIN_STAKE;
  const offeringStatus: 'open' | 'full' = offeringOpen ? 'open' : 'full';

  const redemptionEquityFloor =
    totalCommittedLiabilities > 0
      ? round2(
          Math.max(
            RESERVE_REDEMPTION_FLOOR_MIN,
            totalCommittedLiabilities * RESERVE_REDEMPTION_FLOOR_LIABILITIES_PCT,
          ),
        )
      : 0;
  const equityHeadroom =
    reserveEquity !== null ? Math.max(0, round2(reserveEquity - redemptionEquityFloor)) : 0;
  const cashHeadroom =
    vaultBalance !== null ? Math.max(0, round2(vaultBalance - totalCommittedLiabilities)) : 0;

  let maxRedeemablePayout = 0;
  let redemptionsOpen = false;
  let redemptionGateReason: string | null = null;

  if (vaultBalance === null) {
    redemptionGateReason = 'Live vault balance unavailable.';
  } else if (totalCommittedLiabilities === 0) {
    maxRedeemablePayout = vaultBalance;
    redemptionsOpen = vaultBalance > 0;
    if (!redemptionsOpen) {
      redemptionGateReason = 'No vault liquidity available for redemptions.';
    }
  } else {
    maxRedeemablePayout = Math.max(0, round2(Math.min(cashHeadroom, equityHeadroom)));
    if (maxRedeemablePayout <= 0) {
      if (equityHeadroom <= 0 && cashHeadroom <= 0) {
        redemptionGateReason = `Redemptions paused: reserve equity (¢${(reserveEquity ?? 0).toLocaleString('en-US')}) is at or below the solvency floor (¢${redemptionEquityFloor.toLocaleString('en-US')}) and no cash headroom remains above committed liabilities.`;
      } else if (equityHeadroom <= 0) {
        redemptionGateReason = `Redemptions paused: reserve equity (¢${(reserveEquity ?? 0).toLocaleString('en-US')}) is at or below the solvency floor (¢${redemptionEquityFloor.toLocaleString('en-US')}).`;
      } else {
        redemptionGateReason = 'Redemptions paused: no liquid free reserves available above committed liabilities.';
      }
    } else {
      redemptionsOpen = true;
    }
  }

  const maxRedeemableShares = computeMaxRedeemableSharesUnits({
    maxRedeemablePayout,
    sharePrice,
    feeBps: RESERVE_REDEMPTION_FEE_BPS,
    maxSharesUnits: Math.max(0, Math.round(totalSharesUnits)),
    redemptionsOpen,
  }).shares;

  return {
    vaultBalance,
    performingLoansPrincipal,
    clodStreetBacking,
    totalDeposits,
    activeBondsBookValue,
    activeBondsFaceValue,
    totalCommittedLiabilities,
    reserveEquity,
    liquidFreeReserve,
    reserveRatio,
    reserveRatioPct,
    targetReserveEquity,
    redemptionEquityFloor,
    availableOfferingCapacity,
    availableSharesToMint,
    authorizedShares,
    offeringOpen,
    offeringStatus,
    macroCirculatingSupply,
    extraOfferingCapacity,
    totalShares,
    sharePrice,
    redemptionsOpen,
    redemptionGateReason,
    maxRedeemablePayout,
    maxRedeemableShares,
    lockupHours: Math.round(RESERVE_LOCKUP_MS / (60 * 60 * 1000)),
    redemptionFeeBps: RESERVE_REDEMPTION_FEE_BPS,
    minRedemptionRatio: RESERVE_REDEMPTION_FLOOR_LIABILITIES_PCT,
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

/**
 * Finds the exact maximum share units (hundredths of a share) redeemable without
 * exceeding `maxRedeemablePayout`, using the exact same quote math as redemption preview.
 */
export function computeMaxRedeemableSharesUnits(params: {
  maxRedeemablePayout: number;
  sharePrice: number;
  feeBps?: number;
  maxSharesUnits: number;
  redemptionsOpen?: boolean;
}): { sharesUnits: number; shares: number; netPayout: number } {
  const feeBps = params.feeBps ?? RESERVE_REDEMPTION_FEE_BPS;
  const safeMaxUnits = Math.max(0, Math.floor(params.maxSharesUnits));
  const safePrice = Number.isFinite(params.sharePrice) && params.sharePrice > 0 ? params.sharePrice : 0;
  const maxNetUnits = toUnits(params.maxRedeemablePayout);
  if (params.redemptionsOpen === false || safeMaxUnits <= 0 || maxNetUnits <= 0 || safePrice <= 0) {
    return { sharesUnits: 0, shares: 0, netPayout: 0 };
  }

  const fullQuote = computeRedemptionQuote(safeMaxUnits, safePrice, feeBps);
  if (fullQuote.netPayoutUnits <= maxNetUnits) {
    return {
      sharesUnits: safeMaxUnits,
      shares: fromUnits(safeMaxUnits),
      netPayout: fullQuote.netPayout,
    };
  }

  const keepFrac = Math.max(0.01, 1 - Math.max(0, feeBps) / 10_000);
  let lo = 0;
  let hi = Math.min(safeMaxUnits, Math.ceil(maxNetUnits / (safePrice * keepFrac)) + 2);
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (computeRedemptionQuote(mid, safePrice, feeBps).netPayoutUnits <= maxNetUnits) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const quote = computeRedemptionQuote(lo, safePrice, feeBps);
  return {
    sharesUnits: lo,
    shares: fromUnits(lo),
    netPayout: quote.netPayout,
  };
}
