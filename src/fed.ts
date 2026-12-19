import type { MacroRegime, MacroTelemetrySnapshot } from './macro.js';

export type FedStance = 'crunch' | 'dovish' | 'neutral' | 'hawkish';
export type CurveShape = 'normal' | 'flat' | 'inverted';
export type BondTermDays = 1 | 3 | 7 | 30;

export const BOND_TERMS: readonly BondTermDays[] = [1, 3, 7, 30] as const;

export const FED_NEUTRAL_POLICY_RATE_BPS = 100; // 1.00% / day neutral benchmark
export const FED_NEUTRAL_BASE_RATE_BPS = FED_NEUTRAL_POLICY_RATE_BPS;
export const FED_MIN_POLICY_RATE_BPS = 25; // 0.25% / day floor
export const FED_MAX_POLICY_RATE_BPS = 225; // 2.25% / day ceiling
export const FED_MIN_SAVINGS_RATE_BPS = 20; // 0.20% / day floor (negative real yield vs 1% tax)
export const FED_MAX_SAVINGS_RATE_BPS = 200; // 2.00% / day ceiling
export const FED_MIN_BASE_RATE_BPS = FED_MIN_SAVINGS_RATE_BPS;
export const FED_MAX_BASE_RATE_BPS = FED_MAX_SAVINGS_RATE_BPS;
export const FED_MAX_DAILY_STEP_BPS = 25; // ±0.25% / day max policy rate move vs prior day
export const CLOD_WEALTH_TAX_DAILY_BPS = 100; // Clod's 1.00%/day wealth tax (>1M) hurdle rate
export const BOND_MIN_DAILY_RATE_BPS = 25; // 0.25% / day floor
export const BOND_MAX_DAILY_RATE_BPS = 250; // 2.50% / day ceiling

export interface FedCurvePoint {
  termDays: BondTermDays;
  dailyRateBps: number;
  dailyRatePct: number;
  totalReturnPct: number;
  spreadOverBaseBps: number;
}

export interface FedPolicyDrivers {
  neutralBps: number;
  // New smoothed Clod drivers
  vaultFlowHoardingAdjBps: number;
  creditMarginHeatAdjBps: number;
  activityMomentumAdjBps: number;
  reserveScarcityAdjBps: number;
  savingsReserveMultiplier: number;
  vaultNetFlow5dPct: number;
  idleBankSharePct: number;
  combinedCreditHeatPct: number;
  activityMomentumRatio: number;
  // Back-compat aliases for UI/API consumers
  inflationAdjBps: number;
  hoardingAdjBps: number;
  velocityAdjBps: number;
  creditReserveAdjBps: number;
  regime: MacroRegime | 'baseline';
  gaugePosition: number;
  inflation24hPct: number;
  bankShareOfCirculationPct: number;
  velocity24hPct: number;
  loanUtilizationPct: number;
  reserveRatio: number | null;
  rationale: string;
}

export interface FedRateDecision {
  runDate: string; // America/New_York YYYY-MM-DD
  policyDailyRateBps: number;
  policyDailyRatePct: number;
  savingsDailyRateBps: number;
  savingsDailyRatePct: number;
  realSavingsDailyRatePct: number; // savingsDailyRatePct - 1.00% wealth tax
  // baseDailyRateBps mirrors savingsDailyRateBps for backward compatibility
  baseDailyRateBps: number;
  baseDailyRatePct: number;
  stance: FedStance;
  xcLtvPct: number; // Cross-collateral max LTV for new opens under this stance
  curveShape: CurveShape;
  bond1dRateBps: number;
  bond3dRateBps: number;
  bond7dRateBps: number;
  bond30dRateBps: number;
  curve: FedCurvePoint[];
  drivers: FedPolicyDrivers;
  decidedAt: string;
}

