import type { LoanConfig } from './config.js';
import { fromUnits, toUnits } from './money.js';

export const GOONSCORE_MIN = 300;
export const GOONSCORE_MAX = 900;
export const GOONSCORE_BASE = 500;
export const GOONSCORE_MIN_HOLD_MS = 4 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
export const GOONSCORE_TIMEZONE = 'America/New_York';
export const GOONSCORE_ON_TIME_BONUS = 50;
export const GOONSCORE_HOURLY_HOLD_BONUS = 10;
export const GOONSCORE_INTEREST_PER_POINT = 250;
export const GOONSCORE_LOAN_INTEREST_PER_HOURLY_POINT = 10_000;
export const GOONSCORE_MAX_POINTS_PER_LOAN = 125;
export const GOONSCORE_MAX_POINTS_PER_DAY = 125;
/** @deprecated Use GOONSCORE_MAX_POINTS_PER_DAY (resets daily at 12:00 AM America/New_York). */
export const GOONSCORE_MAX_POINTS_PER_24H = GOONSCORE_MAX_POINTS_PER_DAY;
export const GOONSCORE_DEFAULT_PENALTY = 150;
export const GOONSCORE_LIQUIDATION_PENALTY = 25;
export const GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY = 50;
export const GOONSCORE_MAX_CLEAN_CC_CLOSE_POINTS = 30;
export const LOAN_NEUTRAL_FED_RATE_BPS = 100; // 1.00%/day baseline
export const LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT = 50; // Surcharge activates above 50% global loan pool utilization
export const LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT = 10; // +0.10%/day per 1% above 50%
export const LOAN_UTILIZATION_SURCHARGE_MAX_BPS = 250; // +2.50%/day cap (at 75% pool cap)

export interface LoanRateContext {
  fedBaseDailyRateBps?: number;
  utilizationPct?: number;
}

/**
 * Computes the global loan pool utilization surcharge in bps/day.
 * Zero at or below 50% pool utilization; +10 bps (+0.10%/day) per 1% above 50%, capped at +250 bps (+2.50%/day).
 */
export function computeLoanUtilizationSurchargeBps(utilizationPct: number = 0): number {
  if (!Number.isFinite(utilizationPct) || utilizationPct <= LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT) {
    return 0;
  }
  const excessPct = utilizationPct - LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT;
  return Math.min(
    LOAN_UTILIZATION_SURCHARGE_MAX_BPS,
    Math.round(excessPct * LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT),
  );
}

const CREDIT_DAY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: GOONSCORE_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Returns the YYYY-MM-DD calendar date in America/New_York (resets at 12:00 AM ET). */
export function getCreditDayKey(dateOrMs: Date | number = new Date()): string {
  const d = typeof dateOrMs === 'number' ? new Date(dateOrMs) : dateOrMs;
  return CREDIT_DAY_FORMATTER.format(d);
}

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
  fedBaseDailyRateBps: number;
  spreadOverFedBps: number;
  utilizationSurchargeBps: number;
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

export interface GoonScoreDailyCap {
  date: string;
  limit: number;
  earnedToday: number;
  remainingToday: number;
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
  dailyCap: GoonScoreDailyCap;
  nextTier: {
    name: string;
    minScore: number;
    pointsNeeded: number;
    loansNeeded: number;
  } | null;
}

export type LoanRepaymentPreviewReason =
  | 'eligible'
  | 'defaulted'
  | 'hold_too_short'
  | 'interest_too_low'
  | 'daily_cap_reached'
  | 'max_score_reached'
  | 'below_floor';

