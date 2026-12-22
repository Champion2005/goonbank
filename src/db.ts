import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_LOAN_CONFIG, type LoanConfig, type WithdrawalOrder } from './config.js';
import {
  computeBondMaturityCreditPoints,
  computeEffectiveUncollateralizedCap,
  computeGoonScore,
  getLoanTiers,
  GOONSCORE_BASE,
  previewLoanRepaymentGoonScore,
  type CreditDistribution,
  type CreditEventType,
  type GoonScoreCreditEventInput,
  type GoonScoreProfile,
  type LoanRateContext,
  type LoanRepaymentGoonScorePreview,
} from './credit.js';
import {
  buildYieldCurveFromRates,
  computeFedDecision,
  FED_NEUTRAL_BASE_RATE_BPS,
  getCurveRateForTerm,
  getStanceForRate,
  getXcLtvPctForStance,
  type BondTermDays,
  type FedPolicyDrivers,
  type FedRateDecision,
  type FedStance,
} from './fed.js';
import { initGoonPayTables } from './goonpay.js';
import { initGoonWorthTables } from './goonworth.js';
import {
  BOND_EARLY_EXIT_SPREAD_BPS,
  BOND_MIN_PRINCIPAL,
  BOND_POST_BUY_MIN_RESERVE_RATIO,
  computeBondBookValueUnits,
  computeBondPurchaseQuote,
  computeDailyBondQuotas,
  evaluateBondMarkToMarket,
  getBondEarlyExitSpreadBps,
  isValidBondTermDays,
  type BondRecord,
  type BondStatus,
  type BondValuation,
  type DailyBondQuotaSnapshot,
  type EnrichedBondRecord,
} from './bonds.js';
import {
  computeClodStreetTreasuryBand,
  computeRedemptionQuote,
  computeReservePoolSnapshot,
  computeStakeMintSharesUnits,
  RESERVE_BASE_SHARE_PRICE,
  RESERVE_LOCKUP_MS,
  RESERVE_MIN_STAKE,
  RESERVE_REDEMPTION_FEE_BPS,
  RESERVE_SHARE_SPLIT_RATIO,
  computeMaxRedeemableSharesUnits,
  sharesUnitsForTargetNetPayout,
  type BankRevenueSource,
  type ReservePoolSnapshot,
  type ReserveShareSource,
} from './reserve.js';
import { fromUnits, MONEY_SCALE, toUnits } from './money.js';

export const DEPOSITOR_REVENUE_SHARE_PCT = 0; // 0% depositor yield; 100% of net revenue accrues to Reserve Shares
export const LOCKUP_MS = 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const INTEREST_TIMEZONE = 'America/New_York';

export function getNewYorkDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: INTEREST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export interface UserRow {
  discord_id: string;
  clod_owner: string;
  linked_at: string;
}

export interface DepositRow {
  id: number;
  clod_owner: string;
  clod_entry_id: string | null;
  original_amount: number;
  remaining_amount: number;
  source: 'deposit' | 'interest';
  created_at: string;
}

export interface WithdrawalRow {
  clod_request_id: string;
  clod_owner: string;
  amount: number;
  status: 'pending' | 'completed' | 'rejected';
  clod_entry_id?: string | null;
  created_at: string;
}

export interface InterestRunRow {
  run_date: string;
  total_paid: number;
  rate_bps?: number;
  executed_at: string;
}

export type InterestPayoutStatus = 'sent' | 'skipped_unbacked' | 'failed' | 'recorded';

export interface InterestPayoutRow {
  id: number;
  run_date: string;
  clod_owner: string;
  eligible_balance: number;
  interest_amount: number;
  clod_entry_id: string | null;
  status: InterestPayoutStatus;
  created_at: string;
}

export interface WealthTaxRunRow {
  clod_entry_id: string;
  run_date: string;
  bank_tax_amount: number;
  passed_through_amount: number;
  reserve_absorbed_amount: number;
  depositors_taxed: number;
  created_at: string;
}

export interface WealthTaxDeductionRow {
  id: number;
  clod_entry_id: string;
  clod_owner: string;
  personal_wallet_balance: number;
  goonbank_balance: number;
  taxable_amount: number;
  deducted_amount: number;
  bond_deducted_amount?: number;
  created_at: string;
}

export interface WealthTaxRefundRow {
  id: number;
  refund_key: string;
  duplicate_clod_entry_id: string;
  run_date: string;
  clod_owner: string;
  amount: number;
  created_at: string;
}

export interface CrossCollateralState {
  clodOwner: string;
  enabled: boolean;
  pledgedAmount: number;
  totalSeized: number;
  updatedAt: string | null;
}

export interface CreditEventRecord {
  id: number;
  eventKey: string;
  clodOwner: string;
  eventType: CreditEventType;
  pointsDelta: number;
  amount: number;
  detail: string | null;
  createdAt: string;
}

export interface BondMarketSummary {
  activeCount: number;
  activePrincipal: number;
  activeFaceValue: number;
  maturedCount: number;
  redeemedEarlyCount: number;
  totalYieldPaid: number;
}

export type LoanStatus = 'pending' | 'active' | 'repaid' | 'defaulted' | 'rejected';

export interface LoanRecord {
  id: number;
  clodRequestId: string;
  clodOwner: string;
  principal: number;
  remainingPrincipal: number;
  accruedInterest: number;
  interestPaid: number;
  totalRepaid: number;
  totalOwed: number;
  collateralRequired: number;
  dailyRateBps: number;
  defaultDailyRateBps: number;
  termDays: number;
  status: LoanStatus;
  rejectionReason: string | null;
  createdAt: string;
  disbursedAt: string | null;
  dueAt: string;
  defaultedAt: string | null;
  closedAt: string | null;
  lastInterestAt: string | null;
}

export interface LoanRepaymentRow {
  id: number;
  loanId: number;
  clodEntryId: string | null;
  clodOwner: string;
  source: 'repayment' | 'garnishment' | 'collateral_seizure';
  amount: number;
  appliedInterest: number;
  appliedPrincipal: number;
  createdAt: string;
}

export interface LoanInterestRunRecord {
  runDate: string;
  loanId: number;
  rateBps: number;
  interestAdded: number;
  executedAt: string;
}

export interface LoanDetailRecord extends LoanRecord {
  nextMidnightInterest: number;
  next24hInterest: number;
  nextHourInterest: number;
  totalRepaid: number;
  repayments: LoanRepaymentRow[];
  interestHistory: LoanInterestRunRecord[];
}

export type QueuedActionType = 'withdraw' | 'deposit' | 'repay';
export type QueuedActionStatus = 'queued' | 'completed' | 'failed' | 'cancelled';

