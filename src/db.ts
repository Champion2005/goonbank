import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_LOAN_CONFIG, type LoanConfig, type WithdrawalOrder } from './config.js';
import {
  computeGoonScore,
  getLoanTiers,
  GOONSCORE_BASE,
  type CreditDistribution,
  type GoonScoreProfile,
} from './credit.js';
import { fromUnits, MONEY_SCALE, toUnits } from './money.js';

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
  created_at: string;
}

export interface InterestRunRow {
  run_date: string;
  total_paid: number;
  executed_at: string;
}

export type LoanStatus = 'pending' | 'active' | 'repaid' | 'defaulted' | 'rejected';

export interface LoanRecord {
  id: number;
  clodRequestId: string;
  clodOwner: string;
  principal: number;
  remainingPrincipal: number;
  accruedInterest: number;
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
  withdrawable: number;
  estimatedDailyInterest: number;
  activeLoanOwed: number;
  activeLoanStatus: LoanStatus | null;
}

export interface HistoryItem {
  type: 'deposit' | 'interest' | 'withdrawal' | 'seed' | 'loan' | 'loan_repayment' | 'collateral_seizure';
  id: string;
  clodOwner: string;
  amount: number;
  status: 'credited' | 'seeded' | 'pending' | 'completed' | 'rejected' | 'active' | 'repaid' | 'defaulted';
  createdAt: string;
  detail?: string | null;
}

export type ActivityItemType =
  | 'deposit'
  | 'withdrawal'
  | 'borrow'
  | 'repayment'
  | 'collateral_seizure'
  | 'interest'
  | 'seed';

export type ActivityFilterType = 'all' | ActivityItemType;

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
}

