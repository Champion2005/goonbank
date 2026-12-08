import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { WithdrawalOrder } from './config.js';

export const LOCKUP_MS = 24 * 60 * 60 * 1000;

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

export interface BalanceBreakdown {
  clodOwner: string;
  total: number;
  eligible: number;
  locked: number;
  estimatedDailyInterest: number;
}

export interface HistoryItem {
  type: 'deposit' | 'interest' | 'withdrawal' | 'seed';
  id: string;
  clodOwner: string;
  amount: number;
  status: 'credited' | 'seeded' | 'pending' | 'completed' | 'rejected';
  createdAt: string;
}

export type ReserveWithdrawalResult =
  | { action: 'skip' }
  | { action: 'rejected'; available: number }
  | { action: 'reserved'; deductedLots: Array<{ depositId: number; amount: number }> };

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
    `);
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

  // ---- Users ----

  public linkUser(
    discordId: string,
    clodOwner: string,
    now: Date = new Date(),
  ): { ok: true; user: UserRow } | { ok: false; reason: 'discord_already_linked' | 'clod_already_linked'; existing: string } {
    return this.transaction(() => {
      const existingDiscord = this.sqlite
        .prepare('SELECT discord_id, clod_owner, linked_at FROM users WHERE discord_id = ?')
        .get(discordId) as UserRow | undefined;
      if (existingDiscord) {
        return {
          ok: false,
          reason: 'discord_already_linked',
          existing: existingDiscord.clod_owner,
        };
      }

      const existingOwner = this.sqlite
        .prepare('SELECT discord_id, clod_owner, linked_at FROM users WHERE LOWER(clod_owner) = LOWER(?)')
        .get(clodOwner) as UserRow | undefined;
      if (existingOwner) {
        return {
          ok: false,
          reason: 'clod_already_linked',
          existing: existingOwner.clod_owner,
        };
      }

      const linkedAt = now.toISOString();
      this.sqlite
        .prepare('INSERT INTO users (discord_id, clod_owner, linked_at) VALUES (?, ?, ?)')
        .run(discordId, clodOwner, linkedAt);

      return {
        ok: true,
        user: { discord_id: discordId, clod_owner: clodOwner, linked_at: linkedAt },
      };
    });
  }

  public getUserByDiscordId(discordId: string): UserRow | undefined {
    return this.sqlite
      .prepare('SELECT discord_id, clod_owner, linked_at FROM users WHERE discord_id = ?')
      .get(discordId) as UserRow | undefined;
  }

  // ---- Deposits ----

  public insertDepositIfNew(params: {
    clodOwner: string;
    clodEntryId: string;
    amount: number;
    createdAt: string | number | Date;
  }): boolean {
    if (!Number.isInteger(params.amount) || params.amount <= 0) {
      return false;
    }
    const createdAtIso = toIsoUtc(params.createdAt);
    const result = this.sqlite
      .prepare(
        `INSERT OR IGNORE INTO deposits (
          clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
        ) VALUES (?, ?, ?, ?, 'deposit', ?)`,
      )
      .run(params.clodOwner, params.clodEntryId, params.amount, params.amount, createdAtIso);
    return Number(result.changes) > 0;
  }

  public insertTreasurySeedIfNew(params: {
    clodOwner: string;
    clodEntryId: string;
    amount: number;
    memo?: string | null;
    createdAt: string | number | Date;
  }): boolean {
    if (!Number.isInteger(params.amount) || params.amount <= 0) {
      return false;
    }
    const createdAtIso = toIsoUtc(params.createdAt);
    const result = this.sqlite
      .prepare(
        `INSERT OR IGNORE INTO treasury_seeds (
          clod_entry_id, clod_owner, amount, memo, created_at
        ) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(params.clodEntryId, params.clodOwner, params.amount, params.memo ?? null, createdAtIso);
    return Number(result.changes) > 0;
  }

  public getDepositsByOwner(clodOwner: string): DepositRow[] {
    return this.sqlite
      .prepare(
        `SELECT id, clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
         FROM deposits
         WHERE clod_owner = ?
         ORDER BY created_at ASC, id ASC`,
      )
      .all(clodOwner) as unknown as DepositRow[];
  }

  // ---- Withdrawals ----

  public hasWithdrawal(clodRequestId: string): boolean {
    const row = this.sqlite
      .prepare('SELECT 1 AS found FROM withdrawals WHERE clod_request_id = ?')
      .get(clodRequestId) as { found: number } | undefined;
    return Boolean(row);
  }

  public getPendingWithdrawals(): WithdrawalRow[] {
    return this.sqlite
      .prepare(
        `SELECT clod_request_id, clod_owner, amount, status, created_at
         FROM withdrawals
         WHERE status = 'pending'
         ORDER BY created_at ASC`,
      )
      .all() as unknown as WithdrawalRow[];
  }

  public reserveWithdrawal(params: {
    clodRequestId: string;
    clodOwner: string;
    amount: number;
    order: WithdrawalOrder;
    createdAt: string | number | Date;
  }): ReserveWithdrawalResult {
    const createdAtIso = toIsoUtc(params.createdAt);

    return this.transaction(() => {
      const existing = this.sqlite
        .prepare('SELECT clod_request_id FROM withdrawals WHERE clod_request_id = ?')
        .get(params.clodRequestId) as { clod_request_id: string } | undefined;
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
      const total = Number(sumRow.total);

      if (!Number.isInteger(params.amount) || params.amount <= 0 || total < params.amount) {
        this.sqlite
          .prepare(
            `INSERT INTO withdrawals (clod_request_id, clod_owner, amount, status, created_at)
             VALUES (?, ?, ?, 'rejected', ?)`,
          )
          .run(params.clodRequestId, params.clodOwner, params.amount, createdAtIso);
        return { action: 'rejected', available: total };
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

      let remainingToDeduct = params.amount;
      const deductedLots: Array<{ depositId: number; amount: number }> = [];
      const updateStmt = this.sqlite.prepare(
        'UPDATE deposits SET remaining_amount = remaining_amount - ? WHERE id = ?',
      );

      for (const lot of lots) {
        if (remainingToDeduct <= 0) break;
        const availableInLot = Number(lot.remaining_amount);
        const take = Math.min(availableInLot, remainingToDeduct);
        if (take > 0) {
          updateStmt.run(take, lot.id);
          deductedLots.push({ depositId: Number(lot.id), amount: take });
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
        .run(params.clodRequestId, params.clodOwner, params.amount, createdAtIso);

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

  /**
   * Transitions a pending withdrawal to rejected and restores the reserved funds atomically.
   * Only call this when confirmed that Clod did NOT execute the payout.
   */
  public refundPendingWithdrawal(
    clodRequestId: string,
    deductedLots?: Array<{ depositId: number; amount: number }>,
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
          restoreStmt.run(lot.amount, lot.depositId);
        }
      } else {
        // Fallback after process restart when in-memory lot map is unavailable:
        // restore to the user's most recently deducted lots up to original_amount,
        // preserving lockup timestamps as faithfully as possible.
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

  // ---- Interest Runs ----

  public getInterestRun(runDate: string): InterestRunRow | undefined {
    return this.sqlite
      .prepare('SELECT run_date, total_paid, executed_at FROM interest_runs WHERE run_date = ?')
      .get(runDate) as InterestRunRow | undefined;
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
          `SELECT clod_owner, SUM(remaining_amount) AS eligible_balance
           FROM deposits
           WHERE remaining_amount > 0 AND created_at <= ?
           GROUP BY clod_owner`,
        )
        .all(cutoffIso) as Array<{ clod_owner: string; eligible_balance: number }>;

      const insertInterestStmt = this.sqlite.prepare(
        `INSERT INTO deposits (
          clod_owner, clod_entry_id, original_amount, remaining_amount, source, created_at
        ) VALUES (?, NULL, ?, ?, 'interest', ?)`,
      );

      let totalPaid = 0;
      const payouts: Array<{ clodOwner: string; eligibleBalance: number; payout: number }> = [];

      for (const row of eligibleRows) {
        const eligibleBalance = Number(row.eligible_balance);
        const payout = Math.floor(eligibleBalance * 0.01);
        if (payout <= 0) continue;

        insertInterestStmt.run(row.clod_owner, payout, payout, cutoffIso);
        totalPaid += payout;
        payouts.push({
          clodOwner: row.clod_owner,
          eligibleBalance,
          payout,
        });
      }

      this.sqlite
        .prepare('INSERT INTO interest_runs (run_date, total_paid, executed_at) VALUES (?, ?, ?)')
        .run(runDate, totalPaid, executedAtIso);

      return {
        executed: true,
        runDate,
        totalPaid,
        accountsPaid: payouts.length,
        payouts,
      };
    });
  }

  // ---- Queries (Bot & Dashboard) ----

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

    const total = Number(row.total);
    const eligible = Number(row.eligible);
    const locked = Number(row.locked);

    return {
      clodOwner,
      total,
      eligible,
      locked,
      estimatedDailyInterest: Math.floor(eligible * 0.01),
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
      const eligible = Number(row.eligible);
      return {
        clodOwner: row.clod_owner,
        total: Number(row.total),
        eligible,
        locked: Number(row.locked),
        estimatedDailyInterest: Math.floor(eligible * 0.01),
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
      total: Number(row.total),
      eligible: Number(row.eligible),
      locked: Number(row.locked),
      activeAccounts: Number(row.active_accounts),
    };
  }

  public getUserHistory(clodOwner: string, limit = 10): HistoryItem[] {
    const rows = this.sqlite
      .prepare(
        `SELECT type, id, clod_owner, amount, status, created_at FROM (
           SELECT
             source AS type,
             COALESCE(clod_entry_id, 'INT-' || id) AS id,
             clod_owner,
             original_amount AS amount,
             'credited' AS status,
             created_at
           FROM deposits
           WHERE clod_owner = ?
           UNION ALL
           SELECT
             'withdrawal' AS type,
             clod_request_id AS id,
             clod_owner,
             amount,
             status,
             created_at
           FROM withdrawals
           WHERE clod_owner = ?
         )
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(clodOwner, clodOwner, limit) as Array<{
      type: 'deposit' | 'interest' | 'withdrawal';
      id: string;
      clod_owner: string;
      amount: number;
      status: 'credited' | 'pending' | 'completed' | 'rejected';
      created_at: string;
    }>;

    return rows.map((r) => ({
      type: r.type,
      id: r.id,
      clodOwner: r.clod_owner,
      amount: Number(r.amount),
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  public getRecentActivity(limit = 50): HistoryItem[] {
    const rows = this.sqlite
      .prepare(
        `SELECT type, id, clod_owner, amount, status, created_at FROM (
           SELECT
             source AS type,
             COALESCE(clod_entry_id, 'INT-' || id) AS id,
             clod_owner,
             original_amount AS amount,
             'credited' AS status,
             created_at
           FROM deposits
           UNION ALL
           SELECT
             'withdrawal' AS type,
             clod_request_id AS id,
             clod_owner,
             amount,
             status,
             created_at
           FROM withdrawals
           UNION ALL
           SELECT
             'seed' AS type,
             clod_entry_id AS id,
             clod_owner,
             amount,
             'seeded' AS status,
             created_at
           FROM treasury_seeds
         )
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(limit) as Array<{
      type: 'deposit' | 'interest' | 'withdrawal' | 'seed';
      id: string;
      clod_owner: string;
      amount: number;
      status: 'credited' | 'seeded' | 'pending' | 'completed' | 'rejected';
      created_at: string;
    }>;

    return rows.map((r) => ({
      type: r.type,
      id: r.id,
      clodOwner: r.clod_owner,
      amount: Number(r.amount),
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  public getInterestRuns(limit = 30): InterestRunRow[] {
    return this.sqlite
      .prepare(
        `SELECT run_date, total_paid, executed_at
         FROM interest_runs
         ORDER BY run_date DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as InterestRunRow[];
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
      cumulativeInterestPaid: Number(interest.total),
      treasurySeededTotal: Number(seeded.total),
      linkedUsersCount: Number(users.cnt),
    };
  }
}
