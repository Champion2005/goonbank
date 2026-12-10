import type { LoanConfig } from './config.js';

export const GOONSCORE_MIN = 300;
export const GOONSCORE_MAX = 900;
export const GOONSCORE_BASE = 500;
export const GOONSCORE_MIN_HOLD_MS = 4 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const GOONSCORE_ON_TIME_BONUS = 50;
export const GOONSCORE_HOURLY_HOLD_BONUS = 10;
export const GOONSCORE_INTEREST_PER_POINT = 250;
export const GOONSCORE_MAX_POINTS_PER_LOAN = 125;
export const GOONSCORE_MAX_POINTS_PER_24H = 125;
export const GOONSCORE_DEFAULT_PENALTY = 150;
export const GOONSCORE_LIQUIDATION_PENALTY = 25;
export const GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY = 50;
export const GOONSCORE_MAX_CLEAN_CC_CLOSE_POINTS = 30;

export type CreditEventType =
  | 'clodstreet_liquidation'
  | 'cross_collateral_seizure'
  | 'cross_collateral_clean_close'
  | 'bond_matured';

export interface GoonScoreCreditEventInput {
  eventType: CreditEventType;
  pointsDelta: number;
  createdAt: string;
  detail?: string | null;
}

export interface GoonScoreTier {
  id: 'restricted' | 'standard' | 'prime' | 'apex';
  name: string;
  minScore: number;
  maxScore: number;
  dailyRateBps: number;
  collateralMultiplier: number;
  uncollateralizedCap: number;
}

export interface GoonScoreBreakdown {
  base: number;
  loanRepaymentPoints: number;
  loanDefaultPenalty: number;
  bondMaturityPoints: number;
  crossCollateralCleanPoints: number;
  clodStreetLiquidationPenalty: number;
  crossCollateralSeizurePenalty: number;
  liquidationsCount: number;
  crossCollateralSeizuresCount: number;
  bondsMaturedCount: number;
  cleanCrossCollateralClosesCount: number;
}

export interface GoonScoreProfile {
  score: number;
  minScore: number;
  maxScore: number;
  tier: GoonScoreTier;
  eligibleOnTimeCount: number;
  eligibleExtraHoursTotal: number;
  eligibleInterestPaidTotal: number;
  ineligibleShortCount: number;
  defaultCount: number;
  breakdown: GoonScoreBreakdown;
  nextTier: {
    name: string;
    minScore: number;
    pointsNeeded: number;
    loansNeeded: number;
  } | null;
}

export interface CreditDistribution {
  scoredBorrowers: number;
  averageScore: number;
  eligibleRepaymentsTotal: number;
  defaultsTotal: number;
  tiers: Array<{
    id: GoonScoreTier['id'];
    name: string;
    minScore: number;
    maxScore: number;
    count: number;
  }>;
}

export function getLoanTiers(baseLoanConfig: LoanConfig): GoonScoreTier[] {
  return [
    {
      id: 'restricted',
      name: 'Restricted',
      minScore: 300,
      maxScore: 400,
      dailyRateBps: 1800,
      collateralMultiplier: 2,
      uncollateralizedCap: 0,
    },
    {
      id: 'standard',
      name: 'Standard',
      minScore: 401,
      maxScore: 600,
      dailyRateBps: baseLoanConfig.dailyRateBps,
      collateralMultiplier: baseLoanConfig.collateralMultiplier,
      uncollateralizedCap: baseLoanConfig.uncollateralizedCap,
    },
    {
      id: 'prime',
      name: 'Prime',
      minScore: 601,
      maxScore: 800,
      dailyRateBps: 1000,
      collateralMultiplier: 10,
      uncollateralizedCap: 200_000,
    },
    {
      id: 'apex',
      name: 'Apex',
      minScore: 801,
      maxScore: 900,
      dailyRateBps: 600,
      collateralMultiplier: 20,
      uncollateralizedCap: 500_000,
    },
  ];
}