export interface LoanRepaymentGoonScorePreview {
  currentScore: number;
  currentTierName: string;
  currentTierId: GoonScoreTier['id'];
  projectedScore: number;
  projectedTierName: string;
  projectedTierId: GoonScoreTier['id'];
  scoreDelta: number;
  tierUpgraded: boolean;
  rawLoanPoints: number;
  timePoints: number;
  interestCapPoints: number;
  totalInterestIfPaidNow: number;
  holdMs: number;
  minHoldMs: number;
  msUntilHoldEligible: number;
  isDefaulted: boolean;
  reasonCode: LoanRepaymentPreviewReason;
  cappedByDailyLimit: boolean;
  dailyCap: GoonScoreDailyCap;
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

export function getLoanTiers(
  baseLoanConfig: LoanConfig,
  rateContext?: LoanRateContext,
): GoonScoreTier[] {
  const fedBaseDailyRateBps =
    typeof rateContext?.fedBaseDailyRateBps === 'number' && Number.isFinite(rateContext.fedBaseDailyRateBps)
      ? Math.max(0, Math.round(rateContext.fedBaseDailyRateBps))
      : LOAN_NEUTRAL_FED_RATE_BPS;
  const utilizationSurchargeBps = computeLoanUtilizationSurchargeBps(rateContext?.utilizationPct ?? 0);
  const standardSpreadBps = Math.max(100, Math.round(baseLoanConfig.dailyRateBps - LOAN_NEUTRAL_FED_RATE_BPS));

  const build = (
    id: GoonScoreTier['id'],
    name: string,
    minScore: number,
    maxScore: number,
    spreadOverFedBps: number,
    collateralMultiplier: number,
    uncollateralizedCap: number,
  ): GoonScoreTier => ({
    id,
    name,
    minScore,
    maxScore,
    dailyRateBps: fedBaseDailyRateBps + spreadOverFedBps + utilizationSurchargeBps,
    fedBaseDailyRateBps,
    spreadOverFedBps,
    utilizationSurchargeBps,
    collateralMultiplier,
    uncollateralizedCap,
  });

  return [
    build('restricted', 'Restricted', 300, 400, 1700, 2, 0),
    build(
      'standard',
      'Standard',
      401,
      600,
      standardSpreadBps,
      baseLoanConfig.collateralMultiplier,
      baseLoanConfig.uncollateralizedCap,
    ),
    build('prime', 'Prime', 601, 800, 900, 10, 200_000),
    build('apex', 'Apex', 801, 900, 500, 20, 500_000),
  ];
}

export function computeEffectiveUncollateralizedCap(params: {
  tierCap: number;
  lifetimeInterestPaid: number;
  totalLoanPool: number;
}): number {
  if (params.tierCap <= 0) return 0;
  const earnedCap = Math.floor(Math.max(0, params.lifetimeInterestPaid) * 0.5);
  const poolCap =
    params.totalLoanPool > 0 ? Math.floor(params.totalLoanPool * 0.15) : params.tierCap;
  return Math.max(0, Math.min(params.tierCap, earnedCap, poolCap));
}

export function getTierForScore(
  score: number,
  baseLoanConfig: LoanConfig,
  rateContext?: LoanRateContext,
): GoonScoreTier {
  const tiers = getLoanTiers(baseLoanConfig, rateContext);
  const clamped = Math.max(GOONSCORE_MIN, Math.min(GOONSCORE_MAX, Math.floor(score)));
  for (const tier of tiers) {
    if (clamped >= tier.minScore && clamped <= tier.maxScore) {
      return tier;
    }
  }
  return tiers[tiers.length - 1]!;
}

export interface GoonScoreLoanInput {
  id?: number;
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
  return Math.min(termCap, Math.max(0, yieldCapped));
}

/**
 * Computes GoonScore points for an on-time loan repayment.
 * Holding >4h always awards the +50 base; each full hour past 4h earns up to +10/hr,
 * with the hourly rate capped at 1 pt/hr per 10,000 interest paid (100k interest = full +10/hr),
 * capped at 125 pts per loan.
 */
export function computeLoanRepaymentPoints(params: {
  holdMs: number;
  interestPaid: number;
}): {
  extraHours: number;
  basePoints: number;
  timePoints: number;
  interestCapPoints: number;
  rawLoanPoints: number;
} {
  const isHoldEligible = Number.isFinite(params.holdMs) && params.holdMs > GOONSCORE_MIN_HOLD_MS;
  const interestCapPoints = Math.floor(
    Math.max(0, params.interestPaid) / GOONSCORE_LOAN_INTEREST_PER_HOURLY_POINT,
  );
  if (!isHoldEligible) {
    return {
      extraHours: 0,
      basePoints: 0,
      timePoints: 0,
      interestCapPoints,
      rawLoanPoints: 0,
    };
  }
  const extraHours = Math.max(0, Math.floor((params.holdMs - GOONSCORE_MIN_HOLD_MS) / HOUR_MS));
  const basePoints = GOONSCORE_ON_TIME_BONUS;
  const timePoints = basePoints + extraHours * GOONSCORE_HOURLY_HOLD_BONUS;
  const rawLoanPoints = Math.min(
    basePoints + Math.min(extraHours * GOONSCORE_HOURLY_HOLD_BONUS, interestCapPoints * extraHours),
    GOONSCORE_MAX_POINTS_PER_LOAN,
  );
  return {
    extraHours,
    basePoints,
    timePoints,
    interestCapPoints,
    rawLoanPoints,
  };
}

export function computeGoonScore(
  loans: GoonScoreLoanInput[],
  baseLoanConfig: LoanConfig,
  creditEvents: GoonScoreCreditEventInput[] = [],
  now: Date = new Date(),
  rateContext?: LoanRateContext,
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
        const { extraHours, rawLoanPoints: perLoanPoints } = computeLoanRepaymentPoints({
          holdMs,
          interestPaid,
        });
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

  // Sort chronologically across all positive credit sources to enforce a daily cap that resets at 12:00 AM ET.
  positiveCandidates.sort((a, b) => a.closedMs - b.closedMs);

  let loanRepaymentPoints = 0;
  let bondMaturityPoints = 0;
  let crossCollateralCleanPoints = 0;
  let bondsMaturedCount = 0;
  let cleanCrossCollateralClosesCount = 0;
  const awardedByDay = new Map<string, number>();

  for (const cand of positiveCandidates) {
    if (cand.rawPoints <= 0) continue;
    const dayKey = getCreditDayKey(cand.closedMs);
    const awardedOnDay = awardedByDay.get(dayKey) ?? 0;
    const remainingDayRoom = Math.max(0, GOONSCORE_MAX_POINTS_PER_DAY - awardedOnDay);
    const awarded = Math.min(cand.rawPoints, remainingDayRoom);

    if (awarded > 0) {
      awardedByDay.set(dayKey, awardedOnDay + awarded);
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

  const todayKey = getCreditDayKey(now);
  const earnedToday = awardedByDay.get(todayKey) ?? 0;
  const dailyCap: GoonScoreDailyCap = {
    date: todayKey,
    limit: GOONSCORE_MAX_POINTS_PER_DAY,
    earnedToday,
    remainingToday: Math.max(0, GOONSCORE_MAX_POINTS_PER_DAY - earnedToday),
  };

  const loanDefaultPenalty = defaultCount * GOONSCORE_DEFAULT_PENALTY;
  const earnedTotal = loanRepaymentPoints + bondMaturityPoints + crossCollateralCleanPoints;
  const penaltiesTotal = loanDefaultPenalty + clodStreetLiquidationPenalty + crossCollateralSeizurePenalty;
  const rawScore = GOONSCORE_BASE + earnedTotal - penaltiesTotal;
  const score = Math.max(GOONSCORE_MIN, Math.min(GOONSCORE_MAX, rawScore));

  const tiers = getLoanTiers(baseLoanConfig, rateContext);
  const tier = getTierForScore(score, baseLoanConfig, rateContext);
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
    dailyCap,
    nextTier,
  };
}

/**
 * Computes the exact GoonScore impact of paying off the user's open loan in full right now,
 * applying every GoonScore rule (default check, >4h hold -> +50 base + up to +10/hr past 4h
 * capped at 1 pt/hr per 10,000 interest paid, 125/loan & 125/day midnight-ET cap, and 300–900 bounds).
 */
export function previewLoanRepaymentGoonScore(params: {
  loans: GoonScoreLoanInput[];
  openLoanId: number;
  currentAccruedInterest: number;
  baseLoanConfig: LoanConfig;
  creditEvents?: GoonScoreCreditEventInput[];
  now?: Date;
}): LoanRepaymentGoonScorePreview | null {
  const {
    loans,
    openLoanId,
    currentAccruedInterest,
    baseLoanConfig,
    creditEvents = [],
    now = new Date(),
  } = params;

  const openIdx = loans.findIndex((l) => l.id === openLoanId);
  if (openIdx < 0) return null;
  const openLoan = loans[openIdx]!;

  const currentProfile = computeGoonScore(loans, baseLoanConfig, creditEvents, now);
  const isDefaulted =
    openLoan.status === 'defaulted' ||
    (openLoan.defaultedAt !== null && openLoan.defaultedAt !== '');

  const priorInterestPaid = Math.max(0, Number(openLoan.interestPaid ?? 0) || 0);
  const accruedNow = Math.max(0, Number(currentAccruedInterest) || 0);
  const totalInterestIfPaidNow = Math.round((priorInterestPaid + accruedNow) * 100) / 100;

  const disbursedMs = openLoan.disbursedAt ? new Date(openLoan.disbursedAt).getTime() : NaN;
  const holdMs = Number.isFinite(disbursedMs) ? Math.max(0, now.getTime() - disbursedMs) : 0;
  const isHoldEligible = holdMs > GOONSCORE_MIN_HOLD_MS;
  const msUntilHoldEligible = isHoldEligible
    ? 0
    : Math.max(1000, GOONSCORE_MIN_HOLD_MS - holdMs + 1000);

  // Holding >4h always awards the +50 base; +10/hr past 4h is capped at 1 pt/hr per 10,000 interest paid.
  const calc = computeLoanRepaymentPoints({
    holdMs,
    interestPaid: totalInterestIfPaidNow,
  });
  const interestCapPoints = calc.interestCapPoints;
  const rawLoanPoints = isDefaulted ? 0 : calc.rawLoanPoints;

  const simulatedLoans = loans.map((l, idx) => {
    if (idx !== openIdx) return l;
    if (isDefaulted) return l;
    return {
      ...l,
      status: 'repaid',
      closedAt: now.toISOString(),
      interestPaid: totalInterestIfPaidNow,
    };
  });

  const projectedProfile = computeGoonScore(simulatedLoans, baseLoanConfig, creditEvents, now);
  const scoreDelta = Math.max(0, projectedProfile.score - currentProfile.score);
  const cappedByDailyLimit = rawLoanPoints > currentProfile.dailyCap.remainingToday;

  let reasonCode: LoanRepaymentPreviewReason = 'eligible';
  if (isDefaulted) {
    reasonCode = 'defaulted';
  } else if (!isHoldEligible) {
    reasonCode = 'hold_too_short';
  } else if (currentProfile.dailyCap.remainingToday <= 0) {
    reasonCode = 'daily_cap_reached';
  } else if (scoreDelta === 0 && currentProfile.score >= GOONSCORE_MAX) {
    reasonCode = 'max_score_reached';
  } else if (scoreDelta === 0) {
    reasonCode = 'below_floor';
  }

  return {
    currentScore: currentProfile.score,
    currentTierName: currentProfile.tier.name,
    currentTierId: currentProfile.tier.id,
    projectedScore: projectedProfile.score,
    projectedTierName: projectedProfile.tier.name,
    projectedTierId: projectedProfile.tier.id,
    scoreDelta,
    tierUpgraded: projectedProfile.tier.id !== currentProfile.tier.id && scoreDelta > 0,
    rawLoanPoints,
    timePoints: calc.timePoints,
    interestCapPoints,
    totalInterestIfPaidNow,
    holdMs,
    minHoldMs: GOONSCORE_MIN_HOLD_MS,
    msUntilHoldEligible,
    isDefaulted,
    reasonCode,
    cappedByDailyLimit,
    dailyCap: currentProfile.dailyCap,
  };
}

/**
 * Computes exact collateral-aware personal borrowing cap and max borrowable amount,
 * matching `underwriteAndReserveLoan` in `src/db.ts` to the exact fixed-point unit.
 */
export function computeBorrowableLimits(params: {
  unlockedDeposits: number;
  collateralMultiplier: number;
  earnedUncollateralizedCap: number;
  totalLoanPool: number;
  availableLoanPool: number;
  hasOpenLoan?: boolean;
  clodOnline?: boolean;
}): {
  maxUnsecuredCap: number;
  personalLoanCap: number;
  maxBorrowable: number;
} {
  const userDepositUnits = toUnits(Math.max(0, params.unlockedDeposits));
  const uncollateralizedUnits = toUnits(Math.max(0, params.earnedUncollateralizedCap));
  const totalPoolUnits = toUnits(Math.max(0, params.totalLoanPool));
  const maxUnsecuredUnits =
    totalPoolUnits > 0
      ? Math.max(uncollateralizedUnits, Math.floor(totalPoolUnits * 0.25))
      : uncollateralizedUnits;
  const collateralBackedCapUnits = Math.min(
    Math.floor(userDepositUnits * params.collateralMultiplier),
    userDepositUnits + maxUnsecuredUnits,
  );
  const personalCapUnits = Math.max(uncollateralizedUnits, collateralBackedCapUnits);
  const availablePoolUnits = toUnits(Math.max(0, params.availableLoanPool));
  const maxBorrowableUnits =
    params.hasOpenLoan || params.clodOnline === false
      ? 0
      : Math.min(personalCapUnits, availablePoolUnits);

  return {
    maxUnsecuredCap: fromUnits(maxUnsecuredUnits),
    personalLoanCap: fromUnits(personalCapUnits),
    maxBorrowable: fromUnits(maxBorrowableUnits),
  };
}
