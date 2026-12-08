import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GoonBankDB } from '../src/db.js';
import { AuthCrypto } from '../src/web/auth.js';
import {
  ClodApiError,
  type ClodClientLike,
  type ClodEntry,
  type ClodRequest,
  type ClodWallet,
} from '../src/clod.js';
import { pollDepositsOnce } from '../src/workers/deposits.js';
import { pollWithdrawalsOnce } from '../src/workers/withdrawals.js';
import { runDailyInterestOnce } from '../src/workers/interest.js';
import { drainActionQueueOnce } from '../src/workers/outbox.js';

const silentLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};

function createMockClod(overrides: Partial<ClodClientLike> = {}): ClodClientLike {
  return {
    async getMe() {
      return { id: '1', username: 'GoonBank', avatar: null };
    },
    async getWallets(): Promise<ClodWallet[]> {
      return [{ owner: 'GoonBank', name: 'wallet', balance: 100_000 }];
    },
    async getBankWallet(owner: string, walletName: string): Promise<ClodWallet | null> {
      const wallets = await this.getWallets();
      return wallets.find((w) => w.owner === owner && w.name === walletName) ?? null;
    },
    async getEntries(): Promise<ClodEntry[]> {
      return [];
    },
    async getRequests(): Promise<ClodRequest[]> {
      return [];
    },
    async payRequest(id: string) {
      return {
        entry: {
          id: `paid-${id}`,
          ts: new Date().toISOString(),
          from: { owner: 'GoonBank', name: 'wallet' },
          to: { owner: 'alice', name: 'wallet' },
          amount: 100,
        },
        from_balance: 99_900,
        to_balance: 100,
      };
    },
    async cancelRequest() {
      return { cancelled: true };
    },
    async send() {
      throw new Error('not implemented in mock');
    },
    ...overrides,
  };
}

