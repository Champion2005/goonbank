import type { LoanConfig } from './config.js';

export const GOONSCORE_MIN = 300;
export const GOONSCORE_MAX = 900;
export const GOONSCORE_BASE = 500;
export const GOONSCORE_MIN_HOLD_MS = 4 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
export const GOONSCORE_ON_TIME_BONUS = 50;
export const GOONSCORE_HOURLY_HOLD_BONUS = 10;
export const GOONSCORE_DEFAULT_PENALTY = 150;

export interface GoonScoreTier {
  id: 'restricted' | 'standard' | 'prime' | 'apex';
  name: string;
  minScore: number;
  maxScore: number;
  dailyRateBps: number;
  collateralMultiplier: number;
  uncollateralizedCap: number;
}

export interface GoonScoreProfile {
  score: number;
  minScore: number;
  maxScore: number;
  tier: GoonScoreTier;
  eligibleOnTimeCount: number;
  eligibleExtraHoursTotal: number;
  ineligibleShortCount: number;
  defaultCount: number;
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

export function computeGoonScore(
  loans: Array<{
    status: string;
    disbursedAt: string | null;
    closedAt: string | null;
    defaultedAt: string | null;
  }>,
  baseLoanConfig: LoanConfig,
): GoonScoreProfile {
  let eligibleOnTimeCount = 0;
  let eligibleExtraHoursTotal = 0;
  let ineligibleShortCount = 0;
  let defaultCount = 0;

  for (const loan of loans) {
    if (loan.status === 'defaulted' || (loan.defaultedAt !== null && loan.defaultedAt !== '')) {
      defaultCount += 1;
    } else if (loan.status === 'repaid' && loan.disbursedAt && loan.closedAt) {
      const holdMs = new Date(loan.closedAt).getTime() - new Date(loan.disbursedAt).getTime();
      if (Number.isFinite(holdMs) && holdMs > GOONSCORE_MIN_HOLD_MS) {
        eligibleOnTimeCount += 1;
        const extraHours = Math.floor((holdMs - GOONSCORE_MIN_HOLD_MS) / HOUR_MS);
        if (extraHours > 0) {
          eligibleExtraHoursTotal += extraHours;
        }
      } else {
        ineligibleShortCount += 1;
      }
    }
  }

  const rawScore =
    GOONSCORE_BASE +
    eligibleOnTimeCount * GOONSCORE_ON_TIME_BONUS +
    eligibleExtraHoursTotal * GOONSCORE_HOURLY_HOLD_BONUS -
    defaultCount * GOONSCORE_DEFAULT_PENALTY;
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
        loansNeeded: Math.ceil(Math.max(0, next.minScore - score) / GOONSCORE_ON_TIME_BONUS),
      }
    : null;

  return {
    score,
    minScore: GOONSCORE_MIN,
    maxScore: GOONSCORE_MAX,
    tier,
    eligibleOnTimeCount,
    eligibleExtraHoursTotal,
    ineligibleShortCount,
    defaultCount,
    nextTier,
  };
}