export function getTierForScore(score: number, baseLoanConfig: LoanConfig): GoonScoreTier {
  const tiers = getLoanTiers(baseLoanConfig);
  const clamped = Math.max(GOONSCORE_MIN, Math.min(GOONSCORE_MAX, Math.floor(score)));
  for (const tier of tiers) {
    if (clamped >= tier.minScore && clamped <= tier.maxScore) {
      return tier;
    }
  }
  return tiers[tiers.length - 1]!;
}

export interface GoonScoreLoanInput {
  status: string;
  disbursedAt: string | null;
  closedAt: string | null;
  defaultedAt: string | null;
  interestPaid?: number;
}

/**
 * Computes maturity GoonScore points for a matured GoonBond.
 * Requires termDays >= 3, principal >= 1,000, and yield >= 50 so 1-day/dust bonds cannot be spammed.
 */
export function computeBondMaturityCreditPoints(params: {
  termDays: number;
  principal: number;
  profit: number;
}): number {
  if (params.termDays < 3 || params.principal < 1_000 || params.profit < 50) {
    return 0;
  }
  const termCap = params.termDays >= 30 ? 45 : params.termDays >= 7 ? 20 : 10;
  const yieldCapped = Math.floor(params.profit / GOONSCORE_INTEREST_PER_POINT);
  return Math.max(1, Math.min(termCap, Math.max(1, yieldCapped)));
}