export interface ComputeFedDecisionParams {
  runDate: string;
  macro: MacroTelemetrySnapshot | null;
  vaultNetFlow5dPct?: number;
  idleBankSharePct?: number | null;
  combinedCreditHeatPct?: number | null;
  activityMomentumRatio?: number | null;
  loanUtilizationPct?: number;
  reserveRatio?: number | null;
  prevPolicyDailyRateBps?: number | null;
  prevBaseDailyRateBps?: number | null;
  now?: Date;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 100) / 100;
  return r === 0 ? 0 : r;
}

export function getXcLtvPctForStance(stance: FedStance): number {
  switch (stance) {
    case 'dovish':
      return 85;
    case 'hawkish':
      return 65;
    case 'crunch':
      return 60;
    case 'neutral':
    default:
      return 80;
  }
}

export function getStanceLabel(stance: FedStance): string {
  switch (stance) {
    case 'crunch':
      return 'Liquidity Crunch';
    case 'dovish':
      return 'Cheap Money';
    case 'hawkish':
      return 'Tightening';
    case 'neutral':
    default:
      return 'Balanced';
  }
}

export function computeSavingsReserveMultiplier(reserveRatio: number | null | undefined): number {
  if (reserveRatio === null || reserveRatio === undefined || !Number.isFinite(reserveRatio)) {
    return 1;
  }
  if (reserveRatio >= 1.5) return 1;
  if (reserveRatio <= 1.1) return 0.2;
  // Smooth linear ramp from 0.25 at 1.10x up to 1.00 at 1.50x
  return round2(0.25 + ((reserveRatio - 1.1) / 0.4) * 0.75);
}

export function computeBondTotalReturnPct(dailyRateBps: number, termDays: number): number {
  const daily = Math.max(0, dailyRateBps) / 10_000;
  const total = (Math.pow(1 + daily, termDays) - 1) * 100;
  return round2(total);
}

export function buildYieldCurveFromRates(
  baseDailyRateBps: number,
  rates: { d1: number; d3: number; d7: number; d30: number },
): { curve: FedCurvePoint[]; curveShape: CurveShape } {
  const map: Record<BondTermDays, number> = {
    1: rates.d1,
    3: rates.d3,
    7: rates.d7,
    30: rates.d30,
  };
  const curve: FedCurvePoint[] = BOND_TERMS.map((termDays) => {
    const dailyRateBps = map[termDays];
    return {
      termDays,
      dailyRateBps,
      dailyRatePct: round2(dailyRateBps / 100),
      totalReturnPct: computeBondTotalReturnPct(dailyRateBps, termDays),
      spreadOverBaseBps: dailyRateBps - baseDailyRateBps,
    };
  });

  const slope = rates.d30 - rates.d1;
  let curveShape: CurveShape = 'normal';
  if (slope <= -5) {
    curveShape = 'inverted';
  } else if (slope < 15) {
    curveShape = 'flat';
  }
  return { curve, curveShape };
}

export function getStanceForRate(policyDailyRateBps: number, reserveRatio?: number | null): FedStance {
  if (reserveRatio !== null && reserveRatio !== undefined && Number.isFinite(reserveRatio) && reserveRatio < 1.15) {
    return 'crunch';
  }
  if (policyDailyRateBps <= 80) return 'dovish';
  if (policyDailyRateBps >= 130) return 'hawkish';
  return 'neutral';
}