describe('GoonBank Daily Interest (24h lockup & compounding)', () => {
  it('pays 1% only on deposits older than 24 hours and compounds on the next cycle', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      // Midnight America/New_York on 2026-06-15 (EDT = UTC-4 => 04:00:00Z)
      const day1Midnight = new Date('2026-06-15T04:00:00.000Z');
      const hoursAgo = (h: number) => new Date(day1Midnight.getTime() - h * 3600 * 1000).toISOString();

      // Eligible: 25h old (10,000) and exactly 24h old (550) => total eligible = 10,550 => 1% floor = 105
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-old-1',
        amount: 10_000,
        createdAt: hoursAgo(25),
      });
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-exact-24h',
        amount: 550,
        createdAt: hoursAgo(24),
      });
      // Locked: 23h old (50,000) => MUST NOT earn interest on day 1
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-locked',
        amount: 50_000,
        createdAt: hoursAgo(23),
      });
      // Bob has only 0.50 (older than 24h) => Math.floor(50 cents * 0.01) = 0 cents => skipped
      db.insertDepositIfNew({
        clodOwner: 'bob',
        clodEntryId: 'dep-bob-small',
        amount: 0.5,
        createdAt: hoursAgo(48),
      });

      const clod = createMockClod({
        async getWallets() {
          return [{ owner: 'GoonBank', name: 'wallet', balance: 50_000 }]; // Underfunded warning check
        },
      });

      const day1Result = await runDailyInterestOnce({
        db,
        clod,
        config: { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' },
        now: day1Midnight,
        logger: silentLogger,
      });

      assert.equal(day1Result.executed, true);
      assert.equal(day1Result.runDate, '2026-06-15');
      assert.equal(day1Result.totalPaid, 105.5);
      assert.equal(day1Result.accountsPaid, 1);
      assert.equal(day1Result.underfundedWarning, true);

      // Verify Alice's breakdown right after day 1 interest:
      // Eligible = 10,000 + 550 + 105.50 (interest created_at = now - 24h) = 10,655.50; Locked = 50,000
      const aliceAfterDay1 = db.getBalanceBreakdown('alice', day1Midnight);
      assert.equal(aliceAfterDay1.eligible, 10_655.5);
      assert.equal(aliceAfterDay1.locked, 50_000);
      assert.equal(aliceAfterDay1.total, 60_655.5);

      // Day 2 midnight (24h later): ALL of Alice's 60,655.50 (including day 1 interest & unlocked 50,000) compounds!
      const day2Midnight = new Date('2026-06-16T04:00:00.000Z');
      const day2Result = await runDailyInterestOnce({
        db,
        clod,
        config: { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' },
        now: day2Midnight,
        logger: silentLogger,
      });

      assert.equal(day2Result.executed, true);
      assert.equal(day2Result.runDate, '2026-06-16');
      assert.equal(day2Result.totalPaid, 606.55);
      assert.equal(db.getBalanceBreakdown('alice', day2Midnight).total, 61_262.05);
    } finally {
      db.close();
    }
  });

  it('enforces idempotency on duplicate midnight interest runs for the same America/New_York date', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date('2026-06-15T04:00:05.000Z');
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-1',
        amount: 10_000,
        createdAt: '2026-06-10T00:00:00.000Z',
      });

      const first = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' },
        now,
        logger: silentLogger,
      });
      assert.equal(first.executed, true);
      assert.equal(first.totalPaid, 100);

      // Second invocation later the same ET calendar day must abort cleanly.
      const second = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' },
        now: new Date('2026-06-15T15:30:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(second.executed, false);
      assert.equal(second.totalPaid, 0);
      assert.equal(db.getBalanceBreakdown('alice', now).total, 10_100);
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Deposit Poller Idempotency', () => {
  it('ingests matching bank deposits once and ignores duplicate clod_entry_id and unrelated entries', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const entries: ClodEntry[] = [
        {
          id: 'entry-1',
          ts: '2026-06-14T10:00:00.000Z',
          from: { owner: 'alice', name: 'wallet' },
          to: { owner: 'GoonBank', name: 'wallet' },
          amount: 500,
        },
        {
          id: 'entry-wrong-wallet',
          ts: '2026-06-14T10:01:00.000Z',
          from: { owner: 'alice', name: 'wallet' },
          to: { owner: 'GoonBank', name: 'savings' },
          amount: 999,
        },
        {
          id: 'entry-other-user',
          ts: '2026-06-14T10:02:00.000Z',
          from: { owner: 'alice', name: 'wallet' },
          to: { owner: 'charlie', name: 'wallet' },
          amount: 250,
        },
      ];

      const clod = createMockClod({ async getEntries() { return entries; } });
      const config = { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' };

      const pass1 = await pollDepositsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(pass1.ingested, 1);
      assert.equal(pass1.ingestedAmount, 500);

      // Re-polling the exact same entries must be a no-op.
      const pass2 = await pollDepositsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(pass2.ingested, 0);
      assert.equal(pass2.ingestedAmount, 0);
      assert.equal(db.getBalanceBreakdown('alice').total, 500);
    } finally {
      db.close();
    }
  });

  it('treats SEED-memo and TREASURY_OWNERS transfers as reserve seeds, never user liabilities', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const entries: ClodEntry[] = [
        {
          id: 'seed-memo-1',
          ts: '2026-06-10T10:00:00.000Z',
          from: { owner: 'founder', name: 'wallet' },
          to: { owner: 'GoonBank', name: 'wallet' },
          amount: 50_000,
          memo: 'SEED initial reserve',
        },
        {
          id: 'seed-owner-1',
          ts: '2026-06-10T10:05:00.000Z',
          from: { owner: 'treasury_ops', name: 'wallet' },
          to: { owner: 'GoonBank', name: 'wallet' },
          amount: 25_000,
          memo: 'top up',
        },
        {
          id: 'normal-user-1',
          ts: '2026-06-10T10:10:00.000Z',
          from: { owner: 'founder', name: 'wallet' },
          to: { owner: 'GoonBank', name: 'wallet' },
          amount: 1_000,
          memo: 'personal savings',
        },
      ];

      const clod = createMockClod({ async getEntries() { return entries; } });
      const config = {
        bankClodOwner: 'GoonBank',
        bankWalletName: 'wallet',
        treasuryOwners: ['treasury_ops'],
      };

      const res = await pollDepositsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(res.seeded, 2);
      assert.equal(res.seededAmount, 75_000);
      assert.equal(res.ingested, 1);
      assert.equal(res.ingestedAmount, 1_000);

      // Only the 1,000 normal deposit counts as a liability; the 75,000 seeds do not.
      assert.equal(db.getTotalLiabilities().total, 1_000);
      assert.equal(db.getBalanceBreakdown('founder').total, 1_000);
      assert.equal(db.getBalanceBreakdown('treasury_ops').total, 0);
      assert.equal(db.getSummaryCounters().treasurySeededTotal, 75_000);

      // Daily 1% interest pays only on the 1,000 customer deposit (= 10), never on seeds.
      const interest = await runDailyInterestOnce({
        db,
        clod: null,
        config,
        now: new Date('2026-06-15T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(interest.totalPaid, 10);
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Withdrawals (LIFO/FIFO, Insufficient Funds, Timeout Reconciliation)', () => {
  it('deducts LIFO (newest deposits first) preserving 24h-matured deposits for interest', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date('2026-06-15T12:00:00.000Z');
      // Old matured deposit: 1,000 (48h old)
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-old',
        amount: 1_000,
        createdAt: '2026-06-13T12:00:00.000Z',
      });
      // New locked deposit: 600 (2h old)
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-new',
        amount: 600,
        createdAt: '2026-06-15T10:00:00.000Z',
      });

      const paidIds: string[] = [];
      const clod = createMockClod({
        async getRequests() {
          return [
            {
              id: 'req-lifo-1',
              ts: now.toISOString(),
              from: { owner: 'GoonBank', name: 'wallet' },
              to: { owner: 'alice', name: 'wallet' },
              amount: 750,
            },
          ];
        },
        async payRequest(id) {
          paidIds.push(id);
          return {
            entry: {
              id: 'e-1',
              ts: now.toISOString(),
              from: { owner: 'GoonBank', name: 'wallet' },
              to: { owner: 'alice', name: 'wallet' },
              amount: 750,
            },
            from_balance: 1000,
            to_balance: 750,
          };
        },
      });

      const res = await pollWithdrawalsOnce({
        db,
        clod,
        config: {
          bankClodOwner: 'GoonBank',
          bankWalletName: 'wallet',
          withdrawalOrder: 'LIFO',
          withdrawalRequestDirection: 'auto',
        },
        logger: silentLogger,
      });

      assert.equal(res.completed, 1);
      assert.deepEqual(paidIds, ['req-lifo-1']);

      const lots = db.getDepositsByOwner('alice');
      // New lot (600) drained to 0 first; old lot (1000) reduced by remaining 150 -> 850 left (all eligible!).
      assert.equal(lots[0]!.clod_entry_id, 'dep-old');
      assert.equal(lots[0]!.remaining_amount, 850);
      assert.equal(lots[1]!.clod_entry_id, 'dep-new');
      assert.equal(lots[1]!.remaining_amount, 0);

      const breakdown = db.getBalanceBreakdown('alice', now);
      assert.equal(breakdown.total, 850);
      assert.equal(breakdown.eligible, 850);
      assert.equal(breakdown.locked, 0);
    } finally {
      db.close();
    }
  });

  it('deducts FIFO (oldest deposits first) when WITHDRAWAL_ORDER=FIFO', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date('2026-06-15T12:00:00.000Z');
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-old',
        amount: 1_000,
        createdAt: '2026-06-13T12:00:00.000Z',
      });
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-new',
        amount: 600,
        createdAt: '2026-06-15T10:00:00.000Z',
      });

      const clod = createMockClod({
        async getRequests() {
          return [
            {
              id: 'req-fifo-1',
              ts: now.toISOString(),
              from: { owner: 'GoonBank', name: 'wallet' },
              to: { owner: 'alice', name: 'wallet' },
              amount: 750,
            },
          ];
        },
      });

      const res = await pollWithdrawalsOnce({
        db,
        clod,
        config: {
          bankClodOwner: 'GoonBank',
          bankWalletName: 'wallet',
          withdrawalOrder: 'FIFO',
          withdrawalRequestDirection: 'auto',
        },
        logger: silentLogger,
      });

      assert.equal(res.completed, 1);

      const lots = db.getDepositsByOwner('alice');
      // Old lot (1000) drained by 750 -> 250 left; new lot (600) untouched.
      assert.equal(lots[0]!.remaining_amount, 250);
      assert.equal(lots[1]!.remaining_amount, 600);
    } finally {
      db.close();
    }
  });

  it('rejects insufficient-funds withdrawals and calls /request/cancel without altering balances', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-1',
        amount: 500,
        createdAt: '2026-06-13T12:00:00.000Z',
      });

      const cancelledIds: string[] = [];
      let payCalled = false;

      const clod = createMockClod({
        async getRequests() {
          return [
            {
              id: 'req-overdraft',
              ts: '2026-06-15T12:00:00.000Z',
              from: { owner: 'GoonBank', name: 'wallet' },
              to: { owner: 'alice', name: 'wallet' },
              amount: 501,
            },
          ];
        },
        async payRequest() {
          payCalled = true;
          throw new Error('payRequest must not be called on insufficient funds');
        },
        async cancelRequest(id) {
          cancelledIds.push(id);
          return { cancelled: true };
        },
      });

      const res = await pollWithdrawalsOnce({
        db,
        clod,
        config: {
          bankClodOwner: 'GoonBank',
          bankWalletName: 'wallet',
          withdrawalOrder: 'LIFO',
          withdrawalRequestDirection: 'auto',
        },
        logger: silentLogger,
      });

      assert.equal(res.rejected, 1);
      assert.equal(res.completed, 0);
      assert.equal(payCalled, false);
      assert.deepEqual(cancelledIds, ['req-overdraft']);
      assert.equal(db.getBalanceBreakdown('alice').total, 500);
      assert.equal(db.hasWithdrawal('req-overdraft'), true);
    } finally {
      db.close();
    }
  });

  it('keeps pending withdrawal on network timeout and reconciles against /entries on next poll', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-1',
        amount: 1_000,
        createdAt: '2026-06-13T12:00:00.000Z',
      });

      let settledEntries: ClodEntry[] = [];
      let openRequests: ClodRequest[] = [
        {
          id: 'req-timeout-1',
          ts: '2026-06-15T12:00:00.000Z',
          from: { owner: 'GoonBank', name: 'wallet' },
          to: { owner: 'alice', name: 'wallet' },
          amount: 400,
        },
      ];

      const clod = createMockClod({
        async getRequests() {
          return openRequests;
        },
        async getEntries() {
          return settledEntries;
        },
        async payRequest() {
          // Simulate Clod actually executing the payment, but the HTTP response timing out.
          throw new ClodApiError('Request timed out', {
            status: 0,
            endpoint: '/request/pay',
            isNetworkError: true,
            isTimeout: true,
          });
        },
      });

      const config = {
        bankClodOwner: 'GoonBank',
        bankWalletName: 'wallet',
        withdrawalOrder: 'LIFO' as const,
        withdrawalRequestDirection: 'auto' as const,
      };

      const pass1 = await pollWithdrawalsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(pass1.pending, 1);
      assert.equal(db.getPendingWithdrawals().length, 1);
      // Funds remain reserved while pending (no double spend!)
      assert.equal(db.getBalanceBreakdown('alice').total, 600);

      // Next poll: request disappeared from /requests and settled entry is visible in /entries.
      openRequests = [];
      settledEntries = [
        {
          id: 'entry-settled-1',
          ts: '2026-06-15T12:00:02.000Z',
          from: { owner: 'GoonBank', name: 'wallet' },
          to: { owner: 'alice', name: 'wallet' },
          amount: 400,
        },
      ];

      const pass2 = await pollWithdrawalsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(pass2.reconciled, 1);
      assert.equal(db.getPendingWithdrawals().length, 0);
      assert.equal(db.getBalanceBreakdown('alice').total, 600);
    } finally {
      db.close();
    }
  });

  it('scopes goonbank@champion strictly to the bank wallet and ignores champion personal wallet requests', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const config = {
        bankClodOwner: 'champion',
        bankWalletName: 'goonbank',
        withdrawalOrder: 'LIFO' as const,
        withdrawalRequestDirection: 'auto' as const,
      };

      // Champion seeds goonbank@champion from their personal wallet (main@champion) with SEED memo,
      // and alice deposits 500 to goonbank@champion.
      const entries: ClodEntry[] = [
        {
          id: 'seed-champ-1',
          ts: '2026-06-10T10:00:00.000Z',
          from: 'main@champion',
          to: 'goonbank@champion',
          amount: 100_000,
          memo: 'SEED initial bankroll',
        },
        {
          id: 'dep-alice-1',
          ts: '2026-06-10T10:05:00.000Z',
          from: 'main@alice',
          to: 'goonbank@champion',
          amount: 500,
        },
      ];

      const paidIds: string[] = [];
      const cancelledIds: string[] = [];

      const clod = createMockClod({
        async getEntries() {
          return entries;
        },
        async getRequests() {
          return [
            // Personal request to champion's main wallet — MUST be ignored by GoonBank!
            {
              id: 'req-personal-champion',
              ts: '2026-06-15T12:00:00.000Z',
              from: 'main@champion',
              to: 'main@bob',
              amount: 200,
            },
            // Legitimate withdrawal request to goonbank@champion — MUST be paid!
            {
              id: 'req-goonbank-alice',
              ts: '2026-06-15T12:01:00.000Z',
              from: 'goonbank@champion',
              to: 'main@alice',
              amount: 200,
            },
          ];
        },
        async payRequest(id) {
          paidIds.push(id);
          return {
            entry: {
              id: `paid-${id}`,
              ts: '2026-06-15T12:01:01.000Z',
              from: 'goonbank@champion',
              to: 'main@alice',
              amount: 200,
            },
            from_balance: 100_300,
            to_balance: 200,
          };
        },
        async cancelRequest(id) {
          cancelledIds.push(id);
          return { cancelled: true };
        },
      });

      const depRes = await pollDepositsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(depRes.seeded, 1);
      assert.equal(depRes.seededAmount, 100_000);
      assert.equal(depRes.ingested, 1);
      assert.equal(depRes.ingestedAmount, 500);

      const wdrRes = await pollWithdrawalsOnce({ db, clod, config, logger: silentLogger });
      assert.equal(wdrRes.completed, 1);
      assert.equal(wdrRes.rejected, 0);
      assert.deepEqual(paidIds, ['req-goonbank-alice']);
      assert.deepEqual(cancelledIds, []);
      assert.equal(db.hasWithdrawal('req-personal-champion'), false);
      assert.equal(db.getBalanceBreakdown('alice').total, 300);
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Decimal Precision & Loan Facility', () => {
  it('handles fractional Clod amounts (e.g., 1000.63 + 0.13) with zero floating-point drift', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const entries: ClodEntry[] = [
        {
          id: 101,
          ts: '2026-06-10T10:00:00.000Z',
          from: { name: 'wallet', owner: 'b4' },
          to: { name: 'goonbank', owner: 'champion' },
          amount: 1000.63,
        },
        {
          id: 102,
          ts: '2026-06-10T10:01:00.000Z',
          from: { name: 'wallet', owner: 'b4' },
          to: { name: 'goonbank', owner: 'champion' },
          amount: 0.13,
        },
      ];
      const clod = createMockClod({ async getEntries() { return entries; } });
      await pollDepositsOnce({
        db,
        clod,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        logger: silentLogger,
      });

      assert.equal(db.getBalanceBreakdown('b4', new Date('2026-06-12T00:00:00.000Z')).total, 1000.76);
      const interest = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-12T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(interest.totalPaid, 10); // floor(100076 * 0.01) = 1000 cents = 10.00
      assert.equal(db.getBalanceBreakdown('b4', new Date('2026-06-12T04:00:00.000Z')).total, 1010.76);
    } finally {
      db.close();
    }
  });

  it('enforces 50k uncollateralized cap, 10x collateralized cap, withdrawal lock, and 75% global loan pool cap', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date('2026-06-15T12:00:00.000Z');
      // Deposit 20,000 for whale (collateralized cap = 200,000); 0 for bob (uncollateralized cap = 50,000).
      db.insertDepositIfNew({
        clodOwner: 'whale',
        clodEntryId: 'dep-whale',
        amount: 20_000,
        createdAt: '2026-06-10T00:00:00.000Z',
      });

      // Live vault = 2,020,000 (2,000,000 treasury pool + 20,000 customer liability) => 75% cap = 1,500,000.
      let vaultBalance = 2_020_000;
      const paid: Array<string | number> = [];
      const cancelled: Array<string | number> = [];

      let requests: ClodRequest[] = [
        // 1. Bob with 0 deposits asks for 50,001 -> REJECTED (> 50k uncollateralized)
        {
          id: 'loan-bob-over',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'bob' },
          amount: 50_001,
          memo: 'LOAN',
        },
        // 2. Bob asks for 50,000 -> APPROVED (uncollateralized)
        {
          id: 'loan-bob-ok',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'bob' },
          amount: 50_000,
          memo: 'LOAN',
        },
        // 3. Whale (20k deposit -> 200k max) asks for 150,000 -> APPROVED (15,000 locked as collateral)
        {
          id: 'loan-whale-ok',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'whale' },
          amount: 150_000,
          memo: 'LOAN please',
        },
      ];

      const clod = createMockClod({
        async getWallets() {
          return [{ name: 'goonbank', owner: 'champion', balance: vaultBalance }];
        },
        async getBankWallet() {
          return { name: 'goonbank', owner: 'champion', balance: vaultBalance };
        },
        async getRequests() {
          return requests;
        },
        async payRequest(id) {
          paid.push(id);
          const req = requests.find((r) => r.id === id);
          if (req) vaultBalance -= req.amount;
          return {
            entry: {
              id: `e-${id}`,
              ts: now.toISOString(),
              from: { name: 'goonbank', owner: 'champion' },
              to: { name: 'wallet', owner: 'user' },
              amount: req?.amount ?? 0,
            },
            from_balance: vaultBalance,
            to_balance: req?.amount ?? 0,
          };
        },
        async cancelRequest(id) {
          cancelled.push(id);
          return { cancelled: true };
        },
      });

      const config = {
        bankClodOwner: 'champion',
        bankWalletName: 'goonbank',
        withdrawalOrder: 'LIFO' as const,
        withdrawalRequestDirection: 'auto' as const,
      };

      const pass1 = await pollWithdrawalsOnce({ db, clod, config, now, logger: silentLogger });
      assert.equal(pass1.loansApproved, 2);
      assert.equal(pass1.loansRejected, 1);
      assert.deepEqual(cancelled, ['loan-bob-over']);
      assert.deepEqual(paid, ['loan-bob-ok', 'loan-whale-ok']);

      // Whale has 20,000 deposited with 15,000 locked as collateral => only 5,000 withdrawable!
      const whaleBal = db.getBalanceBreakdown('whale', now);
      assert.equal(whaleBal.collateralLocked, 15_000);
      assert.equal(whaleBal.withdrawable, 5_000);

      // Whale tries withdrawing 6,000 (breaches 15k collateral lock) -> REJECTED; 5,000 -> PAID!
      requests = [
        {
          id: 'wdr-whale-blocked',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'whale' },
          amount: 6_000,
        },
        {
          id: 'wdr-whale-ok',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'whale' },
          amount: 5_000,
        },
      ];
      const pass2 = await pollWithdrawalsOnce({ db, clod, config, now, logger: silentLogger });
      assert.equal(pass2.rejected, 1);
      assert.equal(pass2.completed, 1);

      // Global 75% pool cap test: 2,000,000 pool => 1,500,000 cap; 200,000 already lent => 1,300,000 remaining.
      // Mega-depositor with 200,000 deposit (2,000,000 personal cap) requests 1,300,001 -> REJECTED by 75% global cap!
      db.insertDepositIfNew({
        clodOwner: 'mega',
        clodEntryId: 'dep-mega',
        amount: 200_000,
        createdAt: '2026-06-10T00:00:00.000Z',
      });
      vaultBalance += 200_000;
      requests = [
        {
          id: 'loan-mega-over-pool',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'mega' },
          amount: 1_300_001,
          memo: 'LOAN',
        },
      ];
      const pass3 = await pollWithdrawalsOnce({ db, clod, config, now, logger: silentLogger });
      assert.equal(pass3.loansRejected, 1);
      assert.equal(pass3.loansApproved, 0);
    } finally {
      db.close();
    }
  });

  it('compounds 12%/day during 7d, defaults & seizes collateral after 7d, compounds 100%/day, and auto-garnishes new deposits until paid off', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const start = new Date('2026-06-01T12:00:00.000Z');
      // Borrower deposits 10,000 and borrows 100,000 (10x collateralized)
      db.insertDepositIfNew({
        clodOwner: 'degen',
        clodEntryId: 'dep-degen-1',
        amount: 10_000,
        createdAt: '2026-05-28T00:00:00.000Z',
      });

      const res = db.underwriteAndReserveLoan({
        clodRequestId: 'loan-degen-1',
        clodOwner: 'degen',
        amount: 100_000,
        liveVaultBalance: 2_010_000,
        loanConfig: {
          dailyRateBps: 1200,
          defaultDailyRateBps: 10000,
          termDays: 7,
          uncollateralizedCap: 50_000,
          collateralMultiplier: 10,
          poolUtilizationCap: 0.75,
          minAmount: 1,
        },
        createdAt: start,
        now: start,
      });
      assert.equal(res.action, 'reserved');
      db.activatePendingLoan('loan-degen-1', start);

      // Day 1 midnight (within 7d): 12% daily interest on 100,000 = +12,000 => 112,000 owed.
      const day1 = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-02T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(day1.loansAccrued, 1);
      assert.equal(day1.loanInterestAdded, 12_000);
      const day1Open = db.getOpenLoanByOwner('degen');
      assert.equal(day1Open?.totalOwed, 112_000);
      const day1Detail = db.getLoanDetail(day1Open!.id);
      assert.equal(day1Detail?.interestHistory.length, 1);
      assert.equal(day1Detail?.interestHistory[0]?.interestAdded, 12_000);
      assert.equal(day1Detail?.nextMidnightInterest, 13_440); // 12% of 112,000

      // Jump past 7-day deadline (2026-06-09 00:00 ET = 2026-06-09T04:00:00Z):
      // 1. Loan defaults & seizes degen's entire GoonBank balance (10,000 + 100 savings interest from day 1 = 10,100)
      //    leaving 112,000 - 10,100 = 101,900 owed (interest 1,900 + principal 100,000).
      // 2. Defaulted rate (100%/day) immediately doubles 101,900 -> +101,900 interest => 203,800 owed!
      const day8 = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-09T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(day8.loansDefaulted, 1);
      assert.equal(db.getBalanceBreakdown('degen').total, 0); // Collateral fully seized!
      const defaultedLoan = db.getOpenLoanByOwner('degen');
      assert.equal(defaultedLoan?.status, 'defaulted');
      assert.equal(defaultedLoan?.totalOwed, 203_800);

      // Now degen tries to make a "normal deposit" of 50,000 -> 100% auto-garnished!
      const clodGarnish1 = createMockClod({
        async getEntries() {
          return [
            {
              id: 'dep-garnish-1',
              ts: '2026-06-09T12:00:00.000Z',
              from: { name: 'wallet', owner: 'degen' },
              to: { name: 'goonbank', owner: 'champion' },
              amount: 50_000,
              memo: 'please just deposit',
            },
          ];
        },
      });
      const g1 = await pollDepositsOnce({
        db,
        clod: clodGarnish1,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-09T12:05:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(g1.garnishments, 1);
      assert.equal(g1.garnishmentsAmount, 50_000);
      assert.equal(db.getBalanceBreakdown('degen').total, 0);
      assert.equal(db.getOpenLoanByOwner('degen')?.totalOwed, 153_800);

      // Degen sends 160,000 -> 153,800 finishes paying off the defaulted loan, and 6,200 excess credits to savings!
      const clodGarnish2 = createMockClod({
        async getEntries() {
          return [
            {
              id: 'dep-garnish-2',
              ts: '2026-06-09T13:00:00.000Z',
              from: { name: 'wallet', owner: 'degen' },
              to: { name: 'goonbank', owner: 'champion' },
              amount: 160_000,
            },
          ];
        },
      });
      const g2 = await pollDepositsOnce({
        db,
        clod: clodGarnish2,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-09T13:05:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(g2.garnishments, 1);
      assert.equal(g2.garnishmentsAmount, 153_800);
      assert.equal(db.getOpenLoanByOwner('degen'), null); // Fully repaid!
      assert.equal(db.getBalanceBreakdown('degen').total, 6_200); // Excess credited to deposit!
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Auth Crypto & Encrypted Clod Token Storage', () => {
  it('signs/verifies session payloads and encrypts/decrypts personal Clod tokens with AES-256-GCM', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cryptoBox = new AuthCrypto('test-super-secret-key-32-bytes-long');

      // Session signing & tamper detection
      const signed = cryptoBox.signPayload({ sub: '12345', username: 'alice', exp: 9999999999 });
      const verified = cryptoBox.verifyPayload<{ sub: string; username: string }>(signed);
      assert.equal(verified?.sub, '12345');
      assert.equal(verified?.username, 'alice');
      assert.equal(cryptoBox.verifyPayload(signed + 'tamper'), null);

      // AES-256-GCM encrypted token roundtrip & storage
      const rawToken = 'eyJpZCI6IjEyMzQ1In0.secret-token-value';
      const sealed = cryptoBox.encryptSecret(rawToken);
      assert.notEqual(sealed, rawToken);
      assert.equal(sealed.includes(rawToken), false);

      db.saveEncryptedClodToken('12345', sealed, 'alice');
      const stored = db.getEncryptedClodToken('12345');
      assert.ok(stored);
      assert.equal(stored.clodUsername, 'alice');
      assert.equal(cryptoBox.decryptSecret(stored.encryptedToken), rawToken);

      // Tampered ciphertext must fail GCM auth tag verification
      assert.equal(cryptoBox.decryptSecret(stored.encryptedToken.slice(0, -2) + 'AA'), null);

      assert.equal(db.deleteEncryptedClodToken('12345'), true);
      assert.equal(db.getEncryptedClodToken('12345'), null);
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Clod Outage Failsafes (Outbox Queue, Reconciliation, Default Grace Guard)', () => {
  it('drains queued withdrawals & deposits, reconciles existing correlation tags without double-paying, and supports cancellation refund', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const authCrypto = new AuthCrypto('test-outbox-secret-key-32-bytes');
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-init',
        amount: 1_000,
        createdAt: '2026-06-10T00:00:00.000Z',
      });
      db.saveEncryptedClodToken('alice', authCrypto.encryptSecret('alice-token'), 'alice');

      // 1. Reserve & queue withdrawal A (will be reconciled as ALREADY settled in /entries -> no second send!)
      const resA = db.reserveWithdrawal({
        clodRequestId: 'ui-wdr-a',
        clodOwner: 'alice',
        amount: 200,
        order: 'LIFO',
        createdAt: '2026-06-15T10:00:00.000Z',
      });
      assert.equal(resA.action, 'reserved');
      db.enqueueAction({
        id: 'act-a',
        clodOwner: 'alice',
        actionType: 'withdraw',
        amount: 200,
        correlationTag: 'gb:aaaa1111',
        withdrawalRequestId: 'ui-wdr-a',
      });

      // 2. Reserve & queue withdrawal B (will be cancelled by user before drain -> balance restored!)
      const resB = db.reserveWithdrawal({
        clodRequestId: 'ui-wdr-b',
        clodOwner: 'alice',
        amount: 300,
        order: 'LIFO',
        createdAt: '2026-06-15T10:01:00.000Z',
      });
      assert.equal(resB.action, 'reserved');
      db.enqueueAction({
        id: 'act-b',
        clodOwner: 'alice',
        actionType: 'withdraw',
        amount: 300,
        correlationTag: 'gb:bbbb2222',
        withdrawalRequestId: 'ui-wdr-b',
      });
      assert.equal(db.getBalanceBreakdown('alice').total, 500);
      const cancelRes = db.cancelQueuedAction('act-b', 'alice', false);
      assert.equal(cancelRes.ok, true);
      assert.equal(db.getBalanceBreakdown('alice').total, 800); // 300 refunded!

      // 3. Queue deposit C (will be executed via user's encrypted token on drain)
      db.enqueueAction({
        id: 'act-c',
        clodOwner: 'alice',
        actionType: 'deposit',
        amount: 250,
        correlationTag: 'gb:cccc3333',
      });

      let bankSendCalls = 0;
      let userSendCalls = 0;

      const bankClod = createMockClod({
        async getEntries() {
          // Entry for act-a ALREADY landed on Clod prior to timeout!
          return [
            {
              id: 500,
              ts: '2026-06-15T10:00:05.000Z',
              from: { name: 'goonbank', owner: 'champion' },
              to: { name: 'wallet', owner: 'alice' },
              amount: 200,
              memo: 'GoonBank withdrawal [gb:aaaa1111]',
            },
          ];
        },
        async send() {
          bankSendCalls += 1;
          throw new Error('bank send must not fire for already-reconciled act-a');
        },
      });

      const userClod = createMockClod({
        async send(params) {
          userSendCalls += 1;
          assert.equal(params.amount, 250);
          return { entry: 501, from_balance: 500, to_balance: 1_250 };
        },
      });

      const drain = await drainActionQueueOnce({
        db,
        clod: bankClod,
        authCrypto,
        config: {
          clodApiBaseUrl: 'https://clod.boratto.ca',
          bankClodOwner: 'champion',
          bankWalletName: 'goonbank',
        },
        createUserClod: () => userClod,
        logger: silentLogger,
      });

      assert.equal(drain.reconciled, 1);
      assert.equal(drain.completed, 1);
      assert.equal(bankSendCalls, 0);
      assert.equal(userSendCalls, 1);
      assert.equal(db.getPendingQueuedActions().length, 0);
      // 1000 - 200 (act-a) + 250 (act-c) = 1050!
      assert.equal(db.getBalanceBreakdown('alice').total, 1_050);
    } finally {
      db.close();
    }
  });

  it('defers 7-day loan default transitions while Clod outage grace window is active', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const start = new Date('2026-06-01T12:00:00.000Z');
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-1',
        amount: 10_000,
        createdAt: '2026-05-25T00:00:00.000Z',
      });
      db.underwriteAndReserveLoan({
        clodRequestId: 'loan-grace-1',
        clodOwner: 'alice',
        amount: 50_000,
        liveVaultBalance: 2_010_000,
        loanConfig: {
          dailyRateBps: 1200,
          defaultDailyRateBps: 10000,
          termDays: 7,
          uncollateralizedCap: 50_000,
          collateralMultiplier: 10,
          poolUtilizationCap: 0.75,
          minAmount: 1,
        },
        createdAt: start,
        now: start,
      });
      db.activatePendingLoan('loan-grace-1', start);

      // Day 8 (past 7d deadline), but Clod is in an outage grace window -> MUST NOT default yet!
      const clodDown = createMockClod({
        isOutageGraceActive: () => true,
      });
      const resGrace = await runDailyInterestOnce({
        db,
        clod: clodDown,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-09T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(resGrace.loansDefaulted, 0);
      assert.equal(db.getOpenLoanByOwner('alice')?.status, 'active');
      assert.equal(db.getBalanceBreakdown('alice').total, 10_100); // Deposits untouched!
    } finally {
      db.close();
    }
  });
});
