import { BOND_EARLY_EXIT_SPREAD_BPS, BOND_MIN_PRINCIPAL } from './bonds.js';
import type { AppConfig } from './config.js';
import {
  computeLoanUtilizationSurchargeBps,
  getLoanTiers,
  GOONSCORE_BASE,
  GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY,
  GOONSCORE_DEFAULT_PENALTY,
  GOONSCORE_HOURLY_HOLD_BONUS,
  GOONSCORE_INTEREST_PER_POINT,
  GOONSCORE_LIQUIDATION_PENALTY,
  GOONSCORE_MAX,
  GOONSCORE_MAX_CLEAN_CC_CLOSE_POINTS,
  GOONSCORE_MAX_POINTS_PER_DAY,
  GOONSCORE_MIN,
  GOONSCORE_ON_TIME_BONUS,
  LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT,
  LOAN_UTILIZATION_SURCHARGE_MAX_BPS,
  LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT,
} from './credit.js';
import { BOND_MAX_DAILY_RATE_BPS, FED_MAX_BASE_RATE_BPS, FED_MIN_BASE_RATE_BPS } from './fed.js';
import type { FedRateDecision } from './fed.js';

export interface GuideFact {
  label: string;
  value: string;
}

export interface GuideSection {
  id: string;
  title: string;
  summary: string;
  facts?: GuideFact[];
  rules: string[];
}

export interface GoonBankGuidePayload {
  service: 'goonbank';
  title: string;
  url: string;
  apiUrl: string;
  generatedAt: string;
  ledgerAccount: string;
  liveRates: {
    policyDate: string;
    fedBaseDailyRateBps: number;
    fedBaseDailyRatePct: number;
    fedMinDailyRatePct: number;
    fedMaxDailyRatePct: number;
    bondCurveCapDailyPct: number;
    bondRatesDailyPct: {
      '1d': number;
      '3d': number;
      '7d': number;
      '30d': number;
    };
    loanPoolUtilizationPct: number;
    loanUtilizationSurchargeBps: number;
    loanUtilizationSurchargePct: number;
    loanPoolCapPct: number;
    defaultDailyRatePct: number;
    bondEarlyExitSpreadPct: number;
    bondMinPrincipal: number;
    crossCollateralLtvPct: number;
    withdrawalOrder: string;
    tiers: Array<{
      id: string;
      name: string;
      minScore: number;
      maxScore: number;
      spreadOverFedPct: number;
      liveDailyLoanRatePct: number;
      collateralMultiplier: number;
      uncollateralizedCap: number;
    }>;
  };
  sections: GuideSection[];
}

