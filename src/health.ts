export type BankHealthStatus = 'healthy' | 'warning' | 'critical' | 'unknown';

export interface BankHealthSnapshot {
  status: BankHealthStatus;
  vaultBalance: number | null;
  totalDeposits: number;
  activeBondsPrincipal: number;
  activeBondsFaceValue: number;
  activeBondsUnpaidYield: number;
  totalCommittedLiabilities: number;
  netReserve: number | null;
  freeReserveAfterBondYield: number | null;
  reserveRatioPct: number | null;
  dailySavingsInterestBurn: number;
  avgDailyInterestPaid7d: number;
  dailyBondYieldAccrual: number;
  estDailyWealthTaxBurn: number;
  wealthTaxBurnSource: 'observed_3d_avg' | 'estimated_1pct_reserve';
  grossDailyOutflow: number;
  avgDailyLoanRevenue7d: number;
  avgDailyBankRevenue7d: number;
  dailyOperatingProfit: number;
  dailyNetAfterWealthTax: number;
  netDailyBurn: number;
  seedLeadDays: number;
  runwayDaysToZero: number | null;
  estimatedDepletionDateIso: string | null;
  daysUntilNextSeed: number | null;
  nextSeedDateIso: string | null;
  seedNowRecommended: boolean;
  suggestedSeed14d: number;
  suggestedSeed30d: number;
  lifetime: {
    treasurySeededTotal: number;
    cumulativeInterestPaid: number;
    bondYieldPaidTotal: number;
    loanInterestEarnedTotal: number;
    wealthTaxBankAbsorbedTotal: number;
    wealthTaxRefundedTotal: number;
  };
}

export interface ComputeBankHealthParams {
  vaultBalance: number | null;
  liabilities: {
    total: number;
    depositsTotal: number;
    eligible: number;
    locked: number;
    activeBondsPrincipal: number;
    activeBondsFaceValue: number;
    activeAccounts: number;
  };
  fedBaseDailyRateBps: number;
  depositorShareDailyEst?: number;
  activeBondsDailyAccrual: number;
  loanRevenue: {
    totalInterestEarned: number;
    interestEarned7d: number;
    totalRepaid: number;
  };
  bankRevenue?: {
    avgDaily7d: number;
    total7d: number;
    lifetimeTotal: number;
  };
  wealthTaxStats: {
    totalBankTax: number;
    totalPassedThrough: number;
    totalReserveAbsorbed: number;
    recentAvgReserveAbsorbed: number | null;
    totalRefunded: number;
  };
  counters: {
    treasurySeededTotal: number;
    cumulativeInterestPaid: number;
  };
  bondYieldPaidTotal: number;
  interestRuns: Array<{
    run_date: string;
    total_paid: number;
    rate_bps?: number;
    executed_at: string;
  }>;
  now?: Date;
}

const DAY_MS = 86_400_000;
const SEED_LEAD_DAYS = 3;

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(n * 100) / 100;
  return r === 0 ? 0 : r;
}

function round1(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
}

