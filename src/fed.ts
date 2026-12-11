import type { MacroRegime, MacroTelemetrySnapshot } from './macro.js';

export type FedStance = 'dovish' | 'neutral' | 'hawkish';
export type CurveShape = 'normal' | 'flat' | 'inverted';
export type BondTermDays = 1 | 3 | 7 | 30;

export const BOND_TERMS: readonly BondTermDays[] = [1, 3, 7, 30] as const;

export const FED_NEUTRAL_BASE_RATE_BPS = 100; // 1.00% / day neutral baseline
export const FED_MIN_BASE_RATE_BPS = 25; // 0.25% / day floor
export const FED_MAX_BASE_RATE_BPS = 200; // 2.00% / day ceiling
export const FED_MAX_DAILY_STEP_BPS = 50; // ±0.50% / day max base rate move vs prior day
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
  baseDailyRateBps: number;
  baseDailyRatePct: number;
  stance: FedStance;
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
  loanUtilizationPct?: number;
  reserveRatio?: number | null;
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

export function getStanceForRate(baseDailyRateBps: number): FedStance {
  if (baseDailyRateBps <= 75) return 'dovish';
  if (baseDailyRateBps >= 126) return 'hawkish';
  return 'neutral';
}

/**
 * Deterministic, transparent GoonFed policy rule driven by GoonBank Research
 * telemetry (macro.ts) + bank credit/reserve health.
 *
 * When no macro snapshot is available yet, returns the exact 100 bps (1.00%/day)
 * neutral baseline so cold-starts and legacy flows stay predictable.
 */