export interface QueuedActionRecord {
  id: string;
  clodOwner: string;
  actionType: QueuedActionType;
  amount: number;
  correlationTag: string;
  withdrawalRequestId: string | null;
  status: QueuedActionStatus;
  attempts: number;
  lastError: string | null;
  clodEntryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedVaultSnapshot {
  vaultBalance: number | null;
  walletFound: boolean;
  walletDisplay: string | null;
  accountUsername: string | null;
  syncedAt: string | null;
}

export interface BalanceBreakdown {
  clodOwner: string;
  total: number;
  eligible: number;
  locked: number;
  collateralLocked: number;
  crossCollateralLocked: number;
  crossCollateralEnabled: boolean;
  withdrawable: number;
  estimatedDailyInterest: number;
  activeLoanOwed: number;
  activeLoanStatus: LoanStatus | null;
  activeBondsPrincipal: number;
  activeBondsCount: number;
}

export interface HistoryItem {
  type:
    | 'deposit'
    | 'interest'
    | 'withdrawal'
    | 'seed'
    | 'loan'
    | 'loan_repayment'
    | 'collateral_seizure'
    | 'bond_buy'
    | 'bond_mature'
    | 'bond_redeem'
    | 'cross_collateral_seizure'
    | 'wealth_tax'
    | 'reserve_stake'
    | 'reserve_redeem'
    | 'goonpay_sent'
    | 'goonpay_received';
  id: string;
  clodOwner: string;
  amount: number;
  status:
    | 'credited'
    | 'seeded'
    | 'pending'
    | 'completed'
    | 'rejected'
    | 'active'
    | 'repaid'
    | 'defaulted'
    | 'matured'
    | 'redeemed_early';
  createdAt: string;
  detail?: string | null;
}

export type ActivityCategoryFilter =
  | 'cash'
  | 'goonpay'
  | 'reserve'
  | 'bonds'
  | 'loans'
  | 'other';

export type ActivityItemType =
  | 'deposit'
  | 'withdrawal'
  | 'borrow'
  | 'repayment'
  | 'collateral_seizure'
  | 'interest'
  | 'seed'
  | 'bond_buy'
  | 'bond_mature'
  | 'bond_redeem'
  | 'cross_collateral_seizure'
  | 'wealth_tax'
  | 'reserve_stake'
  | 'reserve_redeem'
  | 'goonpay_sent'
  | 'goonpay_received';

export const ACTIVITY_CATEGORY_TYPES: Record<ActivityCategoryFilter, ActivityItemType[]> = {
  cash: ['deposit', 'withdrawal'],
  goonpay: ['goonpay_sent', 'goonpay_received'],
  reserve: ['reserve_stake', 'reserve_redeem', 'seed'],
  bonds: ['bond_buy', 'bond_mature', 'bond_redeem'],
  loans: ['borrow', 'repayment', 'collateral_seizure'],
  other: ['wealth_tax', 'cross_collateral_seizure', 'interest'],
};

export type ActivityFilterType = 'all' | ActivityCategoryFilter | ActivityItemType;

export interface ActivityRecord {
  type: ActivityItemType;
  id: string;
  clodOwner: string;
  amount: number;
  status: HistoryItem['status'];
  createdAt: string;
  detail?: string | null;
}

export interface PaginatedActivityResult {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  items: ActivityRecord[];
  uniqueOwners: string[];
}

export type ReserveWithdrawalResult =
  | { action: 'skip' }
  | { action: 'rejected'; available: number; reason: string }
  | { action: 'reserved'; deductedLots: Array<{ depositId: number; amountUnits: number }> };

export type ReserveLoanResult =
  | { action: 'skip' }
  | { action: 'rejected'; reason: string }
  | { action: 'reserved'; loanId: number; collateralRequired: number };

export type IncomingTransferResult =
  | { action: 'skip' }
  | { action: 'deposited'; amount: number }
  | {
      action: 'repaid' | 'garnished';
      loanId: number;
      applied: number;
      appliedInterest: number;
      appliedPrincipal: number;
      excessDeposited: number;
      loanClosed: boolean;
    };

export interface OverdueDefaultResult {
  loanId: number;
  clodOwner: string;
  seizedCollateral: number;
  remainingOwed: number;
  closedByCollateral: boolean;
}

export interface LoanPoolMetrics {
  totalLoanPool: number;
  globalLoanCap: number;
  outstandingPrincipal: number;
  outstandingInterest: number;
  totalOutstanding: number;
  availableLoanPool: number;
  utilizationPct: number;
  activeLoansCount: number;
  defaultedLoansCount: number;
  repaidLoansCount: number;
  rejectedLoansCount: number;
}

export function toIsoUtc(input: string | number | Date): string {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new Error('Invalid Date value');
    }
    return input.toISOString();
  }
  if (typeof input === 'number') {
    const ms = input < 1e12 ? input * 1000 : input;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) {
      throw new Error(`Invalid timestamp: ${input}`);
    }
    return d.toISOString();
  }
  const trimmed = input.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = num < 1e12 ? num * 1000 : num;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) {
      throw new Error(`Invalid numeric timestamp: ${input}`);
    }
    return d.toISOString();
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid ISO timestamp: ${input}`);
  }
  return d.toISOString();
}

interface RawLoanRow {
  id: number;
  clod_request_id: string;
  clod_owner: string;
  principal: number;
  remaining_principal: number;
  accrued_interest: number;
  collateral_required: number;
  daily_rate_bps: number;
  default_daily_rate_bps: number;
  term_days: number;
  status: LoanStatus;
  rejection_reason: string | null;
  created_at: string;
  disbursed_at: string | null;
  due_at: string;
  defaulted_at: string | null;
  closed_at: string | null;
  last_interest_at: string | null;
  interest_carry: number;
  interest_paid_units?: number;
  total_repaid_units?: number;
}

function mapLoanRow(r: RawLoanRow): LoanRecord {
  const remainingPrincipalUnits = Number(r.remaining_principal);
  const accruedInterestUnits = Number(r.accrued_interest);
  const interestPaidUnits = Number(r.interest_paid_units ?? 0);
  const totalRepaidUnits = Number(r.total_repaid_units ?? 0);
  return {
    id: Number(r.id),
    clodRequestId: r.clod_request_id,
    clodOwner: r.clod_owner,
    principal: fromUnits(Number(r.principal)),
    remainingPrincipal: fromUnits(remainingPrincipalUnits),
    accruedInterest: fromUnits(accruedInterestUnits),
    interestPaid: fromUnits(interestPaidUnits),
    totalRepaid: fromUnits(totalRepaidUnits),
    totalOwed: fromUnits(remainingPrincipalUnits + accruedInterestUnits),
    collateralRequired: fromUnits(Number(r.collateral_required)),
    dailyRateBps: Number(r.daily_rate_bps),
    defaultDailyRateBps: Number(r.default_daily_rate_bps),
    termDays: Number(r.term_days),
    status: r.status,
    rejectionReason: r.rejection_reason,
    createdAt: r.created_at,
    disbursedAt: r.disbursed_at,
    dueAt: r.due_at,
    defaultedAt: r.defaulted_at,
    closedAt: r.closed_at,
    lastInterestAt: r.last_interest_at ?? null,
  };
}

export class GoonBankDB {
  public readonly sqlite: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.sqlite = new DatabaseSync(dbPath);
    this.sqlite.exec('PRAGMA journal_mode = WAL;');
    this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate(): void {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        discord_id TEXT PRIMARY KEY,
        clod_owner TEXT UNIQUE NOT NULL,
        linked_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS deposits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clod_owner TEXT NOT NULL,
        clod_entry_id TEXT UNIQUE,
        original_amount INTEGER NOT NULL,
        remaining_amount INTEGER NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('deposit', 'interest')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_deposits_owner_remaining
        ON deposits (clod_owner, remaining_amount, created_at);

      CREATE INDEX IF NOT EXISTS idx_deposits_created_at
        ON deposits (created_at DESC);

      CREATE TABLE IF NOT EXISTS withdrawals (
        clod_request_id TEXT PRIMARY KEY,
        clod_owner TEXT NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'rejected')),
        clod_entry_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_withdrawals_owner_created
        ON withdrawals (clod_owner, created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_withdrawals_status
        ON withdrawals (status);

      CREATE TABLE IF NOT EXISTS interest_runs (
        run_date TEXT PRIMARY KEY,
        total_paid INTEGER NOT NULL,
        executed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS treasury_seeds (
        clod_entry_id TEXT PRIMARY KEY,
        clod_owner TEXT NOT NULL,
        amount INTEGER NOT NULL,
        memo TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS loans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clod_request_id TEXT UNIQUE NOT NULL,
        clod_owner TEXT NOT NULL,
        principal INTEGER NOT NULL,
        remaining_principal INTEGER NOT NULL,
        accrued_interest INTEGER NOT NULL DEFAULT 0,
        collateral_required INTEGER NOT NULL DEFAULT 0,
        daily_rate_bps INTEGER NOT NULL,
        default_daily_rate_bps INTEGER NOT NULL,
        term_days INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'repaid', 'defaulted', 'rejected')),
        rejection_reason TEXT,
        created_at TEXT NOT NULL,
        disbursed_at TEXT,
        due_at TEXT NOT NULL,
        defaulted_at TEXT,
        closed_at TEXT,
        last_interest_at TEXT,
        interest_carry REAL NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_loans_owner_status
        ON loans (clod_owner, status);

      CREATE INDEX IF NOT EXISTS idx_loans_status_due
        ON loans (status, due_at);

      CREATE TABLE IF NOT EXISTS loan_repayments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        loan_id INTEGER NOT NULL REFERENCES loans(id),
        clod_entry_id TEXT UNIQUE,
        clod_owner TEXT NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('repayment', 'garnishment', 'collateral_seizure')),
        amount INTEGER NOT NULL,
        applied_interest INTEGER NOT NULL,
        applied_principal INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_loan_repayments_loan
        ON loan_repayments (loan_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS loan_interest_runs (
        run_date TEXT NOT NULL,
        loan_id INTEGER NOT NULL REFERENCES loans(id),
        rate_bps INTEGER NOT NULL,
        interest_added INTEGER NOT NULL,
        executed_at TEXT NOT NULL,
        PRIMARY KEY (run_date, loan_id)
      );

      CREATE TABLE IF NOT EXISTS user_clod_tokens (
        discord_id TEXT PRIMARY KEY,
        encrypted_token TEXT NOT NULL,
        clod_username TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS known_owners (
        clod_owner TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        wallet_balance INTEGER,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS action_queue (
        id TEXT PRIMARY KEY,
        clod_owner TEXT NOT NULL,
        action_type TEXT NOT NULL CHECK (action_type IN ('withdraw', 'deposit', 'repay')),
        amount INTEGER NOT NULL,
        correlation_tag TEXT UNIQUE NOT NULL,
        withdrawal_request_id TEXT,
        status TEXT NOT NULL CHECK (status IN ('queued', 'completed', 'failed', 'cancelled')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        clod_entry_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_action_queue_status_created
        ON action_queue (status, created_at ASC);

      CREATE INDEX IF NOT EXISTS idx_action_queue_owner_created
        ON action_queue (clod_owner, created_at DESC);

      CREATE TABLE IF NOT EXISTS fed_rate_decisions (
        run_date TEXT PRIMARY KEY,
        base_daily_rate_bps INTEGER NOT NULL,
        bond_1d_rate_bps INTEGER NOT NULL,
        bond_3d_rate_bps INTEGER NOT NULL,
        bond_7d_rate_bps INTEGER NOT NULL,
        bond_30d_rate_bps INTEGER NOT NULL,
        stance TEXT NOT NULL,
        curve_shape TEXT NOT NULL,
        drivers_json TEXT NOT NULL,
        decided_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bonds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clod_owner TEXT NOT NULL,
        term_days INTEGER NOT NULL CHECK (term_days IN (1, 3, 7, 30)),
        principal INTEGER NOT NULL,
        locked_daily_rate_bps INTEGER NOT NULL,
        face_value INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'matured', 'redeemed_early')),
        purchased_at TEXT NOT NULL,
        maturity_at TEXT NOT NULL,
        settled_at TEXT,
        settlement_payout INTEGER,
        settlement_market_rate_bps INTEGER,
        settlement_entry_id TEXT,
        wealth_tax_deducted INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_bonds_owner_status
        ON bonds (clod_owner, status, purchased_at DESC);

      CREATE INDEX IF NOT EXISTS idx_bonds_status_maturity
        ON bonds (status, maturity_at ASC);

      CREATE TABLE IF NOT EXISTS interest_payouts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_date TEXT NOT NULL,
        clod_owner TEXT NOT NULL,
        eligible_balance INTEGER NOT NULL,
        interest_amount INTEGER NOT NULL,
        clod_entry_id TEXT,
        status TEXT NOT NULL CHECK (status IN ('sent', 'skipped_unbacked', 'failed', 'recorded')),
        created_at TEXT NOT NULL,
        UNIQUE(run_date, clod_owner)
      );

      CREATE INDEX IF NOT EXISTS idx_interest_payouts_owner_created
        ON interest_payouts (clod_owner, created_at DESC);

      CREATE TABLE IF NOT EXISTS wealth_tax_runs (
        clod_entry_id TEXT PRIMARY KEY,
        run_date TEXT NOT NULL,
        bank_tax_amount INTEGER NOT NULL,
        passed_through_amount INTEGER NOT NULL,
        reserve_absorbed_amount INTEGER NOT NULL,
        depositors_taxed INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wealth_tax_deductions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clod_entry_id TEXT NOT NULL REFERENCES wealth_tax_runs(clod_entry_id),
        clod_owner TEXT NOT NULL,
        personal_wallet_balance INTEGER NOT NULL,
        goonbank_balance INTEGER NOT NULL,
        taxable_amount INTEGER NOT NULL,
        deducted_amount INTEGER NOT NULL,
        bond_deducted_amount INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE(clod_entry_id, clod_owner)
      );

      CREATE INDEX IF NOT EXISTS idx_wealth_tax_deductions_owner_created
        ON wealth_tax_deductions (clod_owner, created_at DESC);

      CREATE TABLE IF NOT EXISTS wealth_tax_refunds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        refund_key TEXT UNIQUE NOT NULL,
        duplicate_clod_entry_id TEXT NOT NULL,
        run_date TEXT NOT NULL,
        clod_owner TEXT NOT NULL,
        amount INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_wealth_tax_refunds_owner_created
        ON wealth_tax_refunds (clod_owner, created_at DESC);

      CREATE TABLE IF NOT EXISTS cross_collateral_pledges (
        clod_owner TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 0,
        pledged_units INTEGER NOT NULL DEFAULT 0,
        total_seized_units INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cross_collateral_seizures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        seizure_key TEXT UNIQUE NOT NULL,
        clod_owner TEXT NOT NULL,
        amount INTEGER NOT NULL,
        detail TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cc_seizures_owner
        ON cross_collateral_seizures (clod_owner, created_at DESC);

      CREATE TABLE IF NOT EXISTS credit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_key TEXT UNIQUE NOT NULL,
        clod_owner TEXT NOT NULL,
        event_type TEXT NOT NULL CHECK (
          event_type IN (
            'clodstreet_liquidation',
            'cross_collateral_seizure',
            'cross_collateral_clean_close',
            'bond_matured'
          )
        ),
        points_delta INTEGER NOT NULL,
        amount_units INTEGER NOT NULL DEFAULT 0,
        detail TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_credit_events_owner
        ON credit_events (clod_owner, created_at ASC);

      CREATE TABLE IF NOT EXISTS macro_samples (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        captured_at TEXT NOT NULL,
        bank_share_pct REAL NOT NULL,
        velocity_24h_pct REAL NOT NULL,
        loan_util_pct REAL NOT NULL,
        reserve_ratio REAL
      );

      CREATE INDEX IF NOT EXISTS idx_macro_samples_time
        ON macro_samples (captured_at DESC);

      CREATE TABLE IF NOT EXISTS economy_snapshots (
        bucket_key TEXT PRIMARY KEY,
        ts_iso TEXT NOT NULL,
        est_label TEXT NOT NULL,
        treasury REAL NOT NULL,
        miner_bank REAL NOT NULL,
        goonbank REAL NOT NULL,
        clodstreet REAL NOT NULL,
        player_wallets REAL NOT NULL,
        game_banks REAL NOT NULL,
        tax REAL NOT NULL,
        total_supply REAL NOT NULL,
        game_banks_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reserve_share_lots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clod_owner TEXT NOT NULL,
        shares_units INTEGER NOT NULL,
        cost_basis_units INTEGER NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('grandfathered', 'wallet', 'deposit')),
        clod_entry_id TEXT UNIQUE,
        locked_until TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_reserve_lots_owner
        ON reserve_share_lots (clod_owner, created_at ASC);

      CREATE TABLE IF NOT EXISTS reserve_share_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clod_owner TEXT NOT NULL,
        event_type TEXT NOT NULL CHECK (event_type IN ('grandfather', 'stake', 'redeem')),
        shares_delta INTEGER NOT NULL,
        amount_units INTEGER NOT NULL,
        fee_units INTEGER NOT NULL DEFAULT 0,
        share_price_e4 INTEGER NOT NULL,
        clod_entry_id TEXT,
        detail TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_reserve_events_owner
        ON reserve_share_events (clod_owner, created_at DESC);

      CREATE TABLE IF NOT EXISTS bank_revenue_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL CHECK (
          source IN ('bond_buy_spread', 'bond_sell_spread', 'clodstreet_revenue_share', 'xc_fee_share', 'loan_interest', 'goonpay_fee')
        ),
        amount_units INTEGER NOT NULL,
        clod_entry_id TEXT UNIQUE,
        detail TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_bank_rev_created
        ON bank_revenue_events (created_at DESC);

      CREATE TABLE IF NOT EXISTS clodstreet_treasury_transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transfer_key TEXT UNIQUE NOT NULL,
        direction TEXT NOT NULL CHECK (direction IN ('topup', 'sweep')),
        amount INTEGER NOT NULL,
        clod_entry_id TEXT,
        memo TEXT,
        status TEXT NOT NULL DEFAULT 'completed',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cs_treasury_created
        ON clodstreet_treasury_transfers (created_at DESC);
    `);

    // Additive non-destructive column migrations for two-rate Fed & expanded macro samples
    const fedCols = new Set(
      (this.sqlite.prepare('PRAGMA table_info(fed_rate_decisions)').all() as Array<{ name: string }>).map(
        (c) => c.name,
      ),
    );
    if (!fedCols.has('policy_daily_rate_bps')) {
      this.sqlite.exec('ALTER TABLE fed_rate_decisions ADD COLUMN policy_daily_rate_bps INTEGER');
      this.sqlite.exec('UPDATE fed_rate_decisions SET policy_daily_rate_bps = base_daily_rate_bps WHERE policy_daily_rate_bps IS NULL');
    }
    if (!fedCols.has('savings_daily_rate_bps')) {
      this.sqlite.exec('ALTER TABLE fed_rate_decisions ADD COLUMN savings_daily_rate_bps INTEGER');
      this.sqlite.exec('UPDATE fed_rate_decisions SET savings_daily_rate_bps = base_daily_rate_bps WHERE savings_daily_rate_bps IS NULL');
    }

    const msCols = new Set(
      (this.sqlite.prepare('PRAGMA table_info(macro_samples)').all() as Array<{ name: string }>).map(
        (c) => c.name,
      ),
    );
    const msAdd: Array<[string, string]> = [
      ['idle_bank_share_pct', 'REAL'],
      ['vault_net_flow_5d_pct', 'REAL'],
      ['combined_credit_heat_pct', 'REAL'],
      ['clodstreet_borrowed_notional', 'REAL'],
      ['clodstreet_volume_24h', 'REAL'],
      ['real_activity_24h', 'REAL'],
      ['clodstreet_vault_balance', 'REAL'],
    ];
    for (const [col, type] of msAdd) {
      if (!msCols.has(col)) {
        this.sqlite.exec(`ALTER TABLE macro_samples ADD COLUMN ${col} ${type}`);
      }
    }

    initGoonPayTables(this.sqlite);
    initGoonWorthTables(this.sqlite);

    // One-time purge of dead pre-Clod-Connect ledger tokens so existing users see "Connect Clod" immediately.
    const purgedLegacyTokens = this.sqlite
      .prepare(`SELECT value FROM meta WHERE key = 'purged_legacy_clod_tokens_v2'`)
      .get() as { value: string } | undefined;
    if (!purgedLegacyTokens) {
      this.transaction(() => {
        this.sqlite.exec('DELETE FROM user_clod_tokens');
        this.sqlite
          .prepare(
            `INSERT INTO meta (key, value) VALUES ('purged_legacy_clod_tokens_v2', '1')
             ON CONFLICT(key) DO UPDATE SET value = '1'`,
          )
          .run();
      });
    }

    // Schema v2 migration: convert any legacy v1 whole-Clod rows to fixed-point cent units (x100) once.
    const verRow = this.sqlite
      .prepare(`SELECT value FROM meta WHERE key = 'schema_version'`)
      .get() as { value: string } | undefined;

    if (!verRow) {
      this.transaction(() => {
        const again = this.sqlite
          .prepare(`SELECT value FROM meta WHERE key = 'schema_version'`)
          .get() as { value: string } | undefined;
        if (again) return;

        // If any pre-existing v1 rows exist (e.g. a 2M seed ingested before upgrade), scale them cleanly.
        this.sqlite.exec(`
          UPDATE deposits SET original_amount = original_amount * ${MONEY_SCALE}, remaining_amount = remaining_amount * ${MONEY_SCALE};
          UPDATE withdrawals SET amount = amount * ${MONEY_SCALE};
          UPDATE interest_runs SET total_paid = total_paid * ${MONEY_SCALE};
          UPDATE treasury_seeds SET amount = amount * ${MONEY_SCALE};
        `);

        this.sqlite
          .prepare(`INSERT INTO meta (key, value) VALUES ('schema_version', '2')`)
          .run();
      });
    }

    // Ensure known_owners.wallet_balance exists on existing databases.
    const ownerCols = this.sqlite.prepare('PRAGMA table_info(known_owners)').all() as Array<{
      name: string;
    }>;
    if (!ownerCols.some((c) => c.name === 'wallet_balance')) {
      this.sqlite.exec('ALTER TABLE known_owners ADD COLUMN wallet_balance INTEGER;');
    }

    // Ensure continuous loan interest columns exist on existing databases and backfill anchor timestamps
    // from the latest prior loan_interest_runs execution (never double-charging prior midnight runs).
    const loanCols = this.sqlite.prepare('PRAGMA table_info(loans)').all() as Array<{
      name: string;
    }>;
    if (!loanCols.some((c) => c.name === 'last_interest_at')) {
      this.sqlite.exec('ALTER TABLE loans ADD COLUMN last_interest_at TEXT;');
      this.sqlite.exec(`
        UPDATE loans
        SET last_interest_at = COALESCE(
          (SELECT MAX(executed_at) FROM loan_interest_runs WHERE loan_id = loans.id),
          disbursed_at,
          created_at
        )
        WHERE status IN ('active', 'defaulted') AND last_interest_at IS NULL;
      `);
    }
    if (!loanCols.some((c) => c.name === 'interest_carry')) {
      this.sqlite.exec('ALTER TABLE loans ADD COLUMN interest_carry REAL NOT NULL DEFAULT 0;');
    }

    // One-time idempotent 100:1 reverse stock split for Reserve Pool shares (1.0000 -> 100.00 base share price).
    const splitRow = this.sqlite
      .prepare(`SELECT value FROM meta WHERE key = 'reserve_share_split_100_to_1'`)
      .get() as { value: string } | undefined;
    if (!splitRow) {
      this.transaction(() => {
        const again = this.sqlite
          .prepare(`SELECT value FROM meta WHERE key = 'reserve_share_split_100_to_1'`)
          .get() as { value: string } | undefined;
        if (again) return;

        const lotRows = this.sqlite
          .prepare(`SELECT id, shares_units FROM reserve_share_lots WHERE shares_units > 0`)
          .all() as Array<{ id: number; shares_units: number }>;
        const updLot = this.sqlite.prepare(`UPDATE reserve_share_lots SET shares_units = ? WHERE id = ?`);
        for (const lot of lotRows) {
          const oldUnits = Number(lot.shares_units);
          const newUnits = Math.max(1, Math.round(oldUnits / RESERVE_SHARE_SPLIT_RATIO));
          updLot.run(newUnits, lot.id);
        }

        const evtRows = this.sqlite
          .prepare(`SELECT id, shares_delta, share_price_e4 FROM reserve_share_events`)
          .all() as Array<{ id: number; shares_delta: number; share_price_e4: number }>;
        const updEvt = this.sqlite.prepare(
          `UPDATE reserve_share_events SET shares_delta = ?, share_price_e4 = ? WHERE id = ?`,
        );
        for (const ev of evtRows) {
          const oldDelta = Number(ev.shares_delta);
          const newDelta =
            oldDelta === 0
              ? 0
              : Math.sign(oldDelta) * Math.max(1, Math.round(Math.abs(oldDelta) / RESERVE_SHARE_SPLIT_RATIO));
          const newPriceE4 = Math.round(Number(ev.share_price_e4) * RESERVE_SHARE_SPLIT_RATIO);
          updEvt.run(newDelta, newPriceE4, ev.id);
        }

        this.sqlite
          .prepare(`INSERT INTO meta (key, value) VALUES ('reserve_share_split_100_to_1', '1')`)
          .run();
      });
    }

    // Ensure interest_runs.rate_bps exists on existing databases (backfill legacy 100 bps = 1%/day).
    const irCols = this.sqlite.prepare('PRAGMA table_info(interest_runs)').all() as Array<{
      name: string;
    }>;
    if (!irCols.some((c) => c.name === 'rate_bps')) {
      this.sqlite.exec('ALTER TABLE interest_runs ADD COLUMN rate_bps INTEGER NOT NULL DEFAULT 100;');
    }

    // One-time refresh of any existing today's fed_rate_decisions row still carrying legacy >0% savings or >140 bps 30d bond rate.
    const fedV3Refreshed = this.sqlite
      .prepare(`SELECT value FROM meta WHERE key = 'fed_v3_zero_yield_refresh'`)
      .get() as { value: string } | undefined;
    if (!fedV3Refreshed) {
      this.sqlite
        .prepare(
          `INSERT INTO meta (key, value) VALUES ('fed_v3_zero_yield_refresh', '1')
           ON CONFLICT(key) DO UPDATE SET value = '1'`,
        )
        .run();
      const todayEt = getNewYorkDateString(new Date());
      const staleToday = this.sqlite
        .prepare(
          `SELECT run_date, savings_daily_rate_bps, base_daily_rate_bps, bond_30d_rate_bps
           FROM fed_rate_decisions WHERE run_date = ?`,
        )
        .get(todayEt) as
        | {
            run_date: string;
            savings_daily_rate_bps?: number | null;
            base_daily_rate_bps: number;
            bond_30d_rate_bps: number;
          }
        | undefined;
      if (
        staleToday &&
        ((staleToday.savings_daily_rate_bps ?? staleToday.base_daily_rate_bps) > 0 ||
          staleToday.bond_30d_rate_bps > 140)
      ) {
        this.sqlite.prepare(`DELETE FROM fed_rate_decisions WHERE run_date = ?`).run(todayEt);
      }
    }

    // Ensure bonds.settlement_entry_id and bonds.wealth_tax_deducted exist on existing databases.
    const bondCols = this.sqlite.prepare('PRAGMA table_info(bonds)').all() as Array<{
      name: string;
    }>;
    if (!bondCols.some((c) => c.name === 'settlement_entry_id')) {
      this.sqlite.exec('ALTER TABLE bonds ADD COLUMN settlement_entry_id TEXT;');
    }
    if (!bondCols.some((c) => c.name === 'wealth_tax_deducted')) {
      this.sqlite.exec('ALTER TABLE bonds ADD COLUMN wealth_tax_deducted INTEGER NOT NULL DEFAULT 0;');
    }

    // Ensure wealth_tax_deductions.bond_deducted_amount exists on existing databases.
    const wtdCols = this.sqlite.prepare('PRAGMA table_info(wealth_tax_deductions)').all() as Array<{
      name: string;
    }>;
    if (!wtdCols.some((c) => c.name === 'bond_deducted_amount')) {
      this.sqlite.exec('ALTER TABLE wealth_tax_deductions ADD COLUMN bond_deducted_amount INTEGER NOT NULL DEFAULT 0;');
    }

    // Rebuild bank_revenue_events once if CHECK constraint predates 'clodstreet_revenue_share'.
    const breTableRow = this.sqlite
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'bank_revenue_events'`)
      .get() as { sql?: string } | undefined;
    if (breTableRow?.sql && !breTableRow.sql.includes('clodstreet_revenue_share')) {
      this.transaction(() => {
        this.sqlite.exec(`
          CREATE TABLE bank_revenue_events_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source TEXT NOT NULL CHECK (
              source IN ('bond_buy_spread', 'bond_sell_spread', 'clodstreet_revenue_share', 'xc_fee_share', 'loan_interest', 'goonpay_fee')
            ),
            amount_units INTEGER NOT NULL,
            clod_entry_id TEXT UNIQUE,
            detail TEXT,
            created_at TEXT NOT NULL
          );
          INSERT INTO bank_revenue_events_new (id, source, amount_units, clod_entry_id, detail, created_at)
          SELECT id, source, amount_units, clod_entry_id, detail, created_at FROM bank_revenue_events;
          DROP TABLE bank_revenue_events;
          ALTER TABLE bank_revenue_events_new RENAME TO bank_revenue_events;
          CREATE INDEX IF NOT EXISTS idx_bank_rev_created ON bank_revenue_events (created_at DESC);
        `);
      });
    }

    // Ensure withdrawals.clod_entry_id exists on existing databases.
    const wdrCols = this.sqlite.prepare('PRAGMA table_info(withdrawals)').all() as Array<{
      name: string;
    }>;
    if (!wdrCols.some((c) => c.name === 'clod_entry_id')) {
      this.sqlite.exec('ALTER TABLE withdrawals ADD COLUMN clod_entry_id TEXT;');
    }
  }

  public transaction<T>(fn: () => T): T {
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.sqlite.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        this.sqlite.exec('ROLLBACK');
      } catch {
        // Ignore rollback errors if transaction already closed.
      }
      throw error;
    }
  }

  public close(): void {
    this.sqlite.close();
  }

  // ---- Meta & Encrypted User Clod Tokens ----

  public getOrCreateMeta(key: string, generator: () => string): string {
    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT value FROM meta WHERE key = ?')
        .get(key) as { value: string } | undefined;
      if (existing) return existing.value;
      const val = generator();
      this.sqlite.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(key, val);
      return val;
    });
  }

  public saveEncryptedClodToken(
    discordId: string,
    encryptedToken: string,
    clodUsername: string | null,
    now: Date = new Date(),
  ): void {
    this.sqlite
      .prepare(
        `INSERT INTO user_clod_tokens (discord_id, encrypted_token, clod_username, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(discord_id) DO UPDATE SET
           encrypted_token = excluded.encrypted_token,
           clod_username = excluded.clod_username,
           updated_at = excluded.updated_at`,
      )
      .run(discordId, encryptedToken, clodUsername, now.toISOString());
  }

  public getEncryptedClodToken(
    discordId: string,
  ): { encryptedToken: string; clodUsername: string | null; updatedAt: string } | null {
    const row = this.sqlite
      .prepare(
        `SELECT encrypted_token, clod_username, updated_at
         FROM user_clod_tokens
         WHERE discord_id = ?`,
      )
      .get(discordId) as
      | { encrypted_token: string; clod_username: string | null; updated_at: string }
      | undefined;
    if (!row) return null;
    return {
      encryptedToken: row.encrypted_token,
      clodUsername: row.clod_username,
      updatedAt: row.updated_at,
    };
  }

  public deleteEncryptedClodToken(discordId: string): boolean {
    const res = this.sqlite
      .prepare('DELETE FROM user_clod_tokens WHERE discord_id = ?')
      .run(discordId);
    return Number(res.changes) > 0;
  }

  // ---- Clod Cache Snapshots, Known Owners & Genesis Reset Guard ----

  private setMeta(key: string, value: string): void {
    this.sqlite
      .prepare(
        `INSERT INTO meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, value);
  }

  private getMeta(key: string): string | null {
    const row = this.sqlite
      .prepare('SELECT value FROM meta WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  public saveVaultSnapshot(snapshot: PersistedVaultSnapshot): void {
    this.transaction(() => {
      if (snapshot.vaultBalance !== null) {
        this.setMeta('last_vault_balance_units', String(toUnits(snapshot.vaultBalance)));
      }
      this.setMeta('last_vault_found', snapshot.walletFound ? '1' : '0');
      if (snapshot.walletDisplay) {
        this.setMeta('last_vault_display', snapshot.walletDisplay);
      }
      if (snapshot.accountUsername) {
        this.setMeta('last_account_username', snapshot.accountUsername);
      }
      if (snapshot.syncedAt) {
        this.setMeta('last_vault_synced_at', snapshot.syncedAt);
      }
    });
  }

  public getVaultSnapshot(): PersistedVaultSnapshot {
    const rawUnits = this.getMeta('last_vault_balance_units');
    const walletFound = this.getMeta('last_vault_found') === '1';
    return {
      vaultBalance: rawUnits !== null ? fromUnits(Number(rawUnits)) : null,
      walletFound,
      walletDisplay: this.getMeta('last_vault_display'),
      accountUsername: this.getMeta('last_account_username'),
      syncedAt: this.getMeta('last_vault_synced_at'),
    };
  }

  public saveMacroSnapshot(snapshot: unknown): void {
    this.setMeta('macro_telemetry_snapshot', JSON.stringify(snapshot));
  }

  public saveEconomyTelemetry(telemetry: unknown): void {
    this.setMeta('economy_telemetry_snapshot', JSON.stringify(telemetry));
  }

  public getEconomyTelemetry(): unknown | null {
    const raw = this.getMeta('economy_telemetry_snapshot');
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  public upsertEconomySnapshots(
    points: Array<{
      bucketKey: string;
      tsIso: string;
      estLabel: string;
      treasury: number;
      minerBank: number;
      goonbank: number;
      clodstreet: number;
      playerWallets: number;
      gameBanks: number;
      tax: number;
      totalSupply: number;
    }>,
    gameBanksBreakdown: Array<{ name: string; balance: number }>,
  ): void {
    if (points.length === 0) return;
    const banksJson = JSON.stringify(gameBanksBreakdown);
    const stmt = this.sqlite.prepare(
      `INSERT INTO economy_snapshots (
         bucket_key, ts_iso, est_label, treasury, miner_bank, goonbank, clodstreet,
         player_wallets, game_banks, tax, total_supply, game_banks_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         ts_iso = excluded.ts_iso,
         est_label = excluded.est_label,
         treasury = excluded.treasury,
         miner_bank = excluded.miner_bank,
         goonbank = excluded.goonbank,
         clodstreet = excluded.clodstreet,
         player_wallets = excluded.player_wallets,
         game_banks = excluded.game_banks,
         tax = excluded.tax,
         total_supply = excluded.total_supply,
         game_banks_json = excluded.game_banks_json`,
    );
    this.transaction(() => {
      for (const p of points) {
        stmt.run(
          p.bucketKey,
          p.tsIso,
          p.estLabel,
          p.treasury,
          p.minerBank,
          p.goonbank,
          p.clodstreet,
          p.playerWallets,
          p.gameBanks,
          p.tax,
          p.totalSupply,
          banksJson,
        );
      }
    });
  }

  public getEconomySnapshotHistory(limit = 120): Array<{
    bucketKey: string;
    tsIso: string;
    estLabel: string;
    treasury: number;
    minerBank: number;
    goonbank: number;
    clodstreet: number;
    playerWallets: number;
    gameBanks: number;
    tax: number;
    totalSupply: number;
  }> {
    const rows = this.sqlite
      .prepare(
        `SELECT bucket_key, ts_iso, est_label, treasury, miner_bank, goonbank, clodstreet,
                player_wallets, game_banks, tax, total_supply
         FROM economy_snapshots
         ORDER BY ts_iso DESC
         LIMIT ?`,
      )
      .all(limit) as Array<{
      bucket_key: string;
      ts_iso: string;
      est_label: string;
      treasury: number;
      miner_bank: number;
      goonbank: number;
      clodstreet: number;
      player_wallets: number;
      game_banks: number;
      tax: number;
      total_supply: number;
    }>;
    return rows.reverse().map((r) => ({
      bucketKey: r.bucket_key,
      tsIso: r.ts_iso,
      estLabel: r.est_label,
      treasury: Number(r.treasury),
      minerBank: Number(r.miner_bank),
      goonbank: Number(r.goonbank),
      clodstreet: Number(r.clodstreet),
      playerWallets: Number(r.player_wallets),
      gameBanks: Number(r.game_banks),
      tax: Number(r.tax),
      totalSupply: Number(r.total_supply),
    }));
  }

  public recordMacroSample(params: {
    bankSharePct: number;
    velocity24hPct: number;
    loanUtilPct: number;
    reserveRatio: number | null;
    idleBankSharePct?: number | null;
    vaultNetFlow5dPct?: number | null;
    combinedCreditHeatPct?: number | null;
    clodstreetBorrowedNotional?: number | null;
    clodstreetVolume24h?: number | null;
    realActivity24h?: number | null;
    clodstreetVaultBalance?: number | null;
    now?: Date;
  }): void {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const last = this.sqlite
      .prepare(`SELECT captured_at FROM macro_samples ORDER BY captured_at DESC LIMIT 1`)
      .get() as { captured_at: string } | undefined;
    if (last && now.getTime() - new Date(last.captured_at).getTime() < 15 * 60_000) {
      return;
    }
    this.sqlite
      .prepare(
        `INSERT INTO macro_samples (
           captured_at, bank_share_pct, velocity_24h_pct, loan_util_pct, reserve_ratio,
           idle_bank_share_pct, vault_net_flow_5d_pct, combined_credit_heat_pct,
           clodstreet_borrowed_notional, clodstreet_volume_24h, real_activity_24h, clodstreet_vault_balance
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        nowIso,
        params.bankSharePct,
        params.velocity24hPct,
        params.loanUtilPct,
        params.reserveRatio,
        params.idleBankSharePct ?? null,
        params.vaultNetFlow5dPct ?? null,
        params.combinedCreditHeatPct ?? null,
        params.clodstreetBorrowedNotional ?? null,
        params.clodstreetVolume24h ?? null,
        params.realActivity24h ?? null,
        params.clodstreetVaultBalance ?? null,
      );
    const pruneCutoff = new Date(now.getTime() - 21 * DAY_MS).toISOString();
    this.sqlite.prepare(`DELETE FROM macro_samples WHERE captured_at < ?`).run(pruneCutoff);
  }

  public getMacroSmoothedWindow(now: Date = new Date()): {
    bankSharePct: number;
    idleBankSharePct: number | null;
    velocity24hPct: number;
    loanUtilPct: number;
    reserveRatio: number | null;
    combinedCreditHeatPct: number | null;
    activityMomentumRatio: number | null;
    samplesCount: number;
  } | null {
    const cutoff5d = new Date(now.getTime() - 5 * DAY_MS).toISOString();
    const cutoff3d = new Date(now.getTime() - 3 * DAY_MS).toISOString();
    const cutoff14d = new Date(now.getTime() - 14 * DAY_MS).toISOString();
    const row5d = this.sqlite
      .prepare(
        `SELECT
           COUNT(*) AS cnt,
           AVG(bank_share_pct) AS avg_bank_share,
           AVG(idle_bank_share_pct) AS avg_idle_share,
           AVG(velocity_24h_pct) AS avg_velocity,
           AVG(loan_util_pct) AS avg_util,
           AVG(reserve_ratio) AS avg_reserve,
           AVG(combined_credit_heat_pct) AS avg_heat
         FROM macro_samples
         WHERE captured_at >= ?`,
      )
      .get(cutoff5d) as {
      cnt: number;
      avg_bank_share: number | null;
      avg_idle_share: number | null;
      avg_velocity: number | null;
      avg_util: number | null;
      avg_reserve: number | null;
      avg_heat: number | null;
    };
    const cnt = Number(row5d.cnt ?? 0);
    if (cnt <= 0) return null;

    const act3 = this.sqlite
      .prepare(
        `SELECT AVG(real_activity_24h) AS avg_act FROM macro_samples
         WHERE captured_at >= ? AND real_activity_24h IS NOT NULL`,
      )
      .get(cutoff3d) as { avg_act: number | null };
    const act14 = this.sqlite
      .prepare(
        `SELECT AVG(real_activity_24h) AS avg_act FROM macro_samples
         WHERE captured_at >= ? AND real_activity_24h IS NOT NULL`,
      )
      .get(cutoff14d) as { avg_act: number | null };
    const activityMomentumRatio =
      act3.avg_act !== null && act14.avg_act !== null && Number(act14.avg_act) > 0
        ? Number(act3.avg_act) / Number(act14.avg_act)
        : null;

    return {
      bankSharePct: Number(row5d.avg_bank_share ?? 0),
      idleBankSharePct: row5d.avg_idle_share !== null ? Number(row5d.avg_idle_share) : null,
      velocity24hPct: Number(row5d.avg_velocity ?? 0),
      loanUtilPct: Number(row5d.avg_util ?? 0),
      reserveRatio: row5d.avg_reserve !== null ? Number(row5d.avg_reserve) : null,
      combinedCreditHeatPct: row5d.avg_heat !== null ? Number(row5d.avg_heat) : null,
      activityMomentumRatio,
      samplesCount: cnt,
    };
  }

  public getVaultNetFlow5dPct(currentTotalDeposits: number, now: Date = new Date()): number {
    if (!Number.isFinite(currentTotalDeposits) || currentTotalDeposits <= 0) return 0;
    const cutoff5d = new Date(now.getTime() - 5 * DAY_MS).toISOString();
    const depRow = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(original_amount), 0) AS total
         FROM deposits
         WHERE source IN ('clod', 'manual') AND created_at >= ?`,
      )
      .get(cutoff5d) as { total: number };
    const wdRow = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM withdrawals
         WHERE status IN ('sent', 'completed') AND created_at >= ?`,
      )
      .get(cutoff5d) as { total: number };
    const dep5d = fromUnits(Number(depRow.total));
    const wd5d = fromUnits(Number(wdRow.total));
    // Positive = net outflow (leaving GoonBank -> hawkish); Negative = net inflow (hoarding -> dovish)
    return ((wd5d - dep5d) / currentTotalDeposits) * 100;
  }

  public getMacro24hTwap(now: Date = new Date()): {
    bankSharePct: number;
    velocity24hPct: number;
    loanUtilPct: number;
    reserveRatio: number | null;
    samplesCount: number;
  } | null {
    const cutoff = new Date(now.getTime() - 24 * 3600_000).toISOString();
    const row = this.sqlite
      .prepare(
        `SELECT
           COUNT(*) AS cnt,
           AVG(bank_share_pct) AS avg_bank_share,
           AVG(velocity_24h_pct) AS avg_velocity,
           AVG(loan_util_pct) AS avg_util,
           AVG(reserve_ratio) AS avg_reserve
         FROM macro_samples
         WHERE captured_at >= ?`,
      )
      .get(cutoff) as {
      cnt: number;
      avg_bank_share: number | null;
      avg_velocity: number | null;
      avg_util: number | null;
      avg_reserve: number | null;
    };
    const cnt = Number(row.cnt ?? 0);
    if (cnt <= 0) return null;
    return {
      bankSharePct: Number(row.avg_bank_share ?? 0),
      velocity24hPct: Number(row.avg_velocity ?? 0),
      loanUtilPct: Number(row.avg_util ?? 0),
      reserveRatio: row.avg_reserve !== null ? Number(row.avg_reserve) : null,
      samplesCount: cnt,
    };
  }

  public getEligibleRepaidLoanInterest(clodOwner: string): number {
    const row = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(lr.applied_interest), 0) AS total
         FROM loan_repayments lr
         JOIN loans l ON l.id = lr.loan_id
         WHERE l.clod_owner = ? AND l.status = 'repaid' AND l.defaulted_at IS NULL`,
      )
      .get(clodOwner) as { total: number } | undefined;
    return fromUnits(Number(row?.total ?? 0));
  }

  public getMacroSnapshot<T = unknown>(): T | null {
    const raw = this.getMeta('macro_telemetry_snapshot');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  public upsertKnownOwners(
    entries: Array<{ clodOwner: string; displayName: string; walletBalance?: number | null }>,
    now: Date = new Date(),
  ): void {
    if (entries.length === 0) return;
    const nowIso = now.toISOString();
    this.transaction(() => {
      const stmt = this.sqlite.prepare(
        `INSERT INTO known_owners (clod_owner, display_name, wallet_balance, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(clod_owner) DO UPDATE SET
           display_name = excluded.display_name,
           wallet_balance = COALESCE(excluded.wallet_balance, known_owners.wallet_balance),
           updated_at = excluded.updated_at`,
      );
      for (const item of entries) {
        if (item.clodOwner && item.displayName) {
          const balUnits =
            typeof item.walletBalance === 'number' && Number.isFinite(item.walletBalance)
              ? Math.round(item.walletBalance * MONEY_SCALE)
              : null;
          stmt.run(item.clodOwner, item.displayName, balUnits, nowIso);
        }
      }
    });
  }

  public getKnownOwnersMap(): Map<string, string> {
    const rows = this.sqlite
      .prepare('SELECT clod_owner, display_name FROM known_owners')
      .all() as Array<{ clod_owner: string; display_name: string }>;
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.clod_owner, r.display_name);
    }
    return map;
  }

  public getKnownOwnerWalletBalance(clodOwner: string): number | null {
    const row = this.sqlite
      .prepare('SELECT wallet_balance FROM known_owners WHERE clod_owner = ?')
      .get(clodOwner) as { wallet_balance: number | null } | undefined;
    if (!row || row.wallet_balance === null || row.wallet_balance === undefined) {
      return null;
    }
    return fromUnits(Number(row.wallet_balance));
  }

  /**
   * Detects if Clod Ledger underwent a genesis reset (max numeric entry ID dropped noticeably below
   * our previously observed high-water mark).
   */
  public checkAndAdvanceMaxEntryId(observedMaxNumericId: number): {
    genesisResetDetected: boolean;
    previousMaxId: number;
  } {
    if (!Number.isInteger(observedMaxNumericId) || observedMaxNumericId <= 0) {
      return { genesisResetDetected: false, previousMaxId: 0 };
    }
    return this.transaction(() => {
      const prevRaw = this.getMeta('max_numeric_entry_id');
      const prev = prevRaw ? Number(prevRaw) : 0;
      if (prev > 5 && observedMaxNumericId < prev - 2) {
        return { genesisResetDetected: true, previousMaxId: prev };
      }
      if (observedMaxNumericId > prev) {
        this.setMeta('max_numeric_entry_id', String(observedMaxNumericId));
      }
      return { genesisResetDetected: false, previousMaxId: prev };
    });
  }

  // ---- Durable Action Outbox Queue ----

  private mapQueuedActionRow(r: {
    id: string;
    clod_owner: string;
    action_type: QueuedActionType;
    amount: number;
    correlation_tag: string;
    withdrawal_request_id: string | null;
    status: QueuedActionStatus;
    attempts: number;
    last_error: string | null;
    clod_entry_id: string | null;
    created_at: string;
    updated_at: string;
  }): QueuedActionRecord {
    return {
      id: r.id,
      clodOwner: r.clod_owner,
      actionType: r.action_type,
      amount: fromUnits(Number(r.amount)),
      correlationTag: r.correlation_tag,
      withdrawalRequestId: r.withdrawal_request_id,
      status: r.status,
      attempts: Number(r.attempts),
      lastError: r.last_error,
      clodEntryId: r.clod_entry_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  public enqueueAction(params: {
    id: string;
    clodOwner: string;
    actionType: QueuedActionType;
    amount: number;
    correlationTag: string;
    withdrawalRequestId?: string | null;
    lastError?: string | null;
    now?: Date;
  }): QueuedActionRecord {
    const amountUnits = toUnits(params.amount);
    const nowIso = (params.now ?? new Date()).toISOString();
    this.sqlite
      .prepare(
        `INSERT INTO action_queue (
          id, clod_owner, action_type, amount, correlation_tag, withdrawal_request_id,
          status, attempts, last_error, clod_entry_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, NULL, ?, ?)`,
      )
      .run(
        params.id,
        params.clodOwner,
        params.actionType,
        amountUnits,
        params.correlationTag,
        params.withdrawalRequestId ?? null,
        params.lastError ?? null,
        nowIso,
        nowIso,
      );

    return {
      id: params.id,
      clodOwner: params.clodOwner,
      actionType: params.actionType,
      amount: fromUnits(amountUnits),
      correlationTag: params.correlationTag,
      withdrawalRequestId: params.withdrawalRequestId ?? null,
      status: 'queued',
      attempts: 0,
      lastError: params.lastError ?? null,
      clodEntryId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  public getPendingQueuedActions(): QueuedActionRecord[] {
    const rows = this.sqlite
      .prepare(
        `SELECT * FROM action_queue
         WHERE status = 'queued'
         ORDER BY created_at ASC`,
      )
      .all() as Array<Parameters<GoonBankDB['mapQueuedActionRow']>[0]>;
    return rows.map((r) => this.mapQueuedActionRow(r));
  }

  public getQueuedActions(clodOwner?: string, limit = 25): QueuedActionRecord[] {
    const rows = clodOwner
      ? (this.sqlite
          .prepare(
            `SELECT * FROM action_queue
             WHERE clod_owner = ?
             ORDER BY CASE status WHEN 'queued' THEN 0 ELSE 1 END, created_at DESC
             LIMIT ?`,
          )
          .all(clodOwner, limit) as Array<Parameters<GoonBankDB['mapQueuedActionRow']>[0]>)
      : (this.sqlite
          .prepare(
            `SELECT * FROM action_queue
             ORDER BY CASE status WHEN 'queued' THEN 0 ELSE 1 END, created_at DESC
             LIMIT ?`,
          )
          .all(limit) as Array<Parameters<GoonBankDB['mapQueuedActionRow']>[0]>);
    return rows.map((r) => this.mapQueuedActionRow(r));
  }

  public recordQueuedActionRetry(id: string, lastError: string, now: Date = new Date()): void {
    this.sqlite
      .prepare(
        `UPDATE action_queue
         SET attempts = attempts + 1, last_error = ?, updated_at = ?
         WHERE id = ? AND status = 'queued'`,
      )
      .run(lastError, now.toISOString(), id);
  }

  public markQueuedActionCompleted(
    id: string,
    clodEntryId: string,
    now: Date = new Date(),
  ): boolean {
    const res = this.sqlite
      .prepare(
        `UPDATE action_queue
         SET status = 'completed', clod_entry_id = ?, last_error = NULL, updated_at = ?
         WHERE id = ? AND status = 'queued'`,
      )
      .run(clodEntryId, now.toISOString(), id);
    return Number(res.changes) > 0;
  }

  public markQueuedActionFailed(
    id: string,
    reason: string,
    now: Date = new Date(),
  ): boolean {
    const row = this.sqlite
      .prepare('SELECT id, action_type, withdrawal_request_id, status FROM action_queue WHERE id = ?')
      .get(id) as
      | {
          id: string;
          action_type: QueuedActionType;
          withdrawal_request_id: string | null;
          status: QueuedActionStatus;
        }
      | undefined;

    if (!row || row.status !== 'queued') return false;

    this.sqlite
      .prepare(
        `UPDATE action_queue
         SET status = 'failed', last_error = ?, updated_at = ?
         WHERE id = ? AND status = 'queued'`,
      )
      .run(reason, now.toISOString(), id);

    if (row.action_type === 'withdraw' && row.withdrawal_request_id) {
      this.refundPendingWithdrawal(row.withdrawal_request_id);
    }
    return true;
  }

  public cancelQueuedAction(
    id: string,
    clodOwner: string,
    isAdmin: boolean,
    now: Date = new Date(),
  ): { ok: true } | { ok: false; status: number; error: string } {
    const row = this.sqlite
      .prepare(
        'SELECT id, clod_owner, action_type, withdrawal_request_id, status FROM action_queue WHERE id = ?',
      )
      .get(id) as
      | {
          id: string;
          clod_owner: string;
          action_type: QueuedActionType;
          withdrawal_request_id: string | null;
          status: QueuedActionStatus;
        }
      | undefined;

    if (!row) {
      return { ok: false, status: 404, error: 'Queued action not found' };
    }
    if (!isAdmin && row.clod_owner !== clodOwner) {
      return { ok: false, status: 403, error: 'Forbidden: cannot cancel another user action' };
    }
    if (row.status !== 'queued') {
      return { ok: false, status: 409, error: `Action is already ${row.status}` };
    }

    this.sqlite
      .prepare(
        `UPDATE action_queue
         SET status = 'cancelled', updated_at = ?
         WHERE id = ? AND status = 'queued'`,
      )
      .run(now.toISOString(), id);

    if (row.action_type === 'withdraw' && row.withdrawal_request_id) {
      this.refundPendingWithdrawal(row.withdrawal_request_id);
    }

    return { ok: true };
  }

  // ---- Incoming Entries (Deposits, Treasury Seeds, Loan Repayments & Garnishments) ----

  private hasProcessedEntryInternal(clodEntryId: string): boolean {
    const inDeposits = this.sqlite
      .prepare('SELECT 1 AS found FROM deposits WHERE clod_entry_id = ?')
      .get(clodEntryId);
    if (inDeposits) return true;

    const inSeeds = this.sqlite
      .prepare('SELECT 1 AS found FROM treasury_seeds WHERE clod_entry_id = ?')
      .get(clodEntryId);
    if (inSeeds) return true;

    const inRepayments = this.sqlite
      .prepare('SELECT 1 AS found FROM loan_repayments WHERE clod_entry_id = ?')
      .get(clodEntryId);
    return Boolean(inRepayments);
  }

  public insertDepositIfNew(params: {
    clodOwner: string;
    clodEntryId: string;
    amount: number;
    createdAt: string | number | Date;
  }): boolean {
    const units = toUnits(params.amount);
    if (units <= 0) return false;
    const createdAtIso = toIsoUtc(params.createdAt);

    return this.transaction(() => {
      if (this.hasProcessedEntryInternal(params.clodEntryId)) {
        return false;
      }
      const result = this.sqlite
        .prepare(
          `INSERT OR IGNORE INTO deposits (
            clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
          ) VALUES (?, ?, ?, ?, 'deposit', ?)`,
        )
        .run(params.clodOwner, params.clodEntryId, units, units, createdAtIso);
      return Number(result.changes) > 0;
    });
  }

  public insertInternalDeposit(params: {
    clodOwner: string;
    amount: number;
    createdAt: string | number | Date;
  }): boolean {
    const units = toUnits(params.amount);
    if (units <= 0) return false;
    const createdAtIso = toIsoUtc(params.createdAt);

    const result = this.sqlite
      .prepare(
        `INSERT INTO deposits (
          clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
        ) VALUES (?, NULL, ?, ?, 'deposit', ?)`,
      )
      .run(params.clodOwner, units, units, createdAtIso);
    return Number(result.changes) > 0;
  }

  public transferDepositsInternal(params: {
    fromOwner: string;
    toOwner: string;
    amount: number;
    fee: number;
    feeRecipient: string;
    order: WithdrawalOrder;
    now?: Date;
  }):
    | { ok: true; garnishedAmount: number; creditedAmount: number }
    | { ok: false; available: number; reason: string } {
    const amountUnits = toUnits(params.amount);
    const feeUnits = Math.max(0, toUnits(params.fee));
    const totalUnits = amountUnits + feeUnits;
    const nowDate = params.now ?? new Date();
    const nowIso = nowDate.toISOString();

    if (amountUnits <= 0) {
      return { ok: false, available: 0, reason: 'Transfer amount must be greater than 0' };
    }

    return this.transaction(() => {
      const recipRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.toOwner) as { total: number };
      if (Number(recipRow.total) <= 0) {
        return {
          ok: false,
          available: 0,
          reason: 'Recipient has no existing GoonBank deposits — send to their Clod wallet instead.',
        };
      }

      const senderRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.fromOwner) as { total: number };
      const senderTotalUnits = Number(senderRow.total);

      if (senderTotalUnits <= 0) {
        return {
          ok: false,
          available: 0,
          reason: 'You have no GoonBank deposits to send from.',
        };
      }

      const senderLoan = this.sqlite
        .prepare(
          `SELECT status, collateral_required
           FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active', 'pending')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END
           LIMIT 1`,
        )
        .get(params.fromOwner) as { status: LoanStatus; collateral_required: number } | undefined;

      if (senderLoan?.status === 'defaulted') {
        return {
          ok: false,
          available: 0,
          reason: 'Transfers from deposits are frozen due to an unpaid defaulted loan',
        };
      }

      const collateralLockUnits = senderLoan ? Number(senderLoan.collateral_required) : 0;
      const ccPledgeUnits = this.getCrossCollateralPledgedUnits(params.fromOwner);
      const totalLockUnits = collateralLockUnits + ccPledgeUnits;
      const withdrawableUnits = Math.max(0, senderTotalUnits - totalLockUnits);

      if (withdrawableUnits < totalUnits) {
        let reason = 'Insufficient funds';
        if (senderTotalUnits >= totalUnits && totalLockUnits > 0) {
          if (ccPledgeUnits > 0 && collateralLockUnits > 0) {
            reason = `Insufficient unlocked balance (${fromUnits(collateralLockUnits)} loan collateral + ${fromUnits(ccPledgeUnits)} ClodStreet cross-collateral locked)`;
          } else if (ccPledgeUnits > 0) {
            reason = `Insufficient unlocked balance (${fromUnits(ccPledgeUnits)} pledged as ClodStreet cross-collateral)`;
          } else {
            reason = `Insufficient unlocked balance (${fromUnits(collateralLockUnits)} locked as loan collateral)`;
          }
        }
        return { ok: false, available: fromUnits(withdrawableUnits), reason };
      }

      const orderClause = params.order === 'LIFO' ? 'created_at DESC, id DESC' : 'created_at ASC, id ASC';
      const lots = this.sqlite
        .prepare(
          `SELECT id, remaining_amount
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0
           ORDER BY ${orderClause}`,
        )
        .all(params.fromOwner) as Array<{ id: number; remaining_amount: number }>;

      let remainingToDeduct = totalUnits;
      const updateStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?',
      );

      for (const lot of lots) {
        if (remainingToDeduct <= 0) break;
        const availableInLot = Number(lot.remaining_amount);
        const take = Math.min(availableInLot, remainingToDeduct);
        if (take > 0) {
          updateStmt.run(take, lot.id);
          remainingToDeduct -= take;
        }
      }

      if (remainingToDeduct !== 0) {
        throw new Error(
          `Internal deposit transfer invariant violated for ${params.fromOwner}: undeducted remainder ${remainingToDeduct}`,
        );
      }

      let garnishedUnits = 0;
      let creditedUnits = amountUnits;

      const recipDefaultedLoan = this.sqlite
        .prepare(
          `SELECT * FROM loans
           WHERE clod_owner = ? AND status = 'defaulted'
           ORDER BY id ASC
           LIMIT 1`,
        )
        .get(params.toOwner) as RawLoanRow | undefined;

      if (recipDefaultedLoan) {
        const { updatedLoan } = this.accrueSingleLoanInternal(recipDefaultedLoan, nowDate);
        const remPrincipal = Number(updatedLoan.remaining_principal);
        const accInterest = Number(updatedLoan.accrued_interest);
        const totalOwed = remPrincipal + accInterest;

        if (totalOwed > 0) {
          const applyUnits = Math.min(amountUnits, totalOwed);
          const appliedInterestUnits = Math.min(applyUnits, accInterest);
          const appliedPrincipalUnits = applyUnits - appliedInterestUnits;
          const newAccInterest = accInterest - appliedInterestUnits;
          const newRemPrincipal = remPrincipal - appliedPrincipalUnits;
          const loanClosed = newAccInterest + newRemPrincipal === 0;

          if (loanClosed) {
            this.sqlite
              .prepare(
                `UPDATE loans
                 SET accrued_interest = 0, remaining_principal = 0, interest_carry = 0,
                     collateral_required = 0,
                     status = 'repaid', closed_at = ?, last_interest_at = ?
                 WHERE id = ?`,
              )
              .run(nowIso, nowIso, recipDefaultedLoan.id);
          } else {
            const nextCollateralUnits = this.computePostRepaymentCollateralUnits(
              recipDefaultedLoan,
              newRemPrincipal,
              DEFAULT_LOAN_CONFIG,
            );
            this.sqlite
              .prepare(
                `UPDATE loans
                 SET accrued_interest = ?, remaining_principal = ?, collateral_required = ?
                 WHERE id = ?`,
              )
              .run(newAccInterest, newRemPrincipal, nextCollateralUnits, recipDefaultedLoan.id);
          }

          this.sqlite
            .prepare(
              `INSERT INTO loan_repayments (
                loan_id, clod_entry_id, clod_owner, source, amount, applied_interest, applied_principal, created_at
              ) VALUES (?, NULL, ?, 'garnishment', ?, ?, ?, ?)`,
            )
            .run(
              recipDefaultedLoan.id,
              params.toOwner,
              applyUnits,
              appliedInterestUnits,
              appliedPrincipalUnits,
              nowIso,
            );

          garnishedUnits = applyUnits;
          creditedUnits = amountUnits - applyUnits;
        }
      }

      if (creditedUnits > 0) {
        this.sqlite
          .prepare(
            `INSERT INTO deposits (
              clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
            ) VALUES (?, NULL, ?, ?, 'deposit', ?)`,
          )
          .run(params.toOwner, creditedUnits, creditedUnits, nowIso);
      }

      if (feeUnits > 0) {
        this.sqlite
          .prepare(
            `INSERT INTO deposits (
              clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
            ) VALUES (?, NULL, ?, ?, 'deposit', ?)`,
          )
          .run(params.feeRecipient, feeUnits, feeUnits, nowIso);
      }

      return {
        ok: true,
        garnishedAmount: fromUnits(garnishedUnits),
        creditedAmount: fromUnits(creditedUnits),
      };
    });
  }

  public insertTreasurySeedIfNew(params: {
    clodOwner: string;
    clodEntryId: string;
    amount: number;
    memo?: string | null;
    createdAt: string | number | Date;
  }): boolean {
    const units = toUnits(params.amount);
    if (units <= 0) return false;
    const createdAtIso = toIsoUtc(params.createdAt);

    return this.transaction(() => {
      if (this.hasProcessedEntryInternal(params.clodEntryId)) {
        return false;
      }
      const result = this.sqlite
        .prepare(
          `INSERT OR IGNORE INTO treasury_seeds (
            clod_entry_id, clod_owner, amount, memo, created_at
          ) VALUES (?, ?, ?, ?, ?)`,
        )
        .run(params.clodEntryId, params.clodOwner, units, params.memo ?? null, createdAtIso);
      return Number(result.changes) > 0;
    });
  }

  /**
   * Atomically routes an incoming non-seed transfer to either:
   *  - 100% auto-garnishment if the sender has a DEFAULTED loan
   *  - Loan repayment if the sender has an ACTIVE loan and used a REPAY/LOAN memo
   *  - Normal savings deposit otherwise (or for any excess after paying off the loan in full)
   */
  public ingestIncomingTransfer(params: {
    clodOwner: string;
    clodEntryId: string;
    amount: number;
    isRepaymentMemo: boolean;
    createdAt: string | number | Date;
  }): IncomingTransferResult {
    const amountUnits = toUnits(params.amount);
    if (amountUnits <= 0) return { action: 'skip' };
    const createdAtIso = toIsoUtc(params.createdAt);

    return this.transaction(() => {
      if (this.hasProcessedEntryInternal(params.clodEntryId)) {
        return { action: 'skip' };
      }

      const openLoan = this.sqlite
        .prepare(
          `SELECT * FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END, id ASC
           LIMIT 1`,
        )
        .get(params.clodOwner) as RawLoanRow | undefined;

      const shouldApplyToLoan =
        openLoan && (openLoan.status === 'defaulted' || params.isRepaymentMemo);

      if (openLoan && shouldApplyToLoan) {
        // Accrue continuous interest up to the exact transfer timestamp before applying repayment.
        const { updatedLoan } = this.accrueSingleLoanInternal(openLoan, new Date(createdAtIso));
        const remPrincipal = Number(updatedLoan.remaining_principal);
        const accInterest = Number(updatedLoan.accrued_interest);
        const totalOwed = remPrincipal + accInterest;

        if (totalOwed > 0) {
          const applyUnits = Math.min(amountUnits, totalOwed);
          const appliedInterestUnits = Math.min(applyUnits, accInterest);
          const appliedPrincipalUnits = applyUnits - appliedInterestUnits;
          const newAccInterest = accInterest - appliedInterestUnits;
          const newRemPrincipal = remPrincipal - appliedPrincipalUnits;
          const loanClosed = newAccInterest + newRemPrincipal === 0;

          if (loanClosed) {
            this.sqlite
              .prepare(
                `UPDATE loans
                 SET accrued_interest = 0, remaining_principal = 0, interest_carry = 0,
                     collateral_required = 0,
                     status = 'repaid', closed_at = ?, last_interest_at = ?
                 WHERE id = ?`,
              )
              .run(createdAtIso, createdAtIso, openLoan.id);
          } else {
            const nextCollateralUnits = this.computePostRepaymentCollateralUnits(
              openLoan,
              newRemPrincipal,
              DEFAULT_LOAN_CONFIG,
            );
            this.sqlite
              .prepare(
                `UPDATE loans
                 SET accrued_interest = ?, remaining_principal = ?, collateral_required = ?
                 WHERE id = ?`,
              )
              .run(newAccInterest, newRemPrincipal, nextCollateralUnits, openLoan.id);
          }

          const source = openLoan.status === 'defaulted' ? 'garnishment' : 'repayment';
          this.sqlite
            .prepare(
              `INSERT INTO loan_repayments (
                loan_id, clod_entry_id, clod_owner, source, amount, applied_interest, applied_principal, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              openLoan.id,
              params.clodEntryId,
              params.clodOwner,
              source,
              applyUnits,
              appliedInterestUnits,
              appliedPrincipalUnits,
              createdAtIso,
            );

          const excessUnits = amountUnits - applyUnits;
          if (excessUnits > 0) {
            // Credit any overpayment above total owed as a normal deposit (clod_entry_id already tracked on loan_repayments).
            this.sqlite
              .prepare(
                `INSERT INTO deposits (
                  clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
                ) VALUES (?, NULL, ?, ?, 'deposit', ?)`,
              )
              .run(params.clodOwner, excessUnits, excessUnits, createdAtIso);
          }

          return {
            action: openLoan.status === 'defaulted' ? 'garnished' : 'repaid',
            loanId: Number(openLoan.id),
            applied: fromUnits(applyUnits),
            appliedInterest: fromUnits(appliedInterestUnits),
            appliedPrincipal: fromUnits(appliedPrincipalUnits),
            excessDeposited: fromUnits(excessUnits),
            loanClosed,
          };
        }
      }

      this.sqlite
        .prepare(
          `INSERT INTO deposits (
            clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
          ) VALUES (?, ?, ?, ?, 'deposit', ?)`,
        )
        .run(params.clodOwner, params.clodEntryId, amountUnits, amountUnits, createdAtIso);

      return { action: 'deposited', amount: fromUnits(amountUnits) };
    });
  }

  private computePostRepaymentCollateralUnits(
    loan: RawLoanRow,
    newRemainingPrincipalUnits: number,
    loanConfig: LoanConfig,
  ): number {
    const existingCol = Number(loan.collateral_required);
    if (newRemainingPrincipalUnits <= 0 || existingCol <= 0 || loan.status === 'defaulted') {
      return 0;
    }
    const credit = this.getGoonScore(loan.clod_owner, loanConfig);
    const uncolCapUnits = toUnits(credit.tier.uncollateralizedCap);
    const origRatioMult = existingCol > 0 ? Number(loan.principal) / existingCol : credit.tier.collateralMultiplier;
    const effectiveMult = Math.max(1, credit.tier.collateralMultiplier, origRatioMult);
    const recalc =
      newRemainingPrincipalUnits <= uncolCapUnits
        ? 0
        : Math.ceil(newRemainingPrincipalUnits / effectiveMult);
    return Math.max(0, Math.min(existingCol, recalc));
  }

  public getMaxDepositRepayment(
    clodOwner: string,
    loanConfig: LoanConfig,
    now: Date = new Date(),
  ): {
    totalDeposits: number;
    collateralLocked: number;
    unlockedDeposits: number;
    totalOwed: number;
    canPayFull: boolean;
    maxAmount: number;
  } | null {
    const openLoan = this.sqlite
      .prepare(
        `SELECT * FROM loans
         WHERE clod_owner = ? AND status IN ('defaulted', 'active')
         ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END, id ASC
         LIMIT 1`,
      )
      .get(clodOwner) as RawLoanRow | undefined;
    if (!openLoan) return null;

    const depRow = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(remaining_amount), 0) AS total
         FROM deposits
         WHERE clod_owner = ? AND remaining_amount > 0`,
      )
      .get(clodOwner) as { total: number };
    const totalDepUnits = Number(depRow.total);
    const ccPledgedUnits = this.getCrossCollateralPledgedUnits(clodOwner);
    const availableDepUnits = Math.max(0, totalDepUnits - ccPledgedUnits);

    // Estimate current accrued interest up to now without mutating
    const remPrincipal = Number(openLoan.remaining_principal);
    const accInterest = Number(openLoan.accrued_interest);
    const totalOwedUnits = remPrincipal + accInterest;
    const colUnits = Math.min(totalDepUnits, Number(openLoan.collateral_required));
    const unlockedUnits = Math.max(0, totalDepUnits - colUnits - ccPledgedUnits);

    if (totalOwedUnits <= 0 || availableDepUnits <= 0) {
      return {
        totalDeposits: fromUnits(totalDepUnits),
        collateralLocked: fromUnits(colUnits),
        unlockedDeposits: fromUnits(unlockedUnits),
        totalOwed: fromUnits(totalOwedUnits),
        canPayFull: totalOwedUnits === 0,
        maxAmount: 0,
      };
    }

    // Full payoff unlocks 100% of loan collateral, while preserving Cross-Collateral-pledged deposits!
    if (availableDepUnits >= totalOwedUnits) {
      return {
        totalDeposits: fromUnits(totalDepUnits),
        collateralLocked: fromUnits(colUnits),
        unlockedDeposits: fromUnits(unlockedUnits),
        totalOwed: fromUnits(totalOwedUnits),
        canPayFull: true,
        maxAmount: fromUnits(totalOwedUnits),
      };
    }

    // Partial repayment from deposits: remaining non-XC deposits after paying A must cover post-repayment collateral!
    if (openLoan.status === 'defaulted' || Number(openLoan.collateral_required) <= 0) {
      return {
        totalDeposits: fromUnits(totalDepUnits),
        collateralLocked: fromUnits(colUnits),
        unlockedDeposits: fromUnits(unlockedUnits),
        totalOwed: fromUnits(totalOwedUnits),
        canPayFull: false,
        maxAmount: fromUnits(availableDepUnits),
      };
    }

    let lo = 0;
    let hi = Math.min(availableDepUnits, totalOwedUnits - 1);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const appliedPrincipal = Math.max(0, mid - accInterest);
      const newRemPrincipal = Math.max(0, remPrincipal - appliedPrincipal);
      const reqCol = this.computePostRepaymentCollateralUnits(openLoan, newRemPrincipal, loanConfig);
      if (availableDepUnits - mid >= reqCol) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }

    void now;
    return {
      totalDeposits: fromUnits(totalDepUnits),
      collateralLocked: fromUnits(colUnits),
      unlockedDeposits: fromUnits(unlockedUnits),
      totalOwed: fromUnits(totalOwedUnits),
      canPayFull: false,
      maxAmount: fromUnits(lo),
    };
  }

  public repayLoanFromDeposits(params: {
    clodOwner: string;
    amount?: number;
    payFull?: boolean;
    order: WithdrawalOrder;
    loanConfig: LoanConfig;
    now?: Date;
  }):
    | {
        ok: true;
        loanId: number;
        applied: number;
        appliedInterest: number;
        appliedPrincipal: number;
        remainingOwed: number;
        newCollateralRequired: number;
        loanClosed: boolean;
      }
    | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();

    return this.transaction(() => {
      const openLoan = this.sqlite
        .prepare(
          `SELECT * FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END, id ASC
           LIMIT 1`,
        )
        .get(params.clodOwner) as RawLoanRow | undefined;

      if (!openLoan) {
        return { ok: false as const, error: 'You do not have an active or defaulted loan to repay' };
      }

      // Accrue continuous interest up to exact repayment timestamp
      const { updatedLoan } = this.accrueSingleLoanInternal(openLoan, now);
      const remPrincipal = Number(updatedLoan.remaining_principal);
      const accInterest = Number(updatedLoan.accrued_interest);
      const totalOwedUnits = remPrincipal + accInterest;
      if (totalOwedUnits <= 0) {
        return { ok: false as const, error: 'Your loan balance is already zero' };
      }

      const depRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.clodOwner) as { total: number };
      const totalDepUnits = Number(depRow.total);
      const ccPledgedUnits = this.getCrossCollateralPledgedUnits(params.clodOwner);
      const availableDepUnits = Math.max(0, totalDepUnits - ccPledgedUnits);

      const requestedUnits = params.payFull ? totalOwedUnits : toUnits(params.amount ?? 0);
      if (requestedUnits <= 0) {
        return { ok: false as const, error: 'Enter a valid repayment amount' };
      }

      const applyUnits = Math.min(requestedUnits, totalOwedUnits);
      if (availableDepUnits < applyUnits) {
        const ccDetail =
          ccPledgedUnits > 0
            ? ` (${fromUnits(ccPledgedUnits)} pledged as ClodStreet cross-collateral cannot be spent)`
            : '';
        return {
          ok: false as const,
          error: `Insufficient GoonBank deposits (need ${fromUnits(applyUnits)}, have ${fromUnits(availableDepUnits)} available${ccDetail})`,
        };
      }

      const appliedInterestUnits = Math.min(applyUnits, accInterest);
      const appliedPrincipalUnits = applyUnits - appliedInterestUnits;
      const newAccInterest = accInterest - appliedInterestUnits;
      const newRemPrincipal = remPrincipal - appliedPrincipalUnits;
      const loanClosed = newAccInterest + newRemPrincipal === 0;
      const newCollateralUnits = loanClosed
        ? 0
        : this.computePostRepaymentCollateralUnits(updatedLoan, newRemPrincipal, params.loanConfig);

      // Collateral guardrail on partial deposit repayment:
      // Remaining non-XC deposits must still cover required collateral for the remaining loan balance!
      if (!loanClosed && availableDepUnits - applyUnits < newCollateralUnits) {
        const cap = this.getMaxDepositRepayment(params.clodOwner, params.loanConfig, now);
        const maxHint = cap ? cap.maxAmount : 0;
        return {
          ok: false as const,
          error: `Cannot reduce deposits below required collateral (${fromUnits(newCollateralUnits)} needed for remaining loan${ccPledgedUnits > 0 ? ` + ${fromUnits(ccPledgedUnits)} cross-collateral` : ''}). Max partial repayment from deposits: ${maxHint.toLocaleString('en-US')}.`,
        };
      }

      // Deduct deposit lots using bank LIFO/FIFO order (preserves 24h matured lots under LIFO)
      const orderClause = params.order === 'LIFO' ? 'created_at DESC, id DESC' : 'created_at ASC, id ASC';
      const lots = this.sqlite
        .prepare(
          `SELECT id, remaining_amount
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0
           ORDER BY ${orderClause}`,
        )
        .all(params.clodOwner) as Array<{ id: number; remaining_amount: number }>;

      let remainingToDeduct = applyUnits;
      const updateDepStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?',
      );
      for (const lot of lots) {
        if (remainingToDeduct <= 0) break;
        const avail = Number(lot.remaining_amount);
        const take = Math.min(avail, remainingToDeduct);
        if (take > 0) {
          updateDepStmt.run(take, lot.id);
          remainingToDeduct -= take;
        }
      }
      if (remainingToDeduct !== 0) {
        throw new Error(`Deposit repayment invariant violated for ${params.clodOwner}`);
      }

      if (loanClosed) {
        this.sqlite
          .prepare(
            `UPDATE loans
             SET accrued_interest = 0, remaining_principal = 0, interest_carry = 0,
                 collateral_required = 0, status = 'repaid', closed_at = ?, last_interest_at = ?
             WHERE id = ?`,
          )
          .run(nowIso, nowIso, updatedLoan.id);
      } else {
        this.sqlite
          .prepare(
            `UPDATE loans
             SET accrued_interest = ?, remaining_principal = ?, collateral_required = ?
             WHERE id = ?`,
          )
          .run(newAccInterest, newRemPrincipal, newCollateralUnits, updatedLoan.id);
      }

      const source = updatedLoan.status === 'defaulted' ? 'garnishment' : 'repayment';
      this.sqlite
        .prepare(
          `INSERT INTO loan_repayments (
            loan_id, clod_entry_id, clod_owner, source, amount, applied_interest, applied_principal, created_at
          ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          updatedLoan.id,
          params.clodOwner,
          source,
          applyUnits,
          appliedInterestUnits,
          appliedPrincipalUnits,
          nowIso,
        );

      return {
        ok: true as const,
        loanId: Number(updatedLoan.id),
        applied: fromUnits(applyUnits),
        appliedInterest: fromUnits(appliedInterestUnits),
        appliedPrincipal: fromUnits(appliedPrincipalUnits),
        remainingOwed: fromUnits(newAccInterest + newRemPrincipal),
        newCollateralRequired: fromUnits(newCollateralUnits),
        loanClosed,
      };
    });
  }

  public getDepositsByOwner(clodOwner: string): DepositRow[] {
    const rows = this.sqlite
      .prepare(
        `SELECT id, clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
         FROM deposits
         WHERE clod_owner = ?
         ORDER BY created_at ASC, id ASC`,
      )
      .all(clodOwner) as unknown as DepositRow[];

    return rows.map((r) => ({
      ...r,
      id: Number(r.id),
      original_amount: fromUnits(Number(r.original_amount)),
      remaining_amount: fromUnits(Number(r.remaining_amount)),
    }));
  }

  // ---- Withdrawals ----

  public hasWithdrawal(clodRequestId: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM withdrawals WHERE clod_request_id = ?')
      .get(clodRequestId) as { found: number } | undefined;
    return Boolean(row);
  }

  public getPendingWithdrawals(): WithdrawalRow[] {
    const rows = this.sqlite
      .prepare(
        `SELECT clod_request_id, clod_owner, amount, status, created_at
         FROM withdrawals
         WHERE status = 'pending'
         ORDER BY created_at ASC`,
      )
      .all() as unknown as WithdrawalRow[];

    return rows.map((r) => ({
      ...r,
      amount: fromUnits(Number(r.amount)),
    }));
  }

  public reserveWithdrawal(params: {
    clodRequestId: string;
    clodOwner: string;
    amount: number;
    order: WithdrawalOrder;
    createdAt: string | number | Date;
  }): ReserveWithdrawalResult {
    const amountUnits = toUnits(params.amount);
    const createdAtIso = toIsoUtc(params.createdAt);

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT clod_request_id FROM withdrawals WHERE clod_request_id = ?')
        .get(params.clodRequestId);
      if (existing) {
        return { action: 'skip' };
      }

      const sumRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.clodOwner) as { total: number };
      const totalUnits = Number(sumRow.total);

      // Enforce collateral locks and default freezes on withdrawals.
      const openLoan = this.sqlite
        .prepare(
          `SELECT status, collateral_required
           FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active', 'pending')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END
           LIMIT 1`,
        )
        .get(params.clodOwner) as { status: LoanStatus; collateral_required: number } | undefined;

      if (openLoan?.status === 'defaulted') {
        this.sqlite
          .prepare(
            `INSERT INTO withdrawals (clod_request_id, clod_owner, amount, status, created_at)
             VALUES (?, ?, ?, 'rejected', ?)`,
          )
          .run(params.clodRequestId, params.clodOwner, amountUnits, createdAtIso);
        return {
          action: 'rejected',
          available: 0,
          reason: 'Withdrawals frozen due to unpaid defaulted loan',
        };
      }

      const collateralLockUnits = openLoan ? Number(openLoan.collateral_required) : 0;
      const ccPledgeUnits = this.getCrossCollateralPledgedUnits(params.clodOwner);
      const totalLockUnits = collateralLockUnits + ccPledgeUnits;
      const withdrawableUnits = Math.max(0, totalUnits - totalLockUnits);

      if (amountUnits <= 0 || withdrawableUnits < amountUnits) {
        this.sqlite
          .prepare(
            `INSERT INTO withdrawals (clod_request_id, clod_owner, amount, status, created_at)
             VALUES (?, ?, ?, 'rejected', ?)`,
          )
          .run(params.clodRequestId, params.clodOwner, amountUnits, createdAtIso);
        let reason = 'Insufficient funds';
        if (totalUnits >= amountUnits && totalLockUnits > 0) {
          if (ccPledgeUnits > 0 && collateralLockUnits > 0) {
            reason = `Insufficient unlocked balance (${fromUnits(collateralLockUnits)} loan collateral + ${fromUnits(ccPledgeUnits)} ClodStreet cross-collateral locked)`;
          } else if (ccPledgeUnits > 0) {
            reason = `Insufficient unlocked balance (${fromUnits(ccPledgeUnits)} pledged as ClodStreet cross-collateral)`;
          } else {
            reason = `Insufficient unlocked balance (${fromUnits(collateralLockUnits)} locked as loan collateral)`;
          }
        }
        return { action: 'rejected', available: fromUnits(withdrawableUnits), reason };
      }

      const orderClause = params.order === 'LIFO' ? 'created_at DESC, id DESC' : 'created_at ASC, id ASC';
      const lots = this.sqlite
        .prepare(
          `SELECT id, remaining_amount
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0
           ORDER BY ${orderClause}`,
        )
        .all(params.clodOwner) as Array<{ id: number; remaining_amount: number }>;

      let remainingToDeduct = amountUnits;
      const deductedLots: Array<{ depositId: number; amountUnits: number }> = [];
      const updateStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?',
      );

      for (const lot of lots) {
        if (remainingToDeduct <= 0) break;
        const availableInLot = Number(lot.remaining_amount);
        const take = Math.min(availableInLot, remainingToDeduct);
        if (take > 0) {
          updateStmt.run(take, lot.id);
          deductedLots.push({ depositId: Number(lot.id), amountUnits: take });
          remainingToDeduct -= take;
        }
      }

      if (remainingToDeduct !== 0) {
        throw new Error(
          `Withdrawal ledger invariant violated for ${params.clodOwner}: undeducted remainder ${remainingToDeduct}`,
        );
      }

      this.sqlite
        .prepare(
          `INSERT INTO withdrawals (clod_request_id, clod_owner, amount, status, created_at)
           VALUES (?, ?, ?, 'pending', ?)`,
        )
        .run(params.clodRequestId, params.clodOwner, amountUnits, createdAtIso);

      return { action: 'reserved', deductedLots };
    });
  }

  public markWithdrawalCompleted(clodRequestId: string, clodEntryId?: string | null): boolean {
    const res = this.sqlite
      .prepare(
        `UPDATE withdrawals
         SET status = 'completed',
             clod_entry_id = COALESCE(?, clod_entry_id)
         WHERE clod_request_id = ? AND status = 'pending'`,
      )
      .run(clodEntryId ?? null, clodRequestId);
    return Number(res.changes) > 0;
  }

  /**
   * Restores deducted deposit lots and removes a 'pending' withdrawal record so an open
   * Clod /request can be cleanly retried on a future poll (e.g. after temporary vault shortfall).
   */
  public releasePendingWithdrawalForRetry(
    clodRequestId: string,
    deductedLots?: Array<{ depositId: number; amountUnits: number }>,
  ): boolean {
    return this.transaction(() => {
      const refunded = this.refundPendingWithdrawalInternal(clodRequestId, deductedLots);
      if (!refunded) return false;
      this.sqlite.prepare('DELETE FROM withdrawals WHERE clod_request_id = ?').run(clodRequestId);
      return true;
    });
  }

  public getClaimedOutgoingEntryIds(): Set<string> {
    const ids = new Set<string>();
    const queries = [
      `SELECT clod_entry_id AS id FROM withdrawals WHERE clod_entry_id IS NOT NULL`,
      `SELECT clod_entry_id AS id FROM action_queue WHERE clod_entry_id IS NOT NULL`,
      `SELECT clod_entry_id AS id FROM interest_payouts WHERE clod_entry_id IS NOT NULL`,
      `SELECT settlement_entry_id AS id FROM bonds WHERE settlement_entry_id IS NOT NULL`,
      `SELECT clod_entry_id AS id FROM wealth_tax_runs`,
    ];
    for (const sql of queries) {
      const rows = this.sqlite.prepare(sql).all() as Array<{ id: string }>;
      for (const r of rows) {
        if (r.id) ids.add(String(r.id));
      }
    }
    return ids;
  }

  private refundPendingWithdrawalInternal(
    clodRequestId: string,
    deductedLots?: Array<{ depositId: number; amountUnits: number }>,
  ): boolean {
    const row = this.sqlite
      .prepare(
        `SELECT clod_request_id, clod_owner, amount, status, created_at
         FROM withdrawals
         WHERE clod_request_id = ?`,
      )
      .get(clodRequestId) as WithdrawalRow | undefined;

    if (!row || row.status !== 'pending') {
      return false;
    }

    this.sqlite
      .prepare(`UPDATE withdrawals SET status = 'rejected' WHERE clod_request_id = ?`)
      .run(clodRequestId);

    if (deductedLots && deductedLots.length > 0) {
      const restoreStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount + ? WHERE id = ?',
      );
      for (const lot of deductedLots) {
        restoreStmt.run(lot.amountUnits, lot.depositId);
      }
    } else {
      let toRestore = Number(row.amount);
      const candidates = this.sqlite
        .prepare(
          `SELECT id, original_amount, remaining_amount
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount < original_amount
           ORDER BY created_at DESC, id DESC`,
        )
        .all(row.clod_owner) as Array<{
        id: number;
        original_amount: number;
        remaining_amount: number;
      }>;
      const restoreStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount + ? WHERE id = ?',
      );
      for (const lot of candidates) {
        if (toRestore <= 0) break;
        const capacity = Number(lot.original_amount) - Number(lot.remaining_amount);
        const putBack = Math.min(capacity, toRestore);
        if (putBack > 0) {
          restoreStmt.run(putBack, lot.id);
          toRestore -= putBack;
        }
      }
      if (toRestore > 0) {
        this.sqlite
          .prepare(
            `INSERT INTO deposits (clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at)
             VALUES (?, NULL, ?, ?, 'deposit', ?)`,
          )
          .run(row.clod_owner, toRestore, toRestore, row.created_at);
      }
    }

    return true;
  }

  public refundPendingWithdrawal(
    clodRequestId: string,
    deductedLots?: Array<{ depositId: number; amountUnits: number }>,
  ): boolean {
    return this.transaction(() => this.refundPendingWithdrawalInternal(clodRequestId, deductedLots));
  }

  // ---- Loans ----

  public hasLoanRequest(clodRequestId: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM loans WHERE clod_request_id = ?')
      .get(clodRequestId);
    return Boolean(row);
  }

  public getPendingLoans(): LoanRecord[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM loans WHERE status = 'pending' ORDER BY created_at ASC`)
      .all() as unknown as RawLoanRow[];
    return rows.map(mapLoanRow);
  }

  public getOpenLoanByOwner(clodOwner: string): LoanRecord | null {
    const row = this.sqlite
      .prepare(
        `SELECT * FROM loans
         WHERE clod_owner = ? AND status IN ('defaulted', 'active', 'pending')
         ORDER BY CASE status WHEN 'defaulted' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, id ASC
         LIMIT 1`,
      )
      .get(clodOwner) as RawLoanRow | undefined;
    return row ? mapLoanRow(row) : null;
  }

  public getLoansByOwner(clodOwner: string, limit = 25): LoanRecord[] {
    const rows = this.sqlite
      .prepare(
        `SELECT
           l.*,
           COALESCE((SELECT SUM(r.applied_interest) FROM loan_repayments r WHERE r.loan_id = l.id), 0) AS interest_paid_units,
           COALESCE((SELECT SUM(r.amount) FROM loan_repayments r WHERE r.loan_id = l.id), 0) AS total_repaid_units
         FROM loans l
         WHERE l.clod_owner = ?
         ORDER BY
           CASE l.status
             WHEN 'defaulted' THEN 0
             WHEN 'active' THEN 1
             WHEN 'pending' THEN 2
             WHEN 'repaid' THEN 3
             ELSE 4
           END,
           l.created_at DESC, l.id DESC
         LIMIT ?`,
      )
      .all(clodOwner, limit) as unknown as RawLoanRow[];
    return rows.map(mapLoanRow);
  }

  public getLoanDetail(loanId: number): LoanDetailRecord | null {
    if (!Number.isInteger(loanId) || loanId <= 0) return null;
    const row = this.sqlite
      .prepare('SELECT * FROM loans WHERE id = ?')
      .get(loanId) as RawLoanRow | undefined;
    if (!row) return null;

    const loan = mapLoanRow(row);
    const repRows = this.sqlite
      .prepare(
        `SELECT id, loan_id, clod_entry_id, clod_owner, source, amount, applied_interest, applied_principal, created_at
         FROM loan_repayments
         WHERE loan_id = ?
         ORDER BY created_at DESC, id DESC`,
      )
      .all(loanId) as Array<{
      id: number;
      loan_id: number;
      clod_entry_id: string | null;
      clod_owner: string;
      source: 'repayment' | 'garnishment' | 'collateral_seizure';
      amount: number;
      applied_interest: number;
      applied_principal: number;
      created_at: string;
    }>;

    const intRows = this.sqlite
      .prepare(
        `SELECT run_date, loan_id, rate_bps, interest_added, executed_at
         FROM loan_interest_runs
         WHERE loan_id = ?
         ORDER BY run_date DESC`,
      )
      .all(loanId) as Array<{
      run_date: string;
      loan_id: number;
      rate_bps: number;
      interest_added: number;
      executed_at: string;
    }>;

    const baseUnits = Number(row.remaining_principal) + Number(row.accrued_interest);
    const isAccruing = loan.status === 'active' || loan.status === 'defaulted';
    const rateBps =
      loan.status === 'defaulted' ? Number(row.default_daily_rate_bps) : Number(row.daily_rate_bps);
    const next24hInterestUnits =
      isAccruing && baseUnits > 0 ? Math.max(1, Math.round((baseUnits * rateBps) / 10_000)) : 0;
    const nextHourInterestUnits =
      isAccruing && baseUnits > 0
        ? Math.round(baseUnits * Math.expm1((1 / 24) * Math.log1p(rateBps / 10_000)))
        : 0;

    const totalRepaidUnits = repRows.reduce((sum, r) => sum + Number(r.amount), 0);
    const interestPaidUnits = repRows.reduce((sum, r) => sum + Number(r.applied_interest), 0);

    return {
      ...loan,
      interestPaid: fromUnits(interestPaidUnits),
      nextMidnightInterest: fromUnits(next24hInterestUnits),
      next24hInterest: fromUnits(next24hInterestUnits),
      nextHourInterest: fromUnits(nextHourInterestUnits),
      totalRepaid: fromUnits(totalRepaidUnits),
      repayments: repRows.map((r) => ({
        id: Number(r.id),
        loanId: Number(r.loan_id),
        clodEntryId: r.clod_entry_id,
        clodOwner: r.clod_owner,
        source: r.source,
        amount: fromUnits(Number(r.amount)),
        appliedInterest: fromUnits(Number(r.applied_interest)),
        appliedPrincipal: fromUnits(Number(r.applied_principal)),
        createdAt: r.created_at,
      })),
      interestHistory: intRows.map((r) => ({
        runDate: r.run_date,
        loanId: Number(r.loan_id),
        rateBps: Number(r.rate_bps),
        interestAdded: fromUnits(Number(r.interest_added)),
        executedAt: r.executed_at,
      })),
    };
  }

  public getAllLoans(limit = 50): LoanRecord[] {
    const rows = this.sqlite
      .prepare(
        `SELECT
           l.*,
           COALESCE((SELECT SUM(r.applied_interest) FROM loan_repayments r WHERE r.loan_id = l.id), 0) AS interest_paid_units,
           COALESCE((SELECT SUM(r.amount) FROM loan_repayments r WHERE r.loan_id = l.id), 0) AS total_repaid_units
         FROM loans l
         ORDER BY
           CASE l.status
             WHEN 'defaulted' THEN 0
             WHEN 'active' THEN 1
             WHEN 'pending' THEN 2
             WHEN 'repaid' THEN 3
             ELSE 4
           END,
           l.created_at DESC, l.id DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as RawLoanRow[];
    return rows.map(mapLoanRow);
  }

  public getGoonScore(
    clodOwner: string,
    baseLoanConfig: LoanConfig,
    now: Date = new Date(),
    rateContext?: LoanRateContext,
  ): GoonScoreProfile {
    const rows = this.sqlite
      .prepare(
        `SELECT
           l.id,
           l.status,
           l.disbursed_at,
           l.closed_at,
           l.defaulted_at,
           COALESCE(
             (SELECT SUM(r.applied_interest) FROM loan_repayments r WHERE r.loan_id = l.id),
             0
           ) AS interest_paid_units
         FROM loans l
         WHERE l.clod_owner = ?
         ORDER BY COALESCE(l.closed_at, l.created_at) ASC, l.id ASC`,
      )
      .all(clodOwner) as Array<{
      id: number;
      status: string;
      disbursed_at: string | null;
      closed_at: string | null;
      defaulted_at: string | null;
      interest_paid_units: number;
    }>;

    const eventRows = this.sqlite
      .prepare(
        `SELECT event_type, points_delta, created_at, detail
         FROM credit_events
         WHERE clod_owner = ?
         ORDER BY created_at ASC, id ASC`,
      )
      .all(clodOwner) as Array<{
      event_type: CreditEventType;
      points_delta: number;
      created_at: string;
      detail: string | null;
    }>;

    return computeGoonScore(
      rows.map((r) => ({
        id: Number(r.id),
        status: r.status,
        disbursedAt: r.disbursed_at,
        closedAt: r.closed_at,
        defaultedAt: r.defaulted_at,
        interestPaid: fromUnits(Number(r.interest_paid_units)),
      })),
      baseLoanConfig,
      eventRows.map((e) => ({
        eventType: e.event_type,
        pointsDelta: Number(e.points_delta),
        createdAt: e.created_at,
        detail: e.detail,
      })),
      now,
      rateContext,
    );
  }

  public getLoanRepaymentGoonScorePreview(
    clodOwner: string,
    baseLoanConfig: LoanConfig,
    now: Date = new Date(),
  ): LoanRepaymentGoonScorePreview | null {
    const openLoan = this.getOpenLoanByOwner(clodOwner);
    if (!openLoan) return null;

    const rows = this.sqlite
      .prepare(
        `SELECT
           l.id,
           l.status,
           l.disbursed_at,
           l.closed_at,
           l.defaulted_at,
           COALESCE(
             (SELECT SUM(r.applied_interest) FROM loan_repayments r WHERE r.loan_id = l.id),
             0
           ) AS interest_paid_units
         FROM loans l
         WHERE l.clod_owner = ?
         ORDER BY COALESCE(l.closed_at, l.created_at) ASC, l.id ASC`,
      )
      .all(clodOwner) as Array<{
      id: number;
      status: string;
      disbursed_at: string | null;
      closed_at: string | null;
      defaulted_at: string | null;
      interest_paid_units: number;
    }>;

    const eventRows = this.sqlite
      .prepare(
        `SELECT event_type, points_delta, created_at, detail
         FROM credit_events
         WHERE clod_owner = ?
         ORDER BY created_at ASC, id ASC`,
      )
      .all(clodOwner) as Array<{
      event_type: CreditEventType;
      points_delta: number;
      created_at: string;
      detail: string | null;
    }>;

    return previewLoanRepaymentGoonScore({
      loans: rows.map((r) => ({
        id: Number(r.id),
        status: r.status,
        disbursedAt: r.disbursed_at,
        closedAt: r.closed_at,
        defaultedAt: r.defaulted_at,
        interestPaid: fromUnits(Number(r.interest_paid_units)),
      })),
      openLoanId: openLoan.id,
      currentAccruedInterest: openLoan.accruedInterest,
      baseLoanConfig,
      creditEvents: eventRows.map((e) => ({
        eventType: e.event_type,
        pointsDelta: Number(e.points_delta),
        createdAt: e.created_at,
        detail: e.detail,
      })),
      now,
    });
  }

  public getCreditDistribution(baseLoanConfig: LoanConfig): CreditDistribution {
    const tiers = getLoanTiers(baseLoanConfig).map((t) => ({
      id: t.id,
      name: t.name,
      minScore: t.minScore,
      maxScore: t.maxScore,
      count: 0,
    }));
    const tierMap = new Map(tiers.map((t) => [t.id, t]));

    const ownerRows = this.sqlite
      .prepare(
        `SELECT DISTINCT clod_owner FROM (
           SELECT clod_owner FROM loans WHERE status IN ('active', 'repaid', 'defaulted')
           UNION
           SELECT clod_owner FROM credit_events
         )`,
      )
      .all() as Array<{ clod_owner: string }>;

    if (ownerRows.length === 0) {
      return {
        scoredBorrowers: 0,
        averageScore: GOONSCORE_BASE,
        eligibleRepaymentsTotal: 0,
        defaultsTotal: 0,
        tiers,
      };
    }

    let scoreSum = 0;
    let eligibleRepaymentsTotal = 0;
    let defaultsTotal = 0;

    for (const row of ownerRows) {
      const profile = this.getGoonScore(row.clod_owner, baseLoanConfig);
      scoreSum += profile.score;
      eligibleRepaymentsTotal += profile.eligibleOnTimeCount;
      defaultsTotal += profile.defaultCount;
      const bucket = tierMap.get(profile.tier.id);
      if (bucket) {
        bucket.count += 1;
      }
    }

    return {
      scoredBorrowers: ownerRows.length,
      averageScore: Math.round(scoreSum / ownerRows.length),
      eligibleRepaymentsTotal,
      defaultsTotal,
      tiers,
    };
  }

  public underwriteAndReserveLoan(params: {
    clodRequestId: string;
    clodOwner: string;
    amount: number;
    liveVaultBalance: number | null;
    loanConfig: LoanConfig;
    createdAt: string | number | Date;
    now?: Date;
  }): ReserveLoanResult {
    const amountUnits = toUnits(params.amount);
    const createdAtIso = toIsoUtc(params.createdAt);
    const now = params.now ?? new Date();
    const dueAtIso = new Date(now.getTime() + params.loanConfig.termDays * DAY_MS).toISOString();
    const fedDecision = this.ensureFedDecisionForDate({
      now,
      liveVaultBalance: params.liveVaultBalance,
      poolUtilizationCap: params.loanConfig.poolUtilizationCap,
    });

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT id FROM loans WHERE clod_request_id = ?')
        .get(params.clodRequestId);
      if (existing) {
        return { action: 'skip' };
      }

      const prePool = this.getLoanPoolMetrics(
        params.liveVaultBalance,
        params.loanConfig.poolUtilizationCap,
        now,
      );
      const preOutUnits = toUnits(prePool.outstandingPrincipal);
      const totalPoolUnitsForUtil = toUnits(prePool.totalLoanPool);
      const postUtilPct =
        totalPoolUnitsForUtil > 0
          ? Number((((preOutUnits + amountUnits) / totalPoolUnitsForUtil) * 100).toFixed(2))
          : 0;
      const midUtilPct = (prePool.utilizationPct + postUtilPct) / 2;

      const credit = this.getGoonScore(params.clodOwner, params.loanConfig, now, {
        fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
        utilizationPct: midUtilPct,
      });
      const tier = credit.tier;
      const effectiveDailyRateBps = tier.dailyRateBps;
      const effectiveMultiplier = tier.collateralMultiplier;
      const lifetimeRepaidInterest = this.getEligibleRepaidLoanInterest(params.clodOwner);
      const effectiveUncollateralizedCap = computeEffectiveUncollateralizedCap({
        tierCap: tier.uncollateralizedCap,
        lifetimeInterestPaid: lifetimeRepaidInterest,
        totalLoanPool: prePool.totalLoanPool,
      });

      const reject = (reason: string): ReserveLoanResult => {
        this.sqlite
          .prepare(
            `INSERT INTO loans (
              clod_request_id, clod_owner, principal, remaining_principal, accrued_interest,
              collateral_required, daily_rate_bps, default_daily_rate_bps, term_days,
              status, rejection_reason, created_at, disbursed_at, due_at, defaulted_at, closed_at
            ) VALUES (?, ?, ?, 0, 0, 0, ?, ?, ?, 'rejected', ?, ?, NULL, ?, NULL, ?)`,
          )
          .run(
            params.clodRequestId,
            params.clodOwner,
            amountUnits,
            effectiveDailyRateBps,
            params.loanConfig.defaultDailyRateBps,
            params.loanConfig.termDays,
            reason,
            createdAtIso,
            dueAtIso,
            now.toISOString(),
          );
        return { action: 'rejected', reason };
      };

      const minUnits = toUnits(params.loanConfig.minAmount);
      if (amountUnits < minUnits) {
        return reject(`Below minimum loan amount (${params.loanConfig.minAmount})`);
      }

      const existingOpen = this.sqlite
        .prepare(
          `SELECT id, status FROM loans
           WHERE clod_owner = ? AND status IN ('pending', 'active', 'defaulted')
           LIMIT 1`,
        )
        .get(params.clodOwner) as { id: number; status: LoanStatus } | undefined;
      if (existingOpen) {
        return reject(`Borrower already has an open (${existingOpen.status}) loan`);
      }

      const depRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.clodOwner) as { total: number };
      const ccLockedUnits = this.getCrossCollateralPledgedUnits(params.clodOwner);
      const userDepositUnits = Math.max(0, Number(depRow.total) - ccLockedUnits);

      const uncollateralizedUnits = toUnits(effectiveUncollateralizedCap);
      const collateralizedCapUnits = Math.floor(userDepositUnits * effectiveMultiplier);
      const maxUserLoanUnits = Math.max(uncollateralizedUnits, collateralizedCapUnits);

      if (amountUnits > maxUserLoanUnits) {
        const capDetail =
          effectiveUncollateralizedCap > 0
            ? `${effectiveUncollateralizedCap.toLocaleString('en-US')} earned uncollateralized or ${effectiveMultiplier}x unlocked deposits`
            : `${effectiveMultiplier}x unlocked GoonBank deposits (0 earned uncollateralized cap; repay on-time loans to unlock)`;
        return reject(
          `Exceeds ${tier.name} (GoonScore ${credit.score}) cap of ${fromUnits(maxUserLoanUnits)} (${capDetail})`,
        );
      }

      const maxUnsecuredUnits =
        totalPoolUnitsForUtil > 0
          ? Math.max(uncollateralizedUnits, Math.floor(totalPoolUnitsForUtil * 0.25))
          : uncollateralizedUnits;
      const collateralRequiredUnits =
        amountUnits <= uncollateralizedUnits
          ? 0
          : Math.max(
              Math.ceil(amountUnits / effectiveMultiplier),
              Math.max(0, amountUnits - maxUnsecuredUnits),
            );
      if (userDepositUnits < collateralRequiredUnits) {
        return reject(
          `Requires ${fromUnits(collateralRequiredUnits)} unlocked GoonBank deposits as collateral (available: ${fromUnits(userDepositUnits)})`,
        );
      }

      if (params.liveVaultBalance === null) {
        return reject('Live vault balance unavailable for loan underwriting');
      }

      const liveVaultUnits = toUnits(params.liveVaultBalance);
      const liabRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE remaining_amount > 0`,
        )
        .get() as { total: number };
      const bondLiabRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(face_value), 0) AS total
           FROM bonds
           WHERE status = 'active'`,
        )
        .get() as { total: number };
      const totalDepositsUnits = Number(liabRow.total);
      const activeBondsFaceUnits = Number(bondLiabRow.total);
      const totalLiabilitiesUnits = totalDepositsUnits + activeBondsFaceUnits;

      const zombieCutoffIso = new Date(now.getTime() - 30 * DAY_MS).toISOString();
      const outRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_principal), 0) AS total
           FROM loans
           WHERE status IN ('pending', 'active')
              OR (status = 'defaulted' AND (defaulted_at IS NULL OR defaulted_at > ?))`,
        )
        .get(zombieCutoffIso) as { total: number };
      const outstandingPrincipalUnits = Number(outRow.total);

      const totalLoanPoolUnits = Math.max(
        0,
        liveVaultUnits + outstandingPrincipalUnits - totalLiabilitiesUnits,
      );
      const globalCapUnits = Math.floor(totalLoanPoolUnits * params.loanConfig.poolUtilizationCap);
      const remainingCapUnits = Math.max(0, globalCapUnits - outstandingPrincipalUnits);
      const freeVaultLiquidityUnits = Math.max(0, liveVaultUnits - totalLiabilitiesUnits);
      const availableLoanPoolUnits = Math.min(remainingCapUnits, freeVaultLiquidityUnits);

      if (amountUnits > freeVaultLiquidityUnits) {
        return reject(
          `Insufficient free vault liquidity above 100% deposit & bond backing (available: ${fromUnits(freeVaultLiquidityUnits)})`,
        );
      }

      if (amountUnits > availableLoanPoolUnits) {
        return reject(
          `Exceeds global ${Math.round(params.loanConfig.poolUtilizationCap * 100)}% loan pool capacity (available: ${fromUnits(availableLoanPoolUnits)})`,
        );
      }

      const insertRes = this.sqlite
        .prepare(
          `INSERT INTO loans (
            clod_request_id, clod_owner, principal, remaining_principal, accrued_interest,
            collateral_required, daily_rate_bps, default_daily_rate_bps, term_days,
            status, rejection_reason, created_at, disbursed_at, due_at, defaulted_at, closed_at
          ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 'pending', NULL, ?, NULL, ?, NULL, NULL)`,
        )
        .run(
          params.clodRequestId,
          params.clodOwner,
          amountUnits,
          amountUnits,
          collateralRequiredUnits,
          effectiveDailyRateBps,
          params.loanConfig.defaultDailyRateBps,
          params.loanConfig.termDays,
          createdAtIso,
          dueAtIso,
        );

      return {
        action: 'reserved',
        loanId: Number(insertRes.lastInsertRowid),
        collateralRequired: fromUnits(collateralRequiredUnits),
      };
    });
  }

  public activatePendingLoan(clodRequestId: string, disbursedAt: Date = new Date()): boolean {
    return this.transaction(() => {
      const row = this.sqlite
        .prepare(`SELECT id, term_days, status FROM loans WHERE clod_request_id = ?`)
        .get(clodRequestId) as { id: number; term_days: number; status: LoanStatus } | undefined;
      if (!row || row.status !== 'pending') return false;

      const disbursedIso = disbursedAt.toISOString();
      const dueIso = new Date(disbursedAt.getTime() + Number(row.term_days) * DAY_MS).toISOString();
      this.sqlite
        .prepare(
          `UPDATE loans
           SET status = 'active', disbursed_at = ?, due_at = ?, last_interest_at = ?, interest_carry = 0
           WHERE id = ?`,
        )
        .run(disbursedIso, dueIso, disbursedIso, row.id);
      return true;
    });
  }

  public rejectPendingLoan(clodRequestId: string, reason: string, now: Date = new Date()): boolean {
    const res = this.sqlite
      .prepare(
        `UPDATE loans
         SET status = 'rejected', remaining_principal = 0, accrued_interest = 0,
             collateral_required = 0, rejection_reason = ?, closed_at = ?
         WHERE clod_request_id = ? AND status = 'pending'`,
      )
      .run(reason, now.toISOString(), clodRequestId);
    return Number(res.changes) > 0;
  }

  /**
   * Transitions any active loan past its 7-day due_at to 'defaulted' and seizes
   * up to the full owed amount from the borrower's GoonBank deposits atomically.
   */
  public processOverdueLoans(now: Date = new Date()): OverdueDefaultResult[] {
    const nowIso = now.toISOString();
    return this.transaction(() => {
      const overdue = this.sqlite
        .prepare(
          `SELECT * FROM loans
           WHERE status = 'active' AND due_at <= ?
           ORDER BY due_at ASC, id ASC`,
        )
        .all(nowIso) as unknown as RawLoanRow[];

      const results: OverdueDefaultResult[] = [];

      for (const loan of overdue) {
        // First accrue any remaining active-rate interest up to due_at before seizing collateral.
        const { updatedLoan } = this.accrueSingleLoanInternal(loan, new Date(loan.due_at));
        const remPrincipal = Number(updatedLoan.remaining_principal);
        const accInterest = Number(updatedLoan.accrued_interest);
        const totalOwed = remPrincipal + accInterest;

        // Drain borrower's GoonBank deposits up to totalOwed as collateral seizure,
        // strictly protecting deposits already pledged to ClodStreet Cross-Collateral.
        const ccPledgedUnits = this.getCrossCollateralPledgedUnits(loan.clod_owner);
        const lots = this.sqlite
          .prepare(
            `SELECT id, remaining_amount
             FROM deposits
             WHERE clod_owner = ? AND remaining_amount > 0
             ORDER BY created_at DESC, id DESC`,
          )
          .all(loan.clod_owner) as Array<{ id: number; remaining_amount: number }>;

        const totalBorrowerDepUnits = lots.reduce((sum, l) => sum + Number(l.remaining_amount), 0);
        const seizableBudget = Math.max(0, totalBorrowerDepUnits - ccPledgedUnits);
        let needed = Math.min(totalOwed, seizableBudget);
        let seizedUnits = 0;
        const updateDepStmt = this.sqlite.prepare(
          'UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?',
        );

        for (const lot of lots) {
          if (needed <= 0) break;
          const avail = Number(lot.remaining_amount);
          const take = Math.min(avail, needed);
          if (take > 0) {
            updateDepStmt.run(take, lot.id);
            seizedUnits += take;
            needed -= take;
          }
        }

        const appliedInterest = Math.min(seizedUnits, accInterest);
        const appliedPrincipal = seizedUnits - appliedInterest;
        const newAccInterest = accInterest - appliedInterest;
        const newRemPrincipal = remPrincipal - appliedPrincipal;
        const closedByCollateral = newAccInterest + newRemPrincipal === 0;

        if (closedByCollateral) {
          this.sqlite
            .prepare(
              `UPDATE loans
               SET status = 'repaid', remaining_principal = 0, accrued_interest = 0, interest_carry = 0,
                   defaulted_at = ?, closed_at = ?, last_interest_at = ?
               WHERE id = ?`,
            )
            .run(nowIso, nowIso, nowIso, loan.id);
        } else {
          this.sqlite
            .prepare(
              `UPDATE loans
               SET status = 'defaulted', remaining_principal = ?, accrued_interest = ?,
                   defaulted_at = ?, last_interest_at = ?
               WHERE id = ?`,
            )
            .run(newRemPrincipal, newAccInterest, nowIso, nowIso, loan.id);
        }

        if (seizedUnits > 0) {
          this.sqlite
            .prepare(
              `INSERT INTO loan_repayments (
                loan_id, clod_entry_id, clod_owner, source, amount, applied_interest, applied_principal, created_at
              ) VALUES (?, NULL, ?, 'collateral_seizure', ?, ?, ?, ?)`,
            )
            .run(
              loan.id,
              loan.clod_owner,
              seizedUnits,
              appliedInterest,
              appliedPrincipal,
              nowIso,
            );
        }

        results.push({
          loanId: Number(loan.id),
          clodOwner: loan.clod_owner,
          seizedCollateral: fromUnits(seizedUnits),
          remainingOwed: fromUnits(newAccInterest + newRemPrincipal),
          closedByCollateral,
        });
      }

      return results;
    });
  }

  /**
   * Accrues continuous compounding interest on a single open loan up to `targetTime` inside an
   * active SQLite transaction. Uses exact continuous compounding calibrated to the effective daily
   * rate: B(t) = B(t0) * (1 + r)^((t - t0) / 1 day), preserving sub-cent precision via interest_carry
   * so accrual is invariant to tick frequency with zero rounding drift.
   */
  private accrueSingleLoanInternal(
    loan: RawLoanRow,
    targetTime: Date,
    runDate?: string,
  ): {
    ticked: boolean;
    accruedUnits: number;
    updatedLoan: RawLoanRow;
  } {
    if (loan.status !== 'active' && loan.status !== 'defaulted') {
      return { ticked: false, accruedUnits: 0, updatedLoan: loan };
    }

    const baseUnits = Number(loan.remaining_principal) + Number(loan.accrued_interest);
    if (baseUnits <= 0) {
      return { ticked: false, accruedUnits: 0, updatedLoan: loan };
    }

    const anchorIso = loan.last_interest_at ?? loan.disbursed_at ?? loan.created_at;
    const anchorMs = new Date(anchorIso).getTime();
    const targetMs = targetTime.getTime();
    const elapsedMs = targetMs - anchorMs;

    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
      return { ticked: false, accruedUnits: 0, updatedLoan: loan };
    }

    const carry = Number(loan.interest_carry) || 0;
    const exactBase = baseUnits + carry;
    const rateBps =
      loan.status === 'defaulted'
        ? Number(loan.default_daily_rate_bps)
        : Number(loan.daily_rate_bps);

    // expm1((elapsed / DAY_MS) * log1p(r)) avoids catastrophic cancellation for short ticks.
    const growthFactorMinusOne = Math.expm1((elapsedMs / DAY_MS) * Math.log1p(rateBps / 10_000));
    const deltaUnits = exactBase * growthFactorMinusOne;
    const totalWithCarry = carry + deltaUnits;

    // 1e-9 epsilon corrects IEEE-754 under-representation of exact integer boundaries (e.g. 24h jump).
    let wholeUnits = Math.floor(totalWithCarry + 1e-9);
    let newCarry = Math.max(0, totalWithCarry - wholeUnits);
    let newAccrued = Number(loan.accrued_interest) + wholeUnits;

    // Cap defaulted loan accrued interest at 5x original principal to prevent exponential integer overflow.
    if (loan.status === 'defaulted') {
      const maxDefaultAccrued = Number(loan.principal) * 5;
      if (newAccrued >= maxDefaultAccrued) {
        wholeUnits = Math.max(0, maxDefaultAccrued - Number(loan.accrued_interest));
        newAccrued = Math.max(Number(loan.accrued_interest), maxDefaultAccrued);
        newCarry = 0;
      }
    }
    const targetIso = targetTime.toISOString();

    this.sqlite
      .prepare(
        `UPDATE loans
         SET accrued_interest = ?, interest_carry = ?, last_interest_at = ?
         WHERE id = ?`,
      )
      .run(newAccrued, newCarry, targetIso, loan.id);

    if (wholeUnits > 0) {
      const effectiveRunDate = runDate ?? getNewYorkDateString(targetTime);
      this.sqlite
        .prepare(
          `INSERT INTO loan_interest_runs (run_date, loan_id, rate_bps, interest_added, executed_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(run_date, loan_id) DO UPDATE SET
             rate_bps = excluded.rate_bps,
             interest_added = loan_interest_runs.interest_added + excluded.interest_added,
             executed_at = excluded.executed_at`,
        )
        .run(effectiveRunDate, loan.id, rateBps, wholeUnits, targetIso);
    }

    return {
      ticked: true,
      accruedUnits: wholeUnits,
      updatedLoan: {
        ...loan,
        accrued_interest: newAccrued,
        interest_carry: newCarry,
        last_interest_at: targetIso,
      },
    };
  }

  /**
   * Accrues continuous compounding loan interest on all open loans up to `now`:
   *  - Active loans (<= 7d): 12%/day effective continuous compounding
   *  - Defaulted loans (> 7d): 100%/day effective continuous compounding until paid off
   * Aggregates added interest per (America/New_York run_date, loan_id) in loan_interest_runs.
   */
  public accrueContinuousLoanInterest(
    now: Date = new Date(),
    runDate: string = getNewYorkDateString(now),
  ): {
    runDate: string;
    loansTicked: number;
    loansAccrued: number;
    totalInterestAdded: number;
  } {
    return this.transaction(() => {
      const openLoans = this.sqlite
        .prepare(
          `SELECT * FROM loans
           WHERE status IN ('active', 'defaulted')
             AND (remaining_principal + accrued_interest) > 0
           ORDER BY id ASC`,
        )
        .all() as unknown as RawLoanRow[];

      let loansTicked = 0;
      let loansAccrued = 0;
      let totalInterestAddedUnits = 0;

      for (const loan of openLoans) {
        const res = this.accrueSingleLoanInternal(loan, now, runDate);
        if (res.ticked) loansTicked += 1;
        if (res.accruedUnits > 0) {
          loansAccrued += 1;
          totalInterestAddedUnits += res.accruedUnits;
        }
      }

      return {
        runDate,
        loansTicked,
        loansAccrued,
        totalInterestAdded: fromUnits(totalInterestAddedUnits),
      };
    });
  }

  // ---- Savings Interest Runs ----

  public getInterestRun(runDate: string): InterestRunRow | undefined {
    const row = this.sqlite
      .prepare('SELECT run_date, total_paid, executed_at FROM interest_runs WHERE run_date = ?')
      .get(runDate) as InterestRunRow | undefined;
    if (!row) return undefined;
    return {
      ...row,
      total_paid: fromUnits(Number(row.total_paid)),
    };
  }

  public computeDailyInterestPayouts(
    runDate: string,
    now: Date = new Date(),
    overrideRateBps?: number,
  ): {
    alreadyExecuted: boolean;
    runDate: string;
    rateBps: number;
    payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }>;
  } {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const decisionForDate = this.getFedDecisionForDate(runDate);
    const effectiveRateBps =
      typeof overrideRateBps === 'number' && Number.isFinite(overrideRateBps) && overrideRateBps > 0
        ? Math.round(overrideRateBps)
        : decisionForDate?.savingsDailyRateBps ?? FED_NEUTRAL_BASE_RATE_BPS;
    const rateFraction = effectiveRateBps / 10_000;

    const existing = this.sqlite
      .prepare('SELECT run_date, rate_bps FROM interest_runs WHERE run_date = ?')
      .get(runDate) as { run_date: string; rate_bps?: number } | undefined;

    if (existing) {
      return {
        alreadyExecuted: true,
        runDate,
        rateBps: Number(existing.rate_bps ?? effectiveRateBps),
        payouts: [],
      };
    }

    // 0% savings yield on deposits pledged as ClodStreet Cross-Collateral.
    const eligibleRows = this.sqlite
      .prepare(
        `SELECT
           d.clod_owner,
           SUM(CASE WHEN d.created_at <= ? THEN d.remaining_amount ELSE 0 END) AS eligible_24h,
           SUM(d.remaining_amount) AS total_bal
         FROM deposits d
         WHERE d.remaining_amount > 0
           AND NOT EXISTS (
             SELECT 1 FROM loans l
             WHERE l.clod_owner = d.clod_owner AND l.status = 'defaulted'
           )
         GROUP BY d.clod_owner
         ORDER BY d.clod_owner ASC`,
      )
      .all(cutoffIso) as Array<{ clod_owner: string; eligible_24h: number; total_bal: number }>;

    const alreadySentRows = this.sqlite
      .prepare(
        `SELECT clod_owner FROM interest_payouts
         WHERE run_date = ? AND status = 'sent'`,
      )
      .all(runDate) as Array<{ clod_owner: string }>;
    const alreadySentOwners = new Set(alreadySentRows.map((r) => r.clod_owner));

    const payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }> = [];
    for (const row of eligibleRows) {
      if (alreadySentOwners.has(row.clod_owner)) continue;
      const ccLockedUnits = this.getCrossCollateralPledgedUnits(row.clod_owner);
      const nonXcUnits = Math.max(0, Number(row.total_bal) - ccLockedUnits);
      const eligibleUnits = Math.min(Number(row.eligible_24h), nonXcUnits);
      const payoutUnits = Math.floor(eligibleUnits * rateFraction);
      if (payoutUnits <= 0) continue;
      payouts.push({
        clodOwner: row.clod_owner,
        eligibleBalance: fromUnits(eligibleUnits),
        payout: fromUnits(payoutUnits),
      });
    }

    return {
      alreadyExecuted: false,
      runDate,
      rateBps: effectiveRateBps,
      payouts,
    };
  }

  public recordInterestPayout(params: {
    runDate: string;
    clodOwner: string;
    eligibleBalance: number;
    interestAmount: number;
    clodEntryId: string | null;
    status: InterestPayoutStatus;
    now?: Date;
  }): boolean {
    const nowIso = (params.now ?? new Date()).toISOString();
    const eligibleUnits = Math.max(0, toUnits(params.eligibleBalance));
    const interestUnits = Math.max(0, toUnits(params.interestAmount));

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT id, status FROM interest_payouts WHERE run_date = ? AND clod_owner = ?')
        .get(params.runDate, params.clodOwner) as { id: number; status: InterestPayoutStatus } | undefined;

      if (existing) {
        if (existing.status === 'sent') return false;
        this.sqlite
          .prepare(
            `UPDATE interest_payouts
             SET eligible_balance = ?, interest_amount = ?, clod_entry_id = ?, status = ?, created_at = ?
             WHERE id = ?`,
          )
          .run(eligibleUnits, interestUnits, params.clodEntryId, params.status, nowIso, existing.id);
        return true;
      }

      const res = this.sqlite
        .prepare(
          `INSERT INTO interest_payouts (
             run_date, clod_owner, eligible_balance, interest_amount, clod_entry_id, status, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.runDate,
          params.clodOwner,
          eligibleUnits,
          interestUnits,
          params.clodEntryId,
          params.status,
          nowIso,
        );
      return Number(res.changes) > 0;
    });
  }

  public finalizeInterestRun(params: {
    runDate: string;
    totalPaid: number;
    rateBps: number;
    now?: Date;
  }): boolean {
    const nowIso = (params.now ?? new Date()).toISOString();
    const totalPaidUnits = Math.max(0, toUnits(params.totalPaid));
    const res = this.sqlite
      .prepare(
        `INSERT OR IGNORE INTO interest_runs (run_date, total_paid, rate_bps, executed_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(params.runDate, totalPaidUnits, Math.round(params.rateBps), nowIso);
    return Number(res.changes) > 0;
  }

  public getInterestPayouts(runDate?: string, limit = 100): InterestPayoutRow[] {
    const rows = runDate
      ? (this.sqlite
          .prepare(
            `SELECT id, run_date, clod_owner, eligible_balance, interest_amount, clod_entry_id, status, created_at
             FROM interest_payouts
             WHERE run_date = ?
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .all(runDate, limit) as unknown as InterestPayoutRow[])
      : (this.sqlite
          .prepare(
            `SELECT id, run_date, clod_owner, eligible_balance, interest_amount, clod_entry_id, status, created_at
             FROM interest_payouts
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .all(limit) as unknown as InterestPayoutRow[]);
    return rows.map((r) => ({
      ...r,
      id: Number(r.id),
      eligible_balance: fromUnits(Number(r.eligible_balance)),
      interest_amount: fromUnits(Number(r.interest_amount)),
    }));
  }

  // ---- Clod 1% Wealth Tax Pass-Through (Exact Personal-Threshold Pass-Through) ----

  public hasWealthTaxRun(clodEntryId: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM wealth_tax_runs WHERE clod_entry_id = ?')
      .get(clodEntryId);
    return Boolean(row);
  }

  public applyWealthTaxPassThrough(params: {
    clodEntryId: string;
    bankTaxAmount: number;
    personalWalletBalances: Map<string, number> | Record<string, number>;
    createdAt: string | number | Date;
    threshold?: number;
  }): {
    applied: boolean;
    duplicateForDate?: boolean;
    clodEntryId: string;
    runDate: string;
    bankTaxAmount: number;
    passedThroughAmount: number;
    reserveAbsorbedAmount: number;
    depositorsTaxed: number;
    deductions: Array<{
      clodOwner: string;
      personalWalletBalance: number;
      goonbankBalance: number;
      taxableAmount: number;
      deductedAmount: number;
      bondDeductedAmount?: number;
    }>;
  } {
    const createdAtIso = toIsoUtc(params.createdAt);
    const runDate = getNewYorkDateString(new Date(createdAtIso));
    const bankTaxUnits = Math.max(0, toUnits(params.bankTaxAmount));
    const thresholdUnits = toUnits(params.threshold ?? 1_000_000);

    const lookupPersonalBalance = (owner: string): number => {
      if (params.personalWalletBalances instanceof Map) {
        const direct = params.personalWalletBalances.get(owner);
        if (typeof direct === 'number' && Number.isFinite(direct)) return Math.max(0, direct);
        const lower = params.personalWalletBalances.get(owner.toLowerCase());
        if (typeof lower === 'number' && Number.isFinite(lower)) return Math.max(0, lower);
        return 0;
      }
      const direct = params.personalWalletBalances[owner];
      if (typeof direct === 'number' && Number.isFinite(direct)) return Math.max(0, direct);
      const lower = params.personalWalletBalances[owner.toLowerCase()];
      if (typeof lower === 'number' && Number.isFinite(lower)) return Math.max(0, lower);
      return 0;
    };

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT clod_entry_id FROM wealth_tax_runs WHERE clod_entry_id = ?')
        .get(params.clodEntryId);
      if (existing) {
        return {
          applied: false,
          clodEntryId: params.clodEntryId,
          runDate,
          bankTaxAmount: fromUnits(bankTaxUnits),
          passedThroughAmount: 0,
          reserveAbsorbedAmount: 0,
          depositorsTaxed: 0,
          deductions: [],
        };
      }

      const existingForDate = this.sqlite
        .prepare('SELECT clod_entry_id FROM wealth_tax_runs WHERE run_date = ? LIMIT 1')
        .get(runDate) as { clod_entry_id: string } | undefined;
      if (existingForDate) {
        this.sqlite
          .prepare(
            `INSERT INTO wealth_tax_runs (
               clod_entry_id, run_date, bank_tax_amount, passed_through_amount,
               reserve_absorbed_amount, depositors_taxed, created_at
             ) VALUES (?, ?, ?, 0, ?, 0, ?)`,
          )
          .run(params.clodEntryId, runDate, bankTaxUnits, bankTaxUnits, createdAtIso);
        return {
          applied: false,
          duplicateForDate: true,
          clodEntryId: params.clodEntryId,
          runDate,
          bankTaxAmount: fromUnits(bankTaxUnits),
          passedThroughAmount: 0,
          reserveAbsorbedAmount: fromUnits(bankTaxUnits),
          depositorsTaxed: 0,
          deductions: [],
        };
      }

      const ownerRows = this.sqlite
        .prepare(
          `SELECT clod_owner FROM deposits WHERE remaining_amount > 0
           UNION
           SELECT clod_owner FROM bonds WHERE status = 'active'
           ORDER BY clod_owner ASC`,
        )
        .all() as Array<{ clod_owner: string }>;

      const depSumStmt = this.sqlite.prepare(
        `SELECT COALESCE(SUM(remaining_amount), 0) AS gb_bal
         FROM deposits
         WHERE clod_owner = ? AND remaining_amount > 0`,
      );
      const activeBondsStmt = this.sqlite.prepare(
        `SELECT id, principal, face_value, locked_daily_rate_bps, purchased_at, maturity_at, wealth_tax_deducted
         FROM bonds
         WHERE clod_owner = ? AND status = 'active'
         ORDER BY purchased_at DESC, id DESC`,
      );
      const updateBondStmt = this.sqlite.prepare(
        `UPDATE bonds
         SET principal = ?, face_value = ?, wealth_tax_deducted = COALESCE(wealth_tax_deducted, 0) + ?
         WHERE id = ?`,
      );
      const lifoLotsStmt = this.sqlite.prepare(
        `SELECT id, remaining_amount
         FROM deposits
         WHERE clod_owner = ? AND remaining_amount > 0
         ORDER BY created_at DESC, id DESC`,
      );
      const updateDepStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?',
      );
      const clampCcStmt = this.sqlite.prepare(
        `UPDATE cross_collateral_pledges
         SET pledged_units = MIN(pledged_units, ?), updated_at = ?
         WHERE clod_owner = ? AND pledged_units > ?`,
      );

      let passedThroughUnits = 0;
      const deductionsToInsert: Array<{
        clodOwner: string;
        personalUnits: number;
        gbUnits: number;
        taxableUnits: number;
        deductedUnits: number;
        bondDeductedUnits: number;
      }> = [];

      const lpSnapshot = this.getReservePoolSnapshotOnly(this.getVaultSnapshot().vaultBalance, new Date(createdAtIso));
      const lpSharePrice = lpSnapshot.sharePrice;
      const lpSharesStmt = this.sqlite.prepare(
        `SELECT COALESCE(SUM(shares_units), 0) AS total
         FROM reserve_share_lots
         WHERE clod_owner = ? AND shares_units > 0`,
      );
      const taxEvalDate = new Date(createdAtIso);

      for (const ownerRow of ownerRows) {
        const clodOwner = ownerRow.clod_owner;
        const depSumRow = depSumStmt.get(clodOwner) as { gb_bal: number };
        const gbUnits = Math.max(0, Number(depSumRow.gb_bal));

        const activeBonds = activeBondsStmt.all(clodOwner) as Array<{
          id: number;
          principal: number;
          face_value: number;
          locked_daily_rate_bps: number;
          purchased_at: string;
          maturity_at: string;
          wealth_tax_deducted?: number;
        }>;
        const bondEntries = activeBonds.map((b) => {
          const bBookUnits = computeBondBookValueUnits(
            {
              principal: fromUnits(Number(b.principal)),
              faceValue: fromUnits(Number(b.face_value)),
              lockedDailyRateBps: Number(b.locked_daily_rate_bps),
              purchasedAt: b.purchased_at,
              maturityAt: b.maturity_at,
            },
            taxEvalDate,
          );
          return { bond: b, bookUnits: Math.max(0, bBookUnits) };
        });
        const activeBondBookUnits = bondEntries.reduce((sum, item) => sum + item.bookUnits, 0);

        if (gbUnits <= 0 && activeBondBookUnits <= 0) continue;

        const personalUnits = toUnits(lookupPersonalBalance(clodOwner));
        const lpRow = lpSharesStmt.get(clodOwner) as { total: number };
        // Include Reserve Share NAV in the combined >1M threshold check without taxing shares twice.
        const lpNavUnits = Math.round(Number(lpRow.total) * lpSharePrice);

        const combinedUnits = personalUnits + gbUnits + activeBondBookUnits + lpNavUnits;
        const totalTaxableBankUnits = Math.max(
          0,
          Math.min(gbUnits + activeBondBookUnits, combinedUnits - thresholdUnits),
        );
        const taxableDepUnits = Math.min(gbUnits, totalTaxableBankUnits);
        const taxableBondUnits = Math.max(0, totalTaxableBankUnits - taxableDepUnits);

        // Exact 1% floored to cent: floor(taxable * 0.01 * 100) / 100 === floor(taxableUnits / 100) cents
        const depTaxUnits = Math.floor(taxableDepUnits / 100);
        const bondTaxUnits = Math.floor(taxableBondUnits / 100);
        if (depTaxUnits <= 0 && bondTaxUnits <= 0) continue;

        // 1. Deduct LIFO from user's deposits
        let depActualDeducted = 0;
        if (depTaxUnits > 0 && gbUnits > 0) {
          const lots = lifoLotsStmt.all(clodOwner) as Array<{ id: number; remaining_amount: number }>;
          let remaining = depTaxUnits;
          for (const lot of lots) {
            if (remaining <= 0) break;
            const take = Math.min(Number(lot.remaining_amount), remaining);
            if (take > 0) {
              updateDepStmt.run(take, lot.id);
              depActualDeducted += take;
              remaining -= take;
            }
          }
        }

        // 2. Deduct proportionally across user's active bonds (ordered newest-first for dust)
        let bondActualDeducted = 0;
        if (bondTaxUnits > 0 && activeBondBookUnits > 0) {
          const taxableBonds = bondEntries.filter((e) => e.bookUnits > 0);
          const allocated = taxableBonds.map((e) =>
            Math.min(e.bookUnits, Math.floor((bondTaxUnits * e.bookUnits) / activeBondBookUnits)),
          );
          let remBondTax = bondTaxUnits - allocated.reduce((s, a) => s + a, 0);
          for (let i = 0; i < taxableBonds.length && remBondTax > 0; i++) {
            const room = taxableBonds[i]!.bookUnits - allocated[i]!;
            if (room > 0) {
              const extra = Math.min(room, remBondTax);
              allocated[i] = allocated[i]! + extra;
              remBondTax -= extra;
            }
          }
          for (let i = 0; i < taxableBonds.length; i++) {
            const bTaxUnits = allocated[i]!;
            if (bTaxUnits <= 0) continue;
            const { bond, bookUnits } = taxableBonds[i]!;
            const keepRatio = Math.max(0, (bookUnits - bTaxUnits) / bookUnits);
            const newPrincipal = Math.max(0, Math.round(Number(bond.principal) * keepRatio));
            const newFaceValue = Math.max(0, Math.round(Number(bond.face_value) * keepRatio));
            updateBondStmt.run(newPrincipal, newFaceValue, bTaxUnits, Number(bond.id));
            bondActualDeducted += bTaxUnits;
          }
        }

        const actualDeducted = depActualDeducted + bondActualDeducted;
        if (actualDeducted <= 0) continue;

        if (depActualDeducted > 0) {
          const newGbUnits = Math.max(0, gbUnits - depActualDeducted);
          clampCcStmt.run(newGbUnits, createdAtIso, clodOwner, newGbUnits);
        }

        passedThroughUnits += actualDeducted;
        deductionsToInsert.push({
          clodOwner,
          personalUnits,
          gbUnits,
          taxableUnits: totalTaxableBankUnits,
          deductedUnits: actualDeducted,
          bondDeductedUnits: bondActualDeducted,
        });
      }

      const reserveAbsorbedUnits = bankTaxUnits - passedThroughUnits;

      this.sqlite
        .prepare(
          `INSERT INTO wealth_tax_runs (
             clod_entry_id, run_date, bank_tax_amount, passed_through_amount,
             reserve_absorbed_amount, depositors_taxed, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.clodEntryId,
          runDate,
          bankTaxUnits,
          passedThroughUnits,
          reserveAbsorbedUnits,
          deductionsToInsert.length,
          createdAtIso,
        );

      const insertDedStmt = this.sqlite.prepare(
        `INSERT INTO wealth_tax_deductions (
           clod_entry_id, clod_owner, personal_wallet_balance, goonbank_balance,
           taxable_amount, deducted_amount, bond_deducted_amount, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const d of deductionsToInsert) {
        insertDedStmt.run(
          params.clodEntryId,
          d.clodOwner,
          d.personalUnits,
          d.gbUnits,
          d.taxableUnits,
          d.deductedUnits,
          d.bondDeductedUnits,
          createdAtIso,
        );
      }

      return {
        applied: true,
        clodEntryId: params.clodEntryId,
        runDate,
        bankTaxAmount: fromUnits(bankTaxUnits),
        passedThroughAmount: fromUnits(passedThroughUnits),
        reserveAbsorbedAmount: fromUnits(reserveAbsorbedUnits),
        depositorsTaxed: deductionsToInsert.length,
        deductions: deductionsToInsert.map((d) => ({
          clodOwner: d.clodOwner,
          personalWalletBalance: fromUnits(d.personalUnits),
          goonbankBalance: fromUnits(d.gbUnits),
          taxableAmount: fromUnits(d.taxableUnits),
          deductedAmount: fromUnits(d.deductedUnits),
          bondDeductedAmount: fromUnits(d.bondDeductedUnits),
        })),
      };
    });
  }

  public getWealthTaxRuns(limit = 30): WealthTaxRunRow[] {
    const rows = this.sqlite
      .prepare(
        `SELECT clod_entry_id, run_date, bank_tax_amount, passed_through_amount,
                reserve_absorbed_amount, depositors_taxed, created_at
         FROM wealth_tax_runs
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as WealthTaxRunRow[];
    return rows.map((r) => ({
      ...r,
      bank_tax_amount: fromUnits(Number(r.bank_tax_amount)),
      passed_through_amount: fromUnits(Number(r.passed_through_amount)),
      reserve_absorbed_amount: fromUnits(Number(r.reserve_absorbed_amount)),
      depositors_taxed: Number(r.depositors_taxed),
    }));
  }

  public getWealthTaxDeductions(clodEntryId?: string, limit = 100): WealthTaxDeductionRow[] {
    const rows = clodEntryId
      ? (this.sqlite
          .prepare(
            `SELECT id, clod_entry_id, clod_owner, personal_wallet_balance, goonbank_balance,
                    taxable_amount, deducted_amount, bond_deducted_amount, created_at
             FROM wealth_tax_deductions
             WHERE clod_entry_id = ?
             ORDER BY deducted_amount DESC, clod_owner ASC
             LIMIT ?`,
          )
          .all(clodEntryId, limit) as unknown as WealthTaxDeductionRow[])
      : (this.sqlite
          .prepare(
            `SELECT id, clod_entry_id, clod_owner, personal_wallet_balance, goonbank_balance,
                    taxable_amount, deducted_amount, bond_deducted_amount, created_at
             FROM wealth_tax_deductions
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .all(limit) as unknown as WealthTaxDeductionRow[]);
    return rows.map((r) => ({
      ...r,
      id: Number(r.id),
      personal_wallet_balance: fromUnits(Number(r.personal_wallet_balance)),
      goonbank_balance: fromUnits(Number(r.goonbank_balance)),
      taxable_amount: fromUnits(Number(r.taxable_amount)),
      deducted_amount: fromUnits(Number(r.deducted_amount)),
      bond_deducted_amount: fromUnits(Number(r.bond_deducted_amount ?? 0)),
    }));
  }

  public reconcileDuplicateWealthTaxRuns(now: Date = new Date()): {
    refundedCount: number;
    totalRefunded: number;
    refunds: Array<{
      runDate: string;
      duplicateEntryId: string;
      clodOwner: string;
      amount: number;
    }>;
  } {
    const nowIso = now.toISOString();
    return this.transaction(() => {
      const dupDates = this.sqlite
        .prepare(
          `SELECT run_date
           FROM wealth_tax_runs
           GROUP BY run_date
           HAVING COUNT(*) > 1
           ORDER BY run_date ASC`,
        )
        .all() as Array<{ run_date: string }>;

      const runsForDateStmt = this.sqlite.prepare(
        `SELECT clod_entry_id, run_date, created_at
         FROM wealth_tax_runs
         WHERE run_date = ?
         ORDER BY created_at ASC, CAST(clod_entry_id AS INTEGER) ASC, clod_entry_id ASC`,
      );
      const deductionsForRunStmt = this.sqlite.prepare(
        `SELECT clod_owner, deducted_amount, created_at
         FROM wealth_tax_deductions
         WHERE clod_entry_id = ? AND deducted_amount > 0
         ORDER BY clod_owner ASC`,
      );
      const insertRefundStmt = this.sqlite.prepare(
        `INSERT OR IGNORE INTO wealth_tax_refunds (
           refund_key, duplicate_clod_entry_id, run_date, clod_owner, amount, created_at
         ) VALUES (?, ?, ?, ?, ?, ?)`,
      );
      const insertDepositStmt = this.sqlite.prepare(
        `INSERT OR IGNORE INTO deposits (
           clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
         ) VALUES (?, ?, ?, ?, 'deposit', ?)`,
      );

      let totalUnits = 0;
      const refunds: Array<{
        runDate: string;
        duplicateEntryId: string;
        clodOwner: string;
        amount: number;
      }> = [];

      for (const { run_date: runDate } of dupDates) {
        const runs = runsForDateStmt.all(runDate) as Array<{
          clod_entry_id: string;
          run_date: string;
          created_at: string;
        }>;
        for (let i = 1; i < runs.length; i += 1) {
          const dupRun = runs[i]!;
          const deductions = deductionsForRunStmt.all(dupRun.clod_entry_id) as Array<{
            clod_owner: string;
            deducted_amount: number;
            created_at: string;
          }>;
          for (const ded of deductions) {
            const amountUnits = Number(ded.deducted_amount);
            if (amountUnits <= 0) continue;
            const refundKey = `wt-dup-refund:${dupRun.clod_entry_id}:${ded.clod_owner}`;
            const res = insertRefundStmt.run(
              refundKey,
              dupRun.clod_entry_id,
              runDate,
              ded.clod_owner,
              amountUnits,
              nowIso,
            );
            if (Number(res.changes) > 0) {
              insertDepositStmt.run(
                ded.clod_owner,
                `wt-refund-${dupRun.clod_entry_id}-${ded.clod_owner}`,
                amountUnits,
                amountUnits,
                ded.created_at,
              );
              totalUnits += amountUnits;
              refunds.push({
                runDate,
                duplicateEntryId: dupRun.clod_entry_id,
                clodOwner: ded.clod_owner,
                amount: fromUnits(amountUnits),
              });
            }
          }
        }
      }

      return {
        refundedCount: refunds.length,
        totalRefunded: fromUnits(totalUnits),
        refunds,
      };
    });
  }

  public getWealthTaxRefunds(limit = 100): WealthTaxRefundRow[] {
    const rows = this.sqlite
      .prepare(
        `SELECT id, refund_key, duplicate_clod_entry_id, run_date, clod_owner, amount, created_at
         FROM wealth_tax_refunds
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as WealthTaxRefundRow[];
    return rows.map((r) => ({
      ...r,
      id: Number(r.id),
      amount: fromUnits(Number(r.amount)),
    }));
  }

  public getLoanRevenueStats(now: Date = new Date()): {
    totalInterestEarned: number;
    interestEarned7d: number;
    totalRepaid: number;
  } {
    const cutoffIso = new Date(now.getTime() - 7 * DAY_MS).toISOString();
    const row = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(applied_interest), 0) AS total_interest,
           COALESCE(SUM(CASE WHEN created_at >= ? THEN applied_interest ELSE 0 END), 0) AS interest_7d,
           COALESCE(SUM(amount), 0) AS total_repaid
         FROM loan_repayments`,
      )
      .get(cutoffIso) as { total_interest: number; interest_7d: number; total_repaid: number };
    return {
      totalInterestEarned: fromUnits(Number(row.total_interest ?? 0)),
      interestEarned7d: fromUnits(Number(row.interest_7d ?? 0)),
      totalRepaid: fromUnits(Number(row.total_repaid ?? 0)),
    };
  }

  public getWealthTaxStats(): {
    totalBankTax: number;
    totalPassedThrough: number;
    totalReserveAbsorbed: number;
    recentAvgReserveAbsorbed: number | null;
    totalRefunded: number;
  } {
    const totalsRow = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(bank_tax_amount), 0) AS total_bank_tax,
           COALESCE(SUM(passed_through_amount), 0) AS total_passed,
           COALESCE(SUM(reserve_absorbed_amount), 0) AS total_absorbed
         FROM wealth_tax_runs`,
      )
      .get() as { total_bank_tax: number; total_passed: number; total_absorbed: number };

    const refundRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(amount), 0) AS total_refunded FROM wealth_tax_refunds`)
      .get() as { total_refunded: number };

    // Use the earliest chronological entry per distinct run_date (avoids duplicate bank-absorbed entries skewing the 3d avg).
    const runs = this.getWealthTaxRuns(30);
    const earliestByDate = new Map<string, WealthTaxRunRow>();
    for (let i = runs.length - 1; i >= 0; i -= 1) {
      const r = runs[i]!;
      if (!earliestByDate.has(r.run_date)) {
        earliestByDate.set(r.run_date, r);
      }
    }
    const latestThreeDates = Array.from(earliestByDate.keys())
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
      .slice(0, 3);
    let recentAvgReserveAbsorbed: number | null = null;
    if (latestThreeDates.length > 0) {
      const sumAbsorbed = latestThreeDates.reduce(
        (sum, d) => sum + (earliestByDate.get(d)?.reserve_absorbed_amount ?? 0),
        0,
      );
      recentAvgReserveAbsorbed = Math.round((sumAbsorbed / latestThreeDates.length) * 100) / 100;
    }

    return {
      totalBankTax: fromUnits(Number(totalsRow.total_bank_tax ?? 0)),
      totalPassedThrough: fromUnits(Number(totalsRow.total_passed ?? 0)),
      totalReserveAbsorbed: fromUnits(Number(totalsRow.total_absorbed ?? 0)),
      recentAvgReserveAbsorbed,
      totalRefunded: fromUnits(Number(refundRow.total_refunded ?? 0)),
    };
  }

  public getActiveBondsDailyAccrual(): number {
    const rows = this.sqlite
      .prepare(`SELECT principal, locked_daily_rate_bps FROM bonds WHERE status = 'active'`)
      .all() as Array<{ principal: number; locked_daily_rate_bps: number }>;
    let total = 0;
    for (const r of rows) {
      total += fromUnits(Number(r.principal ?? 0)) * (Number(r.locked_daily_rate_bps ?? 0) / 10_000);
    }
    return Math.round(total * 100) / 100;
  }

  public getPreviousEtDateString(etDate: string): string {
    const [y, m, d] = etDate.split('-').map((n) => Number(n));
    if (!y || !m || !d) return etDate;
    const prev = new Date(Date.UTC(y, m - 1, d - 1));
    return prev.toISOString().slice(0, 10);
  }

  public getBankRevenueForEtDate(etDate: string): {
    etDate: string;
    total: number;
    totalUnits: number;
    bySource: Record<BankRevenueSource, number>;
  } {
    const empty = (): Record<BankRevenueSource, number> => ({
      bond_buy_spread: 0,
      bond_sell_spread: 0,
      clodstreet_revenue_share: 0,
      xc_fee_share: 0,
      loan_interest: 0,
      goonpay_fee: 0,
    });
    const bySourceUnits = empty();
    const [y, m, d] = etDate.split('-').map((n) => Number(n));
    const safeStartIso =
      y && m && d ? new Date(Date.UTC(y, m - 1, d - 1)).toISOString() : '1970-01-01T00:00:00.000Z';
    const safeEndIso =
      y && m && d ? new Date(Date.UTC(y, m - 1, d + 2)).toISOString() : '2999-12-31T23:59:59.999Z';

    const revRows = this.sqlite
      .prepare(
        `SELECT source, amount_units, created_at
         FROM bank_revenue_events
         WHERE created_at >= ? AND created_at < ?`,
      )
      .all(safeStartIso, safeEndIso) as Array<{
      source: BankRevenueSource;
      amount_units: number;
      created_at: string;
    }>;
    for (const r of revRows) {
      if (r.source in bySourceUnits && getNewYorkDateString(new Date(r.created_at)) === etDate) {
        const amt = Math.max(0, Number(r.amount_units) || 0);
        if (r.source === 'xc_fee_share') {
          bySourceUnits.xc_fee_share += amt;
          bySourceUnits.clodstreet_revenue_share += amt;
        } else {
          bySourceUnits[r.source] += amt;
        }
      }
    }

    const loanRows = this.sqlite
      .prepare(
        `SELECT applied_interest, created_at
         FROM loan_repayments
         WHERE created_at >= ? AND created_at < ?`,
      )
      .all(safeStartIso, safeEndIso) as Array<{ applied_interest: number; created_at: string }>;
    for (const r of loanRows) {
      if (getNewYorkDateString(new Date(r.created_at)) === etDate) {
        bySourceUnits.loan_interest += Math.max(0, Number(r.applied_interest) || 0);
      }
    }

    const bySource = empty();
    let totalUnits = 0;
    for (const k of Object.keys(bySourceUnits) as BankRevenueSource[]) {
      const units = Math.round(bySourceUnits[k]);
      bySource[k] = fromUnits(units);
      // Avoid double counting legacy xc_fee_share alias (already merged into clodstreet_revenue_share).
      if (k !== 'xc_fee_share') {
        totalUnits += units;
      }
    }
    bySource.xc_fee_share = bySource.clodstreet_revenue_share;

    return {
      etDate,
      total: fromUnits(totalUnits),
      totalUnits,
      bySource,
    };
  }

  private getEligibleDepositorUnits(now: Date = new Date()): {
    totalEligibleUnits: number;
    rows: Array<{ clodOwner: string; eligibleUnits: number }>;
  } {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const eligibleRows = this.sqlite
      .prepare(
        `SELECT
           d.clod_owner,
           SUM(CASE WHEN d.created_at <= ? THEN d.remaining_amount ELSE 0 END) AS eligible_24h,
           SUM(d.remaining_amount) AS total_bal
         FROM deposits d
         WHERE d.remaining_amount > 0
           AND NOT EXISTS (
             SELECT 1 FROM loans l
             WHERE l.clod_owner = d.clod_owner AND l.status = 'defaulted'
           )
         GROUP BY d.clod_owner
         ORDER BY d.clod_owner ASC`,
      )
      .all(cutoffIso) as Array<{ clod_owner: string; eligible_24h: number; total_bal: number }>;

    let totalEligibleUnits = 0;
    const rows: Array<{ clodOwner: string; eligibleUnits: number }> = [];
    for (const row of eligibleRows) {
      const ccLockedUnits = this.getCrossCollateralPledgedUnits(row.clod_owner);
      const nonXcUnits = Math.max(0, Number(row.total_bal) - ccLockedUnits);
      const eligibleUnits = Math.min(Number(row.eligible_24h), nonXcUnits);
      if (eligibleUnits > 0) {
        rows.push({ clodOwner: row.clod_owner, eligibleUnits });
        totalEligibleUnits += eligibleUnits;
      }
    }
    return { totalEligibleUnits, rows };
  }

  public getDepositorShareSummary(
    now: Date = new Date(),
    policyDailyRateBps?: number,
  ): {
    sharePct: number;
    todayDateEt: string;
    todayRevenue: number;
    todayBySource: Record<BankRevenueSource, number>;
    prevDayDateEt: string;
    prevDayRevenue: number;
    eligibleDepositsTotal: number;
    policyCapRateBps: number;
    todayUncappedPool: number;
    todayPool: number;
    todayCappedByPolicy: boolean;
    estDailyRateBps: number;
    estDailyRatePct: number;
    lastRunDate: string | null;
    lastPayoutTotal: number;
    lastPayoutRateBps: number;
    avgDailyPayout7d: number;
  } {
    const todayDateEt = getNewYorkDateString(now);
    const prevDayDateEt = this.getPreviousEtDateString(todayDateEt);
    const todayRev = this.getBankRevenueForEtDate(todayDateEt);
    const prevRev = this.getBankRevenueForEtDate(prevDayDateEt);
    const { totalEligibleUnits } = this.getEligibleDepositorUnits(now);
    const effectivePolicyCapBps =
      typeof policyDailyRateBps === 'number' && Number.isFinite(policyDailyRateBps) && policyDailyRateBps > 0
        ? Math.round(policyDailyRateBps)
        : this.getFedDecisionForDate(todayDateEt)?.policyDailyRateBps ?? FED_NEUTRAL_BASE_RATE_BPS;

    const todayUncappedPoolUnits = 0;
    const policyCapPoolUnits = Math.floor(totalEligibleUnits * (effectivePolicyCapBps / 10_000));
    const todayPoolUnits = 0;
    const todayCappedByPolicy = false;
    const estDailyRateBps = 0;

    const recentRuns = this.getInterestRuns(7);
    const latestRun = recentRuns[0] ?? null;
    const avgDailyPayout7d =
      recentRuns.length > 0
        ? Math.round(
            (recentRuns.reduce((sum, r) => sum + (Number(r.total_paid) || 0), 0) / recentRuns.length) *
              100,
          ) / 100
        : 0;

    return {
      sharePct: DEPOSITOR_REVENUE_SHARE_PCT,
      todayDateEt,
      todayRevenue: todayRev.total,
      todayBySource: todayRev.bySource,
      prevDayDateEt,
      prevDayRevenue: prevRev.total,
      eligibleDepositsTotal: fromUnits(totalEligibleUnits),
      policyCapRateBps: effectivePolicyCapBps,
      todayUncappedPool: fromUnits(todayUncappedPoolUnits),
      todayPool: fromUnits(todayPoolUnits),
      todayCappedByPolicy,
      estDailyRateBps,
      estDailyRatePct: 0,
      lastRunDate: latestRun?.run_date ?? null,
      lastPayoutTotal: latestRun ? Number(latestRun.total_paid) : 0,
      lastPayoutRateBps: latestRun ? Number(latestRun.rate_bps ?? 0) : 0,
      avgDailyPayout7d,
    };
  }

  public computeDailyRevenueSharePayouts(
    runDate: string,
    now: Date = new Date(),
    opts?: { policyRateBps?: number; revenueOverrideUnits?: number },
  ): {
    alreadyExecuted: boolean;
    runDate: string;
    prevEtDate: string;
    prevDayRevenue: number;
    poolAmount: number;
    cappedByPolicy: boolean;
    rateBps: number;
    payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }>;
  } {
    const prevEtDate = this.getPreviousEtDateString(runDate);
    const decisionForDate = this.getFedDecisionForDate(runDate);
    const policyCapBps =
      typeof opts?.policyRateBps === 'number' && Number.isFinite(opts.policyRateBps) && opts.policyRateBps > 0
        ? Math.round(opts.policyRateBps)
        : decisionForDate?.policyDailyRateBps ?? FED_NEUTRAL_BASE_RATE_BPS;

    const existing = this.sqlite
      .prepare('SELECT run_date, rate_bps FROM interest_runs WHERE run_date = ?')
      .get(runDate) as { run_date: string; rate_bps?: number } | undefined;

    if (existing) {
      return {
        alreadyExecuted: true,
        runDate,
        prevEtDate,
        prevDayRevenue: 0,
        poolAmount: 0,
        cappedByPolicy: false,
        rateBps: Number(existing.rate_bps ?? 0),
        payouts: [],
      };
    }

    const revUnits =
      typeof opts?.revenueOverrideUnits === 'number' && Number.isFinite(opts.revenueOverrideUnits)
        ? Math.max(0, Math.round(opts.revenueOverrideUnits))
        : this.getBankRevenueForEtDate(prevEtDate).totalUnits;

    // 0% depositor revenue share: 100% of net bank revenue accrues to Reserve Shares.
    void policyCapBps;
    void now;
    return {
      alreadyExecuted: false,
      runDate,
      prevEtDate,
      prevDayRevenue: fromUnits(revUnits),
      poolAmount: 0,
      cappedByPolicy: false,
      rateBps: 0,
      payouts: [],
    };
  }

  public executeDailyRevenueShare(
    runDate: string,
    now: Date = new Date(),
    opts?: { policyRateBps?: number; revenueOverrideUnits?: number },
  ): {
    executed: boolean;
    runDate: string;
    prevEtDate: string;
    prevDayRevenue: number;
    poolAmount: number;
    cappedByPolicy: boolean;
    rateBps: number;
    totalPaid: number;
    accountsPaid: number;
    payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }>;
  } {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const executedAtIso = now.toISOString();

    return this.transaction(() => {
      const plan = this.computeDailyRevenueSharePayouts(runDate, now, opts);
      if (plan.alreadyExecuted) {
        return {
          executed: false,
          runDate,
          prevEtDate: plan.prevEtDate,
          prevDayRevenue: 0,
          poolAmount: 0,
          cappedByPolicy: false,
          rateBps: plan.rateBps,
          totalPaid: 0,
          accountsPaid: 0,
          payouts: [],
        };
      }

      const insertInterestStmt = this.sqlite.prepare(
        `INSERT INTO deposits (
          clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
        ) VALUES (?, NULL, ?, ?, 'interest', ?)`,
      );

      let totalPaidUnits = 0;
      for (const item of plan.payouts) {
        const payoutUnits = toUnits(item.payout);
        if (payoutUnits <= 0) continue;
        insertInterestStmt.run(item.clodOwner, payoutUnits, payoutUnits, cutoffIso);
        totalPaidUnits += payoutUnits;
      }

      this.sqlite
        .prepare('INSERT INTO interest_runs (run_date, total_paid, rate_bps, executed_at) VALUES (?, ?, ?, ?)')
        .run(runDate, totalPaidUnits, plan.rateBps, executedAtIso);

      return {
        executed: true,
        runDate,
        prevEtDate: plan.prevEtDate,
        prevDayRevenue: plan.prevDayRevenue,
        poolAmount: plan.poolAmount,
        cappedByPolicy: plan.cappedByPolicy,
        rateBps: plan.rateBps,
        totalPaid: fromUnits(totalPaidUnits),
        accountsPaid: plan.payouts.length,
        payouts: plan.payouts,
      };
    });
  }

  public executeDailyInterest(
    runDate: string,
    now: Date = new Date(),
    overrideRateBps?: number,
  ): {
    executed: boolean;
    runDate: string;
    rateBps: number;
    totalPaid: number;
    accountsPaid: number;
    payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }>;
  } {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const executedAtIso = now.toISOString();
    const decisionForDate = this.getFedDecisionForDate(runDate);
    const effectiveRateBps =
      typeof overrideRateBps === 'number' && Number.isFinite(overrideRateBps) && overrideRateBps > 0
        ? Math.round(overrideRateBps)
        : decisionForDate?.savingsDailyRateBps ?? FED_NEUTRAL_BASE_RATE_BPS;
    const rateFraction = effectiveRateBps / 10_000;

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT run_date, rate_bps FROM interest_runs WHERE run_date = ?')
        .get(runDate) as { run_date: string; rate_bps?: number } | undefined;

      if (existing) {
        return {
          executed: false,
          runDate,
          rateBps: Number(existing.rate_bps ?? effectiveRateBps),
          totalPaid: 0,
          accountsPaid: 0,
          payouts: [],
        };
      }

      // 0% savings yield on deposits pledged as ClodStreet Cross-Collateral.
      const eligibleRows = this.sqlite
        .prepare(
          `SELECT
             d.clod_owner,
             SUM(CASE WHEN d.created_at <= ? THEN d.remaining_amount ELSE 0 END) AS eligible_24h,
             SUM(d.remaining_amount) AS total_bal
           FROM deposits d
           WHERE d.remaining_amount > 0
             AND NOT EXISTS (
               SELECT 1 FROM loans l
               WHERE l.clod_owner = d.clod_owner AND l.status = 'defaulted'
             )
           GROUP BY d.clod_owner`,
        )
        .all(cutoffIso) as Array<{ clod_owner: string; eligible_24h: number; total_bal: number }>;

      const insertInterestStmt = this.sqlite.prepare(
        `INSERT INTO deposits (
          clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
        ) VALUES (?, NULL, ?, ?, 'interest', ?)`,
      );

      let totalPaidUnits = 0;
      const payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }> = [];

      for (const row of eligibleRows) {
        const ccLockedUnits = this.getCrossCollateralPledgedUnits(row.clod_owner);
        const nonXcUnits = Math.max(0, Number(row.total_bal) - ccLockedUnits);
        const eligibleUnits = Math.min(Number(row.eligible_24h), nonXcUnits);
        const payoutUnits = Math.floor(eligibleUnits * rateFraction);
        if (payoutUnits <= 0) continue;

        insertInterestStmt.run(row.clod_owner, payoutUnits, payoutUnits, cutoffIso);
        totalPaidUnits += payoutUnits;
        payouts.push({
          clodOwner: row.clod_owner,
          eligibleBalance: fromUnits(eligibleUnits),
          payout: fromUnits(payoutUnits),
        });
      }

      this.sqlite
        .prepare('INSERT INTO interest_runs (run_date, total_paid, rate_bps, executed_at) VALUES (?, ?, ?, ?)')
        .run(runDate, totalPaidUnits, effectiveRateBps, executedAtIso);

      return {
        executed: true,
        runDate,
        rateBps: effectiveRateBps,
        totalPaid: fromUnits(totalPaidUnits),
        accountsPaid: payouts.length,
        payouts,
      };
    });
  }

  // ---- Queries (Dashboard & Read-Only API) ----

  public getBalanceBreakdown(clodOwner: string, now: Date = new Date()): BalanceBreakdown {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const row = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(remaining_amount), 0) AS total,
           COALESCE(SUM(CASE WHEN created_at <= ? THEN remaining_amount ELSE 0 END), 0) AS eligible,
           COALESCE(SUM(CASE WHEN created_at > ? THEN remaining_amount ELSE 0 END), 0) AS locked
         FROM deposits
         WHERE clod_owner = ? AND remaining_amount > 0`,
      )
      .get(cutoffIso, cutoffIso, clodOwner) as {
      total: number;
      eligible: number;
      locked: number;
    };

    const bondRow = this.sqlite
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(principal), 0) AS principal
         FROM bonds
         WHERE clod_owner = ? AND status = 'active'`,
      )
      .get(clodOwner) as { cnt: number; principal: number };

    const openLoan = this.getOpenLoanByOwner(clodOwner);
    const ccState = this.getCrossCollateralState(clodOwner);
    const totalUnits = Number(row.total);
    const eligibleUnits = Number(row.eligible);
    const lockedUnits = Number(row.locked);
    const collateralLockedUnits =
      openLoan?.status === 'defaulted'
        ? totalUnits
        : openLoan
          ? Math.min(totalUnits, toUnits(openLoan.collateralRequired))
          : 0;
    const ccLockedUnits =
      openLoan?.status === 'defaulted'
        ? 0
        : Math.min(Math.max(0, totalUnits - collateralLockedUnits), toUnits(ccState.pledgedAmount));
    const withdrawableUnits = Math.max(0, totalUnits - collateralLockedUnits - ccLockedUnits);
    const activeRateBps = this.getActiveSavingsRateBps(now);

    return {
      clodOwner,
      total: fromUnits(totalUnits),
      eligible: fromUnits(eligibleUnits),
      locked: fromUnits(lockedUnits),
      collateralLocked: fromUnits(collateralLockedUnits),
      crossCollateralLocked: fromUnits(ccLockedUnits),
      crossCollateralEnabled: ccState.enabled,
      withdrawable: fromUnits(withdrawableUnits),
      estimatedDailyInterest:
        openLoan?.status === 'defaulted' ? 0 : fromUnits(Math.floor(eligibleUnits * (activeRateBps / 10_000))),
      activeLoanOwed: openLoan ? openLoan.totalOwed : 0,
      activeLoanStatus: openLoan ? openLoan.status : null,
      activeBondsPrincipal: fromUnits(Number(bondRow.principal)),
      activeBondsCount: Number(bondRow.cnt),
    };
  }

  public getAllAccountBalances(now: Date = new Date()): BalanceBreakdown[] {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const activeRateBps = this.getActiveSavingsRateBps(now);
    const rows = this.sqlite
      .prepare(
        `SELECT
           clod_owner,
           COALESCE(SUM(remaining_amount), 0) AS total,
           COALESCE(SUM(CASE WHEN created_at <= ? THEN remaining_amount ELSE 0 END), 0) AS eligible,
           COALESCE(SUM(CASE WHEN created_at > ? THEN remaining_amount ELSE 0 END), 0) AS locked
         FROM deposits
         GROUP BY clod_owner
         HAVING SUM(remaining_amount) > 0
         ORDER BY total DESC, clod_owner ASC`,
      )
      .all(cutoffIso, cutoffIso) as Array<{
      clod_owner: string;
      total: number;
      eligible: number;
      locked: number;
    }>;

    return rows.map((row) => {
      const openLoan = this.getOpenLoanByOwner(row.clod_owner);
      const ccState = this.getCrossCollateralState(row.clod_owner);
      const bondRow = this.sqlite
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(principal), 0) AS principal
           FROM bonds
           WHERE clod_owner = ? AND status = 'active'`,
        )
        .get(row.clod_owner) as { cnt: number; principal: number };
      const totalUnits = Number(row.total);
      const eligibleUnits = Number(row.eligible);
      const lockedUnits = Number(row.locked);
      const collateralLockedUnits =
        openLoan?.status === 'defaulted'
          ? totalUnits
          : openLoan
            ? Math.min(totalUnits, toUnits(openLoan.collateralRequired))
            : 0;
      const ccLockedUnits =
        openLoan?.status === 'defaulted'
          ? 0
          : Math.min(Math.max(0, totalUnits - collateralLockedUnits), toUnits(ccState.pledgedAmount));
      return {
        clodOwner: row.clod_owner,
        total: fromUnits(totalUnits),
        eligible: fromUnits(eligibleUnits),
        locked: fromUnits(lockedUnits),
        collateralLocked: fromUnits(collateralLockedUnits),
        crossCollateralLocked: fromUnits(ccLockedUnits),
        crossCollateralEnabled: ccState.enabled,
        withdrawable: fromUnits(Math.max(0, totalUnits - collateralLockedUnits - ccLockedUnits)),
        estimatedDailyInterest:
          openLoan?.status === 'defaulted' ? 0 : fromUnits(Math.floor(eligibleUnits * (activeRateBps / 10_000))),
        activeLoanOwed: openLoan ? openLoan.totalOwed : 0,
        activeLoanStatus: openLoan ? openLoan.status : null,
        activeBondsPrincipal: fromUnits(Number(bondRow.principal)),
        activeBondsCount: Number(bondRow.cnt),
      };
    });
  }

  public getTotalLiabilities(now: Date = new Date()): {
    total: number;
    depositsTotal: number;
    activeBondsPrincipal: number;
    activeBondsFaceValue: number;
    eligible: number;
    locked: number;
    activeAccounts: number;
  } {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const row = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(remaining_amount), 0) AS total,
           COALESCE(SUM(CASE WHEN created_at <= ? THEN remaining_amount ELSE 0 END), 0) AS eligible,
           COALESCE(SUM(CASE WHEN created_at > ? THEN remaining_amount ELSE 0 END), 0) AS locked,
           COUNT(DISTINCT CASE WHEN remaining_amount > 0 THEN clod_owner END) AS active_accounts
         FROM deposits
         WHERE remaining_amount > 0`,
      )
      .get(cutoffIso, cutoffIso) as {
      total: number;
      eligible: number;
      locked: number;
      active_accounts: number;
    };

    const bondRow = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(principal), 0) AS active_principal,
           COALESCE(SUM(face_value), 0) AS active_face
         FROM bonds
         WHERE status = 'active'`,
      )
      .get() as { active_principal: number; active_face: number };

    // Exclude XC-pledged deposits from nightly savings eligibility (0% yield while pledged).
    const perOwnerRows = this.sqlite
      .prepare(
        `SELECT
           clod_owner,
           SUM(CASE WHEN created_at <= ? THEN remaining_amount ELSE 0 END) AS elig_24h,
           SUM(remaining_amount) AS total_bal
         FROM deposits
         WHERE remaining_amount > 0
         GROUP BY clod_owner`,
      )
      .all(cutoffIso) as Array<{ clod_owner: string; elig_24h: number; total_bal: number }>;
    let eligibleNonXcUnits = 0;
    for (const r of perOwnerRows) {
      const ccLocked = this.getCrossCollateralPledgedUnits(r.clod_owner);
      const nonXc = Math.max(0, Number(r.total_bal) - ccLocked);
      eligibleNonXcUnits += Math.min(Number(r.elig_24h), nonXc);
    }

    const depositsUnits = Number(row.total);
    const activeBondsPrincipalUnits = Number(bondRow.active_principal);
    const activeBondsFaceUnits = Number(bondRow.active_face);

    return {
      total: fromUnits(depositsUnits + activeBondsFaceUnits),
      depositsTotal: fromUnits(depositsUnits),
      activeBondsPrincipal: fromUnits(activeBondsPrincipalUnits),
      activeBondsFaceValue: fromUnits(activeBondsFaceUnits),
      eligible: fromUnits(eligibleNonXcUnits),
      locked: fromUnits(Math.max(0, depositsUnits - eligibleNonXcUnits)),
      activeAccounts: Number(row.active_accounts),
    };
  }

  public getLoanPoolMetrics(
    liveVaultBalance: number | null,
    poolUtilizationCap: number,
    now: Date = new Date(),
  ): LoanPoolMetrics {
    const zombieCutoffIso = new Date(now.getTime() - 30 * DAY_MS).toISOString();
    const stats = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status IN ('pending', 'active') OR (status = 'defaulted' AND (defaulted_at IS NULL OR defaulted_at > ?)) THEN remaining_principal ELSE 0 END), 0) AS out_principal,
           COALESCE(SUM(CASE WHEN status IN ('pending', 'active', 'defaulted') THEN accrued_interest ELSE 0 END), 0) AS out_interest,
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_cnt,
           SUM(CASE WHEN status = 'defaulted' THEN 1 ELSE 0 END) AS defaulted_cnt,
           SUM(CASE WHEN status = 'repaid' THEN 1 ELSE 0 END) AS repaid_cnt,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_cnt
         FROM loans`,
      )
      .get(zombieCutoffIso) as {
      out_principal: number;
      out_interest: number;
      active_cnt: number | null;
      defaulted_cnt: number | null;
      repaid_cnt: number | null;
      rejected_cnt: number | null;
    };

    const liabRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(remaining_amount), 0) AS total FROM deposits WHERE remaining_amount > 0`)
      .get() as { total: number };
    const bondLiabRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(face_value), 0) AS total FROM bonds WHERE status = 'active'`)
      .get() as { total: number };

    const outPrincipalUnits = Number(stats.out_principal);
    const outInterestUnits = Number(stats.out_interest);
    const liabilitiesUnits = Number(liabRow.total) + Number(bondLiabRow.total);
    const liveVaultUnits = liveVaultBalance !== null ? toUnits(liveVaultBalance) : 0;

    const totalLoanPoolUnits =
      liveVaultBalance !== null
        ? Math.max(0, liveVaultUnits + outPrincipalUnits - liabilitiesUnits)
        : 0;
    const globalCapUnits = Math.floor(totalLoanPoolUnits * poolUtilizationCap);
    const remainingCapUnits = Math.max(0, globalCapUnits - outPrincipalUnits);
    const freeLiquidityUnits =
      liveVaultBalance !== null ? Math.max(0, liveVaultUnits - liabilitiesUnits) : 0;
    const availableLoanPoolUnits = Math.min(remainingCapUnits, freeLiquidityUnits);

    const utilizationPct =
      totalLoanPoolUnits > 0 ? Number(((outPrincipalUnits / totalLoanPoolUnits) * 100).toFixed(2)) : 0;

    return {
      totalLoanPool: fromUnits(totalLoanPoolUnits),
      globalLoanCap: fromUnits(globalCapUnits),
      outstandingPrincipal: fromUnits(outPrincipalUnits),
      outstandingInterest: fromUnits(outInterestUnits),
      totalOutstanding: fromUnits(outPrincipalUnits + outInterestUnits),
      availableLoanPool: fromUnits(availableLoanPoolUnits),
      utilizationPct,
      activeLoansCount: Number(stats.active_cnt ?? 0),
      defaultedLoansCount: Number(stats.defaulted_cnt ?? 0),
      repaidLoansCount: Number(stats.repaid_cnt ?? 0),
      rejectedLoansCount: Number(stats.rejected_cnt ?? 0),
    };
  }

  private formatActivityDetail(type: string, rawDetail: string | null): string | null {
    if (!rawDetail) return null;
    if (type === 'reserve_stake' || type === 'reserve_redeem') {
      const parts = rawDetail.split('|');
      if (parts.length < 4) return rawDetail;
      const shares = fromUnits(Number(parts[0]) || 0);
      const price = Math.round(((Number(parts[1]) || 0) / 10_000) * 100) / 100;
      const fee = fromUnits(Number(parts[2]) || 0);
      const note = parts.slice(3).join('|').trim();
      const fmtFixed = (n: number) =>
        n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const fmtClean = (n: number) => {
        const hasFrac = Math.round(n * 100) % 100 !== 0;
        return n.toLocaleString('en-US', {
          minimumFractionDigits: hasFrac ? 2 : 0,
          maximumFractionDigits: 2,
        });
      };
      const out: string[] = [`${fmtClean(shares)} shares at ${fmtFixed(price)} CC`];
      if (type === 'reserve_stake') {
        if (/wallet/i.test(note)) out.push('From wallet');
        else if (/deposit/i.test(note)) out.push('From deposits');
      } else if (fee > 0) {
        out.push(`${fmtClean(fee)} CC fee`);
      }
      return out.join(' · ');
    }
    if (type === 'goonpay_sent' || type === 'goonpay_received') {
      const parts = rawDetail.split('|');
      if (parts.length < 6) return rawDetail;
      const peerLabel = parts[0]!.trim();
      const fromSrc = parts[1] === 'deposit' ? 'Deposits' : 'Wallet';
      const toSrc = parts[2] === 'deposit' ? 'Deposits' : 'Wallet';
      const fee = fromUnits(Number(parts[3]) || 0);
      const feeWaived = parts[4] === '1';
      const memo = parts.slice(5).join('|').trim();
      const fmtClean = (n: number) => {
        const hasFrac = Math.round(n * 100) % 100 !== 0;
        return n.toLocaleString('en-US', {
          minimumFractionDigits: hasFrac ? 2 : 0,
          maximumFractionDigits: 2,
        });
      };
      const out: string[] = [peerLabel, `${fromSrc} → ${toSrc}`];
      if (type === 'goonpay_sent' && !feeWaived && fee > 0) {
        out.push(`${fmtClean(fee)} CC fee`);
      }
      if (memo) out.push(memo);
      return out.join(' · ');
    }
    return rawDetail;
  }

  public getUserHistory(clodOwner: string, limit = 25): HistoryItem[] {
    const rows = this.sqlite
      .prepare(
        `SELECT type, id, clod_owner, amount, status, created_at, detail FROM (
           SELECT
             source AS type,
             COALESCE(clod_entry_id, 'INT-' || id) AS id,
             clod_owner,
             original_amount AS amount,
             'credited' AS status,
             created_at,
             CASE WHEN clod_entry_id LIKE 'wt-refund-%' THEN 'Duplicate wealth tax refund' ELSE NULL END AS detail
           FROM deposits
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             'withdrawal' AS type,
             clod_request_id AS id,
             clod_owner,
             amount,
             status,
             created_at,
             CASE WHEN clod_request_id LIKE 'br-wdr-%' THEN 'To ClodStreet' ELSE NULL END AS detail
           FROM withdrawals
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             'loan' AS type,
             'LOAN-' || id AS id,
             clod_owner,
             principal AS amount,
             status,
             created_at,
             rejection_reason AS detail
           FROM loans
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             CASE source WHEN 'collateral_seizure' THEN 'collateral_seizure' ELSE 'loan_repayment' END AS type,
             COALESCE(clod_entry_id, 'REPAY-' || id) AS id,
             clod_owner,
             amount,
             'completed' AS status,
             created_at,
             source AS detail
           FROM loan_repayments
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             'bond_buy' AS type,
             'BOND-BUY-' || id AS id,
             clod_owner,
             principal AS amount,
             status,
             purchased_at AS created_at,
             term_days || 'd · ' || printf('%.2f', locked_daily_rate_bps / 100.0) || '%/d' AS detail
           FROM bonds
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             CASE status WHEN 'matured' THEN 'bond_mature' ELSE 'bond_redeem' END AS type,
             COALESCE(settlement_entry_id, 'BOND-SET-' || id) AS id,
             clod_owner,
             COALESCE(settlement_payout, face_value) AS amount,
             status,
             settled_at AS created_at,
             term_days || 'd bond' AS detail
           FROM bonds
           WHERE clod_owner = ? AND settled_at IS NOT NULL
           UNION ALL
           SELECT
             'cross_collateral_seizure' AS type,
             'CC-' || id AS id,
             clod_owner,
             amount,
             'completed' AS status,
             created_at,
             detail
           FROM cross_collateral_seizures
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             'interest' AS type,
             COALESCE(clod_entry_id, 'INT-PAY-' || id) AS id,
             clod_owner,
             interest_amount AS amount,
             'completed' AS status,
             created_at,
             'Direct to wallet · ' || run_date AS detail
           FROM interest_payouts
           WHERE clod_owner = ? AND status = 'sent'
           UNION ALL
           SELECT
             'wealth_tax' AS type,
             clod_entry_id || '-' || id AS id,
             clod_owner,
             deducted_amount AS amount,
             'completed' AS status,
             created_at,
             CASE
               WHEN bond_deducted_amount > 0 AND bond_deducted_amount >= deducted_amount THEN '1% wealth tax · bonds'
               WHEN bond_deducted_amount > 0 THEN '1% wealth tax · deposits + bonds'
               ELSE '1% wealth tax · deposits'
             END AS detail
           FROM wealth_tax_deductions
           WHERE clod_owner = ? AND deducted_amount > 0
           UNION ALL
           SELECT
             CASE event_type WHEN 'stake' THEN 'reserve_stake' ELSE 'reserve_redeem' END AS type,
             COALESCE(clod_entry_id, 'RES-' || id) AS id,
             clod_owner,
             amount_units AS amount,
             'completed' AS status,
             created_at,
             CAST(ABS(shares_delta) AS TEXT) || '|' || CAST(share_price_e4 AS TEXT) || '|' || CAST(fee_units AS TEXT) || '|' || COALESCE(detail, '') AS detail
           FROM reserve_share_events
           WHERE clod_owner = ? AND event_type IN ('stake', 'redeem')
           UNION ALL
           SELECT
             'goonpay_sent' AS type,
             'GP-OUT-' || g.id AS id,
             g.sender_id AS clod_owner,
             g.amount AS amount,
             'completed' AS status,
             g.created_at,
             'To ' || COALESCE(NULLIF(TRIM(ko.display_name), ''), g.recipient_id) || '|' || g.from_source || '|' || g.to_source || '|' || CAST(g.fee AS TEXT) || '|' || CAST(g.fee_waived AS TEXT) || '|' || COALESCE(g.memo, '') AS detail
           FROM goonpay_transfers g
           LEFT JOIN known_owners ko ON ko.clod_owner = g.recipient_id
           WHERE g.sender_id = ?
           UNION ALL
           SELECT
             'goonpay_received' AS type,
             'GP-IN-' || g.id AS id,
             g.recipient_id AS clod_owner,
             g.amount AS amount,
             'completed' AS status,
             g.created_at,
             'From ' || COALESCE(NULLIF(TRIM(ko.display_name), ''), g.sender_id) || '|' || g.from_source || '|' || g.to_source || '|' || CAST(g.fee AS TEXT) || '|' || CAST(g.fee_waived AS TEXT) || '|' || COALESCE(g.memo, '') AS detail
           FROM goonpay_transfers g
           LEFT JOIN known_owners ko ON ko.clod_owner = g.sender_id
           WHERE g.recipient_id = ?
         )
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        clodOwner,
        limit,
      ) as Array<{
      type: HistoryItem['type'];
      id: string;
      clod_owner: string;
      amount: number;
      status: HistoryItem['status'];
      created_at: string;
      detail: string | null;
    }>;

    return rows.map((r) => ({
      type: r.type,
      id: r.id,
      clodOwner: r.clod_owner,
      amount: fromUnits(Number(r.amount)),
      status: r.status,
      createdAt: r.created_at,
      detail: this.formatActivityDetail(r.type, r.detail),
    }));
  }

  public getRecentActivity(limit = 60): HistoryItem[] {
    const rows = this.sqlite
      .prepare(
        `SELECT type, id, clod_owner, amount, status, created_at, detail FROM (
           SELECT
             source AS type,
             COALESCE(clod_entry_id, 'INT-' || id) AS id,
             clod_owner,
             original_amount AS amount,
             'credited' AS status,
             created_at,
             CASE WHEN clod_entry_id LIKE 'wt-refund-%' THEN 'Duplicate wealth tax refund' ELSE NULL END AS detail
           FROM deposits
           UNION ALL
           SELECT
             'withdrawal' AS type,
             clod_request_id AS id,
             clod_owner,
             amount,
             status,
             created_at,
             NULL AS detail
           FROM withdrawals
           UNION ALL
           SELECT
             'seed' AS type,
             clod_entry_id AS id,
             clod_owner,
             amount,
             'seeded' AS status,
             created_at,
             memo AS detail
           FROM treasury_seeds
           UNION ALL
           SELECT
             'loan' AS type,
             'LOAN-' || id AS id,
             clod_owner,
             principal AS amount,
             status,
             created_at,
             rejection_reason AS detail
           FROM loans
           UNION ALL
           SELECT
             CASE source WHEN 'collateral_seizure' THEN 'collateral_seizure' ELSE 'loan_repayment' END AS type,
             COALESCE(clod_entry_id, 'REPAY-' || id) AS id,
             clod_owner,
             amount,
             'completed' AS status,
             created_at,
             source AS detail
           FROM loan_repayments
           UNION ALL
           SELECT
             'bond_buy' AS type,
             'BOND-BUY-' || id AS id,
             clod_owner,
             principal AS amount,
             status,
             purchased_at AS created_at,
             term_days || 'd @ ' || printf('%.2f', locked_daily_rate_bps / 100.0) || '%/d' AS detail
           FROM bonds
           UNION ALL
           SELECT
             CASE status WHEN 'matured' THEN 'bond_mature' ELSE 'bond_redeem' END AS type,
             COALESCE(settlement_entry_id, 'BOND-SET-' || id) AS id,
             clod_owner,
             COALESCE(settlement_payout, face_value) AS amount,
             status,
             settled_at AS created_at,
             term_days || 'd bond' AS detail
           FROM bonds
           WHERE settled_at IS NOT NULL
           UNION ALL
           SELECT
             'cross_collateral_seizure' AS type,
             'CC-' || id AS id,
             clod_owner,
             amount,
             'completed' AS status,
             created_at,
             detail
           FROM cross_collateral_seizures
           UNION ALL
           SELECT
             'interest' AS type,
             COALESCE(clod_entry_id, 'INT-PAY-' || id) AS id,
             clod_owner,
             interest_amount AS amount,
             'completed' AS status,
             created_at,
             'Direct to wallet (' || run_date || ')' AS detail
           FROM interest_payouts
           WHERE status = 'sent'
           UNION ALL
           SELECT
             'wealth_tax' AS type,
             clod_entry_id || '-' || id AS id,
             clod_owner,
             deducted_amount AS amount,
             'completed' AS status,
             created_at,
             '1% Clod wealth tax pass-through' AS detail
           FROM wealth_tax_deductions
           WHERE deducted_amount > 0
         )
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(limit) as Array<{
      type: HistoryItem['type'];
      id: string;
      clod_owner: string;
      amount: number;
      status: HistoryItem['status'];
      created_at: string;
      detail: string | null;
    }>;

    return rows.map((r) => ({
      type: r.type,
      id: r.id,
      clodOwner: r.clod_owner,
      amount: fromUnits(Number(r.amount)),
      status: r.status,
      createdAt: r.created_at,
      detail: r.detail,
    }));
  }

  public getPaginatedActivity(params: {
    scopedOwner?: string | null;
    filterOwner?: string | null;
    clodOwner?: string | null;
    type?: ActivityFilterType;
    page?: number;
    perPage?: number;
  } = {}): PaginatedActivityResult {
    const perPage: 10 | 25 | 50 | 100 =
      params.perPage === 10 || params.perPage === 25 || params.perPage === 50 || params.perPage === 100
        ? params.perPage
        : 10;

    const scopedOwner = (params.scopedOwner ?? params.clodOwner ?? null)?.trim() || null;
    const filterOwner = params.filterOwner?.trim() || null;
    const effectiveOwner = scopedOwner ?? filterOwner;
    const typeFilter = params.type && params.type !== 'all' ? params.type : null;

    const unifiedCte = `
      WITH unified AS (
        SELECT
          source AS type,
          COALESCE(clod_entry_id, 'INT-' || id) AS id,
          clod_owner,
          original_amount AS amount,
          'credited' AS status,
          created_at,
          CASE WHEN clod_entry_id LIKE 'wt-refund-%' THEN 'Duplicate wealth tax refund' ELSE NULL END AS detail
        FROM deposits
        UNION ALL
        SELECT
          'withdrawal' AS type,
          clod_request_id AS id,
          clod_owner,
          amount,
          status,
          created_at,
          CASE WHEN clod_request_id LIKE 'br-wdr-%' THEN 'To ClodStreet' ELSE NULL END AS detail
        FROM withdrawals
        UNION ALL
        SELECT
          'seed' AS type,
          clod_entry_id AS id,
          clod_owner,
          amount,
          'seeded' AS status,
          created_at,
          memo AS detail
        FROM treasury_seeds
        UNION ALL
        SELECT
          'borrow' AS type,
          'LOAN-' || id AS id,
          clod_owner,
          principal AS amount,
          status,
          created_at,
          rejection_reason AS detail
        FROM loans
        UNION ALL
        SELECT
          CASE source WHEN 'collateral_seizure' THEN 'collateral_seizure' ELSE 'repayment' END AS type,
          COALESCE(clod_entry_id, 'REPAY-' || id) AS id,
          clod_owner,
          amount,
          'completed' AS status,
          created_at,
          source AS detail
        FROM loan_repayments
        UNION ALL
        SELECT
          'bond_buy' AS type,
          'BOND-BUY-' || id AS id,
          clod_owner,
          principal AS amount,
          status,
          purchased_at AS created_at,
          term_days || 'd · ' || printf('%.2f', locked_daily_rate_bps / 100.0) || '%/d' AS detail
        FROM bonds
        UNION ALL
        SELECT
          CASE status WHEN 'matured' THEN 'bond_mature' ELSE 'bond_redeem' END AS type,
          COALESCE(settlement_entry_id, 'BOND-SET-' || id) AS id,
          clod_owner,
          COALESCE(settlement_payout, face_value) AS amount,
          status,
          settled_at AS created_at,
          term_days || 'd bond' AS detail
        FROM bonds
        WHERE settled_at IS NOT NULL
        UNION ALL
        SELECT
          'cross_collateral_seizure' AS type,
          'CC-' || id AS id,
          clod_owner,
          amount,
          'completed' AS status,
          created_at,
          detail
        FROM cross_collateral_seizures
        UNION ALL
        SELECT
          'interest' AS type,
          COALESCE(clod_entry_id, 'INT-PAY-' || id) AS id,
          clod_owner,
          interest_amount AS amount,
          'completed' AS status,
          created_at,
          'Direct to wallet · ' || run_date AS detail
        FROM interest_payouts
        WHERE status = 'sent'
        UNION ALL
        SELECT
          'wealth_tax' AS type,
          clod_entry_id || '-' || id AS id,
          clod_owner,
          deducted_amount AS amount,
          'completed' AS status,
          created_at,
          CASE
            WHEN bond_deducted_amount > 0 AND bond_deducted_amount >= deducted_amount THEN '1% wealth tax · bonds'
            WHEN bond_deducted_amount > 0 THEN '1% wealth tax · deposits + bonds'
            ELSE '1% wealth tax · deposits'
          END AS detail
        FROM wealth_tax_deductions
        WHERE deducted_amount > 0
        UNION ALL
        SELECT
          CASE event_type WHEN 'stake' THEN 'reserve_stake' ELSE 'reserve_redeem' END AS type,
          COALESCE(clod_entry_id, 'RES-' || id) AS id,
          clod_owner,
          amount_units AS amount,
          'completed' AS status,
          created_at,
          CAST(ABS(shares_delta) AS TEXT) || '|' || CAST(share_price_e4 AS TEXT) || '|' || CAST(fee_units AS TEXT) || '|' || COALESCE(detail, '') AS detail
        FROM reserve_share_events
        WHERE event_type IN ('stake', 'redeem')
        UNION ALL
        SELECT
          'goonpay_sent' AS type,
          'GP-OUT-' || g.id AS id,
          g.sender_id AS clod_owner,
          g.amount AS amount,
          'completed' AS status,
          g.created_at,
          'To ' || COALESCE(NULLIF(TRIM(ko.display_name), ''), g.recipient_id) || '|' || g.from_source || '|' || g.to_source || '|' || CAST(g.fee AS TEXT) || '|' || CAST(g.fee_waived AS TEXT) || '|' || COALESCE(g.memo, '') AS detail
        FROM goonpay_transfers g
        LEFT JOIN known_owners ko ON ko.clod_owner = g.recipient_id
        UNION ALL
        SELECT
          'goonpay_received' AS type,
          'GP-IN-' || g.id AS id,
          g.recipient_id AS clod_owner,
          g.amount AS amount,
          'completed' AS status,
          g.created_at,
          'From ' || COALESCE(NULLIF(TRIM(ko.display_name), ''), g.sender_id) || '|' || g.from_source || '|' || g.to_source || '|' || CAST(g.fee AS TEXT) || '|' || CAST(g.fee_waived AS TEXT) || '|' || COALESCE(g.memo, '') AS detail
        FROM goonpay_transfers g
        LEFT JOIN known_owners ko ON ko.clod_owner = g.sender_id
      )
    `;

    const ownerRows = scopedOwner
      ? (this.sqlite
          .prepare(`${unifiedCte} SELECT DISTINCT clod_owner FROM unified WHERE clod_owner = ? ORDER BY clod_owner ASC`)
          .all(scopedOwner) as Array<{ clod_owner: string }>)
      : (this.sqlite
          .prepare(`${unifiedCte} SELECT DISTINCT clod_owner FROM unified ORDER BY clod_owner ASC`)
          .all() as Array<{ clod_owner: string }>);

    const uniqueOwners = ownerRows.map((r) => r.clod_owner);

    const whereClauses: string[] = [];
    const whereParams: string[] = [];
    if (effectiveOwner) {
      whereClauses.push('clod_owner = ?');
      whereParams.push(effectiveOwner);
    }
    if (typeFilter) {
      if (typeFilter in ACTIVITY_CATEGORY_TYPES) {
        const members = ACTIVITY_CATEGORY_TYPES[typeFilter as ActivityCategoryFilter];
        whereClauses.push(`type IN (${members.map(() => '?').join(', ')})`);
        whereParams.push(...members);
      } else {
        whereClauses.push('type = ?');
        whereParams.push(typeFilter);
      }
    }
    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = this.sqlite
      .prepare(`${unifiedCte} SELECT COUNT(*) AS cnt FROM unified ${whereSql}`)
      .get(...whereParams) as { cnt: number };

    const total = Number(countRow.cnt);
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const requestedPage =
      typeof params.page === 'number' && Number.isFinite(params.page) ? Math.floor(params.page) : 1;
    const page = Math.min(Math.max(1, requestedPage), totalPages);
    const offset = (page - 1) * perPage;

    const rows = this.sqlite
      .prepare(
        `${unifiedCte}
         SELECT type, id, clod_owner, amount, status, created_at, detail
         FROM unified
         ${whereSql}
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...whereParams, perPage, offset) as Array<{
      type: ActivityItemType;
      id: string;
      clod_owner: string;
      amount: number;
      status: HistoryItem['status'];
      created_at: string;
      detail: string | null;
    }>;

    return {
      page,
      perPage,
      total,
      totalPages,
      items: rows.map((r) => ({
        type: r.type,
        id: r.id,
        clodOwner: r.clod_owner,
        amount: fromUnits(Number(r.amount)),
        status: r.status,
        createdAt: r.created_at,
        detail: this.formatActivityDetail(r.type, r.detail),
      })),
      uniqueOwners,
    };
  }

  public getInterestRuns(limit = 30): InterestRunRow[] {
    const rows = this.sqlite
      .prepare(
        `SELECT run_date, total_paid, rate_bps, executed_at
         FROM interest_runs
         ORDER BY run_date DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as InterestRunRow[];

    return rows.map((r) => ({
      ...r,
      total_paid: fromUnits(Number(r.total_paid)),
      rate_bps: Number(r.rate_bps ?? FED_NEUTRAL_BASE_RATE_BPS),
    }));
  }

  public getSummaryCounters(): {
    totalDepositsCount: number;
    totalWithdrawalsCompleted: number;
    totalWithdrawalsPending: number;
    totalWithdrawalsRejected: number;
    cumulativeInterestPaid: number;
    treasurySeededTotal: number;
    linkedUsersCount: number;
  } {
    const dep = this.sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM deposits WHERE source = 'deposit'`)
      .get() as { cnt: number };
    const wComp = this.sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM withdrawals WHERE status = 'completed'`)
      .get() as { cnt: number };
    const wPend = this.sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM withdrawals WHERE status = 'pending'`)
      .get() as { cnt: number };
    const wRej = this.sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM withdrawals WHERE status = 'rejected'`)
      .get() as { cnt: number };
    const interest = this.sqlite
      .prepare(`SELECT COALESCE(SUM(total_paid), 0) AS total FROM interest_runs`)
      .get() as { total: number };
    const seeded = this.sqlite
      .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM treasury_seeds`)
      .get() as { total: number };
    const users = this.sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM users`)
      .get() as { cnt: number };

    return {
      totalDepositsCount: Number(dep.cnt),
      totalWithdrawalsCompleted: Number(wComp.cnt),
      totalWithdrawalsPending: Number(wPend.cnt),
      totalWithdrawalsRejected: Number(wRej.cnt),
      cumulativeInterestPaid: fromUnits(Number(interest.total)),
      treasurySeededTotal: fromUnits(Number(seeded.total)),
      linkedUsersCount: Number(users.cnt),
    };
  }

  // ---- GoonFed Monetary Policy ----

  private mapFedDecisionRow(row: {
    run_date: string;
    base_daily_rate_bps: number;
    policy_daily_rate_bps?: number | null;
    savings_daily_rate_bps?: number | null;
    bond_1d_rate_bps: number;
    bond_3d_rate_bps: number;
    bond_7d_rate_bps: number;
    bond_30d_rate_bps: number;
    stance: string;
    curve_shape: string;
    drivers_json: string;
    decided_at: string;
  }): FedRateDecision {
    const savings = Number(row.savings_daily_rate_bps ?? row.base_daily_rate_bps);
    const policy = Number(row.policy_daily_rate_bps ?? row.base_daily_rate_bps);
    const d1 = Number(row.bond_1d_rate_bps);
    const d3 = Number(row.bond_3d_rate_bps);
    const d7 = Number(row.bond_7d_rate_bps);
    const d30 = Number(row.bond_30d_rate_bps);
    const { curve, curveShape } = buildYieldCurveFromRates(savings, { d1, d3, d7, d30 });
    let drivers: FedPolicyDrivers;
    try {
      const parsed = JSON.parse(row.drivers_json) as Partial<FedPolicyDrivers>;
      drivers = {
        neutralBps: parsed.neutralBps ?? FED_NEUTRAL_BASE_RATE_BPS,
        vaultFlowHoardingAdjBps: parsed.vaultFlowHoardingAdjBps ?? parsed.hoardingAdjBps ?? 0,
        creditMarginHeatAdjBps: parsed.creditMarginHeatAdjBps ?? parsed.inflationAdjBps ?? 0,
        activityMomentumAdjBps: parsed.activityMomentumAdjBps ?? parsed.velocityAdjBps ?? 0,
        reserveScarcityAdjBps: parsed.reserveScarcityAdjBps ?? parsed.creditReserveAdjBps ?? 0,
        savingsReserveMultiplier: parsed.savingsReserveMultiplier ?? 1,
        vaultNetFlow5dPct: parsed.vaultNetFlow5dPct ?? 0,
        idleBankSharePct: parsed.idleBankSharePct ?? parsed.bankShareOfCirculationPct ?? 0,
        combinedCreditHeatPct: parsed.combinedCreditHeatPct ?? parsed.loanUtilizationPct ?? 0,
        activityMomentumRatio: parsed.activityMomentumRatio ?? 1,
        inflationAdjBps: parsed.inflationAdjBps ?? 0,
        hoardingAdjBps: parsed.hoardingAdjBps ?? 0,
        velocityAdjBps: parsed.velocityAdjBps ?? 0,
        creditReserveAdjBps: parsed.creditReserveAdjBps ?? 0,
        regime: parsed.regime ?? 'baseline',
        gaugePosition: parsed.gaugePosition ?? 0,
        inflation24hPct: parsed.inflation24hPct ?? 0,
        bankShareOfCirculationPct: parsed.bankShareOfCirculationPct ?? 0,
        velocity24hPct: parsed.velocity24hPct ?? 0,
        loanUtilizationPct: parsed.loanUtilizationPct ?? 0,
        reserveRatio: parsed.reserveRatio ?? null,
        rationale: parsed.rationale ?? 'Daily GoonBank Federal Reserve policy decision.',
      };
    } catch {
      drivers = {
        neutralBps: FED_NEUTRAL_BASE_RATE_BPS,
        vaultFlowHoardingAdjBps: 0,
        creditMarginHeatAdjBps: 0,
        activityMomentumAdjBps: 0,
        reserveScarcityAdjBps: 0,
        savingsReserveMultiplier: 1,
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
        loanUtilizationPct: 0,
        reserveRatio: null,
        rationale: 'Daily GoonBank Federal Reserve policy decision.',
      };
    }
    const stance: FedStance =
      row.stance === 'crunch' || row.stance === 'dovish' || row.stance === 'neutral' || row.stance === 'hawkish'
        ? row.stance
        : getStanceForRate(policy, drivers.reserveRatio);
    return {
      runDate: row.run_date,
      policyDailyRateBps: policy,
      policyDailyRatePct: Math.round(policy) / 100,
      savingsDailyRateBps: savings,
      savingsDailyRatePct: Math.round(savings) / 100,
      realSavingsDailyRatePct: Math.round(savings - 100) / 100,
      baseDailyRateBps: savings,
      baseDailyRatePct: Math.round(savings) / 100,
      stance,
      xcLtvPct: getXcLtvPctForStance(stance),
      curveShape,
      bond1dRateBps: d1,
      bond3dRateBps: d3,
      bond7dRateBps: d7,
      bond30dRateBps: d30,
      curve,
      drivers,
      decidedAt: row.decided_at,
    };
  }

  public getFedDecisionForDate(runDate: string): FedRateDecision | null {
    const row = this.sqlite
      .prepare('SELECT * FROM fed_rate_decisions WHERE run_date = ?')
      .get(runDate) as Parameters<GoonBankDB['mapFedDecisionRow']>[0] | undefined;
    return row ? this.mapFedDecisionRow(row) : null;
  }

  public getLatestFedDecision(): FedRateDecision | null {
    const row = this.sqlite
      .prepare('SELECT * FROM fed_rate_decisions ORDER BY run_date DESC LIMIT 1')
      .get() as Parameters<GoonBankDB['mapFedDecisionRow']>[0] | undefined;
    return row ? this.mapFedDecisionRow(row) : null;
  }

  public listFedDecisions(limit = 30): FedRateDecision[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM fed_rate_decisions ORDER BY run_date DESC LIMIT ?')
      .all(limit) as Array<Parameters<GoonBankDB['mapFedDecisionRow']>[0]>;
    return rows.map((r) => this.mapFedDecisionRow(r));
  }

  public getActiveSavingsRateBps(now: Date = new Date()): number {
    const today = getNewYorkDateString(now);
    const todayDecision = this.getFedDecisionForDate(today);
    if (todayDecision) return todayDecision.savingsDailyRateBps;
    const latest = this.getLatestFedDecision();
    if (latest) return latest.savingsDailyRateBps;
    return FED_NEUTRAL_BASE_RATE_BPS;
  }

  public getActivePolicyRateBps(now: Date = new Date()): number {
    const today = getNewYorkDateString(now);
    const todayDecision = this.getFedDecisionForDate(today);
    if (todayDecision) return todayDecision.policyDailyRateBps;
    const latest = this.getLatestFedDecision();
    if (latest) return latest.policyDailyRateBps;
    return FED_NEUTRAL_BASE_RATE_BPS;
  }

  public getIdleBankSharePct(circulatingSupply: number): number | null {
    if (!Number.isFinite(circulatingSupply) || circulatingSupply <= 0) return null;
    const rows = this.sqlite
      .prepare(
        `SELECT clod_owner, SUM(remaining_amount) AS bal
         FROM deposits WHERE remaining_amount > 0 GROUP BY clod_owner`,
      )
      .all() as Array<{ clod_owner: string; bal: number }>;
    let idleUnits = 0;
    for (const r of rows) {
      const ccLocked = this.getCrossCollateralPledgedUnits(r.clod_owner);
      idleUnits += Math.max(0, Number(r.bal) - ccLocked);
    }
    return Math.min(100, (fromUnits(idleUnits) / circulatingSupply) * 100);
  }

  public computeProjectedFedDecision(params?: {
    runDate?: string;
    liveVaultBalance?: number | null;
    poolUtilizationCap?: number;
    now?: Date;
  }): FedRateDecision {
    const now = params?.now ?? new Date();
    const runDate = params?.runDate ?? getNewYorkDateString(now);
    const rawMacro = this.getMacroSnapshot<import('./macro.js').MacroTelemetrySnapshot>();
    const smoothed = this.getMacroSmoothedWindow(now);
    const vaultSnap = this.getVaultSnapshot();
    const liveVaultBalance =
      params?.liveVaultBalance !== undefined ? params.liveVaultBalance : vaultSnap.vaultBalance;
    const poolMetrics = this.getLoanPoolMetrics(
      liveVaultBalance,
      params?.poolUtilizationCap ?? DEFAULT_LOAN_CONFIG.poolUtilizationCap,
      now,
    );
    const liab = this.getTotalLiabilities(now);
    const totalObligations = liab.total;
    const liveReserveRatio =
      liveVaultBalance !== null && totalObligations > 0 ? liveVaultBalance / totalObligations : null;
    const vaultNetFlow5dPct = this.getVaultNetFlow5dPct(liab.depositsTotal, now);
    const liveIdleShare = rawMacro ? this.getIdleBankSharePct(rawMacro.circulatingSupply) : null;

    const prevRow = this.sqlite
      .prepare(
        `SELECT base_daily_rate_bps, policy_daily_rate_bps
         FROM fed_rate_decisions
         WHERE run_date < ?
         ORDER BY run_date DESC
         LIMIT 1`,
      )
      .get(runDate) as { base_daily_rate_bps: number; policy_daily_rate_bps?: number | null } | undefined;

    return computeFedDecision({
      runDate,
      macro: rawMacro,
      vaultNetFlow5dPct,
      idleBankSharePct: smoothed?.idleBankSharePct ?? liveIdleShare,
      combinedCreditHeatPct: smoothed?.combinedCreditHeatPct ?? (rawMacro ? poolMetrics.utilizationPct : null),
      activityMomentumRatio: smoothed?.activityMomentumRatio ?? 1,
      loanUtilizationPct: smoothed ? smoothed.loanUtilPct : poolMetrics.utilizationPct,
      reserveRatio: liveReserveRatio ?? smoothed?.reserveRatio ?? null,
      prevPolicyDailyRateBps: prevRow
        ? Number(prevRow.policy_daily_rate_bps ?? prevRow.base_daily_rate_bps)
        : null,
      now,
    });
  }

  /**
   * Idempotently locks in today's official GoonFed daily policy & savings rates + yield curve
   * for the given America/New_York date.
   */
  public ensureFedDecisionForDate(params?: {
    runDate?: string;
    liveVaultBalance?: number | null;
    poolUtilizationCap?: number;
    now?: Date;
    forceRecompute?: boolean;
  }): FedRateDecision {
    const now = params?.now ?? new Date();
    const runDate = params?.runDate ?? getNewYorkDateString(now);
    if (!params?.forceRecompute) {
      const existing = this.getFedDecisionForDate(runDate);
      if (existing) {
        const hasMacro = this.getMacroSnapshot() !== null;
        if (existing.drivers.regime !== 'baseline' || !hasMacro) {
          return existing;
        }
      }
    }

    const decision = this.computeProjectedFedDecision({
      runDate,
      liveVaultBalance: params?.liveVaultBalance,
      poolUtilizationCap: params?.poolUtilizationCap,
      now,
    });

    this.sqlite
      .prepare(
        `INSERT INTO fed_rate_decisions (
           run_date, base_daily_rate_bps, policy_daily_rate_bps, savings_daily_rate_bps,
           bond_1d_rate_bps, bond_3d_rate_bps, bond_7d_rate_bps, bond_30d_rate_bps,
           stance, curve_shape, drivers_json, decided_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(run_date) DO UPDATE SET
           base_daily_rate_bps = excluded.base_daily_rate_bps,
           policy_daily_rate_bps = excluded.policy_daily_rate_bps,
           savings_daily_rate_bps = excluded.savings_daily_rate_bps,
           bond_1d_rate_bps = excluded.bond_1d_rate_bps,
           bond_3d_rate_bps = excluded.bond_3d_rate_bps,
           bond_7d_rate_bps = excluded.bond_7d_rate_bps,
           bond_30d_rate_bps = excluded.bond_30d_rate_bps,
           stance = excluded.stance,
           curve_shape = excluded.curve_shape,
           drivers_json = excluded.drivers_json,
           decided_at = excluded.decided_at`,
      )
      .run(
        decision.runDate,
        decision.savingsDailyRateBps,
        decision.policyDailyRateBps,
        decision.savingsDailyRateBps,
        decision.bond1dRateBps,
        decision.bond3dRateBps,
        decision.bond7dRateBps,
        decision.bond30dRateBps,
        decision.stance,
        decision.curveShape,
        JSON.stringify(decision.drivers),
        decision.decidedAt,
      );

    return decision;
  }

  public saveFedDecisionForTest(decision: FedRateDecision): void {
    const policy = decision.policyDailyRateBps ?? decision.baseDailyRateBps;
    const savings = decision.savingsDailyRateBps ?? decision.baseDailyRateBps;
    this.sqlite
      .prepare(
        `INSERT INTO fed_rate_decisions (
           run_date, base_daily_rate_bps, policy_daily_rate_bps, savings_daily_rate_bps,
           bond_1d_rate_bps, bond_3d_rate_bps, bond_7d_rate_bps, bond_30d_rate_bps,
           stance, curve_shape, drivers_json, decided_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(run_date) DO UPDATE SET
           base_daily_rate_bps = excluded.base_daily_rate_bps,
           policy_daily_rate_bps = excluded.policy_daily_rate_bps,
           savings_daily_rate_bps = excluded.savings_daily_rate_bps,
           bond_1d_rate_bps = excluded.bond_1d_rate_bps,
           bond_3d_rate_bps = excluded.bond_3d_rate_bps,
           bond_7d_rate_bps = excluded.bond_7d_rate_bps,
           bond_30d_rate_bps = excluded.bond_30d_rate_bps,
           stance = excluded.stance,
           curve_shape = excluded.curve_shape,
           drivers_json = excluded.drivers_json,
           decided_at = excluded.decided_at`,
      )
      .run(
        decision.runDate,
        savings,
        policy,
        savings,
        decision.bond1dRateBps,
        decision.bond3dRateBps,
        decision.bond7dRateBps,
        decision.bond30dRateBps,
        decision.stance,
        decision.curveShape,
        JSON.stringify(decision.drivers),
        decision.decidedAt,
      );
  }

  // ---- GoonBonds Market (1d, 3d, 7d, 30d Fixed-Rate Bonds + MTM Early Buyback) ----

  private mapBondRow(row: {
    id: number;
    clod_owner: string;
    term_days: number;
    principal: number;
    locked_daily_rate_bps: number;
    face_value: number;
    status: BondStatus;
    purchased_at: string;
    maturity_at: string;
    settled_at: string | null;
    settlement_payout: number | null;
    settlement_market_rate_bps: number | null;
    settlement_entry_id?: string | null;
    wealth_tax_deducted?: number | null;
  }): BondRecord & { settlementEntryId?: string | null; wealthTaxDeducted?: number } {
    return {
      id: Number(row.id),
      clodOwner: row.clod_owner,
      termDays: Number(row.term_days) as BondTermDays,
      principal: fromUnits(Number(row.principal)),
      lockedDailyRateBps: Number(row.locked_daily_rate_bps),
      faceValue: fromUnits(Number(row.face_value)),
      status: row.status,
      purchasedAt: row.purchased_at,
      maturityAt: row.maturity_at,
      settledAt: row.settled_at,
      settlementPayout: row.settlement_payout !== null ? fromUnits(Number(row.settlement_payout)) : null,
      settlementMarketRateBps:
        row.settlement_market_rate_bps !== null ? Number(row.settlement_market_rate_bps) : null,
      settlementEntryId: row.settlement_entry_id ?? null,
      wealthTaxDeducted: fromUnits(Number(row.wealth_tax_deducted ?? 0)),
    };
  }

  public getBondMarketSummary(): BondMarketSummary {
    const row = this.sqlite
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_cnt,
           COALESCE(SUM(CASE WHEN status = 'active' THEN principal ELSE 0 END), 0) AS active_principal,
           COALESCE(SUM(CASE WHEN status = 'active' THEN face_value ELSE 0 END), 0) AS active_face,
           SUM(CASE WHEN status = 'matured' THEN 1 ELSE 0 END) AS matured_cnt,
           SUM(CASE WHEN status = 'redeemed_early' THEN 1 ELSE 0 END) AS redeemed_cnt,
           COALESCE(SUM(CASE WHEN status IN ('matured', 'redeemed_early') THEN COALESCE(settlement_payout, face_value) - principal ELSE 0 END), 0) AS net_yield
         FROM bonds`,
      )
      .get() as {
      active_cnt: number | null;
      active_principal: number;
      active_face: number;
      matured_cnt: number | null;
      redeemed_cnt: number | null;
      net_yield: number;
    };
    return {
      activeCount: Number(row.active_cnt ?? 0),
      activePrincipal: fromUnits(Number(row.active_principal)),
      activeFaceValue: fromUnits(Number(row.active_face)),
      maturedCount: Number(row.matured_cnt ?? 0),
      redeemedEarlyCount: Number(row.redeemed_cnt ?? 0),
      totalYieldPaid: fromUnits(Number(row.net_yield)),
    };
  }

  public getBondById(bondId: number): BondRecord | null {
    const row = this.sqlite
      .prepare('SELECT * FROM bonds WHERE id = ?')
      .get(bondId) as Parameters<GoonBankDB['mapBondRow']>[0] | undefined;
    return row ? this.mapBondRow(row) : null;
  }

  public getBondsByOwner(
    clodOwner: string,
    currentCurve: FedRateDecision,
    now: Date = new Date(),
  ): EnrichedBondRecord[] {
    const rows = this.sqlite
      .prepare(
        `SELECT * FROM bonds
         WHERE clod_owner = ?
         ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, purchased_at DESC, id DESC`,
      )
      .all(clodOwner) as Array<Parameters<GoonBankDB['mapBondRow']>[0]>;
    return rows.map((r) => {
      const bond = this.mapBondRow(r);
      return {
        ...bond,
        valuation: evaluateBondMarkToMarket(bond, currentCurve, now),
      };
    });
  }

  public listAllBonds(
    currentCurve: FedRateDecision,
    now: Date = new Date(),
    limit = 100,
  ): EnrichedBondRecord[] {
    const rows = this.sqlite
      .prepare(
        `SELECT * FROM bonds
         ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, purchased_at DESC, id DESC
         LIMIT ?`,
      )
      .all(limit) as Array<Parameters<GoonBankDB['mapBondRow']>[0]>;
    return rows.map((r) => {
      const bond = this.mapBondRow(r);
      return {
        ...bond,
        valuation: evaluateBondMarkToMarket(bond, currentCurve, now),
      };
    });
  }

  public getDailyBondQuotaStatus(
    liveVaultBalance: number | null | undefined,
    now: Date = new Date(),
  ): DailyBondQuotaSnapshot {
    const curve = this.ensureFedDecisionForDate({ now });
    const runDate = getNewYorkDateString(now);
    const effectiveVault =
      liveVaultBalance !== undefined ? liveVaultBalance : this.getVaultSnapshot().vaultBalance;
    const liab = this.getTotalLiabilities(now);
    const totalCommitted = liab.depositsTotal + liab.activeBondsFaceValue;
    const liquidFreeReserve =
      effectiveVault !== null && Number.isFinite(effectiveVault)
        ? Math.max(0, effectiveVault - totalCommitted)
        : null;
    const reserveRatio =
      effectiveVault !== null && Number.isFinite(effectiveVault) && totalCommitted > 0
        ? effectiveVault / totalCommitted
        : null;

    const todayBonds = this.sqlite
      .prepare(
        `SELECT term_days, principal, face_value, purchased_at
         FROM bonds
         WHERE status IN ('active', 'matured', 'redeemed_early')
           AND purchased_at >= ?`,
      )
      .all(new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString()) as Array<{
      term_days: number;
      principal: number;
      face_value: number;
      purchased_at: string;
    }>;

    let usedYieldTodayTotal = 0;
    const usedYieldTodayByTerm: Partial<Record<BondTermDays, number>> = {};
    for (const b of todayBonds) {
      if (getNewYorkDateString(new Date(b.purchased_at)) !== runDate) continue;
      const y = fromUnits(Math.max(0, Number(b.face_value) - Number(b.principal)));
      usedYieldTodayTotal += y;
      if (isValidBondTermDays(Number(b.term_days))) {
        const td = Number(b.term_days) as BondTermDays;
        usedYieldTodayByTerm[td] = (usedYieldTodayByTerm[td] ?? 0) + y;
      }
    }

    return computeDailyBondQuotas({
      runDate,
      liquidFreeReserve,
      reserveRatio,
      usedYieldTodayTotal,
      usedYieldTodayByTerm,
      curve,
    });
  }

  public purchaseBond(params: {
    clodOwner: string;
    termDays: number;
    amount: number;
    order?: WithdrawalOrder;
    liveVaultBalance?: number | null;
    now?: Date;
  }): { ok: true; bond: EnrichedBondRecord; curve: FedRateDecision; buyFee: number } | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const order = params.order ?? 'LIFO';
    if (!isValidBondTermDays(params.termDays)) {
      return { ok: false, error: 'Unsupported GoonBank Bond term. Choose 1, 3, 7, or 30 days.' };
    }
    const grossAmountUnits = toUnits(params.amount);
    if (grossAmountUnits < toUnits(BOND_MIN_PRINCIPAL)) {
      return { ok: false, error: `Minimum GoonBank Bond purchase is ${BOND_MIN_PRINCIPAL} ClodCoins.` };
    }

    const curve = this.ensureFedDecisionForDate({ now });
    const lockedDailyRateBps = getCurveRateForTerm(curve, params.termDays);
    const quote = computeBondPurchaseQuote({
      grossAmountUnits,
      termDays: params.termDays,
      lockedDailyRateBps,
    });
    const purchasedAtIso = now.toISOString();
    const maturityAtIso = new Date(now.getTime() + params.termDays * DAY_MS).toISOString();

    return this.transaction(() => {
      const openLoan = this.sqlite
        .prepare(
          `SELECT status, collateral_required
           FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active', 'pending')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END
           LIMIT 1`,
        )
        .get(params.clodOwner) as { status: LoanStatus; collateral_required: number } | undefined;

      if (openLoan?.status === 'defaulted') {
        return { ok: false, error: 'Cannot buy GoonBank Bonds while you have an unpaid defaulted loan.' };
      }

      const sumRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.clodOwner) as { total: number };
      const totalUnits = Number(sumRow.total);
      const loanLockUnits = openLoan ? Number(openLoan.collateral_required) : 0;
      const ccLockUnits = this.getCrossCollateralPledgedUnits(params.clodOwner);
      const unlockedUnits = Math.max(0, totalUnits - loanLockUnits - ccLockUnits);

      if (unlockedUnits < grossAmountUnits) {
        return {
          ok: false,
          error: `Insufficient unlocked GoonBank balance (${fromUnits(unlockedUnits).toLocaleString('en-US')} available after collateral locks).`,
        };
      }

      if (params.liveVaultBalance !== undefined) {
        if (params.liveVaultBalance === null || !Number.isFinite(params.liveVaultBalance)) {
          return {
            ok: false,
            error: 'Live vault balance unavailable; GoonBank Bond purchases are paused to protect reserve backing.',
          };
        }
        const quotas = this.getDailyBondQuotaStatus(params.liveVaultBalance, now);
        if (quotas.paused) {
          return {
            ok: false,
            error: quotas.pauseReason ?? 'New bond purchases are currently paused to protect reserves.',
          };
        }
        const termQuota = quotas.terms.find((t) => t.termDays === params.termDays)!;
        if (quote.committedYield > termQuota.yieldRemaining + 0.01) {
          return {
            ok: false,
            error: `Exceeds today's remaining ${params.termDays}-day bond quota (${termQuota.principalRemaining.toLocaleString('en-US')} CC remaining today).`,
          };
        }
        const totalDepRow = this.sqlite
          .prepare('SELECT COALESCE(SUM(remaining_amount), 0) AS total FROM deposits WHERE remaining_amount > 0')
          .get() as { total: number };
        const activeBondRow = this.sqlite
          .prepare(`SELECT COALESCE(SUM(face_value), 0) AS total FROM bonds WHERE status = 'active'`)
          .get() as { total: number };
        const postDepositsUnits = Number(totalDepRow.total) - grossAmountUnits;
        const postBondsFaceUnits = Number(activeBondRow.total) + quote.faceValueUnits;
        const postLiabUnits = postDepositsUnits + postBondsFaceUnits;
        const vaultUnits = toUnits(params.liveVaultBalance);
        if (postLiabUnits > 0 && vaultUnits / postLiabUnits < BOND_POST_BUY_MIN_RESERVE_RATIO) {
          return {
            ok: false,
            error: `Purchase would push GoonBank's reserve ratio below ${Math.round(BOND_POST_BUY_MIN_RESERVE_RATIO * 100)}%.`,
          };
        }
        const freeSurplusUnits = vaultUnits - Number(totalDepRow.total) - Number(activeBondRow.total);
        const netNewLiabUnits = Math.max(0, quote.faceValueUnits - grossAmountUnits);
        if (freeSurplusUnits < netNewLiabUnits) {
          return {
            ok: false,
            error: `Insufficient GoonBank vault reserve surplus to guarantee this bond's yield (${fromUnits(netNewLiabUnits).toLocaleString('en-US')} yield needed, ${fromUnits(Math.max(0, freeSurplusUnits)).toLocaleString('en-US')} surplus available).`,
          };
        }
      }

      const orderClause = order === 'LIFO' ? 'created_at DESC, id DESC' : 'created_at ASC, id ASC';
      const lots = this.sqlite
        .prepare(
          `SELECT id, remaining_amount
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0
           ORDER BY ${orderClause}`,
        )
        .all(params.clodOwner) as Array<{ id: number; remaining_amount: number }>;

      let remaining = grossAmountUnits;
      const updStmt = this.sqlite.prepare('UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?');
      for (const lot of lots) {
        if (remaining <= 0) break;
        const take = Math.min(Number(lot.remaining_amount), remaining);
        if (take > 0) {
          updStmt.run(take, lot.id);
          remaining -= take;
        }
      }

      const res = this.sqlite
        .prepare(
          `INSERT INTO bonds (
             clod_owner, term_days, principal, locked_daily_rate_bps, face_value,
             status, purchased_at, maturity_at
           ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .run(
          params.clodOwner,
          params.termDays,
          quote.netPrincipalUnits,
          lockedDailyRateBps,
          quote.faceValueUnits,
          purchasedAtIso,
          maturityAtIso,
        );

      const bondId = Number(res.lastInsertRowid);
      if (quote.buyFeeUnits > 0) {
        this.recordBankRevenueEvent({
          source: 'bond_buy_spread',
          amountUnits: quote.buyFeeUnits,
          detail: `${params.termDays}d bond #${bondId} buy spread (${(quote.buySpreadBps / 100).toFixed(2)}%)`,
          now,
        });
      }

      const bond = this.getBondById(bondId)!;
      return {
        ok: true,
        bond: {
          ...bond,
          valuation: evaluateBondMarkToMarket(bond, curve, now),
        },
        curve,
        buyFee: quote.buyFee,
      };
    });
  }

  private garnishDefaultedLoanUnitsInternal(
    clodOwner: string,
    maxGarnishUnits: number,
    now: Date,
  ): number {
    if (maxGarnishUnits <= 0) return 0;
    const defaulted = this.sqlite
      .prepare(
        `SELECT * FROM loans
         WHERE clod_owner = ? AND status = 'defaulted'
         ORDER BY id ASC LIMIT 1`,
      )
      .get(clodOwner) as RawLoanRow | undefined;

    if (!defaulted) return 0;

    const { updatedLoan } = this.accrueSingleLoanInternal(defaulted, now);
    const accInt = Number(updatedLoan.accrued_interest);
    const remPrin = Number(updatedLoan.remaining_principal);
    const totalOwed = accInt + remPrin;
    const applied = Math.min(maxGarnishUnits, totalOwed);
    if (applied <= 0) return 0;

    const appliedInt = Math.min(applied, accInt);
    const appliedPrin = applied - appliedInt;
    const nextInt = accInt - appliedInt;
    const nextPrin = remPrin - appliedPrin;
    const closed = nextInt + nextPrin <= 0;
    const nowIso = now.toISOString();

    if (closed) {
      this.sqlite
        .prepare(
          `UPDATE loans
           SET accrued_interest = 0, remaining_principal = 0, interest_carry = 0,
               collateral_required = 0, status = 'repaid', closed_at = ?, last_interest_at = ?
           WHERE id = ?`,
        )
        .run(nowIso, nowIso, defaulted.id);
    } else {
      this.sqlite
        .prepare(`UPDATE loans SET accrued_interest = ?, remaining_principal = ? WHERE id = ?`)
        .run(nextInt, nextPrin, defaulted.id);
    }

    this.sqlite
      .prepare(
        `INSERT INTO loan_repayments (loan_id, clod_entry_id, clod_owner, source, amount, applied_interest, applied_principal, created_at)
         VALUES (?, NULL, ?, 'garnishment', ?, ?, ?, ?)`,
      )
      .run(defaulted.id, clodOwner, applied, appliedInt, appliedPrin, nowIso);

    return applied;
  }

  /**
   * Offline fallback: credits a bond settlement payout into the user's deposits (or garnishes
   * into a defaulted loan first). Live settlement uses `finalizeBondSettlement` with direct
   * on-ledger `clod.send` to `wallet@<owner>` instead of internal SQLite deposit IOUs.
   */
  private creditBondSettlementUnits(clodOwner: string, payoutUnits: number, now: Date): void {
    if (payoutUnits <= 0) return;
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const garnished = this.garnishDefaultedLoanUnitsInternal(clodOwner, payoutUnits, now);
    const remainder = payoutUnits - garnished;

    if (remainder > 0) {
      this.sqlite
        .prepare(
          `INSERT INTO deposits (clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at)
           VALUES (?, NULL, ?, ?, 'deposit', ?)`,
        )
        .run(clodOwner, remainder, remainder, cutoffIso);
    }
  }

  public getMaturedUnsettledBonds(now: Date = new Date()): Array<BondRecord & { settlementEntryId?: string | null }> {
    const nowIso = now.toISOString();
    const rows = this.sqlite
      .prepare(
        `SELECT * FROM bonds
         WHERE status = 'active' AND maturity_at <= ?
         ORDER BY maturity_at ASC, id ASC`,
      )
      .all(nowIso) as Array<Parameters<GoonBankDB['mapBondRow']>[0]>;
    return rows.map((r) => this.mapBondRow(r));
  }

  private getDefaultedLoanOwedUnitsReadOnly(clodOwner: string): number {
    const row = this.sqlite
      .prepare(
        `SELECT remaining_principal, accrued_interest
         FROM loans
         WHERE clod_owner = ? AND status = 'defaulted'
         ORDER BY id ASC LIMIT 1`,
      )
      .get(clodOwner) as { remaining_principal: number; accrued_interest: number } | undefined;
    if (!row) return 0;
    return Math.max(0, Number(row.remaining_principal) + Number(row.accrued_interest));
  }

  public previewBondMaturity(
    bondId: number,
    now: Date = new Date(),
  ):
    | {
        ok: true;
        bond: BondRecord & { settlementEntryId?: string | null };
        payoutUnits: number;
        garnishUnits: number;
        walletSendUnits: number;
      }
    | { ok: false; error: string } {
    const bond = this.getBondById(bondId);
    if (!bond) return { ok: false, error: 'GoonBank Bond not found.' };
    if (bond.status !== 'active') {
      return { ok: false, error: `GoonBank Bond #${bond.id} is already ${bond.status}.` };
    }
    if (bond.maturityAt > now.toISOString()) {
      return { ok: false, error: `GoonBank Bond #${bond.id} has not matured yet.` };
    }
    const payoutUnits = toUnits(bond.faceValue);
    const defaultedOwed = this.getDefaultedLoanOwedUnitsReadOnly(bond.clodOwner);
    const garnishUnits = Math.min(payoutUnits, defaultedOwed);
    const walletSendUnits = payoutUnits - garnishUnits;
    return {
      ok: true,
      bond,
      payoutUnits,
      garnishUnits,
      walletSendUnits,
    };
  }

  public previewBondRedemption(params: {
    bondId: number;
    clodOwner: string;
    now?: Date;
    spreadBps?: number;
  }):
    | {
        ok: true;
        bond: BondRecord & { settlementEntryId?: string | null };
        valuation: BondValuation;
        targetStatus: 'matured' | 'redeemed_early';
        payoutUnits: number;
        marketRateBps: number;
        garnishUnits: number;
        walletSendUnits: number;
      }
    | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const curve = this.ensureFedDecisionForDate({ now });
    const bond = this.getBondById(params.bondId);
    if (!bond || bond.clodOwner !== params.clodOwner) {
      return { ok: false, error: 'GoonBank Bond not found.' };
    }
    if (bond.status !== 'active') {
      return { ok: false, error: `GoonBank Bond #${bond.id} is already ${bond.status}.` };
    }

    const valuation = evaluateBondMarkToMarket(
      bond,
      curve,
      now,
      params.spreadBps ?? getBondEarlyExitSpreadBps(bond.termDays),
    );
    const targetStatus: 'matured' | 'redeemed_early' = valuation.isMatured ? 'matured' : 'redeemed_early';
    const payoutUnits = valuation.isMatured ? toUnits(bond.faceValue) : toUnits(valuation.netBuybackPayout);
    const marketRateBps = valuation.isMatured
      ? bond.lockedDailyRateBps
      : Math.round(valuation.marketDiscountRateBps);
    const defaultedOwed = this.getDefaultedLoanOwedUnitsReadOnly(bond.clodOwner);
    const garnishUnits = Math.min(payoutUnits, defaultedOwed);
    const walletSendUnits = payoutUnits - garnishUnits;

    return {
      ok: true,
      bond,
      valuation,
      targetStatus,
      payoutUnits,
      marketRateBps,
      garnishUnits,
      walletSendUnits,
    };
  }

  /**
   * Atomically finalizes an on-ledger bond maturity or early redemption WITHOUT creating any
   * internal SQLite deposit IOU. Records `settlement_entry_id`, garnishes any defaulted loan
   * portion, and awards maturity GoonScore points when matured.
   */
  public finalizeBondSettlement(params: {
    bondId: number;
    status: 'matured' | 'redeemed_early';
    payoutUnits: number;
    settlementMarketRateBps: number;
    settlementEntryId: string | null;
    garnishUnits?: number;
    earlyExitSpreadFeeUnits?: number;
    awardCreditPoints?: boolean;
    now?: Date;
  }):
    | {
        ok: true;
        bond: BondRecord & { settlementEntryId?: string | null };
        garnishedAmount: number;
        creditPointsAwarded: number;
      }
    | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();

    return this.transaction(() => {
      const bond = this.getBondById(params.bondId);
      if (!bond) return { ok: false, error: 'GoonBank Bond not found.' };
      if (bond.status !== 'active') {
        return { ok: false, error: `GoonBank Bond #${bond.id} is already ${bond.status}.` };
      }

      const upd = this.sqlite
        .prepare(
          `UPDATE bonds
           SET status = ?,
               settled_at = ?,
               settlement_payout = ?,
               settlement_market_rate_bps = ?,
               settlement_entry_id = ?
           WHERE id = ? AND status = 'active'`,
        )
        .run(
          params.status,
          nowIso,
          params.payoutUnits,
          Math.round(params.settlementMarketRateBps),
          params.settlementEntryId,
          bond.id,
        );

      if (Number(upd.changes) === 0) {
        return { ok: false, error: `GoonBank Bond #${bond.id} was already settled.` };
      }

      const garnishRequested = Math.max(0, Math.min(params.payoutUnits, params.garnishUnits ?? 0));
      const garnishedUnits =
        garnishRequested > 0
          ? this.garnishDefaultedLoanUnitsInternal(bond.clodOwner, garnishRequested, now)
          : 0;

      let creditPointsAwarded = 0;
      if (params.awardCreditPoints || params.status === 'matured') {
        const profit = Math.max(0, bond.faceValue - bond.principal);
        const pts = computeBondMaturityCreditPoints({
          termDays: bond.termDays,
          principal: bond.principal,
          profit,
        });
        creditPointsAwarded = pts;
        if (pts > 0) {
          this.recordCreditEventInternal({
            eventKey: `bond-mature-${bond.id}`,
            clodOwner: bond.clodOwner,
            eventType: 'bond_matured',
            pointsDelta: pts,
            amountUnits: toUnits(profit),
            detail: `Matured ${bond.termDays}d GoonBank Bond #${bond.id} (+${profit.toFixed(2)} CC yield)`,
            createdAt: nowIso,
          });
        }
      }

      if (params.status === 'redeemed_early' && (params.earlyExitSpreadFeeUnits ?? 0) > 0) {
        this.recordBankRevenueEvent({
          source: 'bond_sell_spread',
          amountUnits: params.earlyExitSpreadFeeUnits!,
          detail: `${bond.termDays}d bond #${bond.id} early-exit spread`,
          now,
        });
      }

      return {
        ok: true,
        bond: this.getBondById(bond.id)!,
        garnishedAmount: fromUnits(garnishedUnits),
        creditPointsAwarded,
      };
    });
  }

  public settleMaturedBonds(now: Date = new Date()): Array<{
    bondId: number;
    clodOwner: string;
    termDays: BondTermDays;
    principal: number;
    faceValue: number;
    creditPointsAwarded: number;
  }> {
    const nowIso = now.toISOString();
    return this.transaction(() => {
      const maturedRows = this.sqlite
        .prepare(
          `SELECT * FROM bonds
           WHERE status = 'active' AND maturity_at <= ?
           ORDER BY maturity_at ASC, id ASC`,
        )
        .all(nowIso) as Array<Parameters<GoonBankDB['mapBondRow']>[0]>;

      const settled: Array<{
        bondId: number;
        clodOwner: string;
        termDays: BondTermDays;
        principal: number;
        faceValue: number;
        creditPointsAwarded: number;
      }> = [];

      for (const raw of maturedRows) {
        const bond = this.mapBondRow(raw);
        const faceUnits = Number(raw.face_value);
        this.sqlite
          .prepare(
            `UPDATE bonds
             SET status = 'matured',
                 settled_at = ?,
                 settlement_payout = ?,
                 settlement_market_rate_bps = locked_daily_rate_bps
             WHERE id = ? AND status = 'active'`,
          )
          .run(nowIso, faceUnits, bond.id);

        this.creditBondSettlementUnits(bond.clodOwner, faceUnits, now);

        const profit = Math.max(0, bond.faceValue - bond.principal);
        const pts = computeBondMaturityCreditPoints({
          termDays: bond.termDays,
          principal: bond.principal,
          profit,
        });
        if (pts > 0) {
          this.recordCreditEventInternal({
            eventKey: `bond-mature-${bond.id}`,
            clodOwner: bond.clodOwner,
            eventType: 'bond_matured',
            pointsDelta: pts,
            amountUnits: toUnits(profit),
            detail: `Matured ${bond.termDays}d GoonBank Bond #${bond.id} (+${profit.toFixed(2)} CC yield)`,
            createdAt: nowIso,
          });
        }

        settled.push({
          bondId: bond.id,
          clodOwner: bond.clodOwner,
          termDays: bond.termDays,
          principal: bond.principal,
          faceValue: bond.faceValue,
          creditPointsAwarded: pts,
        });
      }

      return settled;
    });
  }

  /**
   * "The cool part": Mark-to-Market Early Redemption (Secondary Buyback by GoonBank).
   * Discounts the bond's maturity face value at today's live GoonFed curve rate for the
   * remaining time to maturity, minus a transparent 0.50% exit spread.
   */
  public redeemBondEarly(params: {
    bondId: number;
    clodOwner: string;
    now?: Date;
    spreadBps?: number;
  }):
    | { ok: true; bond: BondRecord; valuation: BondValuation; payout: number }
    | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const curve = this.ensureFedDecisionForDate({ now });

    return this.transaction(() => {
      const bond = this.getBondById(params.bondId);
      if (!bond || bond.clodOwner !== params.clodOwner) {
        return { ok: false, error: 'GoonBank Bond not found.' };
      }
      if (bond.status !== 'active') {
        return { ok: false, error: `GoonBank Bond #${bond.id} is already ${bond.status}.` };
      }

      const valuation = evaluateBondMarkToMarket(
        bond,
        curve,
        now,
        params.spreadBps ?? BOND_EARLY_EXIT_SPREAD_BPS,
      );

      if (valuation.isMatured) {
        // Already matured: settle at full face value!
        const faceUnits = toUnits(bond.faceValue);
        this.sqlite
          .prepare(
            `UPDATE bonds
             SET status = 'matured', settled_at = ?, settlement_payout = ?, settlement_market_rate_bps = locked_daily_rate_bps
             WHERE id = ?`,
          )
          .run(nowIso, faceUnits, bond.id);
        this.creditBondSettlementUnits(bond.clodOwner, faceUnits, now);
        const profit = Math.max(0, bond.faceValue - bond.principal);
        const pts = computeBondMaturityCreditPoints({
          termDays: bond.termDays,
          principal: bond.principal,
          profit,
        });
        if (pts > 0) {
          this.recordCreditEventInternal({
            eventKey: `bond-mature-${bond.id}`,
            clodOwner: bond.clodOwner,
            eventType: 'bond_matured',
            pointsDelta: pts,
            amountUnits: toUnits(profit),
            detail: `Matured ${bond.termDays}d GoonBank Bond #${bond.id} (+${profit.toFixed(2)} CC yield)`,
            createdAt: nowIso,
          });
        }
        return {
          ok: true,
          bond: this.getBondById(bond.id)!,
          valuation,
          payout: bond.faceValue,
        };
      }

      const payoutUnits = toUnits(valuation.netBuybackPayout);
      this.sqlite
        .prepare(
          `UPDATE bonds
           SET status = 'redeemed_early',
               settled_at = ?,
               settlement_payout = ?,
               settlement_market_rate_bps = ?
           WHERE id = ? AND status = 'active'`,
        )
        .run(nowIso, payoutUnits, Math.round(valuation.marketDiscountRateBps), bond.id);

      this.creditBondSettlementUnits(bond.clodOwner, payoutUnits, now);

      return {
        ok: true,
        bond: this.getBondById(bond.id)!,
        valuation,
        payout: valuation.netBuybackPayout,
      };
    });
  }

  // ---- Opt-In Cross-Collateral (ClodStreet <-> GoonBank Deposits) ----

  public getCrossCollateralPledgedUnits(clodOwner: string): number {
    const row = this.sqlite
      .prepare('SELECT enabled, pledged_units FROM cross_collateral_pledges WHERE clod_owner = ?')
      .get(clodOwner) as { enabled: number; pledged_units: number } | undefined;
    if (!row) return 0;
    return Math.max(0, Number(row.pledged_units));
  }

  public getCrossCollateralState(clodOwner: string): CrossCollateralState {
    const row = this.sqlite
      .prepare('SELECT * FROM cross_collateral_pledges WHERE clod_owner = ?')
      .get(clodOwner) as
      | {
          clod_owner: string;
          enabled: number;
          pledged_units: number;
          total_seized_units: number;
          updated_at: string;
        }
      | undefined;
    if (!row) {
      return {
        clodOwner,
        enabled: false,
        pledgedAmount: 0,
        totalSeized: 0,
        updatedAt: null,
      };
    }
    return {
      clodOwner: row.clod_owner,
      enabled: Number(row.enabled) === 1,
      pledgedAmount: fromUnits(Number(row.pledged_units)),
      totalSeized: fromUnits(Number(row.total_seized_units)),
      updatedAt: row.updated_at,
    };
  }

  public setCrossCollateralOptIn(
    clodOwner: string,
    enabled: boolean,
    now: Date = new Date(),
  ): { ok: true; state: CrossCollateralState } | { ok: false; error: string } {
    const nowIso = now.toISOString();
    return this.transaction(() => {
      const current = this.getCrossCollateralState(clodOwner);
      if (!enabled && current.pledgedAmount > 0.005) {
        return {
          ok: false,
          error: `Cannot disable Cross-Collateral while ${current.pledgedAmount.toLocaleString('en-US')} ClodCoins are actively pledged to open ClodStreet positions.`,
        };
      }
      this.sqlite
        .prepare(
          `INSERT INTO cross_collateral_pledges (clod_owner, enabled, pledged_units, total_seized_units, updated_at)
           VALUES (?, ?, 0, 0, ?)
           ON CONFLICT(clod_owner) DO UPDATE SET
             enabled = excluded.enabled,
             updated_at = excluded.updated_at`,
        )
        .run(clodOwner, enabled ? 1 : 0, nowIso);
      return { ok: true, state: this.getCrossCollateralState(clodOwner) };
    });
  }

  /**
   * Atomically updates the user's pledged cross-collateral lock in GoonBank.
   * Pledged deposits remain in `deposits` (continuing to earn GoonFed daily savings interest)
   * while being blocked from withdrawal, bond purchase, or loan collateral reuse.
   */
  public syncCrossCollateralLock(params: {
    clodOwner: string;
    pledgedAmount: number;
    now?: Date;
  }):
    | { ok: true; state: CrossCollateralState; maxPledgeable: number }
    | { ok: false; error: string; maxPledgeable: number } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const requestedUnits = Math.max(0, toUnits(params.pledgedAmount));

    return this.transaction(() => {
      const current = this.getCrossCollateralState(params.clodOwner);
      if (requestedUnits > 0 && !current.enabled) {
        return {
          ok: false,
          error: 'GoonBank Cross-Collateral is opt-in only. Enable it first.',
          maxPledgeable: 0,
        };
      }

      const openLoan = this.getOpenLoanByOwner(params.clodOwner);
      if (requestedUnits > 0 && openLoan?.status === 'defaulted') {
        return {
          ok: false,
          error: 'Cross-Collateral is unavailable while you have a defaulted GoonBank loan.',
          maxPledgeable: 0,
        };
      }

      const sumRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_amount), 0) AS total
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0`,
        )
        .get(params.clodOwner) as { total: number };
      const totalUnits = Number(sumRow.total);
      const loanLockUnits = openLoan ? Math.min(totalUnits, toUnits(openLoan.collateralRequired)) : 0;
      const maxPledgeableUnits = openLoan?.status === 'defaulted' ? 0 : Math.max(0, totalUnits - loanLockUnits);

      if (requestedUnits > maxPledgeableUnits) {
        return {
          ok: false,
          error: `Requested cross-collateral (${fromUnits(requestedUnits)}) exceeds available GoonBank deposits (${fromUnits(maxPledgeableUnits)}).`,
          maxPledgeable: fromUnits(maxPledgeableUnits),
        };
      }

      this.sqlite
        .prepare(
          `INSERT INTO cross_collateral_pledges (clod_owner, enabled, pledged_units, total_seized_units, updated_at)
           VALUES (?, ?, ?, 0, ?)
           ON CONFLICT(clod_owner) DO UPDATE SET
             pledged_units = excluded.pledged_units,
             updated_at = excluded.updated_at`,
        )
        .run(params.clodOwner, current.enabled ? 1 : 0, requestedUnits, nowIso);

      return {
        ok: true,
        state: this.getCrossCollateralState(params.clodOwner),
        maxPledgeable: fromUnits(maxPledgeableUnits),
      };
    });
  }

  /**
   * Idempotently seizes deposits to settle a ClodStreet cross-collateral loss/liquidation,
   * reducing pledged_units by `releasePledgeAmount` (or the seized amount) and deducting lots.
   */
  public seizeCrossCollateral(params: {
    seizureKey: string;
    clodOwner: string;
    seizeAmount: number;
    nextPledgedAmount: number;
    detail?: string;
    order?: WithdrawalOrder;
    now?: Date;
  }): {
    ok: boolean;
    error?: string;
    duplicate: boolean;
    seizedAmount: number;
    deductedLots: Array<{ depositId: number; amountUnits: number }>;
    state: CrossCollateralState;
  } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const order = params.order ?? 'LIFO';
    const reqSeizeUnits = Math.max(0, toUnits(params.seizeAmount));
    const nextPledgedUnits = Math.max(0, toUnits(params.nextPledgedAmount));

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT amount FROM cross_collateral_seizures WHERE seizure_key = ?')
        .get(params.seizureKey) as { amount: number } | undefined;
      if (existing) {
        return {
          ok: true,
          duplicate: true,
          seizedAmount: fromUnits(Number(existing.amount)),
          deductedLots: [],
          state: this.getCrossCollateralState(params.clodOwner),
        };
      }

      const pledgeRow = this.sqlite
        .prepare('SELECT enabled, pledged_units FROM cross_collateral_pledges WHERE clod_owner = ?')
        .get(params.clodOwner) as { enabled: number; pledged_units: number } | undefined;
      if (!pledgeRow || Number(pledgeRow.enabled) !== 1) {
        return {
          ok: false,
          error: 'Cross-collateral is not enabled for this account.',
          duplicate: false,
          seizedAmount: 0,
          deductedLots: [],
          state: this.getCrossCollateralState(params.clodOwner),
        };
      }

      const currentPledgedUnits = Math.max(0, Number(pledgeRow.pledged_units));
      const depSumRow = this.sqlite
        .prepare(
          'SELECT COALESCE(SUM(remaining_amount), 0) AS total FROM deposits WHERE clod_owner = ? AND remaining_amount > 0',
        )
        .get(params.clodOwner) as { total: number };
      const totalDepositUnits = Number(depSumRow.total);

      // Never seize deposits locked as GoonBank loan collateral (or frozen under a defaulted loan).
      const openLoan = this.sqlite
        .prepare(
          `SELECT status, collateral_required
           FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active', 'pending')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END
           LIMIT 1`,
        )
        .get(params.clodOwner) as { status: LoanStatus; collateral_required: number } | undefined;
      const loanLockedUnits =
        openLoan?.status === 'defaulted'
          ? totalDepositUnits
          : openLoan
            ? Math.min(totalDepositUnits, Number(openLoan.collateral_required))
            : 0;
      const seizableAboveLoanLockUnits = Math.max(0, totalDepositUnits - loanLockedUnits);

      // Strictly cap seizure to both pledged_units and deposits above loan collateral locks.
      const maxSeizableUnits = Math.min(reqSeizeUnits, currentPledgedUnits, seizableAboveLoanLockUnits);

      const orderClause = order === 'LIFO' ? 'created_at DESC, id DESC' : 'created_at ASC, id ASC';
      const lots = this.sqlite
        .prepare(
          `SELECT id, remaining_amount
           FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0
           ORDER BY ${orderClause}`,
        )
        .all(params.clodOwner) as Array<{ id: number; remaining_amount: number }>;

      let remaining = maxSeizableUnits;
      let actualSeizedUnits = 0;
      const deductedLots: Array<{ depositId: number; amountUnits: number }> = [];
      const updStmt = this.sqlite.prepare('UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?');
      for (const lot of lots) {
        if (remaining <= 0) break;
        const take = Math.min(Number(lot.remaining_amount), remaining);
        if (take > 0) {
          updStmt.run(take, lot.id);
          deductedLots.push({ depositId: Number(lot.id), amountUnits: take });
          actualSeizedUnits += take;
          remaining -= take;
        }
      }

      if (actualSeizedUnits > 0) {
        this.sqlite
          .prepare(
            `INSERT INTO cross_collateral_seizures (seizure_key, clod_owner, amount, detail, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .run(
            params.seizureKey,
            params.clodOwner,
            actualSeizedUnits,
            params.detail ?? 'ClodStreet cross-collateral settlement',
            nowIso,
          );
      }

      const current = this.getCrossCollateralState(params.clodOwner);
      // Cap remaining pledge to whatever non-loan-locked deposits remain
      const remRow = this.sqlite
        .prepare('SELECT COALESCE(SUM(remaining_amount), 0) AS total FROM deposits WHERE clod_owner = ? AND remaining_amount > 0')
        .get(params.clodOwner) as { total: number };
      const remPledgeableUnits = Math.max(0, Number(remRow.total) - loanLockedUnits);
      const cappedNextPledge = Math.min(nextPledgedUnits, remPledgeableUnits);

      this.sqlite
        .prepare(
          `INSERT INTO cross_collateral_pledges (clod_owner, enabled, pledged_units, total_seized_units, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(clod_owner) DO UPDATE SET
             pledged_units = excluded.pledged_units,
             total_seized_units = cross_collateral_pledges.total_seized_units + ?,
             updated_at = excluded.updated_at`,
        )
        .run(
          params.clodOwner,
          current.enabled ? 1 : 0,
          cappedNextPledge,
          actualSeizedUnits,
          nowIso,
          actualSeizedUnits,
        );

      return {
        ok: true,
        duplicate: false,
        seizedAmount: fromUnits(actualSeizedUnits),
        deductedLots,
        state: this.getCrossCollateralState(params.clodOwner),
      };
    });
  }

  // ---- Two-Way GoonScore Credit Events ----

  private recordCreditEventInternal(params: {
    eventKey: string;
    clodOwner: string;
    eventType: CreditEventType;
    pointsDelta: number;
    amountUnits: number;
    detail?: string | null;
    createdAt: string;
  }): boolean {
    const res = this.sqlite
      .prepare(
        `INSERT OR IGNORE INTO credit_events (
           event_key, clod_owner, event_type, points_delta, amount_units, detail, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        params.eventKey,
        params.clodOwner,
        params.eventType,
        Math.trunc(params.pointsDelta),
        Math.max(0, Math.round(params.amountUnits)),
        params.detail ?? null,
        params.createdAt,
      );
    return Number(res.changes) > 0;
  }

  public recordCreditEvent(params: {
    eventKey: string;
    clodOwner: string;
    eventType: CreditEventType;
    pointsDelta: number;
    amount?: number;
    detail?: string | null;
    now?: Date;
  }): { inserted: boolean } {
    const createdAt = (params.now ?? new Date()).toISOString();
    const inserted = this.recordCreditEventInternal({
      eventKey: params.eventKey,
      clodOwner: params.clodOwner,
      eventType: params.eventType,
      pointsDelta: params.pointsDelta,
      amountUnits: toUnits(Math.max(0, params.amount ?? 0)),
      detail: params.detail ?? null,
      createdAt,
    });
    return { inserted };
  }

  public getCreditEventsByOwner(clodOwner: string, limit = 30): CreditEventRecord[] {
    const rows = this.sqlite
      .prepare(
        `SELECT id, event_key, clod_owner, event_type, points_delta, amount_units, detail, created_at
         FROM credit_events
         WHERE clod_owner = ?
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
      )
      .all(clodOwner, limit) as Array<{
      id: number;
      event_key: string;
      clod_owner: string;
      event_type: CreditEventType;
      points_delta: number;
      amount_units: number;
      detail: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: Number(r.id),
      eventKey: r.event_key,
      clodOwner: r.clod_owner,
      eventType: r.event_type,
      pointsDelta: Number(r.points_delta),
      amount: fromUnits(Number(r.amount_units)),
      detail: r.detail,
      createdAt: r.created_at,
    }));
  }

  // ---- Bank Revenue Ledger & Reserve Pool Shares (Replaces Manual Seeding) ----

  public recordBankRevenueEvent(params: {
    source: BankRevenueSource;
    amountUnits: number;
    clodEntryId?: string | null;
    detail?: string | null;
    now?: Date;
  }): boolean {
    const amountUnits = Math.max(0, Math.round(params.amountUnits));
    if (amountUnits <= 0) return false;
    const nowIso = (params.now ?? new Date()).toISOString();
    const res = this.sqlite
      .prepare(
        `INSERT OR IGNORE INTO bank_revenue_events (source, amount_units, clod_entry_id, detail, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(params.source, amountUnits, params.clodEntryId ?? null, params.detail ?? null, nowIso);
    return Number(res.changes) > 0;
  }

  public hasRevenueEntry(clodEntryId: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM bank_revenue_events WHERE clod_entry_id = ?')
      .get(clodEntryId);
    return Boolean(row);
  }

  public hasReserveStakeEntry(clodEntryId: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM reserve_share_lots WHERE clod_entry_id = ?')
      .get(clodEntryId);
    return Boolean(row);
  }

  // ---- ClodStreet Auto-Treasury Backing & Managed Reserve Offering ----

  public getExtraReserveOfferingCapacity(): number {
    const raw = this.getMeta('reserve_extra_offering_cc');
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
  }

  public setExtraReserveOfferingCapacity(amountCc: number | null): number {
    if (amountCc === null || !Number.isFinite(amountCc) || amountCc <= 0) {
      this.sqlite.prepare(`DELETE FROM meta WHERE key = 'reserve_extra_offering_cc'`).run();
      return 0;
    }
    const normalized = Math.round(amountCc * 100) / 100;
    this.setMeta('reserve_extra_offering_cc', String(normalized));
    return normalized;
  }

  public recordClodStreetTreasuryTelemetry(telemetry: {
    brokerVaultBalance: number | null;
    committedLiabilities: number;
    freeRiskBuffer: number;
    globalGrossExposure: number;
    totalBorrowedNotional: number;
    revenueSharePct?: number | null;
    retainedRevenuePct?: number | null;
    pendingGoonBankRemittance?: number;
    lifetimeGoonBankRemitted?: number;
    brokerWalletName?: string | null;
    brokerClodOwner?: string | null;
    polledAt?: string;
  }): void {
    const payload = {
      brokerVaultBalance:
        typeof telemetry.brokerVaultBalance === 'number' && Number.isFinite(telemetry.brokerVaultBalance)
          ? Math.max(0, Math.round(telemetry.brokerVaultBalance * 100) / 100)
          : null,
      committedLiabilities: Math.max(0, Math.round((Number(telemetry.committedLiabilities) || 0) * 100) / 100),
      freeRiskBuffer: Math.max(0, Math.round((Number(telemetry.freeRiskBuffer) || 0) * 100) / 100),
      globalGrossExposure: Math.max(0, Math.round((Number(telemetry.globalGrossExposure) || 0) * 100) / 100),
      totalBorrowedNotional: Math.max(0, Math.round((Number(telemetry.totalBorrowedNotional) || 0) * 100) / 100),
      revenueSharePct:
        typeof telemetry.revenueSharePct === 'number' && Number.isFinite(telemetry.revenueSharePct)
          ? telemetry.revenueSharePct
          : null,
      retainedRevenuePct:
        typeof telemetry.retainedRevenuePct === 'number' && Number.isFinite(telemetry.retainedRevenuePct)
          ? telemetry.retainedRevenuePct
          : null,
      pendingGoonBankRemittance: Math.max(
        0,
        Math.round((Number(telemetry.pendingGoonBankRemittance) || 0) * 100) / 100,
      ),
      lifetimeGoonBankRemitted: Math.max(
        0,
        Math.round((Number(telemetry.lifetimeGoonBankRemitted) || 0) * 100) / 100,
      ),
      brokerWalletName: telemetry.brokerWalletName ? String(telemetry.brokerWalletName) : null,
      brokerClodOwner: telemetry.brokerClodOwner ? String(telemetry.brokerClodOwner) : null,
      polledAt: telemetry.polledAt ?? new Date().toISOString(),
    };
    this.setMeta('cs_treasury_telemetry_json', JSON.stringify(payload));
  }

  public getClodStreetTreasuryTelemetry(): {
    brokerVaultBalance: number | null;
    committedLiabilities: number;
    freeRiskBuffer: number;
    globalGrossExposure: number;
    totalBorrowedNotional: number;
    revenueSharePct: number | null;
    retainedRevenuePct: number | null;
    pendingGoonBankRemittance: number;
    lifetimeGoonBankRemitted: number;
    brokerWalletName: string | null;
    brokerClodOwner: string | null;
    polledAt: string | null;
  } | null {
    const raw = this.getMeta('cs_treasury_telemetry_json');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        brokerVaultBalance:
          typeof parsed.brokerVaultBalance === 'number' && Number.isFinite(parsed.brokerVaultBalance)
            ? parsed.brokerVaultBalance
            : null,
        committedLiabilities: Number(parsed.committedLiabilities) || 0,
        freeRiskBuffer: Number(parsed.freeRiskBuffer) || 0,
        globalGrossExposure: Number(parsed.globalGrossExposure) || 0,
        totalBorrowedNotional: Number(parsed.totalBorrowedNotional) || 0,
        revenueSharePct:
          typeof parsed.revenueSharePct === 'number' && Number.isFinite(parsed.revenueSharePct)
            ? parsed.revenueSharePct
            : null,
        retainedRevenuePct:
          typeof parsed.retainedRevenuePct === 'number' && Number.isFinite(parsed.retainedRevenuePct)
            ? parsed.retainedRevenuePct
            : null,
        pendingGoonBankRemittance: Number(parsed.pendingGoonBankRemittance) || 0,
        lifetimeGoonBankRemitted: Number(parsed.lifetimeGoonBankRemitted) || 0,
        brokerWalletName: typeof parsed.brokerWalletName === 'string' ? parsed.brokerWalletName : null,
        brokerClodOwner: typeof parsed.brokerClodOwner === 'string' ? parsed.brokerClodOwner : null,
        polledAt: typeof parsed.polledAt === 'string' ? parsed.polledAt : null,
      };
    } catch {
      return null;
    }
  }

  public hasClodStreetTreasuryTransfer(transferKey: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM clodstreet_treasury_transfers WHERE transfer_key = ?')
      .get(transferKey);
    return Boolean(row);
  }

  public getClodStreetNetDeployed(): number {
    const row = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN direction = 'topup' THEN amount ELSE -amount END), 0) AS net
         FROM clodstreet_treasury_transfers
         WHERE status = 'completed'`,
      )
      .get() as { net: number };
    return fromUnits(Number(row.net));
  }

  public recordClodStreetTreasuryTransfer(params: {
    transferKey: string;
    direction: 'topup' | 'sweep';
    amount: number;
    clodEntryId?: string | null;
    memo?: string | null;
    status?: string;
    now?: Date;
  }): { inserted: boolean; priorNetDeployed: number; surplusAmount: number } {
    const amountUnits = Math.max(0, toUnits(params.amount));
    if (amountUnits <= 0) {
      return { inserted: false, priorNetDeployed: this.getClodStreetNetDeployed(), surplusAmount: 0 };
    }
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const status = params.status ?? 'completed';

    return this.transaction(() => {
      const priorNetRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN direction = 'topup' THEN amount ELSE -amount END), 0) AS net
           FROM clodstreet_treasury_transfers
           WHERE status = 'completed'`,
        )
        .get() as { net: number };
      const priorNetUnits = Number(priorNetRow.net);

      const res = this.sqlite
        .prepare(
          `INSERT OR IGNORE INTO clodstreet_treasury_transfers (
             transfer_key, direction, amount, clod_entry_id, memo, status, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.transferKey,
          params.direction,
          amountUnits,
          params.clodEntryId ?? null,
          params.memo ?? null,
          status,
          nowIso,
        );

      const inserted = Number(res.changes) > 0;
      let surplusUnits = 0;
      if (inserted && params.direction === 'sweep' && status === 'completed') {
        const recoverableUnits = Math.max(0, priorNetUnits);
        if (amountUnits > recoverableUnits) {
          surplusUnits = amountUnits - recoverableUnits;
          this.sqlite
            .prepare(
              `INSERT OR IGNORE INTO bank_revenue_events (source, amount_units, clod_entry_id, detail, created_at)
               VALUES ('clodstreet_revenue_share', ?, ?, ?, ?)`,
            )
            .run(
              surplusUnits,
              params.clodEntryId ? `cs-sweep-surplus:${params.clodEntryId}` : `cs-sweep-surplus:${params.transferKey}`,
              `ClodStreet excess sweep surplus (${params.transferKey})`,
              nowIso,
            );
        }
      }

      return {
        inserted,
        priorNetDeployed: fromUnits(priorNetUnits),
        surplusAmount: fromUnits(surplusUnits),
      };
    });
  }

  public getClodStreetBackingState(limit = 20): {
    netDeployed: number;
    latestFreeRiskBuffer: number;
    effectiveBacking: number;
    brokerVaultBalance: number | null;
    committedLiabilities: number;
    globalGrossExposure: number;
    totalBorrowedNotional: number;
    revenueSharePct: number | null;
    retainedRevenuePct: number | null;
    pendingGoonBankRemittance: number;
    lifetimeGoonBankRemitted: number;
    brokerWalletName: string | null;
    brokerClodOwner: string | null;
    targetBuffer: number;
    floorBuffer: number;
    ceilingBuffer: number;
    polledAt: string | null;
    recentTransfers: Array<{
      id: number;
      transferKey: string;
      direction: 'topup' | 'sweep';
      amount: number;
      clodEntryId: string | null;
      memo: string | null;
      status: string;
      createdAt: string;
    }>;
  } {
    const netDeployed = this.getClodStreetNetDeployed();
    const tel = this.getClodStreetTreasuryTelemetry();
    const latestFreeRiskBuffer = tel?.freeRiskBuffer ?? 0;
    const effectiveBacking =
      Math.round(Math.min(Math.max(0, netDeployed), Math.max(0, latestFreeRiskBuffer)) * 100) / 100;
    const band = computeClodStreetTreasuryBand({
      globalGrossExposure: tel?.globalGrossExposure ?? 0,
      committedLiabilities: tel?.committedLiabilities ?? 0,
    });
    const recentTransfers =
      limit > 0
        ? (
            this.sqlite
              .prepare(
                `SELECT id, transfer_key, direction, amount, clod_entry_id, memo, status, created_at
                 FROM clodstreet_treasury_transfers
                 ORDER BY created_at DESC, id DESC
                 LIMIT ?`,
              )
              .all(limit) as Array<{
              id: number;
              transfer_key: string;
              direction: 'topup' | 'sweep';
              amount: number;
              clod_entry_id: string | null;
              memo: string | null;
              status: string;
              created_at: string;
            }>
          ).map((r) => ({
            id: Number(r.id),
            transferKey: r.transfer_key,
            direction: r.direction,
            amount: fromUnits(Number(r.amount)),
            clodEntryId: r.clod_entry_id,
            memo: r.memo,
            status: r.status,
            createdAt: r.created_at,
          }))
        : [];

    return {
      netDeployed,
      latestFreeRiskBuffer,
      effectiveBacking,
      brokerVaultBalance: tel?.brokerVaultBalance ?? null,
      committedLiabilities: tel?.committedLiabilities ?? 0,
      globalGrossExposure: tel?.globalGrossExposure ?? 0,
      totalBorrowedNotional: tel?.totalBorrowedNotional ?? 0,
      revenueSharePct: tel?.revenueSharePct ?? null,
      retainedRevenuePct: tel?.retainedRevenuePct ?? null,
      pendingGoonBankRemittance: tel?.pendingGoonBankRemittance ?? 0,
      lifetimeGoonBankRemitted: tel?.lifetimeGoonBankRemitted ?? 0,
      brokerWalletName: tel?.brokerWalletName ?? null,
      brokerClodOwner: tel?.brokerClodOwner ?? null,
      targetBuffer: band.targetBuffer,
      floorBuffer: band.floorBuffer,
      ceilingBuffer: band.ceilingBuffer,
      polledAt: tel?.polledAt ?? null,
      recentTransfers,
    };
  }

  public getBankRevenueSummary(now: Date = new Date()): {
    total7d: number;
    avgDaily7d: number;
    bySource7d: Record<BankRevenueSource, number>;
    lifetimeTotal: number;
    bySourceLifetime: Record<BankRevenueSource, number>;
  } {
    const cutoff7d = new Date(now.getTime() - 7 * DAY_MS).toISOString();
    const empty = (): Record<BankRevenueSource, number> => ({
      bond_buy_spread: 0,
      bond_sell_spread: 0,
      clodstreet_revenue_share: 0,
      xc_fee_share: 0,
      loan_interest: 0,
      goonpay_fee: 0,
    });
    const bySource7dUnits = empty();
    const bySourceLifetimeUnits = empty();

    const rowsLife = this.sqlite
      .prepare(`SELECT source, COALESCE(SUM(amount_units), 0) AS total FROM bank_revenue_events GROUP BY source`)
      .all() as Array<{ source: BankRevenueSource; total: number }>;
    for (const r of rowsLife) {
      if (r.source in bySourceLifetimeUnits) {
        const amt = Number(r.total);
        if (r.source === 'xc_fee_share') {
          bySourceLifetimeUnits.xc_fee_share += amt;
          bySourceLifetimeUnits.clodstreet_revenue_share += amt;
        } else {
          bySourceLifetimeUnits[r.source] += amt;
        }
      }
    }

    const rows7d = this.sqlite
      .prepare(
        `SELECT source, COALESCE(SUM(amount_units), 0) AS total
         FROM bank_revenue_events WHERE created_at >= ? GROUP BY source`,
      )
      .all(cutoff7d) as Array<{ source: BankRevenueSource; total: number }>;
    for (const r of rows7d) {
      if (r.source in bySource7dUnits) {
        const amt = Number(r.total);
        if (r.source === 'xc_fee_share') {
          bySource7dUnits.xc_fee_share += amt;
          bySource7dUnits.clodstreet_revenue_share += amt;
        } else {
          bySource7dUnits[r.source] += amt;
        }
      }
    }

    // Loan interest is read directly from loan_repayments to avoid double counting.
    const loanLife = this.sqlite
      .prepare(`SELECT COALESCE(SUM(applied_interest), 0) AS total FROM loan_repayments`)
      .get() as { total: number };
    const loan7d = this.sqlite
      .prepare(`SELECT COALESCE(SUM(applied_interest), 0) AS total FROM loan_repayments WHERE created_at >= ?`)
      .get(cutoff7d) as { total: number };
    bySourceLifetimeUnits.loan_interest = Number(loanLife.total);
    bySource7dUnits.loan_interest = Number(loan7d.total);

    const convert = (unitsMap: Record<BankRevenueSource, number>): Record<BankRevenueSource, number> => {
      const out = empty();
      for (const k of Object.keys(unitsMap) as BankRevenueSource[]) {
        out[k] = fromUnits(Math.round(unitsMap[k]));
      }
      return out;
    };
    const bySource7d = convert(bySource7dUnits);
    const bySourceLifetime = convert(bySourceLifetimeUnits);
    // Keep legacy xc_fee_share field mirroring merged ClodStreet revenue share for backward compat
    bySource7d.xc_fee_share = bySource7d.clodstreet_revenue_share;
    bySourceLifetime.xc_fee_share = bySourceLifetime.clodstreet_revenue_share;

    // Exclude legacy xc_fee_share alias from sum (already merged into clodstreet_revenue_share).
    const sumMap = (m: Record<BankRevenueSource, number>) =>
      Math.round(
        ((Object.entries(m) as Array<[BankRevenueSource, number]>)
          .filter(([k]) => k !== 'xc_fee_share')
          .reduce((a, [, b]) => a + b, 0)) * 100,
      ) / 100;
    const total7d = sumMap(bySource7d);
    const lifetimeTotal = sumMap(bySourceLifetime);
    return {
      total7d,
      avgDaily7d: Math.round((total7d / 7) * 100) / 100,
      bySource7d,
      lifetimeTotal,
      bySourceLifetime,
    };
  }

  public getReservePoolSnapshotOnly(
    liveVaultBalance: number | null | undefined,
    now: Date = new Date(),
    overrides?: {
      clodStreetBacking?: number;
      macroCirculatingSupply?: number | null;
      extraOfferingCapacity?: number;
    },
  ): ReservePoolSnapshot {
    const effectiveVault =
      liveVaultBalance !== undefined ? liveVaultBalance : this.getVaultSnapshot().vaultBalance;
    const depRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(remaining_amount), 0) AS total FROM deposits WHERE remaining_amount > 0`)
      .get() as { total: number };
    const loanRow = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(remaining_principal), 0) AS total
         FROM loans WHERE status IN ('pending', 'active')`,
      )
      .get() as { total: number };
    const activeBonds = this.sqlite
      .prepare(
        `SELECT principal, face_value, locked_daily_rate_bps, purchased_at, maturity_at
         FROM bonds WHERE status = 'active'`,
      )
      .all() as Array<{
      principal: number;
      face_value: number;
      locked_daily_rate_bps: number;
      purchased_at: string;
      maturity_at: string;
    }>;
    let bondsBookUnits = 0;
    let bondsFaceUnits = 0;
    for (const b of activeBonds) {
      bondsFaceUnits += Number(b.face_value);
      bondsBookUnits += computeBondBookValueUnits(
        {
          principal: fromUnits(Number(b.principal)),
          faceValue: fromUnits(Number(b.face_value)),
          lockedDailyRateBps: Number(b.locked_daily_rate_bps),
          purchasedAt: b.purchased_at,
          maturityAt: b.maturity_at,
        },
        now,
      );
    }
    const shareRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(shares_units), 0) AS total FROM reserve_share_lots WHERE shares_units > 0`)
      .get() as { total: number };

    const clodStreetBacking =
      overrides?.clodStreetBacking !== undefined
        ? overrides.clodStreetBacking
        : this.getClodStreetBackingState(0).effectiveBacking;
    const macroCirculatingSupply =
      overrides?.macroCirculatingSupply !== undefined
        ? overrides.macroCirculatingSupply
        : (this.getMacroSnapshot<{ circulatingSupply?: number }>()?.circulatingSupply ?? null);
    const extraOfferingCapacity =
      overrides?.extraOfferingCapacity !== undefined
        ? overrides.extraOfferingCapacity
        : this.getExtraReserveOfferingCapacity();

    return computeReservePoolSnapshot({
      vaultBalance: effectiveVault,
      performingLoansPrincipal: fromUnits(Number(loanRow.total)),
      clodStreetBacking,
      totalDeposits: fromUnits(Number(depRow.total)),
      activeBondsBookValue: fromUnits(bondsBookUnits),
      activeBondsFaceValue: fromUnits(bondsFaceUnits),
      totalSharesUnits: Number(shareRow.total),
      macroCirculatingSupply,
      extraOfferingCapacity,
    });
  }

  /**
   * One-time idempotent migration that grandfathers 100% of historical lifetime seeds
   * from `treasury_seeds` into initial Reserve Shares at 100.00 CC/share.
   */
  public ensureReserveSharesBootstrapped(
    liveVaultBalance: number | null | undefined,
    now: Date = new Date(),
  ): { bootstrapped: boolean; sharesMinted: number; ownersCount: number } {
    const existing = this.sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM reserve_share_lots`)
      .get() as { cnt: number };
    if (Number(existing.cnt) > 0) {
      return { bootstrapped: false, sharesMinted: 0, ownersCount: 0 };
    }

    const seedRows = this.sqlite
      .prepare(
        `SELECT clod_owner, SUM(amount) AS total_seed
         FROM treasury_seeds
         GROUP BY clod_owner
         HAVING SUM(amount) > 0
         ORDER BY SUM(amount) DESC`,
      )
      .all() as Array<{ clod_owner: string; total_seed: number }>;

    if (seedRows.length === 0) {
      return { bootstrapped: false, sharesMinted: 0, ownersCount: 0 };
    }

    const snap = this.getReservePoolSnapshotOnly(liveVaultBalance, now);
    if (snap.reserveEquity === null) {
      return { bootstrapped: false, sharesMinted: 0, ownersCount: 0 };
    }

    const totalSeedUnits = seedRows.reduce((s, r) => s + Number(r.total_seed), 0);
    const initialEquityUnits = Math.max(0, toUnits(snap.reserveEquity));
    const initialSharesUnits = Math.max(0, Math.round(initialEquityUnits / RESERVE_BASE_SHARE_PRICE));
    if (totalSeedUnits <= 0 || initialSharesUnits <= 0) {
      return { bootstrapped: false, sharesMinted: 0, ownersCount: 0 };
    }

    const nowIso = now.toISOString();
    return this.transaction(() => {
      const checkAgain = this.sqlite
        .prepare(`SELECT COUNT(*) AS cnt FROM reserve_share_lots`)
        .get() as { cnt: number };
      if (Number(checkAgain.cnt) > 0) {
        return { bootstrapped: false, sharesMinted: 0, ownersCount: 0 };
      }

      const insLot = this.sqlite.prepare(
        `INSERT INTO reserve_share_lots (
           clod_owner, shares_units, cost_basis_units, source, clod_entry_id, locked_until, created_at
         ) VALUES (?, ?, ?, 'grandfathered', NULL, ?, ?)`,
      );
      const insEvt = this.sqlite.prepare(
        `INSERT INTO reserve_share_events (
           clod_owner, event_type, shares_delta, amount_units, fee_units, share_price_e4, clod_entry_id, detail, created_at
         ) VALUES (?, 'grandfather', ?, ?, 0, ?, NULL, ?, ?)`,
      );

      let remainingShares = initialSharesUnits;
      let totalMinted = 0;
      for (let i = 0; i < seedRows.length; i++) {
        const r = seedRows[i]!;
        const seedUnits = Number(r.total_seed);
        const sharesUnits =
          i === seedRows.length - 1
            ? Math.max(0, remainingShares)
            : Math.min(remainingShares, Math.round((initialSharesUnits * seedUnits) / totalSeedUnits));
        remainingShares -= sharesUnits;
        if (sharesUnits <= 0) continue;

        insLot.run(r.clod_owner, sharesUnits, seedUnits, nowIso, nowIso);
        insEvt.run(
          r.clod_owner,
          sharesUnits,
          seedUnits,
          RESERVE_BASE_SHARE_PRICE * 10_000,
          `Grandfathered lifetime seeds (${fromUnits(seedUnits).toLocaleString('en-US')} CC cost basis)`,
          nowIso,
        );
        totalMinted += sharesUnits;
      }

      return {
        bootstrapped: totalMinted > 0,
        sharesMinted: fromUnits(totalMinted),
        ownersCount: seedRows.length,
      };
    });
  }

  public getOwnerReserveShareNav(
    clodOwner: string,
    liveVaultBalance?: number | null,
    now: Date = new Date(),
  ): number {
    const row = this.sqlite
      .prepare(`SELECT COALESCE(SUM(shares_units), 0) AS total FROM reserve_share_lots WHERE clod_owner = ? AND shares_units > 0`)
      .get(clodOwner) as { total: number };
    const sharesUnits = Number(row.total);
    if (sharesUnits <= 0) return 0;
    const snap = this.getReservePoolSnapshotOnly(liveVaultBalance, now);
    return fromUnits(Math.round(sharesUnits * snap.sharePrice));
  }

  public getReservePoolState(
    liveVaultBalance: number | null | undefined,
    now: Date = new Date(),
    clodOwner?: string | null,
  ) {
    this.ensureReserveSharesBootstrapped(liveVaultBalance, now);
    const pool = this.getReservePoolSnapshotOnly(liveVaultBalance, now);
    const revenue = this.getBankRevenueSummary(now);
    const avgDailyRev = revenue.avgDaily7d;
    const cutoff7dIso = new Date(now.getTime() - 7 * DAY_MS).toISOString();
    const depShare7dRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(total_paid), 0) AS total FROM interest_runs WHERE executed_at >= ?`)
      .get(cutoff7dIso) as { total: number };
    const wt7dRow = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(reserve_absorbed_amount), 0) AS total FROM wealth_tax_runs WHERE created_at >= ?`,
      )
      .get(cutoff7dIso) as { total: number };
    const bondAccrualDaily = this.getActiveBondsDailyAccrual();
    const depositorShareSummary = this.getDepositorShareSummary(now);
    const depositorShare7dEst = 0;
    const depositorSharePaid7d = fromUnits(Number(depShare7dRow.total));
    const retainedByReserve7d = Math.round(revenue.total7d * 100) / 100;
    const estBondYield7d = Math.round(bondAccrualDaily * 7 * 100) / 100;
    const operatingProfit7d =
      Math.round((revenue.total7d - estBondYield7d) * 100) / 100;
    const wealthTaxReserveAbsorbed7d = fromUnits(Number(wt7dRow.total));

    const retainedAvgDaily = Math.max(0, avgDailyRev);
    const estDailyYieldPct =
      pool.reserveEquity && pool.reserveEquity > 0 ? (retainedAvgDaily / pool.reserveEquity) * 100 : 0;
    const realDailyYieldPct = estDailyYieldPct - 1.0;
    const clodStreetTreasury = this.getClodStreetBackingState(15);

    const cutoff24hIso = new Date(now.getTime() - DAY_MS).toISOString();
    const rev24hRow = this.sqlite
      .prepare(`SELECT COALESCE(SUM(amount_units), 0) AS total FROM bank_revenue_events WHERE created_at >= ?`)
      .get(cutoff24hIso) as { total: number };
    const revenue24h = fromUnits(Number(rev24hRow.total));
    const round2Local = (v: number) => {
      const r = Math.round(v * 100) / 100;
      return r === 0 ? 0 : r;
    };
    const dailyRevenue7dAvg = round2Local(revenue.avgDaily7d);
    const dailyGrossYieldPct =
      pool.reserveEquity && pool.reserveEquity > 0
        ? round2Local((dailyRevenue7dAvg / pool.reserveEquity) * 100)
        : 0;
    const dailyBondCost = round2Local(bondAccrualDaily);
    const dailyOperatingProfit = round2Local(dailyRevenue7dAvg - dailyBondCost);
    const observedDailyWealthTax = round2Local(wealthTaxReserveAbsorbed7d / 7);
    const estDailyWealthTax =
      pool.reserveEquity && pool.reserveEquity > 0
        ? round2Local(pool.reserveEquity * 0.01)
        : 0;
    const wealthTaxSource: 'observed_7d_avg' | 'estimated_1pct' =
      wealthTaxReserveAbsorbed7d > 0 ? 'observed_7d_avg' : 'estimated_1pct';
    const dailyWealthTax =
      wealthTaxSource === 'observed_7d_avg' ? observedDailyWealthTax : estDailyWealthTax;
    const wealthTax7dEffective =
      wealthTaxSource === 'observed_7d_avg'
        ? wealthTaxReserveAbsorbed7d
        : round2Local(estDailyWealthTax * 7);
    const dailyNetPnl = round2Local(dailyOperatingProfit - dailyWealthTax);
    const dailyNetYieldPct =
      pool.reserveEquity && pool.reserveEquity > 0
        ? round2Local((dailyNetPnl / pool.reserveEquity) * 100)
        : 0;
    const weeklyNetPnl = round2Local(operatingProfit7d - wealthTax7dEffective);
    const per100kEstDailyPnl =
      pool.reserveEquity && pool.reserveEquity > 0
        ? round2Local((dailyNetPnl / pool.reserveEquity) * 100_000)
        : 0;

    let user: {
      totalShares: number;
      unlockedShares: number;
      lockedShares: number;
      redeemableShares: number;
      redeemableNetPayout: number;
      redeemableCappedByPool: boolean;
      currentValue: number;
      costBasis: number;
      unrealizedPnl: number;
      ownershipPct: number;
      lots: Array<{
        id: number;
        shares: number;
        currentValue: number;
        costBasis: number;
        source: ReserveShareSource;
        lockedUntil: string;
        isUnlocked: boolean;
        createdAt: string;
      }>;
      recentEvents: Array<{
        id: number;
        eventType: string;
        sharesDelta: number;
        amount: number;
        fee: number;
        sharePrice: number;
        detail: string | null;
        createdAt: string;
      }>;
    } | null = null;

    if (clodOwner) {
      const nowIso = now.toISOString();
      const lotsRaw = this.sqlite
        .prepare(
          `SELECT id, shares_units, cost_basis_units, source, locked_until, created_at
           FROM reserve_share_lots
           WHERE clod_owner = ? AND shares_units > 0
           ORDER BY created_at DESC, id DESC`,
        )
        .all(clodOwner) as Array<{
        id: number;
        shares_units: number;
        cost_basis_units: number;
        source: ReserveShareSource;
        locked_until: string;
        created_at: string;
      }>;
      let totalSharesUnits = 0;
      let unlockedSharesUnits = 0;
      let costBasisUnits = 0;
      const lots = lotsRaw.map((l) => {
        const sh = Number(l.shares_units);
        const cb = Number(l.cost_basis_units);
        const isUnlocked = l.locked_until <= nowIso;
        totalSharesUnits += sh;
        if (isUnlocked) unlockedSharesUnits += sh;
        costBasisUnits += cb;
        return {
          id: Number(l.id),
          shares: fromUnits(sh),
          currentValue: fromUnits(Math.round(sh * pool.sharePrice)),
          costBasis: fromUnits(cb),
          source: l.source,
          lockedUntil: l.locked_until,
          isUnlocked,
          createdAt: l.created_at,
        };
      });
      const currentValue = fromUnits(Math.round(totalSharesUnits * pool.sharePrice));
      const costBasis = fromUnits(costBasisUnits);
      const totalShares = fromUnits(totalSharesUnits);
      const evtsRaw = this.sqlite
        .prepare(
          `SELECT id, event_type, shares_delta, amount_units, fee_units, share_price_e4, detail, created_at
           FROM reserve_share_events
           WHERE clod_owner = ?
           ORDER BY created_at DESC, id DESC
           LIMIT 25`,
        )
        .all(clodOwner) as Array<{
        id: number;
        event_type: string;
        shares_delta: number;
        amount_units: number;
        fee_units: number;
        share_price_e4: number;
        detail: string | null;
        created_at: string;
      }>;

      const userRedeemable = computeMaxRedeemableSharesUnits({
        maxRedeemablePayout: pool.maxRedeemablePayout,
        sharePrice: pool.sharePrice,
        feeBps: pool.redemptionFeeBps,
        maxSharesUnits: unlockedSharesUnits,
        redemptionsOpen: pool.redemptionsOpen,
      });

      user = {
        totalShares,
        unlockedShares: fromUnits(unlockedSharesUnits),
        lockedShares: fromUnits(Math.max(0, totalSharesUnits - unlockedSharesUnits)),
        redeemableShares: userRedeemable.shares,
        redeemableNetPayout: userRedeemable.netPayout,
        redeemableCappedByPool:
          pool.redemptionsOpen && unlockedSharesUnits > 0 && userRedeemable.sharesUnits < unlockedSharesUnits,
        currentValue,
        costBasis,
        unrealizedPnl: Math.round((currentValue - costBasis) * 100) / 100,
        ownershipPct: pool.totalShares > 0 ? Math.round((totalShares / pool.totalShares) * 10_000) / 100 : 0,
        lots,
        recentEvents: evtsRaw.map((e) => ({
          id: Number(e.id),
          eventType: e.event_type,
          sharesDelta: fromUnits(Number(e.shares_delta)),
          amount: fromUnits(Number(e.amount_units)),
          fee: fromUnits(Number(e.fee_units)),
          sharePrice: Math.round((Number(e.share_price_e4) / 10_000) * 100) / 100,
          detail: e.detail,
          createdAt: e.created_at,
        })),
      };
    }

    const userEstDailyPnl = user
      ? round2Local(dailyNetPnl * (user.ownershipPct / 100))
      : null;

    return {
      pool: {
        ...pool,
        estDailyRevenueYieldPct: Math.round(estDailyYieldPct * 100) / 100,
        estRealDailyRevenueYieldPct: Math.round(realDailyYieldPct * 100) / 100,
      },
      pnl: {
        revenue24h,
        dailyRevenue7dAvg,
        dailyGrossYieldPct,
        dailyBondCost,
        dailyOperatingProfit,
        dailyWealthTax,
        wealthTaxSource,
        wealthTax7dEffective,
        dailyNetPnl,
        dailyNetYieldPct,
        weeklyNetPnl,
        userEstDailyPnl,
        per100kEstDailyPnl,
      },
      revenue: {
        ...revenue,
        depositorSharePct: DEPOSITOR_REVENUE_SHARE_PCT,
        depositorShare7dEst,
        depositorSharePaid7d,
        retainedByReserve7d,
        estBondYield7d,
        operatingProfit7d,
        wealthTaxReserveAbsorbed7d,
      },
      depositorShare: depositorShareSummary,
      clodStreetTreasury,
      user,
    };
  }

  public stakeReserveSharesFromWalletEntry(params: {
    clodOwner: string;
    amount: number;
    clodEntryId: string;
    liveVaultBalance?: number | null;
    memo?: string | null;
    now?: Date;
  }): {
    ok: boolean;
    duplicate?: boolean;
    sharesMinted: number;
    sharePrice: number;
    overflowDeposited?: number;
    mintedAmount?: number;
  } {
    const now = params.now ?? new Date();
    const amountUnits = toUnits(params.amount);
    if (amountUnits <= 0) {
      return { ok: false, sharesMinted: 0, sharePrice: RESERVE_BASE_SHARE_PRICE, overflowDeposited: 0, mintedAmount: 0 };
    }

    this.ensureReserveSharesBootstrapped(params.liveVaultBalance, now);

    const txRes = this.transaction(() => {
      const exists = this.sqlite
        .prepare(`SELECT 1 AS found FROM reserve_share_lots WHERE clod_entry_id = ?`)
        .get(params.clodEntryId);
      const overflowExists = this.sqlite
        .prepare(`SELECT 1 AS found FROM deposits WHERE clod_entry_id = ?`)
        .get(`${params.clodEntryId}:overflow`);
      if (exists || overflowExists) {
        return {
          ok: true,
          duplicate: true,
          sharesMinted: 0,
          sharePrice: RESERVE_BASE_SHARE_PRICE,
          mintedAmount: 0,
          overflowUnits: 0,
        };
      }

      const rawSnap = this.getReservePoolSnapshotOnly(params.liveVaultBalance, now);
      if (rawSnap.vaultBalance === null) {
        return {
          ok: false,
          sharesMinted: 0,
          sharePrice: rawSnap.sharePrice,
          mintedAmount: 0,
          overflowUnits: 0,
        };
      }
      const sharePrice = rawSnap.sharePrice;
      const capacityUnits = Math.max(0, toUnits(rawSnap.availableOfferingCapacity));
      let mintableUnits = Math.min(amountUnits, capacityUnits);
      if (mintableUnits < toUnits(RESERVE_MIN_STAKE)) {
        mintableUnits = 0;
      }
      const overflowUnits = Math.max(0, amountUnits - mintableUnits);

      let mintedUnits = 0;
      if (mintableUnits > 0) {
        mintedUnits = computeStakeMintSharesUnits(mintableUnits, sharePrice);
        if (mintedUnits <= 0) {
          return {
            ok: false,
            sharesMinted: 0,
            sharePrice,
            mintedAmount: 0,
            overflowUnits: amountUnits,
          };
        }

        const nowIso = now.toISOString();
        const lockedUntilIso = new Date(now.getTime() + RESERVE_LOCKUP_MS).toISOString();
        this.sqlite
          .prepare(
            `INSERT INTO reserve_share_lots (
               clod_owner, shares_units, cost_basis_units, source, clod_entry_id, locked_until, created_at
             ) VALUES (?, ?, ?, 'wallet', ?, ?, ?)`,
          )
          .run(params.clodOwner, mintedUnits, mintableUnits, params.clodEntryId, lockedUntilIso, nowIso);
        this.sqlite
          .prepare(
            `INSERT INTO reserve_share_events (
               clod_owner, event_type, shares_delta, amount_units, fee_units, share_price_e4, clod_entry_id, detail, created_at
             ) VALUES (?, 'stake', ?, ?, 0, ?, ?, ?, ?)`,
          )
          .run(
            params.clodOwner,
            mintedUnits,
            mintableUnits,
            Math.round(sharePrice * 10_000),
            params.clodEntryId,
            params.memo ? `Wallet stake (${params.memo})` : 'Wallet stake',
            nowIso,
          );
      }

      return {
        ok: true,
        sharesMinted: fromUnits(mintedUnits),
        sharePrice,
        mintedAmount: fromUnits(mintableUnits),
        overflowUnits,
      };
    });

    let overflowDeposited = 0;
    if (!txRes.duplicate && txRes.overflowUnits > 0 && fromUnits(txRes.overflowUnits) > 0.005) {
      const overflowAmt = fromUnits(txRes.overflowUnits);
      this.ingestIncomingTransfer({
        clodOwner: params.clodOwner,
        clodEntryId: `${params.clodEntryId}:overflow`,
        amount: overflowAmt,
        isRepaymentMemo: false,
        createdAt: now,
      });
      overflowDeposited = overflowAmt;
    }

    return {
      ok: txRes.ok || overflowDeposited > 0,
      duplicate: txRes.duplicate,
      sharesMinted: txRes.sharesMinted,
      sharePrice: txRes.sharePrice,
      mintedAmount: txRes.mintedAmount,
      overflowDeposited,
    };
  }

  public stakeReserveSharesFromDeposit(params: {
    clodOwner: string;
    amount: number;
    order?: WithdrawalOrder;
    liveVaultBalance?: number | null;
    now?: Date;
  }):
    | { ok: true; sharesMinted: number; sharePrice: number; amount: number; lotId: number }
    | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const order = params.order ?? 'LIFO';
    const amountUnits = toUnits(params.amount);
    if (amountUnits < toUnits(RESERVE_MIN_STAKE)) {
      return { ok: false, error: `Minimum Reserve Pool stake is ${RESERVE_MIN_STAKE} CC.` };
    }

    this.ensureReserveSharesBootstrapped(params.liveVaultBalance, now);

    return this.transaction(() => {
      const openLoan = this.sqlite
        .prepare(
          `SELECT status, collateral_required FROM loans
           WHERE clod_owner = ? AND status IN ('defaulted', 'active', 'pending')
           ORDER BY CASE status WHEN 'defaulted' THEN 0 ELSE 1 END LIMIT 1`,
        )
        .get(params.clodOwner) as { status: LoanStatus; collateral_required: number } | undefined;
      if (openLoan?.status === 'defaulted') {
        return { ok: false, error: 'Cannot stake Reserve Shares while you have an unpaid defaulted loan.' };
      }

      const sumRow = this.sqlite
        .prepare(`SELECT COALESCE(SUM(remaining_amount), 0) AS total FROM deposits WHERE clod_owner = ? AND remaining_amount > 0`)
        .get(params.clodOwner) as { total: number };
      const totalUnits = Number(sumRow.total);
      const loanLockUnits = openLoan ? Number(openLoan.collateral_required) : 0;
      const ccLockUnits = this.getCrossCollateralPledgedUnits(params.clodOwner);
      const unlockedUnits = Math.max(0, totalUnits - loanLockUnits - ccLockUnits);
      if (unlockedUnits < amountUnits) {
        return {
          ok: false,
          error: `Insufficient unlocked GoonBank balance (${fromUnits(unlockedUnits).toLocaleString('en-US')} available after collateral locks).`,
        };
      }

      const snap = this.getReservePoolSnapshotOnly(params.liveVaultBalance, now);
      if (!snap.offeringOpen) {
        return {
          ok: false,
          error: `Reserve share offering is currently full (¢${snap.availableOfferingCapacity.toLocaleString('en-US')} remaining capacity below minimum stake ¢${RESERVE_MIN_STAKE}).`,
        };
      }
      if (fromUnits(amountUnits) > snap.availableOfferingCapacity + 0.01) {
        return {
          ok: false,
          error: `Stake exceeds remaining Reserve Share offering capacity (¢${snap.availableOfferingCapacity.toLocaleString('en-US')} remaining of ¢${snap.targetReserveEquity.toLocaleString('en-US')} target equity).`,
        };
      }
      const sharePrice = snap.sharePrice;
      const mintedUnits = computeStakeMintSharesUnits(amountUnits, sharePrice);
      if (mintedUnits <= 0) {
        return { ok: false, error: 'Stake amount is too small to mint shares.' };
      }

      const orderClause = order === 'LIFO' ? 'created_at DESC, id DESC' : 'created_at ASC, id ASC';
      const lots = this.sqlite
        .prepare(
          `SELECT id, remaining_amount FROM deposits
           WHERE clod_owner = ? AND remaining_amount > 0
           ORDER BY ${orderClause}`,
        )
        .all(params.clodOwner) as Array<{ id: number; remaining_amount: number }>;

      let rem = amountUnits;
      const updStmt = this.sqlite.prepare('UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?');
      for (const lot of lots) {
        if (rem <= 0) break;
        const take = Math.min(Number(lot.remaining_amount), rem);
        if (take > 0) {
          updStmt.run(take, lot.id);
          rem -= take;
        }
      }

      const nowIso = now.toISOString();
      const lockedUntilIso = new Date(now.getTime() + RESERVE_LOCKUP_MS).toISOString();
      const ins = this.sqlite
        .prepare(
          `INSERT INTO reserve_share_lots (
             clod_owner, shares_units, cost_basis_units, source, clod_entry_id, locked_until, created_at
           ) VALUES (?, ?, ?, 'deposit', NULL, ?, ?)`,
        )
        .run(params.clodOwner, mintedUnits, amountUnits, lockedUntilIso, nowIso);

      this.sqlite
        .prepare(
          `INSERT INTO reserve_share_events (
             clod_owner, event_type, shares_delta, amount_units, fee_units, share_price_e4, clod_entry_id, detail, created_at
           ) VALUES (?, 'stake', ?, ?, 0, ?, NULL, 'Staked from GoonBank deposits', ?)`,
        )
        .run(params.clodOwner, mintedUnits, amountUnits, Math.round(sharePrice * 10_000), nowIso);

      return {
        ok: true,
        sharesMinted: fromUnits(mintedUnits),
        sharePrice,
        amount: fromUnits(amountUnits),
        lotId: Number(ins.lastInsertRowid),
      };
    });
  }

  public previewReserveRedemption(params: {
    clodOwner: string;
    shares?: number;
    amount?: number;
    liveVaultBalance: number | null;
    now?: Date;
  }):
    | {
        ok: true;
        sharesToBurnUnits: number;
        sharesToBurn: number;
        grossAmount: number;
        feeUnits: number;
        fee: number;
        netPayoutUnits: number;
        netPayout: number;
        sharePrice: number;
      }
    | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    this.ensureReserveSharesBootstrapped(params.liveVaultBalance, now);
    const snap = this.getReservePoolSnapshotOnly(params.liveVaultBalance, now);

    if (!snap.redemptionsOpen) {
      return { ok: false, error: snap.redemptionGateReason ?? 'Reserve redemptions are currently paused.' };
    }

    const unlockedRow = this.sqlite
      .prepare(
        `SELECT COALESCE(SUM(shares_units), 0) AS total
         FROM reserve_share_lots
         WHERE clod_owner = ? AND shares_units > 0 AND locked_until <= ?`,
      )
      .get(params.clodOwner, nowIso) as { total: number };
    const unlockedUnits = Number(unlockedRow.total);

    const requestedUnits =
      typeof params.shares === 'number' && Number.isFinite(params.shares) && params.shares > 0
        ? toUnits(params.shares)
        : typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0
          ? sharesUnitsForTargetNetPayout(params.amount, snap.sharePrice, RESERVE_REDEMPTION_FEE_BPS)
          : 0;

    if (requestedUnits <= 0) {
      return { ok: false, error: 'Enter a valid number of shares or CC amount to redeem.' };
    }
    if (requestedUnits > unlockedUnits) {
      return {
        ok: false,
        error: `Insufficient unlocked shares (${fromUnits(unlockedUnits).toLocaleString('en-US')} unlocked; stake lots unlock 72h after staking).`,
      };
    }

    const quote = computeRedemptionQuote(requestedUnits, snap.sharePrice, RESERVE_REDEMPTION_FEE_BPS);
    if (quote.netPayoutUnits <= 0) {
      return { ok: false, error: 'Redemption payout is too small.' };
    }
    if (quote.netPayout > snap.maxRedeemablePayout + 0.01) {
      return {
        ok: false,
        error: `Redemption exceeds current solvency cap (¢${snap.maxRedeemablePayout.toLocaleString('en-US')} max above the solvency equity floor of ¢${snap.redemptionEquityFloor.toLocaleString('en-US')}).`,
      };
    }

    return {
      ok: true,
      sharesToBurnUnits: quote.sharesToBurnUnits,
      sharesToBurn: quote.sharesToBurn,
      grossAmount: quote.grossAmount,
      feeUnits: quote.feeUnits,
      fee: quote.fee,
      netPayoutUnits: quote.netPayoutUnits,
      netPayout: quote.netPayout,
      sharePrice: quote.sharePrice,
    };
  }

  public finalizeReserveRedemption(params: {
    clodOwner: string;
    sharesToBurnUnits: number;
    netPayoutUnits: number;
    feeUnits: number;
    sharePrice: number;
    clodEntryId: string | null;
    now?: Date;
  }): { ok: true; sharesBurned: number; netPayout: number } | { ok: false; error: string } {
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();

    return this.transaction(() => {
      const lots = this.sqlite
        .prepare(
          `SELECT id, shares_units, cost_basis_units
           FROM reserve_share_lots
           WHERE clod_owner = ? AND shares_units > 0 AND locked_until <= ?
           ORDER BY created_at ASC, id ASC`,
        )
        .all(params.clodOwner, nowIso) as Array<{
        id: number;
        shares_units: number;
        cost_basis_units: number;
      }>;

      let remaining = params.sharesToBurnUnits;
      const updStmt = this.sqlite.prepare(
        `UPDATE reserve_share_lots SET shares_units = ?, cost_basis_units = ? WHERE id = ?`,
      );
      for (const lot of lots) {
        if (remaining <= 0) break;
        const sh = Number(lot.shares_units);
        const cb = Number(lot.cost_basis_units);
        const take = Math.min(sh, remaining);
        const nextSh = sh - take;
        const nextCb = nextSh <= 0 ? 0 : Math.round((cb * nextSh) / sh);
        updStmt.run(nextSh, nextCb, lot.id);
        remaining -= take;
      }

      if (remaining > 0) {
        return { ok: false, error: 'Unlocked share balance changed during redemption.' };
      }

      this.sqlite
        .prepare(
          `INSERT INTO reserve_share_events (
             clod_owner, event_type, shares_delta, amount_units, fee_units, share_price_e4, clod_entry_id, detail, created_at
           ) VALUES (?, 'redeem', ?, ?, ?, ?, ?, 'Redeemed to Clod wallet (0.50% fee retained)', ?)`,
        )
        .run(
          params.clodOwner,
          -params.sharesToBurnUnits,
          params.netPayoutUnits,
          params.feeUnits,
          Math.round(params.sharePrice * 10_000),
          params.clodEntryId,
          nowIso,
        );

      return {
        ok: true,
        sharesBurned: fromUnits(params.sharesToBurnUnits),
        netPayout: fromUnits(params.netPayoutUnits),
      };
    });
  }
}