export function computeBondCurveRates(
  policyDailyRateBps: number,
  savingsDailyRateBps: number,
): { d1: number; d3: number; d7: number; d30: number } {
  if (policyDailyRateBps >= 130) {
    // Hawkish tightening genuinely flattens and inverts the yield curve.
    const excess = policyDailyRateBps - 130;
    const d1 = clamp(
      savingsDailyRateBps + 5 + Math.round(Math.min(10, excess * 0.25)),
      BOND_MIN_DAILY_RATE_BPS,
      BOND_MAX_DAILY_RATE_BPS,
    );
    const d3 = clamp(
      Math.round(savingsDailyRateBps * 0.7 + policyDailyRateBps * 0.3) + 10 - Math.round(excess * 0.25),
      BOND_MIN_DAILY_RATE_BPS,
      BOND_MAX_DAILY_RATE_BPS,
    );
    const d7 = clamp(
      Math.round(savingsDailyRateBps * 0.4 + policyDailyRateBps * 0.6) + 15 - Math.round(excess * 0.65),
      BOND_MIN_DAILY_RATE_BPS,
      BOND_MAX_DAILY_RATE_BPS,
    );
    const d30 = clamp(
      policyDailyRateBps + 25 - Math.round(excess * 1.35),
      BOND_MIN_DAILY_RATE_BPS,
      BOND_MAX_DAILY_RATE_BPS,
    );
    return { d1, d3, d7, d30 };
  }

  // Dovish / Balanced curve: 1d anchored to savings rate so reserve throttling cannot be bypassed.
  const d1 = clamp(savingsDailyRateBps + 5, BOND_MIN_DAILY_RATE_BPS, BOND_MAX_DAILY_RATE_BPS);
  const d3 = clamp(
    Math.round(savingsDailyRateBps * 0.75 + policyDailyRateBps * 0.25) + 15,
    BOND_MIN_DAILY_RATE_BPS,
    BOND_MAX_DAILY_RATE_BPS,
  );
  const d7 = clamp(
    Math.round(savingsDailyRateBps * 0.45 + policyDailyRateBps * 0.55) + 25,
    BOND_MIN_DAILY_RATE_BPS,
    BOND_MAX_DAILY_RATE_BPS,
  );
  const d30 = clamp(
    Math.round(savingsDailyRateBps * 0.15 + policyDailyRateBps * 0.85) + 40,
    BOND_MIN_DAILY_RATE_BPS,
    BOND_MAX_DAILY_RATE_BPS,
  );
  return { d1, d3, d7, d30 };
}

/**
 * Deterministic GoonFed two-rate policy rule driven by smoothed real Clod flows:
 * 1. Vault net deposit flow & idle hoarding (primary oscillating force)
 * 2. Combined GoonBank loan + ClodStreet leveraged/short borrow heat
 * 3. Self-normalizing activity momentum (3d avg vs 14d baseline)
 * 4. Smooth reserve-ratio corridor protecting bank solvency
 */