export function computeFedDecision(params: ComputeFedDecisionParams): FedRateDecision {
  const {
    runDate,
    macro,
    loanUtilizationPct = 0,
    reserveRatio = null,
    prevBaseDailyRateBps = null,
    now = new Date(),
  } = params;

  const decidedAt = now.toISOString();

  if (!macro) {
    const base = FED_NEUTRAL_BASE_RATE_BPS;
    const d1 = base + 5;
    const d3 = base + 15;
    const d7 = base + 30;
    const d30 = base + 55;
    const { curve, curveShape } = buildYieldCurveFromRates(base, { d1, d3, d7, d30 });
    return {
      runDate,
      baseDailyRateBps: base,
      baseDailyRatePct: round2(base / 100),
      stance: getStanceForRate(base),
      curveShape,
      bond1dRateBps: d1,
      bond3dRateBps: d3,
      bond7dRateBps: d7,
      bond30dRateBps: d30,
      curve,
      drivers: {
        neutralBps: FED_NEUTRAL_BASE_RATE_BPS,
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
        reserveRatio: reserveRatio !== null && Number.isFinite(reserveRatio) ? round2(reserveRatio) : null,
        rationale: 'Neutral 1.00%/day baseline awaiting live GoonBank Research macro telemetry.',
      },
      decidedAt,
    };
  }

  // 1. Inflation / Treasury Issuance Pressure (-35 to +55 bps)
  let inflationAdjBps = 0;
  const gauge = clamp(macro.gaugePosition, -100, 100);
  if (macro.regime === 'high_issuance') {
    inflationAdjBps = Math.round(clamp(30 + macro.inflation24hPct * 2.5, 25, 55));
  } else if (macro.regime === 'expansionary') {
    inflationAdjBps = Math.round(clamp((gauge / 100) * 35 + Math.max(0, macro.inflation24hPct) * 1.5, 5, 40));
  } else if (macro.regime === 'contractionary') {
    inflationAdjBps = Math.round(clamp((gauge / 100) * 35, -35, -5));
  } else if (macro.regime === 'dormant') {
    inflationAdjBps = -10;
  } else {
    // balanced: gentle nudge from 7d inflation drift
    inflationAdjBps = Math.round(clamp(macro.inflation7dPct * 1.2, -10, 15));
  }

  // 2. Bank Share / Passive Hoarding Pressure (-40 to +20 bps)
  // If too much circulating supply sits idle in GoonBank, cut rates to encourage deployment.
  let hoardingAdjBps = 0;
  const bankShare = clamp(macro.bankShareOfCirculationPct, 0, 100);
  if (bankShare > 40) {
    hoardingAdjBps = -Math.round(clamp((bankShare - 40) * 0.9, 0, 40));
  } else if (bankShare < 20 && macro.circulatingSupply > 0) {
    hoardingAdjBps = Math.round(clamp((20 - bankShare) * 1.0, 0, 20));
  }

  // 3. Economy Velocity (-25 to +15 bps)
  let velocityAdjBps = 0;
  const vel = Math.max(0, macro.velocity24hPct);
  if (vel < 5) {
    velocityAdjBps = -Math.round(clamp((5 - vel) * 4, 0, 25));
  } else if (vel > 35) {
    velocityAdjBps = Math.round(clamp((vel - 35) * 0.4, 0, 15));
  }

  // 4. Loan Pool Utilization & Vault Reserve Guard (-30 to +25 bps)
  let creditReserveAdjBps = 0;
  const util = clamp(loanUtilizationPct, 0, 100);
  if (util >= 40) {
    creditReserveAdjBps += Math.round(clamp((util - 40) * 0.6, 0, 25));
  }
  if (reserveRatio !== null && Number.isFinite(reserveRatio)) {
    if (reserveRatio < 1.0) {
      creditReserveAdjBps -= 30;
    } else if (reserveRatio < 1.1) {
      creditReserveAdjBps -= 15;
    }
  }
  creditReserveAdjBps = clamp(creditReserveAdjBps, -30, 25);

  const rawBase =
    FED_NEUTRAL_BASE_RATE_BPS +
    inflationAdjBps +
    hoardingAdjBps +
    velocityAdjBps +
    creditReserveAdjBps;
  let baseDailyRateBps = clamp(Math.round(rawBase), FED_MIN_BASE_RATE_BPS, FED_MAX_BASE_RATE_BPS);
  if (typeof prevBaseDailyRateBps === 'number' && Number.isFinite(prevBaseDailyRateBps)) {
    baseDailyRateBps = clamp(
      baseDailyRateBps,
      Math.round(prevBaseDailyRateBps) - FED_MAX_DAILY_STEP_BPS,
      Math.round(prevBaseDailyRateBps) + FED_MAX_DAILY_STEP_BPS,
    );
    baseDailyRateBps = clamp(baseDailyRateBps, FED_MIN_BASE_RATE_BPS, FED_MAX_BASE_RATE_BPS);
  }
  const stance = getStanceForRate(baseDailyRateBps);

  // Yield Curve Term Structure:
  // Baseline normal upward slope: 1d (+5), 3d (+15), 7d (+30), 30d (+55).
  // Hawkish short-rate spikes flatten/invert the long end (expecting future cuts);
  // Dovish troughs steepen the long end (rewarding duration lockup).
  let tilt7d = 0;
  let tilt30d = 0;
  if (baseDailyRateBps > 120) {
    const excess = baseDailyRateBps - 120;
    tilt7d = -Math.round(excess * 0.35);
    tilt30d = -Math.round(excess * 0.95);
  } else if (baseDailyRateBps < 80) {
    const deficit = 80 - baseDailyRateBps;
    tilt7d = Math.round(deficit * 0.25);
    tilt30d = Math.round(deficit * 0.55);
  }

  const d1 = clamp(baseDailyRateBps + 5, BOND_MIN_DAILY_RATE_BPS, BOND_MAX_DAILY_RATE_BPS);
  const d3 = clamp(baseDailyRateBps + 15 + Math.round(tilt7d * 0.35), BOND_MIN_DAILY_RATE_BPS, BOND_MAX_DAILY_RATE_BPS);
  const d7 = clamp(baseDailyRateBps + 30 + tilt7d, BOND_MIN_DAILY_RATE_BPS, BOND_MAX_DAILY_RATE_BPS);
  const d30 = clamp(baseDailyRateBps + 55 + tilt30d, BOND_MIN_DAILY_RATE_BPS, BOND_MAX_DAILY_RATE_BPS);

  const { curve, curveShape } = buildYieldCurveFromRates(baseDailyRateBps, { d1, d3, d7, d30 });

  const reasons: string[] = [];
  if (inflationAdjBps >= 15) reasons.push(`elevated issuance (+${inflationAdjBps} bps)`);
  else if (inflationAdjBps <= -10) reasons.push(`net contraction (${inflationAdjBps} bps)`);
  if (hoardingAdjBps <= -10) reasons.push(`high bank deposit share ${round2(bankShare)}% (${hoardingAdjBps} bps)`);
  else if (hoardingAdjBps >= 10) reasons.push(`low bank share ${round2(bankShare)}% (+${hoardingAdjBps} bps)`);
  if (velocityAdjBps <= -10) reasons.push(`low ledger velocity ${round2(vel)}% (${velocityAdjBps} bps)`);
  else if (velocityAdjBps >= 8) reasons.push(`high velocity ${round2(vel)}% (+${velocityAdjBps} bps)`);
  if (creditReserveAdjBps >= 10) reasons.push(`loan pool demand ${round2(util)}% (+${creditReserveAdjBps} bps)`);
  else if (creditReserveAdjBps <= -15) reasons.push(`tight reserve guard (${creditReserveAdjBps} bps)`);

  const rationale =
    reasons.length > 0
      ? `${stance[0]!.toUpperCase()}${stance.slice(1)} stance (${curveShape} curve): driven by ${reasons.join(', ')}.`
      : `Balanced ${stance} stance (${curveShape} curve) aligned with steady GoonBank Research flows.`;

  return {
    runDate,
    baseDailyRateBps,
    baseDailyRatePct: round2(baseDailyRateBps / 100),
    stance,
    curveShape,
    bond1dRateBps: d1,
    bond3dRateBps: d3,
    bond7dRateBps: d7,
    bond30dRateBps: d30,
    curve,
    drivers: {
      neutralBps: FED_NEUTRAL_BASE_RATE_BPS,
      inflationAdjBps,
      hoardingAdjBps,
      velocityAdjBps,
      creditReserveAdjBps,
      regime: macro.regime,
      gaugePosition: macro.gaugePosition,
      inflation24hPct: macro.inflation24hPct,
      bankShareOfCirculationPct: macro.bankShareOfCirculationPct,
      velocity24hPct: macro.velocity24hPct,
      loanUtilizationPct: round2(util),
      reserveRatio: reserveRatio !== null && Number.isFinite(reserveRatio) ? round2(reserveRatio) : null,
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