function mapLoanRow(r: RawLoanRow): LoanRecord {
  const remainingPrincipalUnits = Number(r.remaining_principal);
  const accruedInterestUnits = Number(r.accrued_interest);
  return {
    id: Number(r.id),
    clodRequestId: r.clod_request_id,
    clodOwner: r.clod_owner,
    principal: fromUnits(Number(r.principal)),
    remainingPrincipal: fromUnits(remainingPrincipalUnits),
    accruedInterest: fromUnits(accruedInterestUnits),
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
    `);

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

    // Estimate current accrued interest up to now without mutating
    const remPrincipal = Number(openLoan.remaining_principal);
    const accInterest = Number(openLoan.accrued_interest);
    const totalOwedUnits = remPrincipal + accInterest;
    const colUnits = Math.min(totalDepUnits, Number(openLoan.collateral_required));
    const unlockedUnits = Math.max(0, totalDepUnits - colUnits);

    if (totalOwedUnits <= 0 || totalDepUnits <= 0) {
      return {
        totalDeposits: fromUnits(totalDepUnits),
        collateralLocked: fromUnits(colUnits),
        unlockedDeposits: fromUnits(unlockedUnits),
        totalOwed: fromUnits(totalOwedUnits),
        canPayFull: totalOwedUnits === 0,
        maxAmount: 0,
      };
    }

    // Full payoff unlocks 100% of collateral, so entire deposit balance can cover it!
    if (totalDepUnits >= totalOwedUnits) {
      return {
        totalDeposits: fromUnits(totalDepUnits),
        collateralLocked: fromUnits(colUnits),
        unlockedDeposits: fromUnits(unlockedUnits),
        totalOwed: fromUnits(totalOwedUnits),
        canPayFull: true,
        maxAmount: fromUnits(totalOwedUnits),
      };
    }

    // Partial repayment from deposits: remaining deposits after paying A must cover post-repayment collateral!
    if (openLoan.status === 'defaulted' || Number(openLoan.collateral_required) <= 0) {
      return {
        totalDeposits: fromUnits(totalDepUnits),
        collateralLocked: fromUnits(colUnits),
        unlockedDeposits: fromUnits(unlockedUnits),
        totalOwed: fromUnits(totalOwedUnits),
        canPayFull: false,
        maxAmount: fromUnits(totalDepUnits),
      };
    }

    let lo = 0;
    let hi = Math.min(totalDepUnits, totalOwedUnits - 1);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const appliedPrincipal = Math.max(0, mid - accInterest);
      const newRemPrincipal = Math.max(0, remPrincipal - appliedPrincipal);
      const reqCol = this.computePostRepaymentCollateralUnits(openLoan, newRemPrincipal, loanConfig);
      if (totalDepUnits - mid >= reqCol) {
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

      const requestedUnits = params.payFull ? totalOwedUnits : toUnits(params.amount ?? 0);
      if (requestedUnits <= 0) {
        return { ok: false as const, error: 'Enter a valid repayment amount' };
      }

      const applyUnits = Math.min(requestedUnits, totalOwedUnits);
      if (totalDepUnits < applyUnits) {
        return {
          ok: false as const,
          error: `Insufficient GoonBank deposits (need ${fromUnits(applyUnits)}, have ${fromUnits(totalDepUnits)})`,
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
      // Remaining deposits must still cover required collateral for the remaining loan balance!
      if (!loanClosed && totalDepUnits - applyUnits < newCollateralUnits) {
        const cap = this.getMaxDepositRepayment(params.clodOwner, params.loanConfig, now);
        const maxHint = cap ? cap.maxAmount : 0;
        return {
          ok: false as const,
          error: `Cannot reduce deposits below required collateral (${fromUnits(newCollateralUnits)} needed for remaining loan). Max partial repayment from deposits: ${maxHint.toLocaleString('en-US')}.`,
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
      const withdrawableUnits = Math.max(0, totalUnits - collateralLockUnits);

      if (amountUnits <= 0 || withdrawableUnits < amountUnits) {
        this.sqlite
          .prepare(
            `INSERT INTO withdrawals (clod_request_id, clod_owner, amount, status, created_at)
             VALUES (?, ?, ?, 'rejected', ?)`,
          )
          .run(params.clodRequestId, params.clodOwner, amountUnits, createdAtIso);
        const reason =
          collateralLockUnits > 0 && totalUnits >= amountUnits
            ? `Insufficient unlocked balance (${fromUnits(collateralLockUnits)} locked as loan collateral)`
            : 'Insufficient funds';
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

  public markWithdrawalCompleted(clodRequestId: string): boolean {
    const res = this.sqlite
      .prepare(
        `UPDATE withdrawals
         SET status = 'completed'
         WHERE clod_request_id = ? AND status = 'pending'`,
      )
      .run(clodRequestId);
    return Number(res.changes) > 0;
  }

  public refundPendingWithdrawal(
    clodRequestId: string,
    deductedLots?: Array<{ depositId: number; amountUnits: number }>,
  ): boolean {
    return this.transaction(() => {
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
    });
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
        `SELECT * FROM loans
         WHERE clod_owner = ?
         ORDER BY
           CASE status
             WHEN 'defaulted' THEN 0
             WHEN 'active' THEN 1
             WHEN 'pending' THEN 2
             WHEN 'repaid' THEN 3
             ELSE 4
           END,
           created_at DESC, id DESC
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

    return {
      ...loan,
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
        `SELECT * FROM loans
         ORDER BY
           CASE status
             WHEN 'defaulted' THEN 0
             WHEN 'active' THEN 1
             WHEN 'pending' THEN 2
             WHEN 'repaid' THEN 3
             ELSE 4
           END,
           created_at DESC, id DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as RawLoanRow[];
    return rows.map(mapLoanRow);
  }

  public getGoonScore(clodOwner: string, baseLoanConfig: LoanConfig): GoonScoreProfile {
    const rows = this.sqlite
      .prepare(
        `SELECT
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
      status: string;
      disbursed_at: string | null;
      closed_at: string | null;
      defaulted_at: string | null;
      interest_paid_units: number;
    }>;

    return computeGoonScore(
      rows.map((r) => ({
        status: r.status,
        disbursedAt: r.disbursed_at,
        closedAt: r.closed_at,
        defaultedAt: r.defaulted_at,
        interestPaid: fromUnits(Number(r.interest_paid_units)),
      })),
      baseLoanConfig,
    );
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
        `SELECT DISTINCT clod_owner
         FROM loans
         WHERE status IN ('active', 'repaid', 'defaulted')`,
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

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT id FROM loans WHERE clod_request_id = ?')
        .get(params.clodRequestId);
      if (existing) {
        return { action: 'skip' };
      }

      const credit = this.getGoonScore(params.clodOwner, params.loanConfig);
      const tier = credit.tier;
      const effectiveDailyRateBps = tier.dailyRateBps;
      const effectiveMultiplier = tier.collateralMultiplier;
      const effectiveUncollateralizedCap = tier.uncollateralizedCap;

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
      const userDepositUnits = Number(depRow.total);

      const uncollateralizedUnits = toUnits(effectiveUncollateralizedCap);
      const collateralizedCapUnits = Math.floor(userDepositUnits * effectiveMultiplier);
      const maxUserLoanUnits = Math.max(uncollateralizedUnits, collateralizedCapUnits);

      if (amountUnits > maxUserLoanUnits) {
        const capDetail =
          effectiveUncollateralizedCap > 0
            ? `${effectiveUncollateralizedCap.toLocaleString('en-US')} uncollateralized or ${effectiveMultiplier}x GoonBank deposits`
            : `${effectiveMultiplier}x GoonBank deposits (no uncollateralized loans in ${tier.name} tier)`;
        return reject(
          `Exceeds ${tier.name} (GoonScore ${credit.score}) cap of ${fromUnits(maxUserLoanUnits)} (${capDetail})`,
        );
      }

      const collateralRequiredUnits =
        amountUnits <= uncollateralizedUnits
          ? 0
          : Math.ceil(amountUnits / effectiveMultiplier);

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
      const totalLiabilitiesUnits = Number(liabRow.total);

      const outRow = this.sqlite
        .prepare(
          `SELECT COALESCE(SUM(remaining_principal), 0) AS total
           FROM loans
           WHERE status IN ('pending', 'active', 'defaulted')`,
        )
        .get() as { total: number };
      const outstandingPrincipalUnits = Number(outRow.total);

      const totalLoanPoolUnits = Math.max(
        0,
        liveVaultUnits + outstandingPrincipalUnits - totalLiabilitiesUnits,
      );
      const globalCapUnits = Math.floor(totalLoanPoolUnits * params.loanConfig.poolUtilizationCap);
      const remainingCapUnits = Math.max(0, globalCapUnits - outstandingPrincipalUnits);
      const freeVaultLiquidityUnits = Math.max(0, liveVaultUnits - totalLiabilitiesUnits);
      const availableLoanPoolUnits = Math.min(remainingCapUnits, freeVaultLiquidityUnits);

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

        // Drain borrower's GoonBank deposits up to totalOwed as collateral seizure.
        const lots = this.sqlite
          .prepare(
            `SELECT id, remaining_amount
             FROM deposits
             WHERE clod_owner = ? AND remaining_amount > 0
             ORDER BY created_at DESC, id DESC`,
          )
          .all(loan.clod_owner) as Array<{ id: number; remaining_amount: number }>;

        let needed = totalOwed;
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
    const wholeUnits = Math.floor(totalWithCarry + 1e-9);
    const newCarry = Math.max(0, totalWithCarry - wholeUnits);
    const newAccrued = Number(loan.accrued_interest) + wholeUnits;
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

  public executeDailyInterest(
    runDate: string,
    now: Date = new Date(),
  ): {
    executed: boolean;
    runDate: string;
    totalPaid: number;
    accountsPaid: number;
    payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }>;
  } {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
    const executedAtIso = now.toISOString();

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT run_date FROM interest_runs WHERE run_date = ?')
        .get(runDate) as { run_date: string } | undefined;

      if (existing) {
        return {
          executed: false,
          runDate,
          totalPaid: 0,
          accountsPaid: 0,
          payouts: [],
        };
      }

      const eligibleRows = this.sqlite
        .prepare(
          `SELECT d.clod_owner, SUM(d.remaining_amount) AS eligible_balance
           FROM deposits d
           WHERE d.remaining_amount > 0
             AND d.created_at <= ?
             AND NOT EXISTS (
               SELECT 1 FROM loans l
               WHERE l.clod_owner = d.clod_owner AND l.status = 'defaulted'
             )
           GROUP BY d.clod_owner`,
        )
        .all(cutoffIso) as Array<{ clod_owner: string; eligible_balance: number }>;

      const insertInterestStmt = this.sqlite.prepare(
        `INSERT INTO deposits (
          clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
        ) VALUES (?, NULL, ?, ?, 'interest', ?)`,
      );

      let totalPaidUnits = 0;
      const payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }> = [];

      for (const row of eligibleRows) {
        const eligibleUnits = Number(row.eligible_balance);
        const payoutUnits = Math.floor(eligibleUnits * 0.01);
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
        .prepare('INSERT INTO interest_runs (run_date, total_paid, executed_at) VALUES (?, ?, ?)')
        .run(runDate, totalPaidUnits, executedAtIso);

      return {
        executed: true,
        runDate,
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

    const openLoan = this.getOpenLoanByOwner(clodOwner);
    const totalUnits = Number(row.total);
    const eligibleUnits = Number(row.eligible);
    const lockedUnits = Number(row.locked);
    const collateralLockedUnits =
      openLoan?.status === 'defaulted'
        ? totalUnits
        : openLoan
          ? Math.min(totalUnits, toUnits(openLoan.collateralRequired))
          : 0;
    const withdrawableUnits = Math.max(0, totalUnits - collateralLockedUnits);

    return {
      clodOwner,
      total: fromUnits(totalUnits),
      eligible: fromUnits(eligibleUnits),
      locked: fromUnits(lockedUnits),
      collateralLocked: fromUnits(collateralLockedUnits),
      withdrawable: fromUnits(withdrawableUnits),
      estimatedDailyInterest:
        openLoan?.status === 'defaulted' ? 0 : fromUnits(Math.floor(eligibleUnits * 0.01)),
      activeLoanOwed: openLoan ? openLoan.totalOwed : 0,
      activeLoanStatus: openLoan ? openLoan.status : null,
    };
  }

  public getAllAccountBalances(now: Date = new Date()): BalanceBreakdown[] {
    const cutoffIso = new Date(now.getTime() - LOCKUP_MS).toISOString();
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
      const totalUnits = Number(row.total);
      const eligibleUnits = Number(row.eligible);
      const lockedUnits = Number(row.locked);
      const collateralLockedUnits =
        openLoan?.status === 'defaulted'
          ? totalUnits
          : openLoan
            ? Math.min(totalUnits, toUnits(openLoan.collateralRequired))
            : 0;
      return {
        clodOwner: row.clod_owner,
        total: fromUnits(totalUnits),
        eligible: fromUnits(eligibleUnits),
        locked: fromUnits(lockedUnits),
        collateralLocked: fromUnits(collateralLockedUnits),
        withdrawable: fromUnits(Math.max(0, totalUnits - collateralLockedUnits)),
        estimatedDailyInterest:
          openLoan?.status === 'defaulted' ? 0 : fromUnits(Math.floor(eligibleUnits * 0.01)),
        activeLoanOwed: openLoan ? openLoan.totalOwed : 0,
        activeLoanStatus: openLoan ? openLoan.status : null,
      };
    });
  }

  public getTotalLiabilities(now: Date = new Date()): {
    total: number;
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

    return {
      total: fromUnits(Number(row.total)),
      eligible: fromUnits(Number(row.eligible)),
      locked: fromUnits(Number(row.locked)),
      activeAccounts: Number(row.active_accounts),
    };
  }

  public getLoanPoolMetrics(
    liveVaultBalance: number | null,
    poolUtilizationCap: number,
  ): LoanPoolMetrics {
    const stats = this.sqlite
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status IN ('pending', 'active', 'defaulted') THEN remaining_principal ELSE 0 END), 0) AS out_principal,
           COALESCE(SUM(CASE WHEN status IN ('pending', 'active', 'defaulted') THEN accrued_interest ELSE 0 END), 0) AS out_interest,
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_cnt,
           SUM(CASE WHEN status = 'defaulted' THEN 1 ELSE 0 END) AS defaulted_cnt,
           SUM(CASE WHEN status = 'repaid' THEN 1 ELSE 0 END) AS repaid_cnt,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_cnt
         FROM loans`,
      )
      .get() as {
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

    const outPrincipalUnits = Number(stats.out_principal);
    const outInterestUnits = Number(stats.out_interest);
    const liabilitiesUnits = Number(liabRow.total);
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
             NULL AS detail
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
             NULL AS detail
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
         )
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(clodOwner, clodOwner, clodOwner, clodOwner, limit) as Array<{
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
             NULL AS detail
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
    const perPage: 10 | 25 | 100 =
      params.perPage === 10 || params.perPage === 25 || params.perPage === 100
        ? params.perPage
        : 25;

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
          NULL AS detail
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
      whereClauses.push('type = ?');
      whereParams.push(typeFilter);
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
        detail: r.detail,
      })),
      uniqueOwners,
    };
  }

  public getInterestRuns(limit = 30): InterestRunRow[] {
    const rows = this.sqlite
      .prepare(
        `SELECT run_date, total_paid, executed_at
         FROM interest_runs
         ORDER BY run_date DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as InterestRunRow[];

    return rows.map((r) => ({
      ...r,
      total_paid: fromUnits(Number(r.total_paid)),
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
}