export function computeFedDecision(params: ComputeFedDecisionParams): FedRateDecision {
  const {
    runDate,
    macro,
    vaultNetFlow5dPct = 0,
    idleBankSharePct = null,
    combinedCreditHeatPct = null,
    activityMomentumRatio = null,
    loanUtilizationPct = 0,
    reserveRatio = null,
    prevPolicyDailyRateBps = null,
    prevBaseDailyRateBps = null,
    now = new Date(),
  } = params;

  const decidedAt = now.toISOString();
  const safeReserve = reserveRatio !== null && Number.isFinite(reserveRatio) ? reserveRatio : null;

  if (!macro && idleBankSharePct === null && combinedCreditHeatPct === null) {
    const policy = FED_NEUTRAL_POLICY_RATE_BPS;
    const savingsMultiplier = computeSavingsReserveMultiplier(safeReserve);
    const savings = clamp(
      Math.round(policy * savingsMultiplier),
      FED_MIN_SAVINGS_RATE_BPS,
      FED_MAX_SAVINGS_RATE_BPS,
    );
    const stance = getStanceForRate(policy, safeReserve);
    const { d1, d3, d7, d30 } = computeBondCurveRates(policy, savings);
    const { curve, curveShape } = buildYieldCurveFromRates(savings, { d1, d3, d7, d30 });
    return {
      runDate,
      policyDailyRateBps: policy,
      policyDailyRatePct: round2(policy / 100),
      savingsDailyRateBps: savings,
      savingsDailyRatePct: round2(savings / 100),
      realSavingsDailyRatePct: round2((savings - CLOD_WEALTH_TAX_DAILY_BPS) / 100),
      baseDailyRateBps: savings,
      baseDailyRatePct: round2(savings / 100),
      stance,
      xcLtvPct: getXcLtvPctForStance(stance),
      curveShape,
      bond1dRateBps: d1,
      bond3dRateBps: d3,
      bond7dRateBps: d7,
      bond30dRateBps: d30,
      curve,
      drivers: {
        neutralBps: FED_NEUTRAL_POLICY_RATE_BPS,
        vaultFlowHoardingAdjBps: 0,
        creditMarginHeatAdjBps: 0,
        activityMomentumAdjBps: 0,
        reserveScarcityAdjBps: 0,
        savingsReserveMultiplier: savingsMultiplier,
        vaultNetFlow5dPct: 0,
        idleBankSharePct: 0,
        combinedCreditHeatPct: 0,
        activityMomentumRatio: 1,
        inflationAdjBps: 0,
        hoardingAdjBps: 0,
        velocityAdjBps: 0,
        creditReserveAdjBps: 0,
        regime: 'baseline',
        gaugePosition: 0,
        inflation24hPct: 0,
        bankShareOfCirculationPct: 0,
        velocity24hPct: 0,
        loanUtilizationPct: round2(loanUtilizationPct),
        reserveRatio: safeReserve !== null ? round2(safeReserve) : null,
        rationale: 'Balanced 1.00%/day baseline awaiting smoothed Clod telemetry.',
      },
      decidedAt,
    };
  }

  // 1. Vault Net Deposit Flow & Idle Hoarding (-60 to +60 bps)
  // Positive vaultNetFlow5dPct means net withdrawals (money leaving GoonBank -> hike).
  // Negative means net inflows (hoarding into GoonBank -> cut).
  const flowPct = Number.isFinite(vaultNetFlow5dPct) ? vaultNetFlow5dPct : 0;
  const flowAdj = clamp(flowPct * 1.2, -35, 35);
  const idleShare = clamp(
    idleBankSharePct !== null && Number.isFinite(idleBankSharePct)
      ? idleBankSharePct
      : macro?.bankShareOfCirculationPct ?? 25,
    0,
    100,
  );
  let idleAdj = 0;
  if (idleShare > 35) {
    idleAdj = -clamp((idleShare - 35) * 0.9, 0, 30);
  } else if (idleShare < 15 && ((macro?.circulatingSupply ?? 0) > 0 || idleBankSharePct !== null)) {
    idleAdj = clamp((15 - idleShare) * 1.8, 0, 25);
  }
  const vaultFlowHoardingAdjBps = clamp(Math.round(flowAdj + idleAdj), -60, 60);

  // 2. Combined Credit & Margin Heat (-20 to +65 bps)
  const effectiveHeat = clamp(
    combinedCreditHeatPct !== null && Number.isFinite(combinedCreditHeatPct)
      ? combinedCreditHeatPct
      : loanUtilizationPct,
    0,
    200,
  );
  let creditMarginHeatAdjBps = 0;
  if (effectiveHeat < 10) {
    creditMarginHeatAdjBps = -Math.round(clamp((10 - effectiveHeat) * 2, 0, 20));
  } else if (effectiveHeat > 20) {
    creditMarginHeatAdjBps = Math.round(clamp((effectiveHeat - 20) * 1.3, 0, 65));
  }

  // 3. Self-Normalizing Activity Momentum (-20 to +25 bps)
  const momentumRatio =
    activityMomentumRatio !== null && Number.isFinite(activityMomentumRatio) && activityMomentumRatio >= 0
      ? activityMomentumRatio
      : 1;
  let activityMomentumAdjBps = 0;
  if (momentumRatio < 0.7) {
    activityMomentumAdjBps = -Math.round(clamp((0.7 - momentumRatio) * 40, 0, 20));
  } else if (momentumRatio > 1.5) {
    activityMomentumAdjBps = Math.round(clamp((momentumRatio - 1.5) * 35, 0, 25));
  }

  // 4. Reserve Scarcity Corridor: policy rate stays elevated when reserves tighten (0 to +30 bps),
  // while savings rate smoothly scales down to protect solvency.
  let reserveScarcityAdjBps = 0;
  if (safeReserve !== null && safeReserve < 1.3) {
    reserveScarcityAdjBps = Math.round(clamp(((1.3 - safeReserve) / 0.25) * 30, 0, 30));
  }
  const savingsReserveMultiplier = computeSavingsReserveMultiplier(safeReserve);

  const rawPolicy =
    FED_NEUTRAL_POLICY_RATE_BPS +
    vaultFlowHoardingAdjBps +
    creditMarginHeatAdjBps +
    activityMomentumAdjBps +
    reserveScarcityAdjBps;

  let policyDailyRateBps = clamp(Math.round(rawPolicy), FED_MIN_POLICY_RATE_BPS, FED_MAX_POLICY_RATE_BPS);
  const prevPolicy =
    typeof prevPolicyDailyRateBps === 'number' && Number.isFinite(prevPolicyDailyRateBps)
      ? prevPolicyDailyRateBps
      : typeof prevBaseDailyRateBps === 'number' && Number.isFinite(prevBaseDailyRateBps)
        ? prevBaseDailyRateBps
        : null;
  if (prevPolicy !== null) {
    policyDailyRateBps = clamp(
      policyDailyRateBps,
      Math.round(prevPolicy) - FED_MAX_DAILY_STEP_BPS,
      Math.round(prevPolicy) + FED_MAX_DAILY_STEP_BPS,
    );
    policyDailyRateBps = clamp(policyDailyRateBps, FED_MIN_POLICY_RATE_BPS, FED_MAX_POLICY_RATE_BPS);
  }

  const savingsDailyRateBps = clamp(
    Math.round(policyDailyRateBps * savingsReserveMultiplier),
    FED_MIN_SAVINGS_RATE_BPS,
    FED_MAX_SAVINGS_RATE_BPS,
  );
  const stance = getStanceForRate(policyDailyRateBps, safeReserve);
  const xcLtvPct = getXcLtvPctForStance(stance);
  const { d1, d3, d7, d30 } = computeBondCurveRates(policyDailyRateBps, savingsDailyRateBps);
  const { curve, curveShape } = buildYieldCurveFromRates(savingsDailyRateBps, { d1, d3, d7, d30 });

  const reasons: string[] = [];
  if (vaultFlowHoardingAdjBps <= -10) {
    reasons.push(`deposit inflows and ${round2(idleShare)}% idle share (${vaultFlowHoardingAdjBps} bps)`);
  } else if (vaultFlowHoardingAdjBps >= 10) {
    reasons.push(`deposit outflows (+${vaultFlowHoardingAdjBps} bps)`);
  }
  if (creditMarginHeatAdjBps >= 10) {
    reasons.push(`borrowing and margin heat ${round2(effectiveHeat)}% (+${creditMarginHeatAdjBps} bps)`);
  } else if (creditMarginHeatAdjBps <= -10) {
    reasons.push(`quiet borrowing ${round2(effectiveHeat)}% (${creditMarginHeatAdjBps} bps)`);
  }
  if (activityMomentumAdjBps >= 8) {
    reasons.push(`activity at ${round2(momentumRatio)}x baseline (+${activityMomentumAdjBps} bps)`);
  } else if (activityMomentumAdjBps <= -8) {
    reasons.push(`activity at ${round2(momentumRatio)}x baseline (${activityMomentumAdjBps} bps)`);
  }
  if (reserveScarcityAdjBps >= 5 && safeReserve !== null) {
    reasons.push(`reserve ratio ${round2(safeReserve * 100)}% (+${reserveScarcityAdjBps} bps policy)`);
  }

  const label = getStanceLabel(stance);
  const rationale =
    reasons.length > 0
      ? `${label}: ${reasons.join(', ')}. Depositor payouts split 50% of daily bank revenue (capped at Policy Rate).`
      : `${label}: steady deposit flows, borrowing demand, and healthy vault reserves. Depositor payouts split 50% of daily bank revenue (capped at Policy Rate).`;

  return {
    runDate,
    policyDailyRateBps,
    policyDailyRatePct: round2(policyDailyRateBps / 100),
    savingsDailyRateBps,
    savingsDailyRatePct: round2(savingsDailyRateBps / 100),
    realSavingsDailyRatePct: round2((savingsDailyRateBps - CLOD_WEALTH_TAX_DAILY_BPS) / 100),
    baseDailyRateBps: savingsDailyRateBps,
    baseDailyRatePct: round2(savingsDailyRateBps / 100),
    stance,
    xcLtvPct,
    curveShape,
    bond1dRateBps: d1,
    bond3dRateBps: d3,
    bond7dRateBps: d7,
    bond30dRateBps: d30,
    curve,
    drivers: {
      neutralBps: FED_NEUTRAL_POLICY_RATE_BPS,
      vaultFlowHoardingAdjBps,
      creditMarginHeatAdjBps,
      activityMomentumAdjBps,
      reserveScarcityAdjBps,
      savingsReserveMultiplier,
      vaultNetFlow5dPct: round2(flowPct),
      idleBankSharePct: round2(idleShare),
      combinedCreditHeatPct: round2(effectiveHeat),
      activityMomentumRatio: round2(momentumRatio),
      // Back-compat fields mapped to the active drivers
      inflationAdjBps: creditMarginHeatAdjBps,
      hoardingAdjBps: vaultFlowHoardingAdjBps,
      velocityAdjBps: activityMomentumAdjBps,
      creditReserveAdjBps: reserveScarcityAdjBps,
      regime: macro?.regime ?? 'balanced',
      gaugePosition: macro?.gaugePosition ?? 0,
      inflation24hPct: macro?.inflation24hPct ?? 0,
      bankShareOfCirculationPct: round2(idleShare),
      velocity24hPct: macro?.velocity24hPct ?? 0,
      loanUtilizationPct: round2(loanUtilizationPct),
      reserveRatio: safeReserve !== null ? round2(safeReserve) : null,
      rationale,
    },
    decidedAt,
  };
}