export function computeGoonScore(
  loans: GoonScoreLoanInput[],
  baseLoanConfig: LoanConfig,
  creditEvents: GoonScoreCreditEventInput[] = [],
): GoonScoreProfile {
  let eligibleOnTimeCount = 0;
  let eligibleExtraHoursTotal = 0;
  let eligibleInterestPaidTotal = 0;
  let ineligibleShortCount = 0;
  let defaultCount = 0;

  type PositiveCandidate = {
    source: 'loan' | 'bond_matured' | 'cross_collateral_clean_close';
    closedMs: number;
    rawPoints: number;
    extraHours?: number;
    interestPaid?: number;
  };

  const positiveCandidates: PositiveCandidate[] = [];

  for (const loan of loans) {
    if (loan.status === 'defaulted' || (loan.defaultedAt !== null && loan.defaultedAt !== '')) {
      defaultCount += 1;
    } else if (loan.status === 'repaid' && loan.disbursedAt && loan.closedAt) {
      const disbursedMs = new Date(loan.disbursedAt).getTime();
      const closedMs = new Date(loan.closedAt).getTime();
      const holdMs = closedMs - disbursedMs;
      if (Number.isFinite(holdMs) && holdMs > GOONSCORE_MIN_HOLD_MS) {
        const interestPaid = Math.max(0, Number(loan.interestPaid ?? 0) || 0);
        const extraHours = Math.max(0, Math.floor((holdMs - GOONSCORE_MIN_HOLD_MS) / HOUR_MS));
        const timePoints = GOONSCORE_ON_TIME_BONUS + extraHours * GOONSCORE_HOURLY_HOLD_BONUS;
        const interestCapPoints = Math.floor(interestPaid / GOONSCORE_INTEREST_PER_POINT);
        const perLoanPoints = Math.min(timePoints, interestCapPoints, GOONSCORE_MAX_POINTS_PER_LOAN);
        positiveCandidates.push({
          source: 'loan',
          closedMs,
          rawPoints: perLoanPoints,
          extraHours,
          interestPaid,
        });
      } else {
        ineligibleShortCount += 1;
      }
    }
  }

  let clodStreetLiquidationPenalty = 0;
  let crossCollateralSeizurePenalty = 0;
  let liquidationsCount = 0;
  let crossCollateralSeizuresCount = 0;

  for (const ev of creditEvents) {
    const tsMs = new Date(ev.createdAt).getTime();
    if (!Number.isFinite(tsMs)) continue;
    const delta = Math.trunc(Number(ev.pointsDelta) || 0);
    if (ev.eventType === 'clodstreet_liquidation') {
      const pen = Math.abs(delta || GOONSCORE_LIQUIDATION_PENALTY);
      clodStreetLiquidationPenalty += pen;
      liquidationsCount += 1;
    } else if (ev.eventType === 'cross_collateral_seizure') {
      const pen = Math.abs(delta || GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY);
      crossCollateralSeizurePenalty += pen;
      crossCollateralSeizuresCount += 1;
    } else if (
      (ev.eventType === 'bond_matured' || ev.eventType === 'cross_collateral_clean_close') &&
      delta > 0
    ) {
      positiveCandidates.push({
        source: ev.eventType,
        closedMs: tsMs,
        rawPoints: delta,
      });
    }
  }

  // Sort chronologically across all positive credit sources to enforce a unified rolling 24h cap.
  positiveCandidates.sort((a, b) => a.closedMs - b.closedMs);

  let loanRepaymentPoints = 0;
  let bondMaturityPoints = 0;
  let crossCollateralCleanPoints = 0;
  let bondsMaturedCount = 0;
  let cleanCrossCollateralClosesCount = 0;
  const rollingAwards: Array<{ closedMs: number; points: number }> = [];

  for (const cand of positiveCandidates) {
    if (cand.rawPoints <= 0) continue;
    let awardedIn24h = 0;
    for (const prev of rollingAwards) {
      if (cand.closedMs - prev.closedMs < DAY_MS) {
        awardedIn24h += prev.points;
      }
    }
    const remaining24hRoom = Math.max(0, GOONSCORE_MAX_POINTS_PER_24H - awardedIn24h);
    const awarded = Math.min(cand.rawPoints, remaining24hRoom);

    if (awarded > 0) {
      rollingAwards.push({ closedMs: cand.closedMs, points: awarded });
      if (cand.source === 'loan') {
        eligibleOnTimeCount += 1;
        eligibleExtraHoursTotal += cand.extraHours ?? 0;
        eligibleInterestPaidTotal =
          Math.round((eligibleInterestPaidTotal + (cand.interestPaid ?? 0)) * 100) / 100;
        loanRepaymentPoints += awarded;
      } else if (cand.source === 'bond_matured') {
        bondsMaturedCount += 1;
        bondMaturityPoints += awarded;
      } else if (cand.source === 'cross_collateral_clean_close') {
        cleanCrossCollateralClosesCount += 1;
        crossCollateralCleanPoints += awarded;
      }
    }
  }

  const loanDefaultPenalty = defaultCount * GOONSCORE_DEFAULT_PENALTY;
  const earnedTotal = loanRepaymentPoints + bondMaturityPoints + crossCollateralCleanPoints;
  const penaltiesTotal = loanDefaultPenalty + clodStreetLiquidationPenalty + crossCollateralSeizurePenalty;
  const rawScore = GOONSCORE_BASE + earnedTotal - penaltiesTotal;
  const score = Math.max(GOONSCORE_MIN, Math.min(GOONSCORE_MAX, rawScore));

  const tiers = getLoanTiers(baseLoanConfig);
  const tier = getTierForScore(score, baseLoanConfig);
  const tierIdx = tiers.findIndex((t) => t.id === tier.id);
  const next = tierIdx >= 0 && tierIdx + 1 < tiers.length ? tiers[tierIdx + 1]! : null;

  const nextTier = next
    ? {
        name: next.name,
        minScore: next.minScore,
        pointsNeeded: Math.max(0, next.minScore - score),
        loansNeeded: Math.ceil(Math.max(0, next.minScore - score) / GOONSCORE_MAX_POINTS_PER_LOAN),
      }
    : null;

  return {
    score,
    minScore: GOONSCORE_MIN,
    maxScore: GOONSCORE_MAX,
    tier,
    eligibleOnTimeCount,
    eligibleExtraHoursTotal,
    eligibleInterestPaidTotal,
    ineligibleShortCount,
    defaultCount,
    breakdown: {
      base: GOONSCORE_BASE,
      loanRepaymentPoints,
      loanDefaultPenalty,
      bondMaturityPoints,
      crossCollateralCleanPoints,
      clodStreetLiquidationPenalty,
      crossCollateralSeizurePenalty,
      liquidationsCount,
      crossCollateralSeizuresCount,
      bondsMaturedCount,
      cleanCrossCollateralClosesCount,
    },
    nextTier,
  };
}