export function computeBankHealth(params: ComputeBankHealthParams): BankHealthSnapshot {
  const {
    vaultBalance,
    liabilities,
    fedBaseDailyRateBps,
    activeBondsDailyAccrual,
    loanRevenue,
    bankRevenue,
    wealthTaxStats,
    counters,
    bondYieldPaidTotal,
    interestRuns,
    now = new Date(),
  } = params;

  const activeBondsUnpaidYield = Math.max(
    0,
    round2(liabilities.activeBondsFaceValue - liabilities.activeBondsPrincipal),
  );
  const totalCommittedLiabilities = round2(
    liabilities.depositsTotal + liabilities.activeBondsFaceValue,
  );
  const netReserve = vaultBalance !== null ? round2(vaultBalance - liabilities.total) : null;
  const freeReserveAfterBondYield =
    vaultBalance !== null ? round2(vaultBalance - totalCommittedLiabilities) : null;
  const reserveRatioPct =
    vaultBalance !== null && liabilities.total > 0
      ? round2((vaultBalance / liabilities.total) * 100)
      : null;

  const avgDailyLoanRevenue7d = round2(Math.max(0, loanRevenue.interestEarned7d) / 7);
  const avgDailyBankRevenue7d = round2(
    Math.max(0, bankRevenue ? bankRevenue.avgDaily7d : avgDailyLoanRevenue7d),
  );
  const policyCapDaily =
    Math.floor(liabilities.eligible * 100 * (fedBaseDailyRateBps / 10_000)) / 100;
  const dailySavingsInterestBurn =
    typeof params.depositorShareDailyEst === 'number' && Number.isFinite(params.depositorShareDailyEst)
      ? round2(Math.max(0, params.depositorShareDailyEst))
      : 0;
  // Silence unused variable lint if policyCapDaily is not used elsewhere
  void policyCapDaily;
  const last7Runs = interestRuns.slice(0, 7);
  const avgDailyInterestPaid7d =
    last7Runs.length > 0
      ? round2(last7Runs.reduce((sum, r) => sum + (Number(r.total_paid) || 0), 0) / last7Runs.length)
      : 0;
  const dailyBondYieldAccrual = round2(Math.max(0, activeBondsDailyAccrual));

  const hasObservedTax = wealthTaxStats.recentAvgReserveAbsorbed !== null;
  const estDailyWealthTaxBurn = hasObservedTax
    ? round2(Math.max(0, wealthTaxStats.recentAvgReserveAbsorbed!))
    : netReserve !== null
      ? round2(Math.max(0, netReserve * 0.01))
      : 0;
  const wealthTaxBurnSource: BankHealthSnapshot['wealthTaxBurnSource'] = hasObservedTax
    ? 'observed_3d_avg'
    : 'estimated_1pct_reserve';

  const grossDailyOutflow = round2(
    dailySavingsInterestBurn + dailyBondYieldAccrual + estDailyWealthTaxBurn,
  );
  const dailyOperatingProfit = round2(
    avgDailyBankRevenue7d - dailySavingsInterestBurn - dailyBondYieldAccrual,
  );
  const dailyNetAfterWealthTax = round2(dailyOperatingProfit - estDailyWealthTaxBurn);
  const netDailyBurn = round2(grossDailyOutflow - avgDailyBankRevenue7d);

  let runwayDaysToZero: number | null = null;
  let estimatedDepletionDateIso: string | null = null;
  let daysUntilNextSeed: number | null = null;
  let nextSeedDateIso: string | null = null;
  let seedNowRecommended = false;
  let suggestedSeed14d = 0;
  let suggestedSeed30d = 0;

  if (freeReserveAfterBondYield !== null) {
    if (netDailyBurn > 0) {
      runwayDaysToZero = round1(Math.max(0, freeReserveAfterBondYield / netDailyBurn));
      estimatedDepletionDateIso = new Date(now.getTime() + runwayDaysToZero * DAY_MS).toISOString();
      daysUntilNextSeed = round1(Math.max(0, runwayDaysToZero - SEED_LEAD_DAYS));
      nextSeedDateIso = new Date(now.getTime() + daysUntilNextSeed * DAY_MS).toISOString();
      seedNowRecommended = freeReserveAfterBondYield <= 0 || runwayDaysToZero <= SEED_LEAD_DAYS;
      suggestedSeed14d = Math.max(0, Math.ceil(14 * netDailyBurn - freeReserveAfterBondYield));
      suggestedSeed30d = Math.max(0, Math.ceil(30 * netDailyBurn - freeReserveAfterBondYield));
    } else {
      seedNowRecommended = freeReserveAfterBondYield <= 0;
    }
  }

  let status: BankHealthStatus = 'unknown';
  if (freeReserveAfterBondYield !== null) {
    if (freeReserveAfterBondYield <= 0 || (runwayDaysToZero !== null && runwayDaysToZero < 3)) {
      status = 'critical';
    } else if (runwayDaysToZero !== null && runwayDaysToZero < 10) {
      status = 'warning';
    } else {
      status = 'healthy';
    }
  }

  return {
    status,
    vaultBalance,
    totalDeposits: round2(liabilities.depositsTotal),
    activeBondsPrincipal: round2(liabilities.activeBondsPrincipal),
    activeBondsFaceValue: round2(liabilities.activeBondsFaceValue),
    activeBondsUnpaidYield,
    totalCommittedLiabilities,
    netReserve,
    freeReserveAfterBondYield,
    reserveRatioPct,
    dailySavingsInterestBurn,
    avgDailyInterestPaid7d,
    dailyBondYieldAccrual,
    estDailyWealthTaxBurn,
    wealthTaxBurnSource,
    grossDailyOutflow,
    avgDailyLoanRevenue7d,
    avgDailyBankRevenue7d,
    dailyOperatingProfit,
    dailyNetAfterWealthTax,
    netDailyBurn,
    seedLeadDays: SEED_LEAD_DAYS,
    runwayDaysToZero,
    estimatedDepletionDateIso,
    daysUntilNextSeed,
    nextSeedDateIso,
    seedNowRecommended,
    suggestedSeed14d,
    suggestedSeed30d,
    lifetime: {
      treasurySeededTotal: round2(counters.treasurySeededTotal),
      cumulativeInterestPaid: round2(counters.cumulativeInterestPaid),
      bondYieldPaidTotal: round2(bondYieldPaidTotal),
      loanInterestEarnedTotal: round2(loanRevenue.totalInterestEarned),
      wealthTaxBankAbsorbedTotal: round2(wealthTaxStats.totalReserveAbsorbed),
      wealthTaxRefundedTotal: round2(wealthTaxStats.totalRefunded),
    },
  };
}