export function buildGoonBankGuidePayload(params: {
  config: AppConfig;
  vaultDisplay: string;
  fedDecision: FedRateDecision;
  utilizationPct: number;
  now?: Date;
  topic?: string | null;
}): GoonBankGuidePayload {
  const now = params.now ?? new Date();
  const { config, vaultDisplay, fedDecision } = params;
  const fedBps = fedDecision.baseDailyRateBps;
  const utilPct = Number(params.utilizationPct.toFixed(2));
  const surchargeBps = computeLoanUtilizationSurchargeBps(utilPct);
  const tiers = getLoanTiers(config.loans, {
    fedBaseDailyRateBps: fedBps,
    utilizationPct: utilPct,
  });

  const fedPct = Number((fedBps / 100).toFixed(2));
  const surchargePct = Number((surchargeBps / 100).toFixed(2));
  const defaultPct = Number((config.loans.defaultDailyRateBps / 100).toFixed(2));
  const earlyExitPct = Number((BOND_EARLY_EXIT_SPREAD_BPS / 100).toFixed(2));
  const poolCapPct = Math.round(config.loans.poolUtilizationCap * 100);
  let baseUrl = 'https://goonbank.apatel.xyz';
  try {
    baseUrl = new URL(config.discord.redirectUri).origin;
  } catch {
    // fallback default
  }

  const allSections: GuideSection[] = [
    {
      id: 'quickstart',
      title: 'Quick Start & Clod Token',
      summary: 'Sign in with Doom Core Discord, optionally save your Clod API token for one-click wallet actions, and manage everything in My Account.',
      facts: [
        { label: 'Vault Account', value: vaultDisplay },
        { label: 'Access', value: 'Doom Core Discord sign-in' },
        { label: 'Token Storage', value: 'AES-256-GCM encrypted, removable anytime' },
      ],
      rules: [
        'Sign in with Discord (Doom Core server membership required) to manage your account in My Account.',
        'Saving your Clod API token in My Account -> Wallet is optional and only used for actions you explicitly initiate: Deposits, Wallet Loan Repayments, Reserve Seeds, and initial ownership verification (GET /me).',
        'You can view or remove your Clod API token at any time in My Account -> Wallet. Withdrawals, borrowing, bond trades, and deposit repayments do not require a saved Clod token.',
      ],
    },
    {
      id: 'savings',
      title: 'Savings: Deposits, Withdrawals & Reserves',
      summary: 'Deposits earn the live Federal Reserve daily rate after 24 hours and stay withdrawable anytime unless locked.',
      facts: [
        { label: 'Interest Lockup', value: '24 hours (interest eligibility only; never blocks withdrawal)' },
        { label: 'Compounding Schedule', value: '12:00 AM ET daily (floored to whole cents)' },
        { label: 'Current Savings Rate', value: `${fedPct.toFixed(2)}% / day (range ${(FED_MIN_BASE_RATE_BPS / 100).toFixed(2)}%–${(FED_MAX_BASE_RATE_BPS / 100).toFixed(2)}%)` },
        { label: 'Withdrawal Lot Order', value: `${config.withdrawalOrder} (newest lots first, keeping 24h+ lots earning)` },
      ],
      rules: [
        `Deposit via My Account -> Wallet or direct Clod transfer to ${vaultDisplay}. Deposits become interest-eligible after 24 hours and compound nightly at 12:00 AM ET.`,
        'Withdraw unlocked funds anytime via My Account -> Wallet or a direct Clod /request to the vault. Withdrawals are never blocked by the 24h interest lockup and follow the 72h maximum withdrawal rule.',
        `Withdrawals deduct in ${config.withdrawalOrder} order (newest deposits first) so older matured deposits keep earning daily interest.`,
        'Deposits cannot be withdrawn while locked as loan collateral, active GoonBank Bonds, ClodStreet cross-collateral, or while you have a defaulted loan.',
        'During Clod API outages, UI deposits, withdrawals, and repayments queue and retry automatically.',
        'Reserve Seeding (My Account -> Seed or memo starting with SEED) adds vault liquidity without creating a withdrawable deposit balance. Do not start normal deposit memos with SEED.',
      ],
    },
    {
      id: 'loans',
      title: 'Loans, Compounding & Default',
      summary: '7-day continuous-compounding loans priced at Fed Rate + Tier Credit Spread + optional high-utilization surcharge, locked at origination.',
      facts: [
        { label: 'Rate Formula', value: 'Fed Rate + Tier Spread + Utilization Surcharge (locked for 7d)' },
        { label: 'Compounding Rule', value: 'Continuous effective daily rate: (1 + r)^(elapsed / 24h)' },
        { label: 'Term & Min Loan', value: `${config.loans.termDays} days · 1 open loan/user · min ${config.loans.minAmount} CC` },
        { label: 'Utilization Surcharge', value: `+${surchargePct.toFixed(2)}%/d live (+${(LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT / 100).toFixed(2)}%/d per 1% above ${LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT}% pool, max +${(LOAN_UTILIZATION_SURCHARGE_MAX_BPS / 100).toFixed(2)}%/d at ${poolCapPct}% cap)` },
        { label: 'Default Rate', value: `${defaultPct.toFixed(0)}% / day continuous after ${config.loans.termDays} days` },
      ],
      rules: [
        `Your loan rate equals Today's Fed Rate (${fedPct.toFixed(2)}%/d) + your GoonScore tier spread + any pool utilization surcharge, locked at origination for the full ${config.loans.termDays}-day term.`,
        'Interest accrues continuously from disbursement using the exact effective daily formula (1 + r)^(elapsed / 24h), and continues accruing during Clod outages (while default transitions pause during outage grace).',
        'Borrow up to your tier uncollateralized cap with no deposit required. Borrowing above your uncollateralized cap locks (loan / tier multiplier) of unlocked GoonBank deposits as collateral until repaid.',
        'Repay partially or in full anytime from your Clod Wallet (or direct transfer with memo REPAY) or from GoonBank Deposits. Payments apply to interest first, then principal; partial deposit repayments must leave enough deposits to cover remaining required collateral.',
        `If unpaid after ${config.loans.termDays} days, the loan defaults: rate rises to ${defaultPct.toFixed(0)}%/day continuous, all GoonBank deposits are seized toward the debt, withdrawals and bond purchases are frozen, savings interest drops to 0%, future incoming deposits and bond payouts are auto-garnished until repaid, and GoonScore drops by -${GOONSCORE_DEFAULT_PENALTY} pts.`,
        'Direct Clod /request memos starting with LOAN originate a loan at your live terms — avoid starting withdrawal request memos with LOAN.',
      ],
    },
    {
      id: 'goonscore',
      title: `GoonScore™ Credit System (${GOONSCORE_MIN}–${GOONSCORE_MAX})`,
      summary: `Starts at ${GOONSCORE_BASE} (Standard). Higher tiers lower your loan spread over Fed and raise collateral multipliers and uncollateralized caps.`,
      facts: [
        { label: 'Score Range & Start', value: `${GOONSCORE_MIN}–${GOONSCORE_MAX} (starts at ${GOONSCORE_BASE} · Standard)` },
        { label: 'Daily Earning Cap', value: `+${GOONSCORE_MAX_POINTS_PER_DAY} pts / day (resets 12:00 AM ET)` },
        { label: 'Loan Repayment Earn', value: `+${GOONSCORE_ON_TIME_BONUS} + ${GOONSCORE_HOURLY_HOLD_BONUS}/hr past 4h (cap: 1 pt per ${GOONSCORE_INTEREST_PER_POINT} interest paid)` },
        { label: 'Bond Maturity Earn', value: `Up to +10 (3d) / +20 (7d) / +45 (30d) (1 pt per ${GOONSCORE_INTEREST_PER_POINT} yield, min 1k & 50 yield)` },
        { label: 'Penalties', value: `Loan default -${GOONSCORE_DEFAULT_PENALTY} · ClodStreet liq -${GOONSCORE_LIQUIDATION_PENALTY} · XC liq -${GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY}` },
      ],
      rules: [
        'Tiers: Restricted (300–400: Fed+17%, 2x, 0 uncollat), Standard (401–600: Fed+11%, 5x, 50k uncollat), Prime (601–800: Fed+9%, 10x, 200k uncollat), Apex (801–900: Fed+5%, 20x, 500k uncollat).',
        `On-time full loan repayment held >4h earns +${GOONSCORE_ON_TIME_BONUS} + ${GOONSCORE_HOURLY_HOLD_BONUS} per full hour beyond 4h, capped at 1 pt per ${GOONSCORE_INTEREST_PER_POINT} interest paid and ${GOONSCORE_MAX_POINTS_PER_DAY} pts/day (resets 12:00 AM ET). Repaying a defaulted loan earns 0 pts.`,
        `Matured 3d/7d/30d GoonBank Bonds (>=1,000 principal & >=50 yield) earn 1 pt per ${GOONSCORE_INTEREST_PER_POINT} profit (min +1), capped at +10 / +20 / +45 respectively.`,
        `Clean ClodStreet cross-collateral closes held >4h earn 1 pt per ${GOONSCORE_INTEREST_PER_POINT} fees+interest, up to +${GOONSCORE_MAX_CLEAN_CC_CLOSE_POINTS} pts.`,
        `Penalties: Loan default (-${GOONSCORE_DEFAULT_PENALTY}), ClodStreet liquidation (-${GOONSCORE_LIQUIDATION_PENALTY}), ClodStreet liquidation on a cross-collateralized position (-${GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY}). Multiple penalties stack in raw score before clamping to ${GOONSCORE_MIN}.`,
      ],
    },
    {
      id: 'fedbonds',
      title: 'Federal Reserve & GoonBank Bonds',
      summary: 'Nightly macro-driven base rate (0.25%–2.00%/d) and fixed-rate 1d/3d/7d/30d bonds with live Mark-to-Market early exit.',
      facts: [
        { label: 'Base Rate Range', value: `${(FED_MIN_BASE_RATE_BPS / 100).toFixed(2)}%–${(FED_MAX_BASE_RATE_BPS / 100).toFixed(2)}% / day (12:00 AM ET)` },
        { label: 'Live Bond Curve', value: `1d ${(fedDecision.bond1dRateBps / 100).toFixed(2)}% · 3d ${(fedDecision.bond3dRateBps / 100).toFixed(2)}% · 7d ${(fedDecision.bond7dRateBps / 100).toFixed(2)}% · 30d ${(fedDecision.bond30dRateBps / 100).toFixed(2)}% / d` },
        { label: 'Bond Min & Curve Cap', value: `Min ${BOND_MIN_PRINCIPAL} CC · curve cap ${(BOND_MAX_DAILY_RATE_BPS / 100).toFixed(2)}% / day` },
        { label: 'Early Exit (MTM)', value: `PV = Face / (1 + r_mkt)^daysLeft minus ${earlyExitPct.toFixed(2)}% spread` },
      ],
      rules: [
        'GoonBank Federal Reserve sets the daily base rate (0.25%–2.00%/day) and 1d/3d/7d/30d bond curve at 12:00 AM ET from live Clod inflation, bank deposit share, velocity, and loan pool health.',
        `Lock unlocked GoonBank deposits (min ${BOND_MIN_PRINCIPAL} CC) at today's fixed rate for 100% Face Value at maturity.`,
        `Sell Early (MTM): Exit anytime at live Mark-to-Market Present Value (Face / (1 + r_mkt)^daysLeft) minus a ${earlyExitPct.toFixed(2)}% spread. If Fed rates drop after you lock, your bond gains value; if Fed rates rise, selling early can return less than your original principal.`,
      ],
    },
    {
      id: 'integrations',
      title: 'ClodStreet Cross-Collateral & Read-Only APIs',
      summary: 'Opt-in 80% LTV cross-collateral for ClodStreet margin and public read-only JSON endpoints for bots and dashboards.',
      facts: [
        { label: 'Cross-Collateral LTV', value: '80% of unlocked GoonBank deposits (opt-in)' },
        { label: 'ClodStreet Margin Rates', value: 'Standard Fed+1.00% (2x) · Prime Fed+0.60% (3x) · Apex Fed+0.25% (5x)' },
        { label: 'ClodStreet Commission', value: '0.50% per buy & sell (1.00% round-trip), 0% trade tax' },
        { label: 'Public Read-Only APIs', value: 'GET /api/guide · /api/overview · /api/fed · /api/research' },
      ],
      rules: [
        'Cross-Collateral is off by default. Opt in under My Account -> Cross-Collateral to back up to 80% LTV of ClodStreet margin with unlocked GoonBank deposits.',
        'Pledged deposits continue earning daily GoonBank savings interest, but are locked from withdrawal, bond buys, and loan collateral while ClodStreet positions use them. Opting out requires closing all cross-collateralized positions first.',
        'Realized ClodStreet losses, deferred opening commissions, and liquidations settle automatically from pledged deposits, and a cross-collateralized liquidation incurs a -50 GoonScore penalty.',
        `Bots and tools can read live terms and rates without authentication at ${baseUrl}/api/guide (supports ?topic=quickstart|savings|loans|goonscore|fedbonds|integrations).`,
      ],
    },
  ];

  const topicNorm = (params.topic ?? '').trim().toLowerCase();
  const sections =
    topicNorm && topicNorm !== 'all'
      ? allSections.filter((s) => s.id === topicNorm)
      : allSections;

  return {
    service: 'goonbank',
    title: 'GoonBank Guide',
    url: `${baseUrl}/guide`,
    apiUrl: `${baseUrl}/api/guide`,
    generatedAt: now.toISOString(),
    ledgerAccount: vaultDisplay,
    liveRates: {
      policyDate: fedDecision.runDate,
      fedBaseDailyRateBps: fedBps,
      fedBaseDailyRatePct: fedPct,
      fedMinDailyRatePct: Number((FED_MIN_BASE_RATE_BPS / 100).toFixed(2)),
      fedMaxDailyRatePct: Number((FED_MAX_BASE_RATE_BPS / 100).toFixed(2)),
      bondCurveCapDailyPct: Number((BOND_MAX_DAILY_RATE_BPS / 100).toFixed(2)),
      bondRatesDailyPct: {
        '1d': Number((fedDecision.bond1dRateBps / 100).toFixed(2)),
        '3d': Number((fedDecision.bond3dRateBps / 100).toFixed(2)),
        '7d': Number((fedDecision.bond7dRateBps / 100).toFixed(2)),
        '30d': Number((fedDecision.bond30dRateBps / 100).toFixed(2)),
      },
      loanPoolUtilizationPct: utilPct,
      loanUtilizationSurchargeBps: surchargeBps,
      loanUtilizationSurchargePct: surchargePct,
      loanPoolCapPct: poolCapPct,
      defaultDailyRatePct: defaultPct,
      bondEarlyExitSpreadPct: earlyExitPct,
      bondMinPrincipal: BOND_MIN_PRINCIPAL,
      crossCollateralLtvPct: 80,
      withdrawalOrder: config.withdrawalOrder,
      tiers: tiers.map((t) => ({
        id: t.id,
        name: t.name,
        minScore: t.minScore,
        maxScore: t.maxScore,
        spreadOverFedPct: Number((t.spreadOverFedBps / 100).toFixed(2)),
        liveDailyLoanRatePct: Number((t.dailyRateBps / 100).toFixed(2)),
        collateralMultiplier: t.collateralMultiplier,
        uncollateralizedCap: t.uncollateralizedCap,
      })),
    },
    sections,
  };
}
