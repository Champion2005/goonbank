import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GoonBankDB } from '../src/db.js';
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
      // Bob has only 99 (older than 24h) => Math.floor(99 * 0.01) = 0 => skipped
      db.insertDepositIfNew({
        clodOwner: 'bob',
        clodEntryId: 'dep-bob-small',
        amount: 99,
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
      assert.equal(day1Result.totalPaid, 105);
      assert.equal(day1Result.accountsPaid, 1);
      assert.equal(day1Result.underfundedWarning, true);

      // Verify Alice's breakdown right after day 1 interest:
      // Eligible = 10,000 + 550 + 105 (interest created_at = now - 24h) = 10,655; Locked = 50,000
      const aliceAfterDay1 = db.getBalanceBreakdown('alice', day1Midnight);
      assert.equal(aliceAfterDay1.eligible, 10_655);
      assert.equal(aliceAfterDay1.locked, 50_000);
      assert.equal(aliceAfterDay1.total, 60_655);

      // Day 2 midnight (24h later): ALL of Alice's 60,655 (including day 1 interest & unlocked 50,000) compounds!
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
      assert.equal(day2Result.totalPaid, Math.floor(60_655 * 0.01)); // 606
      assert.equal(db.getBalanceBreakdown('alice', day2Midnight).total, 60_655 + 606);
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
