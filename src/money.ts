/**
 * Exact fixed-point monetary representation in hundredths (cents) of a Clod.
 * 1 Clod = 100 units (supports exact 2-decimal precision like 1000.63 or 0.13 with zero float drift).
 */
export const MONEY_SCALE = 100;

export function toUnits(amount: number): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return 0;
  }
  const units = Math.round(amount * MONEY_SCALE);
  return units > 0 ? units : 0;
}

export function fromUnits(units: number): number {
  if (!Number.isFinite(units)) return 0;
  return Math.round(units) / MONEY_SCALE;
}

export function formatClod(units: number): string {
  const val = fromUnits(units);
  const hasFraction = Math.round(units) % MONEY_SCALE !== 0;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
}