/**
 * Piece-wise linear interpolation of the current GoonFed bond curve
 * for any remaining time to maturity `remainingDays` (in fractional days).
 */
export function interpolateMarketBondRateBps(
  decision: Pick<FedRateDecision, 'bond1dRateBps' | 'bond3dRateBps' | 'bond7dRateBps' | 'bond30dRateBps'>,
  remainingDays: number,
): number {
  const tau = Math.max(0, remainingDays);
  const points: Array<[number, number]> = [
    [1, decision.bond1dRateBps],
    [3, decision.bond3dRateBps],
    [7, decision.bond7dRateBps],
    [30, decision.bond30dRateBps],
  ];

  if (tau <= points[0]![0]) return points[0]![1];
  if (tau >= points[points.length - 1]![0]) return points[points.length - 1]![1];

  for (let i = 0; i < points.length - 1; i += 1) {
    const [t0, r0] = points[i]!;
    const [t1, r1] = points[i + 1]!;
    if (tau >= t0 && tau <= t1) {
      const frac = (tau - t0) / (t1 - t0);
      return round2(r0 + frac * (r1 - r0));
    }
  }
  return points[points.length - 1]![1];
}

export function getCurveRateForTerm(
  decision: Pick<FedRateDecision, 'bond1dRateBps' | 'bond3dRateBps' | 'bond7dRateBps' | 'bond30dRateBps'>,
  termDays: BondTermDays,
): number {
  switch (termDays) {
    case 1:
      return decision.bond1dRateBps;
    case 3:
      return decision.bond3dRateBps;
    case 7:
      return decision.bond7dRateBps;
    case 30:
      return decision.bond30dRateBps;
  }
}
