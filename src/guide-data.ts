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
  GOONSCORE_LOAN_INTEREST_PER_HOURLY_POINT,
  GOONSCORE_MAX,
  GOONSCORE_MAX_CLEAN_CC_CLOSE_POINTS,
  GOONSCORE_MAX_POINTS_PER_DAY,
  GOONSCORE_MAX_POINTS_PER_LOAN,
  GOONSCORE_MIN,
  GOONSCORE_ON_TIME_BONUS,
  LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT,
  LOAN_UTILIZATION_SURCHARGE_MAX_BPS,
  LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT,
} from './credit.js';
import {
  BOND_MAX_DAILY_RATE_BPS,
  FED_MAX_POLICY_RATE_BPS,
  FED_MIN_POLICY_RATE_BPS,
} from './fed.js';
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
  edgeCases: string[];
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
    interestPayoutTarget: string;
    bondPayoutTarget: string;
    wealthTaxThreshold: number;
    wealthTaxRatePct: number;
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

const WEALTH_TAX_THRESHOLD = 1_000_000;
const WEALTH_TAX_RATE_PCT = 1;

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
  const fedBps = fedDecision.policyDailyRateBps;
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
      title: 'Quick Start & Clod Connect',
      summary:
        'Sign in with Doom Core Discord, optionally connect your Clod account via Clod Connect for one-click wallet actions and Discord commands, and manage everything in My Account.',
      facts: [
        { label: 'Vault Account', value: vaultDisplay },
        { label: 'Access', value: 'Doom Core Discord sign-in' },
        { label: 'Clod Connect', value: 'Optional, one-click OAuth-style per-site connection, removable anytime' },
      ],
      rules: [
        'Sign in with Discord (Doom Core server membership required) to manage Wallet, GoonWorth™, GoonPay™, Loans, Bonds, Cross-Collateral, Reserve Pool, and Activity in My Account.',
        'Connecting your Clod account in My Account -> Wallet is optional and strictly scoped to user-initiated Deposits, GoonPay™ Transfers, Wallet Loan Repayments, Reserve Pool Staking, /goonbank Discord commands, and ownership verification (GET /api/ledger/accounts).',
        'GoonPay™ lets users send ClodCoins from wallet@<you> or unlocked GoonBank deposits to another user’s Clod wallet or existing GoonBank deposits with favourites and one-click send (flat 100,000 CC fee retained in GoonBank’s Reserve Pool; waived to 0 on GoonBank-to-GoonBank transfers and on wallet-to-deposit transfers when you hold >10,000,000 CC in GoonBank deposits; always charged on deliveries to a Clod wallet regardless of deposits).',
        'GoonWorth™ tracks your live net worth across Clod Wallet, GoonBank Deposits, GoonBank Bonds (MTM), and ClodStreet equity (excluding cross-collateral to avoid double-counting) minus active GoonBank Loans.',
      ],
      edgeCases: [
        'Withdrawals, borrowing, bond purchases/redemptions, GoonWorth™, deposit-funded GoonPay™ transfers, and deposit-funded loan repayments never require connecting Clod.',
        'GoonPay™ is independent of GoonBank deposits — users with 0 GoonBank deposits can still send wallet-to-wallet transfers by paying the flat 100,000 CC fee (delivering to GoonBank deposits requires the recipient to already have GoonBank deposits; wallet deliveries always charge the 100,000 CC fee regardless of deposits).',
        'Programmatic REST API calls authenticate with Authorization: Bearer <clod_api_key>. GoonBank never initiates background transfers or pulls from your personal wallet without an explicit action submitted by you.',
      ],
    },
    {
      id: 'savings',
      title: 'Deposits, Reserve Pool & Wealth Tax',
      summary:
        'Deposits earn 0.00%/d (no depositor revenue share) while preserving the 1% vs. 2% daily wealth tax advantage above ¢1,000,000 combined, instant liquidity, free bank-to-bank GoonPay™, loans, bonds, and Cross-Collateral with no forfeited-yield penalty. 100% of GoonBank revenue and 75% of all ClodStreet fee revenue back the managed Reserve Pool.',
      facts: [
        { label: 'Deposit Yield', value: '0.00% / day (100% of bank revenue + 75% ClodStreet fees -> Reserve Pool)' },
        { label: 'Liquidity Backing', value: '100% of deposits & active bonds held liquid in vault' },
        { label: 'Wealth Tax Pass-Through', value: '1% in GoonBank vs. 2% in personal wallets above ¢1,000,000 combined (deposits-first, then active bonds)' },
        { label: 'Reserve Share Offering', value: 'Capped at targetReserveEquity = max(¢60M, 25% liabilities, 8% macro supply) + extra capacity' },
        { label: 'Redemption Solvency Floor', value: 'max(¢30M, 5% committed liabilities) + full cash backing of deposits & active bonds face value' },
      ],
      rules: [
        `Deposit via My Account -> Wallet or direct Clod transfer to ${vaultDisplay}. Deposits earn 0.00%/d with no depositor revenue share, keeping the 1% vs. 2% wealth tax advantage, instant liquidity, free bank-to-bank GoonPay™, loans, bonds, and XC (zero forfeited-yield penalty).`,
        '100% of user deposits and active bond obligations stay backed by liquid vault coins (loans only draw from free vault reserves above liabilities), so unlocked withdrawals settle directly on-ledger without vault-short queues (72h max SLA).',
        'Clod’s daily wealth tax is 2% on personal wallets above ¢1,000,000, compared to only 1% on GoonBank. Combined balance = personal wallet + deposits + activeBondBookValue + reserveShareNav. Tax above ¢1M deducts deposits-first, then proportionally across active bonds (reducing principal & face_value, tracked in wealthTaxDeducted).',
        'Managed Reserve Pool equity = max(0, vaultBalance + performingLoansPrincipal + clodStreetBacking - totalDeposits - activeBondsBookValue). Staking mints shares at live NAV while availableOfferingCapacity >= ¢10; when full, direct wallet transfers overflow safely into deposits.',
      ],
      edgeCases: [
        `Withdrawal lot order is ${config.withdrawalOrder} (newest lots deducted first).`,
        'Deposits cannot be withdrawn while locked as loan collateral, active GoonBank Bonds, ClodStreet cross-collateral, or frozen by a defaulted loan.',
        'Outage auto-queue applies strictly to transient Clod API network outages (never vault liquidity shortfalls), retrying queued UI actions automatically when Clod recovers.',
        'Reserve Pool Staking (My Account -> Reserve Pool, memo RESERVE_STAKE) has a 72h lockup per lot and a 0.50% redemption fee retained in the pool. Redemptions require equity above max(¢30M, 5% committed liabilities) plus full liquid cash coverage of deposits and active bond face value. Historical seeds are grandfathered and unlocked.',
      ],
    },
    {
      id: 'loans',
      title: 'Loans, Compounding & Default',
      summary:
        '7-day continuous-compounding loans drawn strictly from free vault reserves above liabilities, priced at Fed Rate + Tier Spread + optional utilization surcharge locked at origination.',
      facts: [
        { label: 'Rate Formula', value: 'Fed Rate + Tier Spread + Utilization Surcharge (locked 7d)' },
        { label: 'Compounding Rule', value: 'Continuous effective daily rate: (1 + r)^(elapsed / 24h)' },
        { label: 'Term & Min Loan', value: `${config.loans.termDays} days · 1 open loan/user · min ${config.loans.minAmount} CC` },
        {
          label: 'Utilization Surcharge',
          value: `+${surchargePct.toFixed(2)}%/d live (+${(LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT / 100).toFixed(2)}%/d per 1% above ${LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT}% pool, max +${(LOAN_UTILIZATION_SURCHARGE_MAX_BPS / 100).toFixed(2)}%/d at ${poolCapPct}% cap)`,
        },
        { label: 'Default Rate', value: `${defaultPct.toFixed(0)}% / day continuous after ${config.loans.termDays} days` },
      ],
      rules: [
        `Your loan rate equals Today's Fed Rate (${fedPct.toFixed(2)}%/d) + your GoonScore tier spread + any pool utilization surcharge, locked at origination for the full ${config.loans.termDays}-day term.`,
        'Loans are underwritten strictly from free vault reserves above total deposits and active bond obligations, preserving 100% withdrawal liquidity.',
        'Borrow up to your earned uncollateralized cap — min(tier cap, 50% of lifetime repaid on-time loan interest, 15% of loan pool) — or lock unlocked GoonBank deposits as collateral.',
        'Repay partially or in full anytime from your Clod Wallet or unlocked GoonBank Deposits (interest first, then principal).',
        `Unpaid loans past ${config.loans.termDays} days default at ${defaultPct.toFixed(0)}%/day continuous (capped at 5x principal), seizing unlocked deposits (protecting XC pledges), freezing withdrawals/bonds, and deducting -${GOONSCORE_DEFAULT_PENALTY} GoonScore.`,
      ],
      edgeCases: [
        'Exact continuous accrual formula: totalOwed = principal * (1 + r)^(elapsed / 24h). Accrual continues during Clod API outages while default transitions pause during outage grace. Defaulted interest caps at 5x original principal.',
        `Utilization surcharge triggers above ${LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT}% pool utilization (using midpoint (pre + post) / 2 utilization) at +${(LOAN_UTILIZATION_SURCHARGE_BPS_PER_PCT / 100).toFixed(2)}%/day per 1% over ${LOAN_UTILIZATION_SURCHARGE_THRESHOLD_PCT}% (capped at +${(LOAN_UTILIZATION_SURCHARGE_MAX_BPS / 100).toFixed(2)}%/day at the ${poolCapPct}% pool cap). Loans defaulted >30 days are excluded from utilization metrics.`,
        'New accounts start with ¢0 uncollateralized capacity; repaying on-time loans earns 50% of repaid interest toward uncollateralized capacity (capped at tier cap and 15% of loan pool). Collateralized loans also cap net unsecured exposure above collateral at 25% of the loan pool.',
        'Partial deposit repayments must leave enough deposits to cover remaining required collateral, and Cross-Collateral pledged deposits cannot be double-spent to repay a GoonBank loan or seized on loan default.',
        'On default, unlocked deposits are seized (Cross-Collateral pledges stay protected) and future incoming deposits plus GoonBank Bond maturity/early-redemption payouts are auto-garnished until the defaulted loan is fully repaid.',
        'Memo rules: direct transfers with memo REPAY apply to your open loan; direct Clod /request memos starting with LOAN originate a loan at live terms (avoid starting withdrawal requests with LOAN).',
      ],
    },
    {
      id: 'goonscore',
      title: `GoonScore™ Credit System (${GOONSCORE_MIN}–${GOONSCORE_MAX})`,
      summary: `Starts at ${GOONSCORE_BASE} (Standard). Higher tiers tighten your loan spread over Fed and raise collateral multipliers and uncollateralized caps.`,
      facts: [
        { label: 'Score Range & Start', value: `${GOONSCORE_MIN}–${GOONSCORE_MAX} (starts at ${GOONSCORE_BASE} · Standard)` },
        { label: 'Daily Earning Cap', value: `+${GOONSCORE_MAX_POINTS_PER_DAY} pts / day (resets 12:00 AM ET)` },
        {
          label: 'Loan Repayment Earn',
          value: `+${GOONSCORE_ON_TIME_BONUS} base (>4h) + up to +${GOONSCORE_HOURLY_HOLD_BONUS}/hr past 4h (hourly bonus: 1 pt/hr per ${GOONSCORE_LOAN_INTEREST_PER_HOURLY_POINT.toLocaleString('en-US')} interest paid; max ${GOONSCORE_MAX_POINTS_PER_LOAN}/loan)`,
        },
        {
          label: 'Bond Maturity Earn',
          value: `up to +10 / +20 / +45 (3d / 7d / 30d; 1 pt / ${GOONSCORE_INTEREST_PER_POINT} yield)`,
        },
        {
          label: 'Penalties',
          value: `Default -${GOONSCORE_DEFAULT_PENALTY} · ClodStreet liq -${GOONSCORE_LIQUIDATION_PENALTY} · XC seizure -${GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY}`,
        },
      ],
      rules: [
        'Tiers: Restricted (300–400: Fed+17%, 2x, 0 uncollat), Standard (401–600: Fed+11%, 5x, 50k uncollat), Prime (601–800: Fed+9%, 10x, 200k uncollat), Apex (801–900: Fed+5%, 20x, 500k uncollat).',
        `Earn up to +${GOONSCORE_MAX_POINTS_PER_DAY} pts/day (resets 12:00 AM ET) via on-time loan repayments, matured 3d/7d/30d GoonBank Bonds, and clean ClodStreet Cross-Collateral closes.`,
        `Penalties: Loan default (-${GOONSCORE_DEFAULT_PENALTY}), ClodStreet margin liquidation (-${GOONSCORE_LIQUIDATION_PENALTY}), and Cross-Collateral liquidation seizure (-${GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY}).`,
      ],
      edgeCases: [
        `Loan repayment earn formula: full on-time payoff held >4h always earns +${GOONSCORE_ON_TIME_BONUS} base, plus up to +${GOONSCORE_HOURLY_HOLD_BONUS} per full hour past 4h where the hourly rate is capped at 1 pt/hr per ${GOONSCORE_LOAN_INTEREST_PER_HOURLY_POINT.toLocaleString('en-US')} CC interest paid (${(GOONSCORE_HOURLY_HOLD_BONUS * GOONSCORE_LOAN_INTEREST_PER_HOURLY_POINT).toLocaleString('en-US')} CC interest reaches the full +${GOONSCORE_HOURLY_HOLD_BONUS}/hr cap), capped at ${GOONSCORE_MAX_POINTS_PER_LOAN} pts/loan and ${GOONSCORE_MAX_POINTS_PER_DAY} pts/day. Repaying a defaulted loan earns 0 pts.`,
        `Bond maturity earn formula: matured 3d/7d/30d GoonBank Bonds (>=1,000 principal and >=50 yield) earn 1 pt per ${GOONSCORE_INTEREST_PER_POINT} CC yield (min +1), capped at +10 (3d), +20 (7d), and +45 (30d). 1d bonds and early exits earn 0 pts.`,
        `Cross-Collateral clean close earn formula: positions held >4h without liquidation earn 1 pt per ${GOONSCORE_INTEREST_PER_POINT} CC fees+interest paid, capped at +${GOONSCORE_MAX_CLEAN_CC_CLOSE_POINTS} pts.`,
        `Multiple penalties stack in raw score before clamping to [${GOONSCORE_MIN}, ${GOONSCORE_MAX}].`,
      ],
    },
    {
      id: 'fedbonds',
      title: 'Federal Reserve & GoonBank Bonds',
      summary:
        'Daily GoonBank Federal Reserve Policy Rate (0.25%–2.25%/d driving loans, ClodStreet margin, bond curve, and XC LTV) with 0.00%/d deposit yield, plus policy-anchored 1d/3d/7d/30d bonds with buy/sell spreads, daily quotas, and 1% wealth tax pass-through.',
      facts: [
        {
          label: 'Policy Rate Range',
          value: `${(FED_MIN_POLICY_RATE_BPS / 100).toFixed(2)}%–${(FED_MAX_POLICY_RATE_BPS / 100).toFixed(2)}% / day (12:00 AM ET)`,
        },
        { label: 'Deposit Yield', value: '0.00% / day' },
        {
          label: 'Live Bond Curve',
          value: `1d ${(fedDecision.bond1dRateBps / 100).toFixed(2)}% · 3d ${(fedDecision.bond3dRateBps / 100).toFixed(2)}% · 7d ${(fedDecision.bond7dRateBps / 100).toFixed(2)}% · 30d ${(fedDecision.bond30dRateBps / 100).toFixed(2)}% / d`,
        },
        { label: 'Bond Payout Target', value: 'Directly to wallet@<user> on-ledger' },
        { label: 'Early Exit (MTM)', value: 'PV = Face / (1 + r_mkt)^daysLeft minus 0.50% (1d/3d), 1.00% (7d), or 1.50% (30d) spread' },
      ],
      rules: [
        'GoonBank Federal Reserve publishes the daily Policy Rate (max ±0.25%/day step) and policy-anchored 1d/3d/7d/30d bond curve nightly at 12:00 AM ET. Neutral 1.00%/d yields: 1d 0.25% (10–50 bps), 3d 0.40% (15–75 bps), 7d 0.60% (25–110 bps), 30d 0.85% (40–140 bps).',
        `Lock unlocked GoonBank deposits (min ${BOND_MIN_PRINCIPAL} CC; curve cap ${(BOND_MAX_DAILY_RATE_BPS / 100).toFixed(2)}%/day) at today's fixed rate for 100% Face Value at maturity.`,
        'Both Maturity Face Value and Early Redemptions pay directly on-ledger to wallet@<user> (not internal deposit IOUs).',
        'Active bonds are counted in vault liabilities, are never lent out, and pay the 1% daily Clod wealth tax above the user’s ¢1M combined threshold (deposits-first, then proportional bond deduction).',
      ],
      edgeCases: [
        'Fed rate stability: uses 3–5d smoothed telemetry (including ClodStreet borrowed/short notional and volume) and caps daily policy moves to ±25 bps/day.',
        'Bond issuance requires free vault liquidity to cover the incremental promised yield (Face Value - Principal) so maturity obligations stay 100% backed.',
        'Bond spreads & daily quotas: buy spreads (0.25% 1d, 0.35% 3d, 0.50% 7d, 1.00% 30d) and early-exit spreads (0.50% 1d/3d, 1.00% 7d, 1.50% 30d) flow into Reserve Pool equity. Daily new committed yield is capped at 15% of liquid free reserves (paused below 115% reserve ratio). Early exits within the first 24h cap MTM upside at principal.',
        'Default garnishment: if you have a defaulted loan when a bond matures or is redeemed early, proceeds garnish the defaulted loan first and any remainder sends directly to wallet@<user>.',
        'Bond wealth tax pass-through: combined = personal + deposits + activeBondBookValue + reserveShareNav. After exhausting deposits, remaining 1% daily tax deducts proportionally across active bonds (reducing principal & face_value, tracked in wealthTaxDeducted).',
      ],
    },
    {
      id: 'integrations',
      title: 'ClodStreet Cross-Collateral, Treasury Backing & APIs',
      summary:
        'Opt-in Cross-Collateral (60%–85% regime LTV, zero forfeited-yield penalty), 75%/25% ClodStreet revenue split, auto-treasury backing (NAV-neutral clodStreetBacking), and public read-only JSON APIs.',
      facts: [
        { label: 'Cross-Collateral LTV', value: '60%–85% Fed regime LTV (opt-in only; no forfeited yield)' },
        { label: 'ClodStreet Revenue Split', value: '75% of all commissions, margin interest & 1.00% liquidation fees -> Reserve Pool; 25% retained' },
        { label: 'Auto-Treasury Backing', value: '¢15M floor / ¢30M target / ¢50M ceiling (scaled with exposure & liabilities); NAV-neutral' },
        { label: 'ClodStreet Margin Rates', value: 'Standard Fed+1.00% (2x) · Prime Fed+0.60% (3x) · Apex Fed+0.25% (5x)' },
        { label: 'ClodStreet Commission', value: '0.50% per buy & sell (1.00% round-trip), 0% trade tax' },
        { label: 'Public Read-Only APIs', value: 'GET /api/guide · /api/v1/rates · /api/fed · /api/research' },
        { label: 'GoonBank API Docs', value: `${baseUrl}/api-docs` },
      ],
      rules: [
        'Cross-Collateral is opt-in only (off by default) under My Account -> Cross-Collateral. Max LTV for new opens follows the Fed regime: 85% Dovish, 80% Neutral, 65% Hawkish, 60% Liquidity Crunch. Because deposits earn 0% yield, pledged funds forfeit no interest.',
        '75% of ALL ClodStreet fee revenue (every commission, all margin interest, and all 1.00% liquidation fees) flows via CS_REV_SHARE to GoonBank Reserve Pool (clodstreet_revenue_share); 25% stays in ClodStreet.',
        'GoonBank automatically backs ClodStreet’s vault via a target band (¢15M floor / ¢30M target / ¢50M ceiling scaled with 1.2x/1.5x/2.5x gross exposure & 0.5x/0.75x/1.25x liabilities; GB_TREASURY_TOPUP / CS_TREASURY_SWEEP with 1.05x GB coverage guardrail, 40% Reserve Equity cap, and ¢25M ClodStreet safety floor).',
        `Full programmatic Bearer API key (Authorization: Bearer <clod_api_key>) and Discord /apps webhook (POST /api/v1/discord) documentation is at ${baseUrl}/api-docs (separate from ClodStreet API docs).`,
      ],
      edgeCases: [
        'Pledged deposits are locked from withdrawal, bond buys, loan collateral, and loan deposit repayments while ClodStreet XC positions are open. Opting out requires closing all XC positions first.',
        `Cross-Collateral seizures require active opt-in, are strictly capped to your pledged amount, never touch loan-locked collateral, and incur a -${GOONSCORE_CROSS_COLLATERAL_SEIZURE_PENALTY} GoonScore penalty on liquidation.`,
        'ClodStreet uses Clod Connect for web/Discord auth and never stores raw user API keys.',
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
      fedMinDailyRatePct: Number((FED_MIN_POLICY_RATE_BPS / 100).toFixed(2)),
      fedMaxDailyRatePct: Number((FED_MAX_POLICY_RATE_BPS / 100).toFixed(2)),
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
      interestPayoutTarget: 'wallet@<user>',
      bondPayoutTarget: 'wallet@<user>',
      wealthTaxThreshold: WEALTH_TAX_THRESHOLD,
      wealthTaxRatePct: WEALTH_TAX_RATE_PCT,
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
