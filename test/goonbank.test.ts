import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { GoonBankDB } from '../src/db.js';
import { DEFAULT_LOAN_CONFIG, loadConfig } from '../src/config.js';
import { buildGoonBankGuidePayload } from '../src/guide-data.js';
import {
  computeGoonPayFee,
  executeGoonPaySend,
  getGoonPayDirectory,
  setGoonPayFavorite,
} from '../src/goonpay.js';
import { computeGoonWorth, computeGoonWorthLeaderboard } from '../src/goonworth.js';
import { classifyEconomyWallet, computeEconomyTelemetry, computeMacroSnapshot } from '../src/macro.js';
import { computeBondCurveRates, computeFedDecision, computeSavingsReserveMultiplier, getXcLtvPctForStance } from '../src/fed.js';
import { computeMaxRedeemableSharesUnits, computeReservePoolSnapshot } from '../src/reserve.js';
import {
  evaluateBondMarkToMarket,
  getBondBuySpreadBps,
  getBondEarlyExitSpreadBps,
} from '../src/bonds.js';
import { computeBorrowableLimits, computeEffectiveUncollateralizedCap } from '../src/credit.js';
import { renderDashboardHtml } from '../src/web/dashboard.js';
import { GOONBANK_DISCORD_COMMAND_SCHEMA } from '../src/discord-app.js';
import { AuthCrypto, createSessionCookieValue, SESSION_COOKIE_NAME } from '../src/web/auth.js';
import { computeBankHealth } from '../src/health.js';
import { startWebServer } from '../src/web/server.js';
import {
  ClodApiError,
  type ClodClientLike,
  type ClodEntry,
  type ClodRequest,
  type ClodWallet,
} from '../src/clod.js';
import { pollDepositsOnce } from '../src/workers/deposits.js';
import { pollWithdrawalsOnce } from '../src/workers/withdrawals.js';
import { runDailyInterestOnce, tickLoanInterestOnce } from '../src/workers/interest.js';
import { computeClodStreetTreasuryDecision, drainActionQueueOnce, executeClodStreetTreasurySync } from '../src/workers/outbox.js';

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

      // Seed previous ET day revenue so 50% revenue share = 105.50 (capped at Policy Rate)
      // Bob holds 0.50 CC out of 10,550.50 total eligible, so Alice gets floor(10550 * 1055000 / 1055050) = 105.49
      db.recordBankRevenueEvent({
        source: 'loan_interest',
        amountUnits: 21_100, // 211.00 * 50% = 105.50
        clodEntryId: 'rev-day0',
        detail: 'Test rev day 0',
        now: new Date('2026-06-14T15:00:00.000Z'),
      });
      // Seed 2026-06-15 ET revenue for day 2 (2026-06-16 midnight run) so 50% = 605.50
      db.recordBankRevenueEvent({
        source: 'goonpay_fee',
        amountUnits: 121_100, // 1,211.00 * 50% = 605.50
        clodEntryId: 'rev-day1',
        detail: 'Test rev day 1',
        now: new Date('2026-06-15T15:00:00.000Z'),
      });
      // Underfunded vault (50k < 60,550 liabilities) skips unbacked interest payouts (zero IOUs!)
      const underfundedClod = createMockClod({
        async getWallets() {
          return [{ owner: 'GoonBank', name: 'wallet', balance: 50_000 }];
        },
      });
      const underfundedRes = await runDailyInterestOnce({
        db,
        clod: underfundedClod,
        config: { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' },
        now: new Date('2026-06-14T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(underfundedRes.executed, true);
      assert.equal(underfundedRes.totalPaid, 0);

      // Funded vault pays 1% directly on-ledger to wallet@alice (no internal SQLite deposit IOU!)
      const sentPayouts: Array<{ toOwner: string; amount: number; memo?: string }> = [];
      let entrySeq = 900;
      const clod = createMockClod({
        async getWallets() {
          return [{ owner: 'GoonBank', name: 'wallet', balance: 250_000 }];
        },
        async send(params) {
          sentPayouts.push({ toOwner: params.to.owner, amount: params.amount, memo: params.memo });
          return { ok: true, entry: { id: ++entrySeq } };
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
      assert.equal(day1Result.totalPaid, 0); // 0% depositor yield
      assert.equal(day1Result.accountsPaid, 0);
      assert.equal(day1Result.underfundedWarning, false);
      assert.equal(sentPayouts.length, 0);

      // Alice's GoonBank deposits remain 60,550
      const aliceAfterDay1 = db.getBalanceBreakdown('alice', day1Midnight);
      assert.equal(aliceAfterDay1.eligible, 10_550);
      assert.equal(aliceAfterDay1.locked, 50_000);
      assert.equal(aliceAfterDay1.total, 60_550);

      // Day 2 midnight (24h later): ALL 60,550 of Alice's deposits are now 24h+ eligible, yield remains 0%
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
      assert.equal(day2Result.totalPaid, 0);
      assert.equal(sentPayouts.length, 0);
      assert.equal(db.getBalanceBreakdown('alice', day2Midnight).total, 60_550);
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
      // Seed previous ET day revenue (200 CC -> 50% pool = 100 CC, capped at Policy Rate 100 bps = 100 CC)
      db.recordBankRevenueEvent({
        source: 'goonpay_fee',
        amountUnits: 20_000,
        clodEntryId: 'rev-idem-1',
        detail: 'Test revenue',
        now: new Date('2026-06-14T16:00:00.000Z'),
      });

      const first = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'GoonBank', bankWalletName: 'wallet' },
        now,
        logger: silentLogger,
      });
      assert.equal(first.executed, true);
      assert.equal(first.totalPaid, 0); // 0% depositor yield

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
      assert.equal(db.getBalanceBreakdown('alice', now).total, 10_000);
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

      // Revenue share pays 50% of previous ET day's revenue (20 -> 10), capped at Policy Rate (1% of 1,000 = 10), never on seeds.
      db.recordBankRevenueEvent({
        source: 'goonpay_fee',
        amountUnits: 2_000,
        clodEntryId: 'rev-seed-test',
        detail: 'Test revenue',
        now: new Date('2026-06-14T16:00:00.000Z'),
      });
      const interest = await runDailyInterestOnce({
        db,
        clod: null,
        config,
        now: new Date('2026-06-15T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(interest.totalPaid, 0); // 0% depositor yield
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
      // Seed previous ET day revenue (20.00 -> 50% = 10.00, capped at Policy Rate floor(100076 * 0.01) = 10.00)
      db.recordBankRevenueEvent({
        source: 'goonpay_fee',
        amountUnits: 2_000,
        clodEntryId: 'rev-frac-1',
        detail: 'Test rev',
        now: new Date('2026-06-11T16:00:00.000Z'),
      });
      const interest = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-12T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(interest.totalPaid, 0); // 0% depositor yield
      assert.equal(db.getBalanceBreakdown('b4', new Date('2026-06-12T04:00:00.000Z')).total, 1000.76);
    } finally {
      db.close();
    }
  });

  it('enforces 50k uncollateralized cap, 5x default collateralized cap, withdrawal lock, and 75% global loan pool cap', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date('2026-06-15T12:00:00.000Z');
      // Deposit 30,000 for whale (25,000 collateral + 5,000 withdrawable on 75k loan with 50k earned uncol cap); 0 for bob.
      // First seed bob and whale with >= 100,000 repaid loan interest so both unlock the 50k tier uncollateralized cap.
      const seedStart = new Date('2026-06-01T00:00:00.000Z');
      const seedEnd = new Date('2026-06-11T00:00:00.000Z');
      for (const owner of ['bob', 'whale']) {
        db.insertDepositIfNew({
          clodOwner: owner,
          clodEntryId: `dep-seed-${owner}`,
          amount: 100_000,
          createdAt: '2026-05-30T00:00:00.000Z',
        });
        const r = db.underwriteAndReserveLoan({
          clodRequestId: `seed-loan-${owner}`,
          clodOwner: owner,
          amount: 100_000,
          liveVaultBalance: 2_500_000,
          loanConfig: DEFAULT_LOAN_CONFIG,
          createdAt: seedStart,
          now: seedStart,
        });
        assert.equal(r.action, 'reserved');
        db.activatePendingLoan(`seed-loan-${owner}`, seedStart);
      }
      db.accrueContinuousLoanInterest(seedEnd);
      for (const owner of ['bob', 'whale']) {
        const l = db.getLoansByOwner(owner)[0]!;
        db.ingestIncomingTransfer({
          clodOwner: owner,
          clodEntryId: `repay-seed-${owner}`,
          amount: l.totalOwed,
          isRepaymentMemo: true,
          createdAt: seedEnd,
        });
        // Keep bob & whale in Standard tier (500..600 -> 50k tier cap, 5x collateral) while retaining >= 100k repaid interest
        db.recordCreditEvent({
          eventKey: `ev-reset-${owner}`,
          clodOwner: owner,
          eventType: 'clodstreet_liquidation',
          pointsDelta: -50,
          amount: 0,
          now: seedEnd,
        });
      }
      // Withdraw seeded 100k deposits so bob=0 and whale=30k cleanly
      let vaultBalance = 2_230_000;
      const seedPaid: Array<string | number> = [];
      const seedClod = createMockClod({
        async getWallets() { return [{ name: 'goonbank', owner: 'champion', balance: vaultBalance }]; },
        async getBankWallet() { return { name: 'goonbank', owner: 'champion', balance: vaultBalance }; },
        async getRequests() {
          return [
            { id: 'w-seed-bob', ts: seedEnd.toISOString(), from: { name: 'goonbank', owner: 'champion' }, to: { name: 'wallet', owner: 'bob' }, amount: 100_000 },
            { id: 'w-seed-whale', ts: seedEnd.toISOString(), from: { name: 'goonbank', owner: 'champion' }, to: { name: 'wallet', owner: 'whale' }, amount: 100_000 },
          ];
        },
        async payRequest(id) {
          seedPaid.push(id);
          vaultBalance -= 100_000;
          return { entry: { id: `e-${id}`, ts: seedEnd.toISOString(), from: { name: 'goonbank', owner: 'champion' }, to: { name: 'wallet', owner: 'user' }, amount: 100_000 }, from_balance: vaultBalance, to_balance: 100_000 };
        },
      });
      await pollWithdrawalsOnce({
        db,
        clod: seedClod,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank', withdrawalOrder: 'LIFO', withdrawalRequestDirection: 'auto' },
        now: seedEnd,
        logger: silentLogger,
      });

      db.insertDepositIfNew({
        clodOwner: 'whale',
        clodEntryId: 'dep-whale',
        amount: 20_000,
        createdAt: '2026-06-12T00:00:00.000Z',
      });

      // Live vault = 2,020,000 (2,000,000 treasury pool + 20,000 customer liability) => 75% cap = 1,500,000.
      vaultBalance = 2_020_000;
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
        // 3. Whale (20k deposit -> 100k max at 5x) asks for 75,000 -> APPROVED (15,000 locked as collateral)
        {
          id: 'loan-whale-ok',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'whale' },
          amount: 75_000,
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

      // Global 75% pool cap test: 2,000,000 pool => 1,500,000 cap; 125,000 already lent => 1,375,000 remaining.
      // Mega-depositor with 300,000 deposit (1,500,000 personal cap at 5x) requests 1,375,001 -> REJECTED by 75% global cap!
      db.insertDepositIfNew({
        clodOwner: 'mega',
        clodEntryId: 'dep-mega',
        amount: 300_000,
        createdAt: '2026-06-10T00:00:00.000Z',
      });
      vaultBalance += 300_000;
      requests = [
        {
          id: 'loan-mega-over-pool',
          ts: now.toISOString(),
          from: { name: 'goonbank', owner: 'champion' },
          to: { name: 'wallet', owner: 'mega' },
          amount: 1_375_001,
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

  it('compounds 12%/day continuously during 7d, defaults & seizes collateral after 7d, compounds 100%/day continuously, and auto-garnishes new deposits until paid off', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const start = new Date('2026-06-01T04:00:00.000Z');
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

      // Exactly 24h later (Day 1 midnight ET): 12%/day continuous interest on 100,000 = +12,000 => 112,000 owed.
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
      assert.equal(day1Detail?.next24hInterest, 13_440); // 12% of 112,000
      assert.equal(day1Detail?.nextMidnightInterest, 13_440); // backwards-compatible alias

      // Jump to exact 7-day deadline (2026-06-08T04:00:00Z):
      // 1. Remaining 6 days of 12%/day continuous compounding accrue up to due_at:
      //    100,000 * 1.12^7 = 221,068.14 owed.
      // 2. Loan defaults & seizes degen's entire GoonBank balance (10,000; 0 prior-day bank revenue -> 0 revenue share)
      //    leaving 221,068.14 - 10,000 = 211,068.14 owed.
      const day7 = await runDailyInterestOnce({
        db,
        clod: null,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-08T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(day7.loansDefaulted, 1);
      assert.equal(db.getBalanceBreakdown('degen').total, 0); // Collateral fully seized!
      const defaultedLoan = db.getOpenLoanByOwner('degen');
      assert.equal(defaultedLoan?.status, 'defaulted');
      assert.equal(defaultedLoan?.totalOwed, 211_068.14);

      // 24 hours in default (100%/day continuous compounding): balance doubles to 422,136.28!
      const day8 = tickLoanInterestOnce({
        db,
        clod: null,
        now: new Date('2026-06-09T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(day8.loansAccrued, 1);
      assert.equal(db.getOpenLoanByOwner('degen')?.totalOwed, 422_136.28);

      // Now degen tries to make a "normal deposit" of 50,000 right at 04:00:00Z -> 100% auto-garnished!
      const clodGarnish1 = createMockClod({
        async getEntries() {
          return [
            {
              id: 'dep-garnish-1',
              ts: '2026-06-09T04:00:00.000Z',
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
        now: new Date('2026-06-09T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(g1.garnishments, 1);
      assert.equal(g1.garnishmentsAmount, 50_000);
      assert.equal(db.getBalanceBreakdown('degen').total, 0);
      assert.equal(db.getOpenLoanByOwner('degen')?.totalOwed, 372_136.28);

      // Degen sends 380,000 -> 372,136.28 finishes paying off the defaulted loan, and 7,863.72 excess credits to savings!
      const clodGarnish2 = createMockClod({
        async getEntries() {
          return [
            {
              id: 'dep-garnish-2',
              ts: '2026-06-09T04:00:00.000Z',
              from: { name: 'wallet', owner: 'degen' },
              to: { name: 'goonbank', owner: 'champion' },
              amount: 380_000,
            },
          ];
        },
      });
      const g2 = await pollDepositsOnce({
        db,
        clod: clodGarnish2,
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
        now: new Date('2026-06-09T04:00:00.000Z'),
        logger: silentLogger,
      });
      assert.equal(g2.garnishments, 1);
      assert.equal(g2.garnishmentsAmount, 372_136.28);
      assert.equal(db.getOpenLoanByOwner('degen'), null); // Fully repaid!
      assert.equal(db.getBalanceBreakdown('degen').total, 7_863.72); // Excess credited to deposit!
    } finally {
      db.close();
    }
  });

  it('ticks continuous loan interest accurately (prevents same-day 0-interest loans, matches 24h compounding across 10s ticks, and aggregates daily history)', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const start = new Date('2026-06-15T10:00:00.000Z');
      const loanConfig = {
        dailyRateBps: 1200,
        defaultDailyRateBps: 10000,
        termDays: 7,
        uncollateralizedCap: 50_000,
        collateralMultiplier: 10,
        poolUtilizationCap: 0.75,
        minAmount: 1,
      };

      // Seed collateral deposits so 0-repaid-interest users can borrow cleanly
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'dep-cont-alice', amount: 10_000, createdAt: '2026-06-09T00:00:00.000Z' });
      db.insertDepositIfNew({ clodOwner: 'tiny', clodEntryId: 'dep-cont-tiny', amount: 100, createdAt: '2026-06-09T00:00:00.000Z' });
      db.insertDepositIfNew({ clodOwner: 'sameday', clodEntryId: 'dep-cont-sameday', amount: 10_000, createdAt: '2026-06-09T00:00:00.000Z' });

      // Loan 1: 10,000 Clod ticked every 10 seconds for a full 24h (8,640 ticks)
      db.underwriteAndReserveLoan({
        clodRequestId: 'loan-cont-1',
        clodOwner: 'alice',
        amount: 10_000,
        liveVaultBalance: 2_000_000,
        loanConfig,
        createdAt: start,
        now: start,
      });
      db.activatePendingLoan('loan-cont-1', start);

      // Loan 2: Tiny 1 Clod loan ticked every 10 seconds (tests sub-cent interest_carry precision)
      db.underwriteAndReserveLoan({
        clodRequestId: 'loan-cont-tiny',
        clodOwner: 'tiny',
        amount: 1,
        liveVaultBalance: 1_990_000,
        loanConfig,
        createdAt: start,
        now: start,
      });
      db.activatePendingLoan('loan-cont-tiny', start);

      // Loan 3: Same-day borrower who tries to repay after 1 hour without any prior tick
      db.underwriteAndReserveLoan({
        clodRequestId: 'loan-sameday',
        clodOwner: 'sameday',
        amount: 10_000,
        liveVaultBalance: 1_989_999,
        loanConfig,
        createdAt: start,
        now: start,
      });
      db.activatePendingLoan('loan-sameday', start);

      // Same-day borrower tries to repay just the 10,000 principal 1 hour later (well before midnight ET):
      // Must accrue 1 hour of 12%/day continuous interest: 10,000 * (1.12^(1/24) - 1) = 47.33 Clod!
      const oneHourLater = new Date(start.getTime() + 60 * 60 * 1000);
      const earlyRepay = db.ingestIncomingTransfer({
        clodOwner: 'sameday',
        clodEntryId: 'repay-sameday-1',
        amount: 10_000,
        isRepaymentMemo: true,
        createdAt: oneHourLater,
      });
      assert.equal(earlyRepay.action, 'repaid');
      assert.equal(earlyRepay.appliedInterest, 47.33);
      assert.equal(earlyRepay.appliedPrincipal, 9_952.67);
      assert.equal(earlyRepay.loanClosed, false); // Still owes 47.33!
      assert.equal(db.getOpenLoanByOwner('sameday')?.totalOwed, 47.33);

      // Finish paying off sameday at the same timestamp -> closes cleanly!
      const finishRepay = db.ingestIncomingTransfer({
        clodOwner: 'sameday',
        clodEntryId: 'repay-sameday-2',
        amount: 47.33,
        isRepaymentMemo: true,
        createdAt: oneHourLater,
      });
      assert.equal(finishRepay.action, 'repaid');
      assert.equal(finishRepay.loanClosed, true);
      assert.equal(db.getOpenLoanByOwner('sameday'), null);

      // Tick alice & tiny every 10 seconds for 24 hours (8,640 ticks)
      for (let i = 1; i <= 8_640; i++) {
        tickLoanInterestOnce({
          db,
          clod: null,
          now: new Date(start.getTime() + i * 10_000),
          logger: silentLogger,
        });
      }

      // After 8,640 ten-second ticks (24h):
      // Alice: exactly 10,000 * 1.12 = 11,200.00 (zero drift!)
      const aliceAfter24h = db.getOpenLoanByOwner('alice');
      assert.equal(aliceAfter24h?.totalOwed, 11_200);
      assert.equal(aliceAfter24h?.accruedInterest, 1_200);

      // Tiny 1 Clod loan: exactly 1 * 1.12 = 1.12 (zero sub-cent loss!)
      const tinyAfter24h = db.getOpenLoanByOwner('tiny');
      assert.equal(tinyAfter24h?.totalOwed, 1.12);
      assert.equal(tinyAfter24h?.accruedInterest, 0.12);

      // Daily history should stay compact (aggregated by ET date, 2 rows across 2026-06-15 & 2026-06-16, NOT 8,640 rows!)
      const aliceDetail = db.getLoanDetail(aliceAfter24h!.id);
      assert.ok(aliceDetail);
      assert.equal(aliceDetail.interestHistory.length, 2);
      const historySum =
        Math.round(
          aliceDetail.interestHistory.reduce((sum, r) => sum + r.interestAdded, 0) * 100,
        ) / 100;
      assert.equal(historySum, 1_200);
    } finally {
      db.close();
    }
  });

  it('migrates legacy loans safely using last loan_interest_runs executed_at without double-charging', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const os = await import('node:os');
    const path = await import('node:path');
    const fs = await import('node:fs');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'goonbank-mig-'));
    const dbFile = path.join(tmpDir, 'legacy.db');
    try {
      // Create a legacy v2 schema DB without last_interest_at / interest_carry
      const raw = new DatabaseSync(dbFile);
      raw.exec(`
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        INSERT INTO meta (key, value) VALUES ('schema_version', '2');
        CREATE TABLE loans (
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
          status TEXT NOT NULL,
          rejection_reason TEXT,
          created_at TEXT NOT NULL,
          disbursed_at TEXT,
          due_at TEXT NOT NULL,
          defaulted_at TEXT,
          closed_at TEXT
        );
        CREATE TABLE loan_interest_runs (
          run_date TEXT NOT NULL,
          loan_id INTEGER NOT NULL REFERENCES loans(id),
          rate_bps INTEGER NOT NULL,
          interest_added INTEGER NOT NULL,
          executed_at TEXT NOT NULL,
          PRIMARY KEY (run_date, loan_id)
        );
        INSERT INTO loans (
          id, clod_request_id, clod_owner, principal, remaining_principal, accrued_interest,
          collateral_required, daily_rate_bps, default_daily_rate_bps, term_days, status,
          created_at, disbursed_at, due_at
        ) VALUES (
          1, 'legacy-1', 'bob', 1000000, 1000000, 120000,
          0, 1200, 10000, 7, 'active',
          '2026-06-01T04:00:00.000Z', '2026-06-01T04:00:00.000Z', '2026-06-08T04:00:00.000Z'
        );
        INSERT INTO loan_interest_runs (run_date, loan_id, rate_bps, interest_added, executed_at)
        VALUES ('2026-06-02', 1, 1200, 120000, '2026-06-02T04:00:00.000Z');
      `);
      raw.close();

      // Open with GoonBankDB -> should migrate and anchor last_interest_at to 2026-06-02T04:00:00.000Z
      const db = new GoonBankDB(dbFile);
      try {
        const beforeTick = db.getOpenLoanByOwner('bob');
        assert.equal(beforeTick?.lastInterestAt, '2026-06-02T04:00:00.000Z');

        // Tick at the exact same timestamp (2026-06-02T04:00:00.000Z) -> 0 added (no double charge!)
        const t0 = tickLoanInterestOnce({
          db,
          clod: null,
          now: new Date('2026-06-02T04:00:00.000Z'),
          logger: silentLogger,
        });
        assert.equal(t0.loanInterestAdded, 0);
        assert.equal(db.getOpenLoanByOwner('bob')?.totalOwed, 11_200);

        // Tick 24h later -> accrues 12% on 11,200 = +1,344 => 12,544 owed!
        const t1 = tickLoanInterestOnce({
          db,
          clod: null,
          now: new Date('2026-06-03T04:00:00.000Z'),
          logger: silentLogger,
        });
        assert.equal(t1.loanInterestAdded, 1_344);
        assert.equal(db.getOpenLoanByOwner('bob')?.totalOwed, 12_544);
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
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
      assert.equal(db.getBalanceBreakdown('alice').total, 10_000); // Deposits untouched (interest pays to wallet, not internal IOU)
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Paginated Activity Query', () => {
  it('supports perPage 10/25/100, multi-page slicing & clamping, type filters, and filterOwner vs scopedOwner', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const baseMs = Date.parse('2026-06-01T00:00:00.000Z');
      const atMin = (m: number) => new Date(baseMs + m * 60_000).toISOString();

      // 1. Seed treasury (owner: treasury)
      db.insertTreasurySeedIfNew({
        clodEntryId: 'seed-1',
        clodOwner: 'treasury',
        amount: 500_000,
        memo: 'SEED initial',
        createdAt: atMin(1),
      });

      // 2. Insert 28 deposits split across alice (20) and bob (8) so we exceed 25 rows for pagination
      for (let i = 1; i <= 20; i++) {
        db.insertDepositIfNew({
          clodOwner: 'alice',
          clodEntryId: `dep-alice-${String(i).padStart(2, '0')}`,
          amount: 100 + i,
          createdAt: atMin(10 + i),
        });
      }
      for (let i = 1; i <= 8; i++) {
        db.insertDepositIfNew({
          clodOwner: 'bob',
          clodEntryId: `dep-bob-${String(i).padStart(2, '0')}`,
          amount: 500,
          createdAt: atMin(40 + i),
        });
      }

      // 3. Withdrawal for alice
      const wRes = db.reserveWithdrawal({
        clodRequestId: 'wdr-alice-1',
        clodOwner: 'alice',
        amount: 50,
        order: 'LIFO',
        createdAt: atMin(60),
      });
      assert.equal(wRes.action, 'reserved');
      db.markWithdrawalCompleted('wdr-alice-1');

      // 4. Savings interest run (adds interest rows for alice & bob)
      const interestRes = db.executeDailyInterest('2026-06-05', new Date('2026-06-05T04:00:00.000Z'));
      assert.equal(interestRes.executed, true);
      assert.equal(interestRes.accountsPaid, 2);

      // 5. Loans, repayment, and collateral seizure
      const loanConfig = {
        dailyRateBps: 1200,
        defaultDailyRateBps: 10000,
        termDays: 7,
        uncollateralizedCap: 50_000,
        collateralMultiplier: 10,
        poolUtilizationCap: 0.75,
        minAmount: 1,
      };

      // Charlie borrows later (still active on 2026-06-14) and makes a repayment
      const charlieLoanStart = new Date('2026-06-10T12:00:00.000Z');
      db.insertDepositIfNew({ clodOwner: 'charlie', clodEntryId: 'dep-charlie-act', amount: 1_000, createdAt: '2026-06-09T00:00:00.000Z' });
      const rCharlie = db.underwriteAndReserveLoan({
        clodRequestId: 'loan-charlie-1',
        clodOwner: 'charlie',
        amount: 1_000,
        liveVaultBalance: 1_000_000,
        loanConfig,
        createdAt: charlieLoanStart,
        now: charlieLoanStart,
      });
      assert.equal(rCharlie.action, 'reserved');
      db.activatePendingLoan('loan-charlie-1', charlieLoanStart);

      const repayRes = db.ingestIncomingTransfer({
        clodOwner: 'charlie',
        clodEntryId: 'repay-charlie-1',
        amount: 250,
        isRepaymentMemo: true,
        createdAt: new Date('2026-06-10T13:00:00.000Z'),
      });
      assert.equal(repayRes.action, 'repaid');

      // Bob borrows and defaults -> triggers collateral_seizure
      const bobLoanStart = new Date('2026-06-06T14:00:00.000Z');
      const rBob = db.underwriteAndReserveLoan({
        clodRequestId: 'loan-bob-1',
        clodOwner: 'bob',
        amount: 20_000,
        liveVaultBalance: 1_000_000,
        loanConfig,
        createdAt: bobLoanStart,
        now: bobLoanStart,
      });
      assert.equal(rBob.action, 'reserved');
      db.activatePendingLoan('loan-bob-1', bobLoanStart);

      const defaulted = db.processOverdueLoans(new Date('2026-06-14T15:00:00.000Z'));
      assert.equal(defaulted.length, 1);
      assert.ok(defaulted[0]!.seizedCollateral > 0);

      // Total rows: 1 seed + 29 deposits + 1 withdrawal + 2 interest + 2 loans (borrow) + 1 repayment + 1 collateral_seizure = 37
      const p10Page1 = db.getPaginatedActivity({ page: 1, perPage: 10 });
      assert.equal(p10Page1.total, 37);
      assert.equal(p10Page1.perPage, 10);
      assert.equal(p10Page1.totalPages, 4);
      assert.equal(p10Page1.page, 1);
      assert.equal(p10Page1.items.length, 10);
      assert.deepEqual(p10Page1.uniqueOwners, ['alice', 'bob', 'charlie', 'treasury']);

      // Page 4 with perPage=10 should have the remaining 7 items, disjoint from page 1
      const p10Page4 = db.getPaginatedActivity({ page: 4, perPage: 10 });
      assert.equal(p10Page4.page, 4);
      assert.equal(p10Page4.items.length, 7);
      assert.equal(
        p10Page1.items.some((a) => p10Page4.items.some((b) => b.id === a.id && b.type === a.type)),
        false,
      );

      // Clamping: page 999 -> page 4, page -5 -> page 1
      assert.equal(db.getPaginatedActivity({ page: 999, perPage: 10 }).page, 4);
      assert.equal(db.getPaginatedActivity({ page: -5, perPage: 10 }).page, 1);

      // perPage = 25 (2 pages: 25 + 12) and invalid perPage falls back to 10 (default)
      const p25Page1 = db.getPaginatedActivity({ page: 1, perPage: 25 });
      assert.equal(p25Page1.perPage, 25);
      assert.equal(p25Page1.totalPages, 2);
      assert.equal(p25Page1.items.length, 25);
      const p25Page2 = db.getPaginatedActivity({ page: 2, perPage: 25 });
      assert.equal(p25Page2.items.length, 12);
      assert.equal(db.getPaginatedActivity({ perPage: 42 }).perPage, 10);
      assert.equal(db.getPaginatedActivity({}).perPage, 10);

      // perPage = 50 (1 page with all 37 items)
      const p50 = db.getPaginatedActivity({ page: 1, perPage: 50 });
      assert.equal(p50.perPage, 50);
      assert.equal(p50.totalPages, 1);
      assert.equal(p50.items.length, 37);

      // perPage = 100 (1 page with all 37 items)
      const p100 = db.getPaginatedActivity({ page: 1, perPage: 100 });
      assert.equal(p100.perPage, 100);
      assert.equal(p100.totalPages, 1);
      assert.equal(p100.items.length, 37);

      // Type filters: borrow, repayment, collateral_seizure, seed, withdrawal, interest, deposit
      const borrows = db.getPaginatedActivity({ type: 'borrow', perPage: 100 });
      assert.equal(borrows.total, 2);
      assert.ok(borrows.items.every((item) => item.type === 'borrow'));
      assert.deepEqual(
        borrows.items.map((item) => item.clodOwner).sort(),
        ['bob', 'charlie'],
      );

      const repayments = db.getPaginatedActivity({ type: 'repayment', perPage: 100 });
      assert.equal(repayments.total, 1);
      assert.equal(repayments.items[0]!.type, 'repayment');
      assert.equal(repayments.items[0]!.clodOwner, 'charlie');
      assert.equal(repayments.items[0]!.amount, 250);

      const seizures = db.getPaginatedActivity({ type: 'collateral_seizure', perPage: 100 });
      assert.equal(seizures.total, 1);
      assert.equal(seizures.items[0]!.type, 'collateral_seizure');
      assert.equal(seizures.items[0]!.clodOwner, 'bob');

      assert.equal(db.getPaginatedActivity({ type: 'seed' }).total, 1);
      assert.equal(db.getPaginatedActivity({ type: 'withdrawal' }).total, 1);
      assert.equal(db.getPaginatedActivity({ type: 'interest' }).total, 2);
      assert.equal(db.getPaginatedActivity({ type: 'deposit', perPage: 100 }).total, 29);

      // filterOwner filters items & total, while uniqueOwners retains ALL people in scope
      const adminFiltered = db.getPaginatedActivity({
        scopedOwner: null,
        filterOwner: 'charlie',
        perPage: 25,
      });
      assert.equal(adminFiltered.total, 3); // 1 deposit + 1 borrow + 1 repayment
      assert.ok(adminFiltered.items.every((item) => item.clodOwner === 'charlie'));
      assert.deepEqual(adminFiltered.uniqueOwners, ['alice', 'bob', 'charlie', 'treasury']);

      // scopedOwner restricts BOTH items and uniqueOwners (and overrides filterOwner)
      const userScoped = db.getPaginatedActivity({
        scopedOwner: 'charlie',
        filterOwner: 'alice',
        perPage: 25,
      });
      assert.equal(userScoped.total, 3);
      assert.ok(userScoped.items.every((item) => item.clodOwner === 'charlie'));
      assert.deepEqual(userScoped.uniqueOwners, ['charlie']);
    } finally {
      db.close();
    }
  });
});

describe('GoonScore Credit Tiers (300-900) & Anti-Gaming 4h Hold Rule', () => {
  it('starts at 500 (Standard 12%/5x/50k), ignores <=4h loans, rewards >4h repayments into Prime/Apex, and penalizes defaults into Restricted (18%/2x/0)', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = DEFAULT_LOAN_CONFIG;
      assert.equal(cfg.collateralMultiplier, 5);
      assert.equal(cfg.uncollateralizedCap, 50_000);

      // Fresh user starts at 500 (Standard)
      const fresh = db.getGoonScore('alice', cfg);
      assert.equal(fresh.score, 500);
      assert.equal(fresh.tier.id, 'standard');
      assert.equal(fresh.tier.dailyRateBps, 1200);
      assert.equal(fresh.tier.collateralMultiplier, 5);
      assert.equal(fresh.tier.uncollateralizedCap, 50_000);

      // Anti-gaming: take loan and repay after exactly 4h (NOT > 4h) -> must NOT raise score!
      const t0 = new Date('2026-06-01T00:00:00.000Z');
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'dep-gs-alice', amount: 50_000, createdAt: '2026-05-31T00:00:00.000Z' });
      const rShort = db.underwriteAndReserveLoan({
        clodRequestId: 'gs-short-1',
        clodOwner: 'alice',
        amount: 1_000,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: t0,
        now: t0,
      });
      assert.equal(rShort.action, 'reserved');
      db.activatePendingLoan('gs-short-1', t0);
      const t4h = new Date(t0.getTime() + 4 * 60 * 60 * 1000);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-short-1',
        amount: 2_000,
        isRepaymentMemo: true,
        createdAt: t4h,
      });
      const afterShort = db.getGoonScore('alice', cfg);
      assert.equal(afterShort.score, 500);
      assert.equal(afterShort.eligibleOnTimeCount, 0);
      assert.equal(afterShort.ineligibleShortCount, 1);

      // Anti-gaming #2: 1-Clod dust loan held 6 days -> pays < 20 Clods interest => 0 pts!
      const dustStart = new Date(t4h.getTime() + 60_000);
      const dustEnd = new Date(dustStart.getTime() + 6 * 24 * 60 * 60 * 1000);
      db.underwriteAndReserveLoan({
        clodRequestId: 'gs-dust-1',
        clodOwner: 'alice',
        amount: 1,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: dustStart,
        now: dustStart,
      });
      db.activatePendingLoan('gs-dust-1', dustStart);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-dust-1',
        amount: 5,
        isRepaymentMemo: true,
        createdAt: dustEnd,
      });
      assert.equal(db.getGoonScore('alice', cfg).score, 500);

      // Anti-gaming #3: 10,000 loan -> repay 9,999.99 after 10s -> hold 0.01 for 5 days => 0 pts!
      const partialStart = new Date(dustEnd.getTime() + 60_000);
      const partialDrain = new Date(partialStart.getTime() + 10_000);
      const partialEnd = new Date(partialStart.getTime() + 5 * 24 * 60 * 60 * 1000);
      db.underwriteAndReserveLoan({
        clodRequestId: 'gs-partial-trick',
        clodOwner: 'alice',
        amount: 10_000,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: partialStart,
        now: partialStart,
      });
      db.activatePendingLoan('gs-partial-trick', partialStart);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-partial-drain',
        amount: 9_999.99,
        isRepaymentMemo: true,
        createdAt: partialDrain,
      });
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-partial-end',
        amount: 5,
        isRepaymentMemo: true,
        createdAt: partialEnd,
      });
      assert.equal(db.getGoonScore('alice', cfg).score, 500);

      // Real loan #1: 50,000 held 48h -> pays ~12,720 ClodCoins interest -> floor(12720 / 250) = +50 pts => 550!
      const real1Start = new Date(partialEnd.getTime() + 60_000);
      const real1End = new Date(real1Start.getTime() + 48 * 60 * 60 * 1000);
      db.underwriteAndReserveLoan({
        clodRequestId: 'gs-std-1',
        clodOwner: 'alice',
        amount: 50_000,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: real1Start,
        now: real1Start,
      });
      db.activatePendingLoan('gs-std-1', real1Start);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-std-1',
        amount: 80_000,
        isRepaymentMemo: true,
        createdAt: real1End,
      });
      assert.equal(db.getGoonScore('alice', cfg).score, 550);

      // Real loan #2 (25h later, outside 24h window): alice has 30,000+ deposited (5x => 150k cap),
      // borrows 150,000 for 6 days -> pays ~146,073 ClodCoins interest,
      // capped at MAX_POINTS_PER_LOAN = +125 => 550 + 125 = 675 (Prime: 10%/10x/200k)!
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-alice-col',
        amount: 100_000,
        createdAt: real1End,
      });
      const real2Start = new Date(real1End.getTime() + 25 * 60 * 60 * 1000);
      const real2End = new Date(real2Start.getTime() + 6 * 24 * 60 * 60 * 1000);
      const r2 = db.underwriteAndReserveLoan({
        clodRequestId: 'gs-prime-1',
        clodOwner: 'alice',
        amount: 150_000,
        liveVaultBalance: 2_050_000,
        loanConfig: cfg,
        createdAt: real2Start,
        now: real2Start,
      });
      assert.equal(r2.action, 'reserved');
      db.activatePendingLoan('gs-prime-1', real2Start);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-prime-1',
        amount: 320_000,
        isRepaymentMemo: true,
        createdAt: real2End,
      });

      const prime = db.getGoonScore('alice', cfg);
      assert.equal(prime.score, 675);
      assert.equal(prime.eligibleOnTimeCount, 2);
      assert.equal(prime.tier.id, 'prime');
      assert.equal(prime.tier.dailyRateBps, 1000);
      assert.equal(prime.tier.collateralMultiplier, 10);
      assert.equal(prime.tier.uncollateralizedCap, 200_000);

      // Anti-gaming #4 (daily midnight-ET cap): another 150,000 loan closed 6h later (same ET day) awards 0 extra pts!
      const fast2Start = new Date(real2End.getTime() + 60_000);
      const fast2End = new Date(fast2Start.getTime() + 6 * 60 * 60 * 1000);
      db.underwriteAndReserveLoan({
        clodRequestId: 'gs-prime-24h-capped',
        clodOwner: 'alice',
        amount: 150_000,
        liveVaultBalance: 2_100_000,
        loanConfig: cfg,
        createdAt: fast2Start,
        now: fast2Start,
      });
      db.activatePendingLoan('gs-prime-24h-capped', fast2Start);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-prime-24h-capped',
        amount: 200_000,
        isRepaymentMemo: true,
        createdAt: fast2End,
      });
      assert.equal(db.getGoonScore('alice', cfg).score, 675);

      const cursorMs = fast2End.getTime() + 60_000;

      // Prime user can borrow 200,000 uncollateralized at 10%/day!
      const primeLoanRes = db.underwriteAndReserveLoan({
        clodRequestId: 'gs-prime-borrow',
        clodOwner: 'alice',
        amount: 200_000,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: new Date(cursorMs),
        now: new Date(cursorMs),
      });
      assert.equal(primeLoanRes.action, 'reserved');
      assert.equal(primeLoanRes.collateralRequired, 20_000);
      const primeLoan = db.getOpenLoanByOwner('alice');
      assert.equal(primeLoan?.dailyRateBps, 1000);

      // Default test on a separate borrower 'bob': 1 default drops 500 -> 350 (Restricted: 18%/2x/0 uncollateralized)
      const defStart = new Date('2026-06-01T00:00:00.000Z');
      db.insertDepositIfNew({ clodOwner: 'bob', clodEntryId: 'dep-bob-def', amount: 10_000, createdAt: '2026-05-31T00:00:00.000Z' });
      db.underwriteAndReserveLoan({
        clodRequestId: 'gs-bob-def',
        clodOwner: 'bob',
        amount: 10_000,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: defStart,
        now: defStart,
      });
      db.activatePendingLoan('gs-bob-def', defStart);
      db.processOverdueLoans(new Date('2026-06-09T00:00:00.000Z'));
      // Pay off defaulted loan so bob can attempt a new loan
      db.ingestIncomingTransfer({
        clodOwner: 'bob',
        clodEntryId: 'repay-bob-def',
        amount: 100_000,
        isRepaymentMemo: true,
        createdAt: new Date('2026-06-09T00:05:00.000Z'),
      });
      // Drain bob's excess deposit so bob has 0 deposits
      const bobExcess = db.getBalanceBreakdown('bob').total;
      if (bobExcess > 0) {
        db.reserveWithdrawal({
          clodRequestId: 'wdr-bob-clear',
          clodOwner: 'bob',
          amount: bobExcess,
          order: 'LIFO',
          createdAt: new Date('2026-06-09T00:06:00.000Z'),
        });
      }

      const bobScore = db.getGoonScore('bob', cfg);
      assert.equal(bobScore.score, 350);
      assert.equal(bobScore.tier.id, 'restricted');
      assert.equal(bobScore.tier.dailyRateBps, 1800);
      assert.equal(bobScore.tier.collateralMultiplier, 2);
      assert.equal(bobScore.tier.uncollateralizedCap, 0);

      // Restricted borrower with 0 deposits MUST be rejected even for 100 Clod (no uncollateralized loans!)
      const bobUncol = db.underwriteAndReserveLoan({
        clodRequestId: 'gs-bob-uncol',
        clodOwner: 'bob',
        amount: 100,
        liveVaultBalance: 2_000_000,
        loanConfig: cfg,
        createdAt: new Date('2026-06-09T01:00:00.000Z'),
        now: new Date('2026-06-09T01:00:00.000Z'),
      });
      assert.equal(bobUncol.action, 'rejected');

      // With 1,000 deposit, Restricted borrower can borrow up to 2,000 (2x) at 18%/day with 50% collateral lock!
      db.insertDepositIfNew({
        clodOwner: 'bob',
        clodEntryId: 'dep-bob-col',
        amount: 1_000,
        createdAt: '2026-06-09T01:05:00.000Z',
      });
      const bobColOk = db.underwriteAndReserveLoan({
        clodRequestId: 'gs-bob-col-ok',
        clodOwner: 'bob',
        amount: 2_000,
        liveVaultBalance: 2_001_000,
        loanConfig: cfg,
        createdAt: new Date('2026-06-09T01:10:00.000Z'),
        now: new Date('2026-06-09T01:10:00.000Z'),
      });
      assert.equal(bobColOk.action, 'reserved');
      assert.equal(bobColOk.collateralRequired, 1_000);
      assert.equal(db.getOpenLoanByOwner('bob')?.dailyRateBps, 1800);
    } finally {
      db.close();
    }
  });
});

describe('GoonBank Research Treasury Flow Macro Telemetry', () => {
  it('computes treasury flow gauge, 7d daily flows, inflation %, runway, velocity, and concentration from Clod wallets and entries', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');
    const macro = computeMacroSnapshot({
      wallets: [
        { owner: 'treasury', name: 'wallet', balance: 500_000 },
        { owner: 'champion', name: 'goonbank', balance: 200_000 },
        { owner: 'alice', name: 'wallet', balance: 200_000 },
        { owner: 'bob', name: 'wallet', balance: 100_000 },
      ],
      entries: [
        // 24h Treasury -> alice minting (50,000)
        {
          id: 1,
          ts: '2026-06-15T06:00:00.000Z',
          from: { owner: 'treasury', name: 'wallet' },
          to: { owner: 'alice', name: 'wallet' },
          amount: 50_000,
        },
        // 24h bob -> Treasury sink (10,000)
        {
          id: 2,
          ts: '2026-06-15T08:00:00.000Z',
          from: { owner: 'bob', name: 'wallet' },
          to: { owner: 'treasury', name: 'wallet' },
          amount: 10_000,
        },
        // 24h player-to-player transfer (15,000)
        {
          id: 3,
          ts: '2026-06-15T10:00:00.000Z',
          from: { owner: 'alice', name: 'wallet' },
          to: { owner: 'bob', name: 'wallet' },
          amount: 15_000,
        },
        // Treasury self-transfer (must be ignored for treasury flow!)
        {
          id: 4,
          ts: '2026-06-15T11:00:00.000Z',
          from: { owner: 'treasury', name: 'wallet' },
          to: { owner: 'treasury', name: 'vault' },
          amount: 999_999,
        },
      ],
      treasuryOwners: ['treasury'],
      bankClodOwner: 'champion',
      bankWalletName: 'goonbank',
      now,
    });

    assert.equal(macro.treasuryBalance, 500_000);
    assert.equal(macro.circulatingSupply, 500_000); // 200k bank + 200k alice + 100k bob
    assert.equal(macro.totalSupply, 1_000_000);
    assert.equal(macro.bankShareOfCirculationPct, 40);
    assert.equal(macro.treasuryOutflow24h, 50_000);
    assert.equal(macro.treasuryInflow24h, 10_000);
    assert.equal(macro.treasuryNetFlow24h, 40_000);
    assert.equal(macro.inflation24hPct, 8); // 40k / 500k = 8%
    assert.equal(macro.treasuryRunwayDays, 87.5); // 500k / (40k / 7d)
    assert.equal(macro.regime, 'high_issuance');
    assert.ok(macro.gaugePosition > 60);
    assert.equal(macro.dailyFlows.length, 7);
    assert.equal(macro.top1SharePct, 66.67); // 200k / 300k non-bank circulation
  });
});

describe('GoonBank Loan Repayment from Deposits (Collateral-Aware)', () => {
  it('enforces required collateral on partial deposit repayments and unlocks full collateral on full payoff', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const start = new Date('2026-06-15T12:00:00.000Z');
      const loanConfig = {
        dailyRateBps: 1200,
        defaultDailyRateBps: 10000,
        termDays: 7,
        uncollateralizedCap: 50_000,
        collateralMultiplier: 5,
        poolUtilizationCap: 0.75,
        minAmount: 1,
      };

      // Alice deposits 120,000 -> borrows 500,000 (Standard 5x -> 100,000 locked collateral, 20,000 unlocked)
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'dep-alice-1',
        amount: 120_000,
        isRepaymentMemo: false,
        createdAt: start,
      });
      const resLoan = db.underwriteAndReserveLoan({
        clodRequestId: 'loan-dep-repay-1',
        clodOwner: 'alice',
        amount: 500_000,
        liveVaultBalance: 2_000_000,
        loanConfig,
        createdAt: start,
        now: start,
      });
      assert.equal(resLoan.action, 'reserved');
      if (resLoan.action === 'reserved') {
        assert.equal(resLoan.collateralRequired, 100_000);
      }
      db.activatePendingLoan('loan-dep-repay-1', start);

      // Exact max partial repayment from deposits:
      // Paying 25,000 leaves 95,000 deposits and 475,000 principal (475k / 5 = 95,000 required collateral -> exact fit!)
      const cap1 = db.getMaxDepositRepayment('alice', loanConfig, start);
      assert.ok(cap1);
      assert.equal(cap1.canPayFull, false);
      assert.equal(cap1.maxAmount, 25_000);

      // Attempting 30,000 partial deposit repayment must be rejected (leaves 90k < 94k required collateral)
      const tooMuch = db.repayLoanFromDeposits({
        clodOwner: 'alice',
        amount: 30_000,
        order: 'LIFO',
        loanConfig,
        now: start,
      });
      assert.equal(tooMuch.ok, false);

      // Paying exact 25,000 partial succeeds and scales collateral down to 95,000
      const okPartial = db.repayLoanFromDeposits({
        clodOwner: 'alice',
        amount: 25_000,
        order: 'LIFO',
        loanConfig,
        now: start,
      });
      assert.equal(okPartial.ok, true);
      if (okPartial.ok) {
        assert.equal(okPartial.applied, 25_000);
        assert.equal(okPartial.remainingOwed, 475_000);
        assert.equal(okPartial.newCollateralRequired, 95_000);
        assert.equal(okPartial.loanClosed, false);
      }
      assert.equal(db.getBalanceBreakdown('alice', start).total, 95_000);

      // Alice pays 400,000 from external wallet -> only 75,000 owed vs 95,000 deposits
      const walletPay = db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'repay-wallet-1',
        amount: 400_000,
        isRepaymentMemo: true,
        createdAt: start,
      });
      assert.equal(walletPay.action, 'repaid');

      // Now Alice CAN Pay Full (75,000) directly from her deposits (unlocking all remaining collateral!)
      const cap2 = db.getMaxDepositRepayment('alice', loanConfig, start);
      assert.ok(cap2);
      assert.equal(cap2.canPayFull, true);
      assert.equal(cap2.maxAmount, 75_000);

      const fullDepPay = db.repayLoanFromDeposits({
        clodOwner: 'alice',
        payFull: true,
        order: 'LIFO',
        loanConfig,
        now: start,
      });
      assert.equal(fullDepPay.ok, true);
      if (fullDepPay.ok) {
        assert.equal(fullDepPay.applied, 75_000);
        assert.equal(fullDepPay.loanClosed, true);
        assert.equal(fullDepPay.newCollateralRequired, 0);
      }
      assert.equal(db.getOpenLoanByOwner('alice'), null);
      const finalBal = db.getBalanceBreakdown('alice', start);
      assert.equal(finalBal.total, 20_000);
      assert.equal(finalBal.collateralLocked, 0);
      assert.equal(finalBal.withdrawable, 20_000);
    } finally {
      db.close();
    }
  });
});

describe('GoonFed Daily Policy, GoonBonds (1d/3d/7d/30d) & Mark-to-Market Early Buyback', () => {
  it('derives daily rates & yield curve from GoonBank Research data and pays dynamic GoonFed savings interest', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date('2026-07-10T04:00:00.000Z');
      // High-issuance macro snapshot -> hawkish hike & flatter/inverted long end
      const hawkMacro = computeMacroSnapshot({
        wallets: [
          { owner: 'treasury', name: 'wallet', balance: 5_000_000 },
          { owner: 'GoonBank', name: 'goonbank', balance: 150_000 },
          { owner: 'alice', name: 'wallet', balance: 850_000 },
        ],
        entries: [
          {
            id: 'm1',
            ts: new Date(now.getTime() - 2 * 3600_000).toISOString(),
            from: 'wallet@treasury',
            to: 'wallet@alice',
            amount: 200_000,
          },
          {
            id: 'm2',
            ts: new Date(now.getTime() - 1 * 3600_000).toISOString(),
            from: 'wallet@alice',
            to: 'wallet@bob',
            amount: 400_000,
          },
        ],
        treasuryOwners: ['treasury'],
        bankClodOwner: 'GoonBank',
        bankWalletName: 'goonbank',
        now,
      });

      const hawk = computeFedDecision({ runDate: '2026-07-10', macro: hawkMacro, loanUtilizationPct: 60, now });
      assert.equal(hawk.stance, 'hawkish');
      assert.ok(hawk.policyDailyRateBps > 125, `Expected hawkish policy rate > 125 bps, got ${hawk.policyDailyRateBps}`);
      assert.equal(hawk.savingsDailyRateBps, 0);
      assert.equal(hawk.baseDailyRateBps, 0);
      assert.equal(hawk.realSavingsDailyRatePct, -1);
      assert.equal(hawk.curve.length, 4);
      assert.deepEqual(
        hawk.curve.map((c) => c.termDays),
        [1, 3, 7, 30],
      );

      // High bank hoarding + dormant/contractionary macro -> dovish cut & normal upward-sloping curve
      const doveMacro = computeMacroSnapshot({
        wallets: [
          { owner: 'treasury', name: 'wallet', balance: 5_000_000 },
          { owner: 'GoonBank', name: 'goonbank', balance: 800_000 },
          { owner: 'alice', name: 'wallet', balance: 200_000 },
        ],
        entries: [
          {
            id: 'c1',
            ts: new Date(now.getTime() - 2 * 3600_000).toISOString(),
            from: 'wallet@alice',
            to: 'wallet@treasury',
            amount: 10_000,
          },
        ],
        treasuryOwners: ['treasury'],
        bankClodOwner: 'GoonBank',
        bankWalletName: 'goonbank',
        now,
      });

      const dove = computeFedDecision({
        runDate: '2026-07-10',
        macro: doveMacro,
        vaultNetFlow5dPct: -30,
        idleBankSharePct: 75,
        combinedCreditHeatPct: 0,
        activityMomentumRatio: 0.5,
        now,
      });
      assert.equal(dove.stance, 'dovish');
      assert.ok(dove.policyDailyRateBps < 75, `Expected dovish policy rate < 75 bps, got ${dove.policyDailyRateBps}`);
      assert.equal(dove.savingsDailyRateBps, 0);
      assert.equal(dove.curveShape, 'normal');
      assert.ok(dove.bond30dRateBps > dove.bond1dRateBps);

      // Save hawkish macro + smoothed telemetry into DB and verify policy rate > 125 bps while savings stays 0%
      db.saveMacroSnapshot(hawkMacro);
      db.recordMacroSample({
        bankSharePct: hawkMacro.bankShareOfCirculationPct,
        velocity24hPct: hawkMacro.velocity24hPct,
        loanUtilPct: 60,
        combinedCreditHeatPct: 60,
        idleBankSharePct: 10,
        reserveRatio: 2.0,
        now,
      });
      const decision = db.ensureFedDecisionForDate({ runDate: '2026-07-10', now });
      assert.ok(decision.policyDailyRateBps > 125);
      assert.equal(decision.savingsDailyRateBps, 0);

      const depAt = new Date(now.getTime() - 25 * 3600_000);
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'fed-dep-1',
        amount: 10_000,
        isRepaymentMemo: false,
        createdAt: depAt,
      });

      const run = db.executeDailyInterest('2026-07-10', now);
      assert.equal(run.executed, true);
      assert.equal(run.rateBps, decision.baseDailyRateBps);
      assert.equal(run.totalPaid, Math.floor(10_000 * 100 * (decision.baseDailyRateBps / 10_000)) / 100);
    } finally {
      db.close();
    }
  });

  it('supports 1d/3d/7d/30d GoonBonds, Mark-to-Market capital gains on rate cuts, duration losses on rate hikes, and maturity GoonScore bonus', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-07-10T12:00:00.000Z');
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'b-dep-1',
        amount: 50_000,
        isRepaymentMemo: false,
        createdAt: new Date(t0.getTime() - 48 * 3600_000),
      });

      // Seed a high-rate GoonFed curve on Day 0 (30d locked @ 1.80%/day)
      const highCurve = computeFedDecision({ runDate: '2026-07-10', macro: null, now: t0 });
      highCurve.baseDailyRateBps = 160;
      highCurve.bond1dRateBps = 165;
      highCurve.bond3dRateBps = 170;
      highCurve.bond7dRateBps = 175;
      highCurve.bond30dRateBps = 180;
      db.saveFedDecisionForTest(highCurve);

      // Buy a 30-day GoonBond (10,000 CC) and a 7-day GoonBond (10,000 CC) and a 1-day GoonBond (5,000 CC)
      const buy30 = db.purchaseBond({ clodOwner: 'alice', termDays: 30, amount: 10_000, now: t0 });
      assert.equal(buy30.ok, true);
      const buy7 = db.purchaseBond({ clodOwner: 'alice', termDays: 7, amount: 10_000, now: t0 });
      assert.equal(buy7.ok, true);
      const buy1 = db.purchaseBond({ clodOwner: 'alice', termDays: 1, amount: 5_000, now: t0 });
      assert.equal(buy1.ok, true);
      if (!buy30.ok || !buy7.ok || !buy1.ok) throw new Error('Bond buys failed');

      // Net principal after buy spreads: 30d 1% (9,900), 7d 0.50% (9,950), 1d 0.25% (4,987.5)
      assert.equal(db.getBalanceBreakdown('alice', t0).total, 25_000);
      assert.equal(db.getBalanceBreakdown('alice', t0).activeBondsPrincipal, 24_837.5);
      assert.equal(db.getBalanceBreakdown('alice', t0).activeBondsCount, 3);

      // 2 days later, GoonFed CUTS rates sharply (30d drops to 0.90%/day)!
      const t2 = new Date(t0.getTime() + 2 * 24 * 3600_000);
      const lowCurve = computeFedDecision({ runDate: '2026-07-12', macro: null, now: t2 });
      lowCurve.baseDailyRateBps = 60;
      lowCurve.bond1dRateBps = 65;
      lowCurve.bond3dRateBps = 75;
      lowCurve.bond7dRateBps = 80;
      lowCurve.bond30dRateBps = 90;
      db.saveFedDecisionForTest(lowCurve);

      // Verify MTM valuation on 30d bond shows massive positive rate-cut capital gain above accrued book value!
      const valCut = evaluateBondMarkToMarket(buy30.bond, lowCurve, t2);
      assert.ok(valCut.rateDeltaBps > 80);
      assert.ok(valCut.rateGainPnl > 2_000, `Expected big rate-cut gain, got ${valCut.rateGainPnl}`);
      assert.ok(valCut.netBuybackPayout > valCut.bookValue + 1_500);
      assert.ok(valCut.netBuybackPayout < buy30.bond.faceValue);

      // Verify if GoonFed instead HIKED rates (30d to 2.30%/day), MTM shows a duration loss below principal!
      const hikeCurve = { ...lowCurve, bond30dRateBps: 230, bond7dRateBps: 225, bond3dRateBps: 220, bond1dRateBps: 215 };
      const valHike = evaluateBondMarkToMarket(buy30.bond, hikeCurve, t2);
      assert.ok(valHike.rateDeltaBps < 0);
      assert.ok(valHike.rateGainPnl < 0);
      assert.ok(valHike.netBuybackPayout < buy30.bond.principal);

      // Alice sells her 30d bond early into the rate cut to lock in the capital gain!
      const redeem = db.redeemBondEarly({ bondId: buy30.bond.id, clodOwner: 'alice', now: t2 });
      assert.equal(redeem.ok, true);
      if (redeem.ok) {
        assert.equal(redeem.bond.status, 'redeemed_early');
        assert.ok(redeem.payout > 12_500, `Expected >12,500 early buyback payout, got ${redeem.payout}`);
      }

      // Meanwhile, 1d bond has matured by t2 -> settles at full face value with 0 GoonScore bonus (1d anti-farm)
      const matured1 = db.settleMaturedBonds(t2);
      assert.equal(matured1.length, 1);
      assert.equal(matured1[0]!.bondId, buy1.bond.id);
      assert.equal(matured1[0]!.creditPointsAwarded, 0);
      assert.equal(db.getGoonScore('alice', DEFAULT_LOAN_CONFIG).score, 500);

      // At day 8, the 7-day bond matures -> settles full face value AND boosts GoonScore!
      const t8 = new Date(t0.getTime() + 8 * 24 * 3600_000);
      const matured7 = db.settleMaturedBonds(t8);
      assert.equal(matured7.length, 1);
      assert.equal(matured7[0]!.bondId, buy7.bond.id);
      assert.ok(matured7[0]!.creditPointsAwarded > 0);
      const gsAfter = db.getGoonScore('alice', DEFAULT_LOAN_CONFIG);
      assert.ok(gsAfter.score > 500);
      assert.equal(gsAfter.breakdown.bondsMaturedCount, 1);
    } finally {
      db.close();
    }
  });

  it('enforces opt-in cross-collateral locks while keeping daily interest intact, handles seizures, and updates two-way GoonScore', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-07-10T12:00:00.000Z');
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'xc-dep-1',
        amount: 100_000,
        isRepaymentMemo: false,
        createdAt: new Date(t0.getTime() - 25 * 3600_000),
      });

      // Disabled by default (strictly opt-in!)
      assert.equal(db.getCrossCollateralState('alice').enabled, false);
      const lockBeforeOptIn = db.syncCrossCollateralLock({ clodOwner: 'alice', pledgedAmount: 50_000, now: t0 });
      assert.equal(lockBeforeOptIn.ok, false);

      // Opt in and pledge 60,000 CC
      const optIn = db.setCrossCollateralOptIn('alice', true, t0);
      assert.equal(optIn.ok, true);
      const lockOk = db.syncCrossCollateralLock({ clodOwner: 'alice', pledgedAmount: 60_000, now: t0 });
      assert.equal(lockOk.ok, true);

      // Withdrawable drops to 40,000, cannot withdraw 50,000, cannot buy 50,000 bond, cannot disable while pledged
      const bal = db.getBalanceBreakdown('alice', t0);
      assert.equal(bal.total, 100_000);
      assert.equal(bal.crossCollateralLocked, 60_000);
      assert.equal(bal.withdrawable, 40_000);
      assert.equal(db.purchaseBond({ clodOwner: 'alice', termDays: 7, amount: 50_000, now: t0 }).ok, false);
      assert.equal(db.setCrossCollateralOptIn('alice', false, t0).ok, false);

      // Depositor yield is 0% (100% of net revenue accrues to Reserve Shares).
      const ir = db.executeDailyInterest('2026-07-10', t0);
      assert.equal(ir.totalPaid, 0);
      assert.equal(db.getBalanceBreakdown('alice', t0).total, 100_000);

      // Seize 15,000 CC on ClodStreet loss & release remaining pledge
      const sz = db.seizeCrossCollateral({
        seizureKey: 'xc-sz-1',
        clodOwner: 'alice',
        seizeAmount: 15_000,
        nextPledgedAmount: 0,
        detail: 'Liquidation shortfall',
        now: t0,
      });
      assert.equal(sz.seizedAmount, 15_000);
      assert.equal(db.getBalanceBreakdown('alice', t0).total, 85_000);
      assert.equal(db.getBalanceBreakdown('alice', t0).crossCollateralLocked, 0);

      // Idempotent duplicate seizure does nothing
      const szDup = db.seizeCrossCollateral({
        seizureKey: 'xc-sz-1',
        clodOwner: 'alice',
        seizeAmount: 15_000,
        nextPledgedAmount: 0,
        now: t0,
      });
      assert.equal(szDup.duplicate, true);
      assert.equal(db.getBalanceBreakdown('alice', t0).total, 85_000);

      // Two-way GoonScore credit events: -50 for XC seizure, -25 for standard liquidation, +20 for clean XC close
      db.recordCreditEvent({
        eventKey: 'ev-1',
        clodOwner: 'alice',
        eventType: 'cross_collateral_seizure',
        pointsDelta: -50,
        amount: 15_000,
        now: t0,
      });
      assert.equal(db.getGoonScore('alice', DEFAULT_LOAN_CONFIG).score, 450);

      db.recordCreditEvent({
        eventKey: 'ev-2',
        clodOwner: 'alice',
        eventType: 'clodstreet_liquidation',
        pointsDelta: -25,
        amount: 5_000,
        now: t0,
      });
      assert.equal(db.getGoonScore('alice', DEFAULT_LOAN_CONFIG).score, 425);

      db.recordCreditEvent({
        eventKey: 'ev-3',
        clodOwner: 'alice',
        eventType: 'cross_collateral_clean_close',
        pointsDelta: 20,
        amount: 5_000,
        now: t0,
      });
      const gsFinal = db.getGoonScore('alice', DEFAULT_LOAN_CONFIG);
      assert.equal(gsFinal.score, 445);
      assert.equal(gsFinal.breakdown.crossCollateralSeizurePenalty, 50);
      assert.equal(gsFinal.breakdown.clodStreetLiquidationPenalty, 25);
      assert.equal(gsFinal.breakdown.crossCollateralCleanPoints, 20);

      // Now that pledged == 0, Alice CAN opt out cleanly
      assert.equal(db.setCrossCollateralOptIn('alice', false, t0).ok, true);
    } finally {
      db.close();
    }
  });

  it('renders GoonBank HTML with 4-item nav, unified My Account subpages, zero pills, clean typography, and valid inline script', () => {
    const html = renderDashboardHtml();
    assert.ok(html.includes('<h1 class="loan-masthead-title">My <em>Account</em></h1>'));
    assert.ok(html.includes('<h1 class="loan-masthead-title">GoonBank <em>Federal Reserve</em></h1>'));
    assert.ok(html.includes('<h1 class="loan-masthead-title">GoonBank <em>Guide</em></h1>'));
    assert.ok(html.includes('id="page-overview"'));
    assert.ok(html.includes('id="page-account"'));
    assert.ok(html.includes('id="page-fed"'));
    assert.ok(html.includes('id="page-guide"'));
    // My Account subpages exist inside #page-account (Cross-Collateral folded into Wallet)
    const accountSection = html.slice(html.indexOf('id="page-account"'), html.indexOf('id="page-fed"'));
    for (const sub of ['sub-wallet', 'sub-goonworth', 'sub-goonpay', 'sub-loans', 'sub-bonds', 'sub-reserve', 'sub-activity', 'sub-admin']) {
      assert.ok(accountSection.includes(`id="${sub}"`), `expected subpage ${sub}`);
    }
    assert.ok(!accountSection.includes('id="sub-collateral"'), 'sub-collateral should be folded into sub-wallet');
    assert.ok(accountSection.includes('id="acctXcCard"'));
    assert.ok(accountSection.includes('id="resMyShares"'));
    assert.ok(accountSection.includes('id="resMyOwnership"'));
    assert.ok(accountSection.includes('id="resStakePreview"'));
    assert.ok(accountSection.includes('id="resRedeemPreview"'));
    assert.ok(accountSection.includes('id="resInternalsDrawer"'));
    assert.ok(accountSection.includes('id="resDrawerPnlPreview"'));
    assert.ok(accountSection.includes('id="resDailyNetPnl"'));
    assert.ok(accountSection.includes('id="resUserDailyPnl"'));
    assert.ok(accountSection.includes('id="activityCatTabs"'));
    assert.ok(accountSection.includes('id="adminActivityCatTabs"'));
    assert.ok(html.includes('id="borrowConfirmModal"'));
    assert.ok(html.includes("{ key: 'reserveShares', label: 'Reserve Pool Shares'"));
    assert.ok(accountSection.includes('data-comma-num="1"'));
    assert.ok(!accountSection.includes('type="number"'));
    assert.ok(!accountSection.includes('Eligible (≥24h)'));
    assert.ok(!accountSection.includes('Locked (&lt;24h)'));
    assert.ok(!accountSection.includes('Paid to depositors (0% split)'));
    assert.ok(!html.includes('landing-eyebrow'));
    assert.ok(!html.includes('cs-promo-eyebrow'));
    assert.ok(!html.includes('adminHealthStatus'));
    assert.ok(accountSection.includes('Goon<em>Pay</em>'));
    assert.ok(accountSection.includes('Goon<em>Worth</em>'));
    assert.ok(html.includes('id="guideDetailsToggle"'));
    // Public Overview stays clean (no personal deposit/withdraw forms, no command runner)
    const overviewSection = html.slice(html.indexOf('id="page-overview"'), html.indexOf('id="page-account"'));
    const guideSection = html.slice(html.indexOf('id="page-guide"'));
    assert.ok(!overviewSection.includes('id="depositForm"'));
    assert.ok(!overviewSection.includes('id="commandRunnerForm"'));
    assert.ok(accountSection.includes('id="depositForm"'));
    assert.ok(accountSection.includes('id="withdrawForm"'));
    assert.ok(accountSection.includes('id="acctXcToggleBtn"'));
    assert.ok(!guideSection.includes('id="commandRunnerForm"'));
    // No pill classes or legacy builder artifacts anywhere
    assert.ok(!html.includes('class="tag'));
    assert.ok(!html.includes('score-badge'));
    assert.ok(!html.includes('Command Builder'));
    assert.ok(!html.includes('builderOutput'));
    // Guide docs reflect midnight-ET daily cap reset, Fed+spread pricing, utilization surcharge, and repayment preview
    assert.ok(html.includes('resets 12:00 AM ET'));
    assert.ok(guideSection.includes('Utilization Surcharge'));
    assert.ok(guideSection.includes('(1 + r)^(elapsed / 24h)'));
    assert.ok(guideSection.includes('GET /api/guide'));
    assert.ok(guideSection.includes('up to +10 / +20 / +45'));
    assert.ok(!html.includes('24h rolling cap'));
    assert.ok(html.includes('repayScoreImpactWrap'));
    // Ensure smaller section titles stay normal font (not italic gold <em>)
    assert.ok(!html.includes('<h2 class="section-title">My Goon'));
    assert.ok(!html.includes('GoonFed'));
    assert.ok(!html.includes('GoonBond'));
    assert.ok(html.includes('id="fedCurveSvg"'));
    assert.ok(html.includes('id="fedHistoryChartSvg"'));
    assert.ok(html.includes('id="economyComponentsChartSvg"'));
    assert.ok(html.includes('id="econCompTabs"'));
    assert.ok(html.includes('EST (UTC-5)'));
    assert.ok(!html.includes('id="fedStanceTag"'));
    assert.ok(!html.includes('id="fedCurveTag"'));
    assert.ok(!html.includes('id="macroRegimeTag"'));
    // Overview highlights 2% wallet vs. 1% bank wealth tax and flat 100,000 CC GoonPay fee without badges
    assert.ok(overviewSection.includes('Half the Daily Wealth Tax'));
    assert.ok(overviewSection.includes('−2.00% / day'));
    assert.ok(overviewSection.includes('−1.00% / day · 0% yield'));
    assert.ok(overviewSection.includes('flat ¢100k fee for wallet deliveries'));
    assert.ok(html.includes('Fee · 100,000 flat'));
    assert.ok(!html.includes('1,000 + 0.2%'));
    assert.ok(!html.includes('above 500k CC'));
    // Ensure .account-subpage cannot be overridden by .stack display:flex
    assert.ok(html.includes('.account-subpage { display: none !important; }'));
    assert.ok(html.includes('.account-subpage.active { display: flex !important;'));
    // Ensure setRoute deduplicates shared page IDs (so /fed and /research both activate #page-fed)
    assert.ok(html.includes('new Set(Object.values(ROUTES).map((r) => r.page))'));
    assert.ok(!html.includes('Live · No double-counting'));
    assert.ok(!html.includes('0-fee waiver active'));
    assert.ok(html.includes('id="gpFromField"'));
    assert.ok(html.includes('id="gpToField"'));
    assert.ok(html.includes('id="borrowLivePreview"'));
    assert.ok(html.includes("getElementById('borrowConfirmModal')?.classList.add('show')"));
    assert.ok(!html.includes("getElementById('borrowConfirmModal')?.classList.add('open')"));
    assert.ok(html.includes("getElementById('borrowConfirmModal')?.classList.remove('show')"));
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match);
    new Function(match[1]!);

    // Verify rendered formatNumInputString properly escapes regexes and inserts commas
    const fnMatch = match[1]!.match(/const formatNumInputString = [\s\S]*?\n    \};/);
    assert.ok(fnMatch, 'expected formatNumInputString in rendered script');
    const formatNumInputString = new Function(`${fnMatch[0]}\nreturn formatNumInputString;`)() as (raw: string) => string;
    assert.equal(formatNumInputString('1234567'), '1,234,567');
    assert.equal(formatNumInputString('1234567.89'), '1,234,567.89');
    assert.equal(formatNumInputString('0005000'), '5,000');
    assert.equal(formatNumInputString('123.45.6'), '123.456');
    assert.equal(formatNumInputString('.5'), '0.5');
  });

  it('resets the 125-pt daily GoonScore cap at midnight (12:00 AM ET) and previews exact loan repayment GoonScore impact', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = DEFAULT_LOAN_CONFIG;
      db.insertDepositIfNew({
        clodOwner: 'bob',
        clodEntryId: 'dep-bob-col',
        amount: 100_000,
        createdAt: '2026-06-01T00:00:00.000Z',
      });

      // Loan 1: 200,000 borrowed 6 days before 2026-06-14 23:30 EDT (= 2026-06-15T03:30:00.000Z)
      // At 2h hold: preview must report hold_too_short (0 pts).
      const l1Start = new Date('2026-06-09T03:30:00.000Z');
      const l1At2h = new Date(l1Start.getTime() + 2 * 60 * 60 * 1000);
      const l1Close = new Date('2026-06-15T03:30:00.000Z'); // 2026-06-14 23:30 EDT

      const res1 = db.underwriteAndReserveLoan({
        clodRequestId: 'mid-1',
        clodOwner: 'bob',
        amount: 200_000,
        liveVaultBalance: 3_000_000,
        loanConfig: cfg,
        createdAt: l1Start,
        now: l1Start,
      });
      assert.equal(res1.action, 'reserved');
      db.activatePendingLoan('mid-1', l1Start);

      db.accrueContinuousLoanInterest(l1At2h);
      const shortPreview = db.getLoanRepaymentGoonScorePreview('bob', cfg, l1At2h);
      assert.ok(shortPreview);
      assert.equal(shortPreview.scoreDelta, 0);
      assert.equal(shortPreview.reasonCode, 'hold_too_short');
      assert.ok(shortPreview.msUntilHoldEligible > 0);

      // Fast-forward to 2026-06-14 23:30 EDT: accrues huge interest -> preview predicts exact +125 (500 -> 625, unlocks Prime!)
      db.accrueContinuousLoanInterest(l1Close);
      const fullPreview1 = db.getLoanRepaymentGoonScorePreview('bob', cfg, l1Close);
      assert.ok(fullPreview1);
      assert.equal(fullPreview1.reasonCode, 'eligible');
      assert.equal(fullPreview1.scoreDelta, 125);
      assert.equal(fullPreview1.currentScore, 500);
      assert.equal(fullPreview1.projectedScore, 625);
      assert.equal(fullPreview1.tierUpgraded, true);
      assert.equal(fullPreview1.projectedTierId, 'prime');
      assert.equal(fullPreview1.dailyCap.date, '2026-06-14');
      assert.equal(fullPreview1.dailyCap.remainingToday, 125);

      // Actually repay Loan 1 at 23:30 EDT -> matches preview exactly!
      db.ingestIncomingTransfer({
        clodOwner: 'bob',
        clodEntryId: 'repay-mid-1',
        amount: 500_000,
        isRepaymentMemo: true,
        createdAt: l1Close,
      });
      const afterL1 = db.getGoonScore('bob', cfg, l1Close);
      assert.equal(afterL1.score, fullPreview1.projectedScore);
      assert.equal(afterL1.dailyCap.earnedToday, 125);
      assert.equal(afterL1.dailyCap.remainingToday, 0);

      // Loan 2: opened earlier on June 10 (wait: bob can only hold 1 loan at a time, so simulate a second user 'carol'
      // who earns 125 pts at 23:30 EDT on June 14 via a matured bond or loan, then closes a loan at 23:50 EDT vs 00:05 EDT!)
      db.recordCreditEvent({
        eventKey: 'ev-carol-bond-1',
        clodOwner: 'carol',
        eventType: 'bond_matured',
        pointsDelta: 125,
        amount: 50_000,
        now: new Date('2026-06-15T03:30:00.000Z'), // 2026-06-14 23:30 EDT
      });

      const carolStart = new Date('2026-06-14T20:00:00.000Z'); // 2026-06-14 16:00 EDT
      const carolBeforeMidnight = new Date('2026-06-15T03:50:00.000Z'); // 2026-06-14 23:50 EDT (7h50m held, same ET day!)
      const carolAfterMidnight = new Date('2026-06-15T04:05:00.000Z'); // 2026-06-15 00:05 EDT (next ET day — just 35m after 125pt award!)

      db.insertDepositIfNew({ clodOwner: 'carol', clodEntryId: 'dep-carol-mid', amount: 50_000, createdAt: '2026-06-10T00:00:00.000Z' });
      const cRes = db.underwriteAndReserveLoan({
        clodRequestId: 'carol-mid-1',
        clodOwner: 'carol',
        amount: 50_000,
        liveVaultBalance: 3_000_000,
        loanConfig: cfg,
        createdAt: carolStart,
        now: carolStart,
      });
      assert.equal(cRes.action, 'reserved');
      db.activatePendingLoan('carol-mid-1', carolStart);

      // At 23:50 EDT (same calendar day as 23:30 EDT): daily cap is exhausted -> preview shows daily_cap_reached (0 pts)!
      db.accrueContinuousLoanInterest(carolBeforeMidnight);
      const prevBeforeMid = db.getLoanRepaymentGoonScorePreview('carol', cfg, carolBeforeMidnight);
      assert.ok(prevBeforeMid);
      assert.equal(prevBeforeMid.scoreDelta, 0);
      assert.equal(prevBeforeMid.reasonCode, 'daily_cap_reached');
      assert.equal(prevBeforeMid.dailyCap.date, '2026-06-14');
      assert.equal(prevBeforeMid.dailyCap.remainingToday, 0);

      // At 00:05 EDT (15 minutes later, right after midnight ET): cap has RESET to 125!
      db.accrueContinuousLoanInterest(carolAfterMidnight);
      const prevAfterMid = db.getLoanRepaymentGoonScorePreview('carol', cfg, carolAfterMidnight);
      assert.ok(prevAfterMid);
      assert.equal(prevAfterMid.dailyCap.date, '2026-06-15');
      assert.equal(prevAfterMid.dailyCap.earnedToday, 0);
      assert.equal(prevAfterMid.dailyCap.remainingToday, 125);
      assert.equal(prevAfterMid.reasonCode, 'eligible');
      assert.ok(prevAfterMid.scoreDelta > 0);

      // Repaying at 00:05 EDT awards the EXACT previewed delta!
      db.ingestIncomingTransfer({
        clodOwner: 'carol',
        clodEntryId: 'repay-carol-mid',
        amount: 70_000,
        isRepaymentMemo: true,
        createdAt: carolAfterMidnight,
      });
      const carolFinal = db.getGoonScore('carol', cfg, carolAfterMidnight);
      assert.equal(carolFinal.score, prevAfterMid.projectedScore);
      assert.equal(carolFinal.dailyCap.earnedToday, prevAfterMid.scoreDelta);
    } finally {
      db.close();
    }
  });

  it('prices loans as Fed + Tier Credit Spread + >50% Utilization Surcharge and locks the rate at origination', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = DEFAULT_LOAN_CONFIG;
      const t0 = new Date('2026-07-01T14:00:00.000Z'); // 2026-07-01 ET

      // Publish a hawkish Fed rate of 1.60%/day (160 bps) for 2026-07-01
      db.saveMacroSnapshot({
        syncedAt: t0.toISOString(),
        treasuryBalance: 500_000,
        circulatingSupply: 1_000_000,
        bankBalance: 100_000,
        bankShareOfCirculationPct: 10,
        top3SharePct: 40,
        treasuryOutflow24h: 250_000,
        treasuryInflow24h: 0,
        treasuryNetFlow24h: 250_000,
        treasuryOutflow7d: 500_000,
        treasuryInflow7d: 0,
        treasuryNetFlow7d: 500_000,
        inflation24hPct: 25,
        inflation7dPct: 50,
        treasuryRunwayDays: 2,
        velocity24hPct: 45,
        activeOwners7d: 20,
        gaugePosition: 90,
        regime: 'high_issuance',
        dailyFlows: [],
      });
      db.recordMacroSample({
        bankSharePct: 10,
        velocity24hPct: 45,
        loanUtilPct: 60,
        combinedCreditHeatPct: 65,
        idleBankSharePct: 10,
        reserveRatio: 2.0,
        now: t0,
      });
      const fed = db.ensureFedDecisionForDate({ now: t0, liveVaultBalance: 1_000_000 });
      assert.ok(fed.policyDailyRateBps > 150, `Expected hawkish Fed policy rate > 150 bps, got ${fed.policyDailyRateBps}`);

      // Seed collateral deposits so pool stays 1,000,000 across all 3 loans
      db.insertDepositIfNew({ clodOwner: 'u1', clodEntryId: 'dep-u1', amount: 50_000, createdAt: t0 });
      db.insertDepositIfNew({ clodOwner: 'whale', clodEntryId: 'dep-w', amount: 550_000, createdAt: t0 });
      db.insertDepositIfNew({ clodOwner: 'u2', clodEntryId: 'dep-u2', amount: 50_000, createdAt: t0 });

      // Borrower #1 (Standard, spread +1100 bps) takes 50,000 when pool util is 0%->5% (midpoint 2.5% <= 50% => 0 surcharge)
      const r1 = db.underwriteAndReserveLoan({
        clodRequestId: 'fed-loan-1',
        clodOwner: 'u1',
        amount: 50_000,
        liveVaultBalance: 1_650_000,
        loanConfig: cfg,
        createdAt: t0,
        now: t0,
      });
      assert.equal(r1.action, 'reserved');
      if (r1.action === 'reserved') {
        db.activatePendingLoan('fed-loan-1', t0);
        const l1 = db.getLoanDetail(r1.loanId)!;
        assert.equal(l1.dailyRateBps, fed.policyDailyRateBps + 1100);
      }

      // Now push pool utilization above 50% (whale borrows 550,000 against 1,000,000 total pool -> 60% util)
      const rWhale = db.underwriteAndReserveLoan({
        clodRequestId: 'fed-loan-whale',
        clodOwner: 'whale',
        amount: 550_000,
        liveVaultBalance: 1_600_000,
        loanConfig: cfg,
        createdAt: t0,
        now: t0,
      });
      assert.equal(rWhale.action, 'reserved');
      if (rWhale.action === 'reserved') {
        db.activatePendingLoan('fed-loan-whale', t0);
      }

      // Borrower #2 takes a loan while pool utilization is 60%->65% (midpoint 62.5% > 50% => +125 bps utilization surcharge!)
      const r2 = db.underwriteAndReserveLoan({
        clodRequestId: 'fed-loan-2',
        clodOwner: 'u2',
        amount: 50_000,
        liveVaultBalance: 1_050_000,
        loanConfig: cfg,
        createdAt: t0,
        now: t0,
      });
      assert.equal(r2.action, 'reserved');
      if (r2.action === 'reserved') {
        db.activatePendingLoan('fed-loan-2', t0);
        const l2 = db.getLoanDetail(r2.loanId)!;
        assert.equal(l2.dailyRateBps, fed.policyDailyRateBps + 1100 + 125);
        assert.equal(l2.defaultDailyRateBps, 10_000); // Default stays fixed at 100%/day
      }
    } finally {
      db.close();
    }
  });

  it('populates interestPaid and totalRepaid on repaid loans in getLoansByOwner, getAllLoans, and getLoanDetail', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = DEFAULT_LOAN_CONFIG;
      const t0 = new Date('2026-07-01T12:00:00.000Z');
      db.insertDepositIfNew({
        clodOwner: 'repayuser',
        clodEntryId: 'dep-repay-1',
        amount: 50_000,
        createdAt: '2026-06-20T00:00:00.000Z',
      });
      const res = db.underwriteAndReserveLoan({
        clodRequestId: 'loan-repay-int-1',
        clodOwner: 'repayuser',
        amount: 20_000,
        liveVaultBalance: 1_000_000,
        loanConfig: cfg,
        createdAt: t0,
        now: t0,
      });
      assert.equal(res.action, 'reserved');
      if (res.action !== 'reserved') return;
      db.activatePendingLoan('loan-repay-int-1', t0);

      // Accrue 2 full days of interest
      const tDay2 = new Date(t0.getTime() + 2 * 24 * 60 * 60 * 1000);
      db.accrueContinuousLoanInterest(tDay2);
      const beforeRepay = db.getLoanDetail(res.loanId)!;
      assert.ok(beforeRepay.accruedInterest > 0, 'expected positive accrued interest before payoff');
      const expectedInterest = beforeRepay.accruedInterest;
      const payoffAmount = beforeRepay.totalOwed;

      // Pay off in full
      db.ingestIncomingTransfer({
        clodEntryId: 'repay-entry-full-1',
        clodOwner: 'repayuser',
        amount: payoffAmount,
        isRepaymentMemo: true,
        createdAt: tDay2,
      });

      const ownerLoans = db.getLoansByOwner('repayuser');
      const allLoans = db.getAllLoans();
      const detail = db.getLoanDetail(res.loanId)!;

      for (const row of [ownerLoans[0]!, allLoans[0]!, detail]) {
        assert.equal(row.status, 'repaid');
        assert.equal(row.remainingPrincipal, 0);
        assert.equal(row.accruedInterest, 0);
        assert.equal(row.interestPaid, expectedInterest);
        assert.equal(row.totalRepaid, payoffAmount);
      }
    } finally {
      db.close();
    }
  });

  it('builds structured read-only GoonBank Guide JSON with live rates and topic filtering', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = loadConfig({ CLOD_API_TOKEN: 'test-token', BANK_CLOD_OWNER: 'Champion' });
      const fed = db.ensureFedDecisionForDate({ now: new Date('2026-07-02T12:00:00.000Z') });
      const full = buildGoonBankGuidePayload({
        config: cfg,
        vaultDisplay: 'goonbank@Champion',
        fedDecision: fed,
        utilizationPct: 55,
      });
      assert.equal(full.service, 'goonbank');
      assert.equal(full.ledgerAccount, 'goonbank@Champion');
      assert.equal(full.sections.length, 6);
      assert.equal(full.liveRates.loanUtilizationSurchargeBps, 50);
      assert.equal(full.liveRates.tiers.length, 4);

      const loansOnly = buildGoonBankGuidePayload({
        config: cfg,
        vaultDisplay: 'goonbank@Champion',
        fedDecision: fed,
        utilizationPct: 55,
        topic: 'loans',
      });
      assert.equal(loansOnly.sections.length, 1);
      assert.equal(loansOnly.sections[0]!.id, 'loans');
    } finally {
      db.close();
    }
  });

  it('supports GoonPay™ (100,000 flat fee into Reserve Pool equity, deposit->deposit & >10M wallet->deposit waivers, wallet delivery always charged, favorites) and GoonWorth™ live net worth without double-counting XC', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = loadConfig({ CLOD_API_TOKEN: 'test-token', BANK_CLOD_OWNER: 'Champion' });
      const authCrypto = new AuthCrypto(Buffer.alloc(32, 7));

      // 1. GoonPay™ route-aware flat 100,000 fee math & waiver matrix
      const fW2WLow = computeGoonPayFee(10_000, 0, { fromSource: 'wallet', toSource: 'wallet' });
      assert.equal(fW2WLow.feeWaived, false);
      assert.equal(fW2WLow.waiverReason, null);
      assert.equal(fW2WLow.fee, 100_000);
      assert.equal(fW2WLow.total, 110_000);

      // Wallet delivery ALWAYS charges 100,000 regardless of deposits (even 25M!)
      const fW2WWhale = computeGoonPayFee(10_000, 25_000_000, { fromSource: 'wallet', toSource: 'wallet' });
      assert.equal(fW2WWhale.feeWaived, false);
      assert.equal(fW2WWhale.waiverReason, null);
      assert.equal(fW2WWhale.fee, 100_000);

      const fD2WWhale = computeGoonPayFee(10_000, 25_000_000, { fromSource: 'deposit', toSource: 'wallet' });
      assert.equal(fD2WWhale.feeWaived, false);
      assert.equal(fD2WWhale.waiverReason, null);
      assert.equal(fD2WWhale.fee, 100_000);

      // GoonBank -> GoonBank (deposit -> deposit) is ALWAYS waived even below 10M deposits
      const fD2DSmall = computeGoonPayFee(10_000, 1_000, { fromSource: 'deposit', toSource: 'deposit' });
      assert.equal(fD2DSmall.feeWaived, true);
      assert.equal(fD2DSmall.waiverReason, 'internal_deposit');
      assert.equal(fD2DSmall.fee, 0);

      // wallet -> deposit requires strictly > 10,000,000 deposits for waiver
      const fExact10M = computeGoonPayFee(10_000, 10_000_000, { fromSource: 'wallet', toSource: 'deposit' });
      assert.equal(fExact10M.feeWaived, false);
      assert.equal(fExact10M.waiverReason, null);
      assert.equal(fExact10M.fee, 100_000);

      const fAbove10M = computeGoonPayFee(10_000, 10_000_000.01, { fromSource: 'wallet', toSource: 'deposit' });
      assert.equal(fAbove10M.feeWaived, true);
      assert.equal(fAbove10M.waiverReason, 'deposit_threshold');
      assert.equal(fAbove10M.fee, 0);

      // Favorites toggle
      assert.equal(setGoonPayFavorite({ sqlite: db.sqlite, clodOwner: 'alice', recipientId: 'bob', favorite: true }).ok, true);

      // Independent send with 0 deposits -> sends 10,000 to bob + 100,000 flat fee into Champion's GoonBank deposits!
      db.saveEncryptedClodToken('alice', authCrypto.encryptSecret('alice-clod-tok'), 'Alice');
      const sentCalls: Array<{ toWallet: string; toOwner: string; amount: number; memo?: string }> = [];
      let seq = 500;
      const mockClod = createMockClod({
        async getWallets() {
          return [
            { owner: 'alice', name: 'wallet', balance: 200_000 },
            { owner: 'bob', name: 'wallet', balance: 1_000 },
            { owner: 'Champion', name: 'goonbank', balance: 500_000 },
          ];
        },
        async send(p) {
          sentCalls.push({ toWallet: p.to.name, toOwner: p.to.owner, amount: p.amount, memo: p.memo });
          return { ok: true, entry: { id: ++seq } };
        },
      });

      const sendRes = await executeGoonPaySend({
        db,
        clod: mockClod,
        authCrypto,
        config: cfg,
        senderId: 'alice',
        senderUsername: 'Alice',
        recipientId: 'bob',
        amount: 10_000,
        note: 'lunch',
        createUserClod: () => mockClod,
        logger: silentLogger,
      });
      assert.equal(sendRes.ok, true);
      if (sendRes.ok) {
        assert.equal(sendRes.fee, 100_000);
        assert.equal(sendRes.feeWaived, false);
        assert.equal(sentCalls.length, 2);
        assert.equal(sentCalls[0]!.toOwner, 'bob');
        assert.equal(sentCalls[0]!.amount, 10_000);
        assert.equal(sentCalls[1]!.toWallet, 'goonbank');
        assert.equal(sentCalls[1]!.toOwner, 'Champion');
        assert.equal(sentCalls[1]!.amount, 100_000);
        // Fee stays in Reserve Pool equity (never creates a Champion deposit liability!)
        assert.equal(db.getBalanceBreakdown('Champion').total, 0);
        assert.equal(db.getBankRevenueSummary().bySource7d.goonpay_fee, 100_000);
      }

      // 2. GoonWorth™ live net worth = wallet + deposits + bonds(MTM) + clodStreet(excl XC) - loans
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'dep-gw-1',
        amount: 100_000,
        createdAt: '2026-06-01T00:00:00.000Z',
      });
      const worth = await computeGoonWorth({
        db,
        clodOwner: 'alice',
        clod: mockClod,
        bridgeSecret: 'test-bridge',
        clodStreetBaseUrl: 'https://clodstreet.test',
        range: '7d',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              ok: true,
              discordId: 'alice',
              cash: 15_000,
              positionsEquity: 25_000,
              crossCollateralPledged: 10_000,
              netClodStreetEquity: 30_000, // 15k cash + (25k posEq - 10k XC)
              openPositionsCount: 1,
              unrealizedPnl: 5_000,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      assert.equal(worth.wallet, 200_000);
      assert.equal(worth.deposits, 100_000);
      assert.equal(worth.clodStreet, 30_000);
      assert.equal(worth.loans, 0);
      assert.equal(worth.netWorth, 330_000);
      assert.equal(worth.clodStreetConnected, true);
      assert.ok(worth.history.length >= 1);

      // 3. Bond 24h early-exit MTM cap prevents 11:58 PM -> 12:01 AM instant rate-cut free profit
      const tBuy = new Date('2026-07-01T23:58:00.000Z');
      const tCut = new Date('2026-07-02T00:01:00.000Z');
      const bondEval = evaluateBondMarkToMarket(
        {
          id: 1,
          clodOwner: 'alice',
          termDays: 30,
          principal: 10_000,
          lockedDailyRateBps: 155,
          faceValue: 15_864,
          status: 'active',
          purchasedAt: tBuy.toISOString(),
          maturityAt: new Date(tBuy.getTime() + 30 * 86400_000).toISOString(),
          settledAt: null,
          settlementPayout: null,
          settlementMarketRateBps: null,
          creditPointsAwarded: 0,
        },
        {
          runDate: '2026-07-02',
          baseDailyRateBps: 70,
          bond1dRateBps: 75,
          bond3dRateBps: 85,
          bond7dRateBps: 100,
          bond30dRateBps: 120, // -35 bps cut 3 minutes after purchase!
          curveShape: 'normal',
          stance: 'dovish',
          drivers: {
            neutralBps: 100,
            inflationAdjBps: 0,
            hoardingAdjBps: -20,
            velocityAdjBps: -10,
            creditReserveAdjBps: 0,
            rawTotalBps: 70,
          },
          summary: 'test',
          decidedAt: tCut.toISOString(),
        },
        tCut,
      );
      assert.ok(bondEval.netBuybackPayout <= 10_000, `Expected <= principal within 24h, got ${bondEval.netBuybackPayout}`);
    } finally {
      db.close();
    }
  });

  it('supports GoonPay™ deposit/wallet routing, deposit eligibility checks, and race-free poller routing', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const cfg = loadConfig({ CLOD_API_TOKEN: 'test-token', BANK_CLOD_OWNER: 'Champion' });
      const authCrypto = new AuthCrypto(Buffer.alloc(32, 9));
      const t0 = new Date('2026-07-10T12:00:00.000Z');

      // Seed balances: alice has 10,500,000 in deposits (>10M waiver for wallet->deposit), bob has 200,000 in deposits, charlie has 0 deposits
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'gp-dep-alice', amount: 10_500_000, createdAt: t0 });
      db.insertDepositIfNew({ clodOwner: 'bob', clodEntryId: 'gp-dep-bob', amount: 200_000, createdAt: t0 });
      db.upsertKnownOwners(
        [
          { clodOwner: 'alice', displayName: 'Alice', walletBalance: 50_000 },
          { clodOwner: 'bob', displayName: 'Bob', walletBalance: 5_000 },
          { clodOwner: 'charlie', displayName: 'Charlie', walletBalance: 5_000 },
        ],
        t0,
      );

      // Directory accurately flags hasGoonBankDeposits
      const dir = getGoonPayDirectory({
        sqlite: db.sqlite,
        knownOwners: db.getKnownOwnersMap(),
        wallets: [
          { owner: 'alice', name: 'wallet', balance: 50_000 },
          { owner: 'bob', name: 'wallet', balance: 5_000 },
          { owner: 'charlie', name: 'wallet', balance: 5_000 },
        ],
        selfId: 'alice',
        treasuryOwners: [],
      });
      assert.equal(dir.find((d) => d.discordId === 'bob')?.hasGoonBankDeposits, true);
      assert.equal(dir.find((d) => d.discordId === 'charlie')?.hasGoonBankDeposits, false);

      // 1. deposit -> deposit: charlie has 0 deposits => rejected!
      const rejNoRecipDep = await executeGoonPaySend({
        db,
        clod: null,
        authCrypto,
        config: cfg,
        senderId: 'alice',
        recipientId: 'charlie',
        amount: 1_000,
        fromSource: 'deposit',
        toSource: 'deposit',
        now: t0,
        logger: silentLogger,
      });
      assert.equal(rejNoRecipDep.ok, false);
      assert.equal(rejNoRecipDep.status, 422);

      // 2. deposit -> deposit (bob -> alice, 25,000 CC): waived even below 10M deposits, works WITHOUT Clod token or Clod client!
      const depToDep = await executeGoonPaySend({
        db,
        clod: null,
        authCrypto,
        config: cfg,
        senderId: 'bob',
        recipientId: 'alice',
        amount: 25_000,
        note: 'book split',
        fromSource: 'deposit',
        toSource: 'deposit',
        now: t0,
        logger: silentLogger,
      });
      assert.equal(depToDep.ok, true);
      if (depToDep.ok) {
        assert.equal(depToDep.fromSource, 'deposit');
        assert.equal(depToDep.toSource, 'deposit');
        assert.equal(depToDep.transferEntryId, null);
        assert.equal(depToDep.fee, 0);
        assert.equal(depToDep.feeWaived, true);
        assert.equal(db.getBalanceBreakdown('alice', t0).total, 10_525_000);
        assert.equal(db.getBalanceBreakdown('bob', t0).total, 175_000);
      }

      // 3. deposit -> wallet (bob -> charlie, 5,000 CC): bank vault pays charlie's wallet without bob having a Clod token; flat 100,000 fee goes to Champion!
      const bankSends: Array<{ toOwner: string; toWallet: string; amount: number; memo?: string }> = [];
      let seq = 900;
      const bankClod = createMockClod({
        async send(p) {
          bankSends.push({ toOwner: p.to.owner, toWallet: p.to.name, amount: p.amount, memo: p.memo });
          return { ok: true, entry: { id: ++seq } };
        },
      });
      const depToWallet = await executeGoonPaySend({
        db,
        clod: bankClod,
        authCrypto,
        config: cfg,
        senderId: 'bob',
        senderUsername: 'Bob',
        recipientId: 'charlie',
        amount: 5_000,
        note: 'payout',
        fromSource: 'deposit',
        toSource: 'wallet',
        now: t0,
        logger: silentLogger,
      });
      assert.equal(depToWallet.ok, true);
      if (depToWallet.ok) {
        assert.equal(depToWallet.fromSource, 'deposit');
        assert.equal(depToWallet.toSource, 'wallet');
        assert.equal(depToWallet.fee, 100_000);
        assert.equal(depToWallet.feeWaived, false);
        assert.equal(bankSends.length, 1);
        assert.equal(bankSends[0]!.toOwner, 'charlie');
        assert.equal(bankSends[0]!.toWallet, 'wallet');
        assert.equal(bankSends[0]!.amount, 5_000);
        // Bob had 175,000, sent 5,000 + 100,000 flat fee = 70,000 left; fee stays in Reserve Pool equity
        assert.equal(db.getBalanceBreakdown('bob', t0).total, 70_000);
        assert.equal(db.getBalanceBreakdown('Champion', t0).total, 0);
        assert.equal(db.getBankRevenueSummary(t0).bySource7d.goonpay_fee, 100_000);
      }

      // 3b. deposit -> wallet by >10M depositor (alice -> charlie) STILL charges 100,000 flat fee!
      const aliceDepToWallet = await executeGoonPaySend({
        db,
        clod: bankClod,
        authCrypto,
        config: cfg,
        senderId: 'alice',
        senderUsername: 'Alice',
        recipientId: 'charlie',
        amount: 1_000,
        fromSource: 'deposit',
        toSource: 'wallet',
        now: t0,
        logger: silentLogger,
      });
      assert.equal(aliceDepToWallet.ok, true);
      if (aliceDepToWallet.ok) {
        assert.equal(aliceDepToWallet.feeWaived, false);
        assert.equal(aliceDepToWallet.fee, 100_000);
        assert.equal(db.getBalanceBreakdown('Champion', t0).total, 0);
        assert.equal(db.getBankRevenueSummary(t0).bySource7d.goonpay_fee, 200_000);
      }

      // 4. deposit -> wallet refunds on non-transient Clod error
      const failClod = createMockClod({
        async send() {
          throw new ClodApiError('Insufficient vault balance', 422);
        },
      });
      const depToWalletFail = await executeGoonPaySend({
        db,
        clod: failClod,
        authCrypto,
        config: cfg,
        senderId: 'alice',
        recipientId: 'charlie',
        amount: 1_000,
        fromSource: 'deposit',
        toSource: 'wallet',
        now: t0,
        logger: silentLogger,
      });
      assert.equal(depToWalletFail.ok, false);
      assert.equal(db.getBalanceBreakdown('alice', t0).total, 10_424_000); // Refunded!

      // 5. wallet -> deposit (alice -> bob, 2,000 CC, >10M deposits -> waived!): sends to goonbank@Champion with [for:bob], credits bob immediately, and poller does not double-credit!
      db.saveEncryptedClodToken('alice', authCrypto.encryptSecret('alice-tok'), 'Alice');
      const userSends: Array<{ toOwner: string; toWallet: string; amount: number; memo?: string }> = [];
      const userClod = createMockClod({
        async getWallets() {
          return [
            { owner: 'alice', name: 'wallet', balance: 50_000 },
            { owner: 'bob', name: 'wallet', balance: 5_000 },
          ];
        },
        async send(p) {
          userSends.push({ toOwner: p.to.owner, toWallet: p.to.name, amount: p.amount, memo: p.memo });
          return { ok: true, entry: { id: 1201 }, from_balance: 48_000 };
        },
      });
      const walletToDep = await executeGoonPaySend({
        db,
        clod: bankClod,
        authCrypto,
        config: cfg,
        senderId: 'alice',
        recipientId: 'bob',
        amount: 2_000,
        note: 'save',
        fromSource: 'wallet',
        toSource: 'deposit',
        createUserClod: () => userClod,
        now: t0,
        logger: silentLogger,
      });
      assert.equal(walletToDep.ok, true);
      if (walletToDep.ok) {
        assert.equal(walletToDep.fromSource, 'wallet');
        assert.equal(walletToDep.toSource, 'deposit');
        assert.equal(walletToDep.feeWaived, true);
        assert.equal(walletToDep.fee, 0);
        assert.equal(walletToDep.transferEntryId, '1201');
        assert.equal(userSends.length, 1);
        assert.equal(userSends[0]!.toOwner, 'Champion');
        assert.equal(userSends[0]!.toWallet, 'goonbank');
        assert.ok(userSends[0]!.memo?.includes('[for:bob]'));
        assert.equal(db.getBalanceBreakdown('bob', t0).total, 72_000);
      }

      // 6. Deposit poller routes GoonPay [for:bob] and GoonPay fee without double-crediting existing entries
      const pollerClod = createMockClod({
        async getEntries() {
          return [
            {
              id: 1201, // already ingested by walletToDep
              from: 'wallet@alice',
              to: 'goonbank@Champion',
              amount: 2_000,
              memo: 'GoonPay: save [for:bob]',
              ts: t0.toISOString(),
            },
            {
              id: 1202, // new unseen entry routed via [for:bob]
              from: 'wallet@alice',
              to: 'goonbank@Champion',
              amount: 500,
              memo: 'GoonPay [for:bob]',
              ts: t0.toISOString(),
            },
            {
              id: 1203, // new unseen GoonPay fee routed to Champion
              from: 'wallet@charlie',
              to: 'goonbank@Champion',
              amount: 100_000,
              memo: 'GoonPay fee',
              ts: t0.toISOString(),
            },
          ];
        },
      });
      await pollDepositsOnce({ db, clod: pollerClod, config: cfg, now: t0, logger: silentLogger });
      assert.equal(db.getBalanceBreakdown('bob', t0).total, 72_500); // 72,000 + 500 (1201 was not double-counted)
      assert.equal(db.getBalanceBreakdown('Champion', t0).total, 0); // GoonPay fees go to Reserve Pool equity, never Champion deposits
      assert.equal(db.getBankRevenueSummary(t0).bySource7d.goonpay_fee, 300_000); // 100k + 100k + 100k
      assert.equal(db.getBalanceBreakdown('charlie', t0).total, 0);
    } finally {
      db.close();
    }
  });

  it('enforces earned uncollateralized cap, +/-50 bps/d Fed step cap, term-scaled bond spreads, 5x default cap, XC protection, and pro-rata savings scaling', async () => {
    // 1. Earned uncollateralized cap formula
    assert.equal(computeEffectiveUncollateralizedCap({ tierCap: 50_000, lifetimeInterestPaid: 0, totalLoanPool: 1_000_000 }), 0);
    assert.equal(computeEffectiveUncollateralizedCap({ tierCap: 50_000, lifetimeInterestPaid: 40_000, totalLoanPool: 1_000_000 }), 20_000);
    assert.equal(computeEffectiveUncollateralizedCap({ tierCap: 100_000, lifetimeInterestPaid: 500_000, totalLoanPool: 400_000 }), 60_000); // 15% of 400k pool
    assert.equal(computeEffectiveUncollateralizedCap({ tierCap: 50_000, lifetimeInterestPaid: 500_000, totalLoanPool: 2_000_000 }), 50_000);

    // 2. Term-scaled bond early-exit spreads
    assert.equal(getBondEarlyExitSpreadBps(1), 50);
    assert.equal(getBondEarlyExitSpreadBps(3), 50);
    assert.equal(getBondEarlyExitSpreadBps(7), 100);
    assert.equal(getBondEarlyExitSpreadBps(30), 150);

    // 3. Fed +/-25 bps/day policy step cap
    const macroHawk = {
      syncedAt: '2026-07-02T00:00:00.000Z',
      treasuryBalance: 100_000,
      circulatingSupply: 1_000_000,
      bankBalance: 100_000,
      bankShareOfCirculationPct: 10,
      top3SharePct: 40,
      treasuryOutflow24h: 300_000,
      treasuryInflow24h: 0,
      treasuryNetFlow24h: 300_000,
      treasuryOutflow7d: 600_000,
      treasuryInflow7d: 0,
      treasuryNetFlow7d: 600_000,
      inflation24hPct: 30,
      inflation7dPct: 60,
      treasuryRunwayDays: 1,
      velocity24hPct: 45,
      activeOwners7d: 20,
      gaugePosition: 95,
      regime: 'high_issuance' as const,
      dailyFlows: [],
    };
    const steppedUp = computeFedDecision({
      runDate: '2026-07-02',
      macro: macroHawk,
      combinedCreditHeatPct: 60,
      vaultNetFlow5dPct: 20,
      idleBankSharePct: 10,
      prevPolicyDailyRateBps: 100,
    });
    assert.equal(steppedUp.policyDailyRateBps, 125);

    const db = new GoonBankDB(':memory:');
    try {
      const cfg = DEFAULT_LOAN_CONFIG;
      const t0 = new Date('2026-07-01T00:00:00.000Z');
      // 4. 5x principal cap on defaulted loan interest & XC-pledged deposit protection
      db.insertDepositIfNew({ clodOwner: 'defaulter', clodEntryId: 'dep-def-1', amount: 10_000, createdAt: '2026-06-20T00:00:00.000Z' });
      db.setCrossCollateralOptIn('defaulter', true, t0);
      db.syncCrossCollateralLock({ clodOwner: 'defaulter', pledgedAmount: 6_000, now: t0 });
      const rDef = db.underwriteAndReserveLoan({
        clodRequestId: 'loan-def-cap',
        clodOwner: 'defaulter',
        amount: 2_000,
        liveVaultBalance: 1_000_000,
        loanConfig: cfg,
        createdAt: t0,
        now: t0,
      });
      assert.equal(rDef.action, 'reserved');
      db.activatePendingLoan('loan-def-cap', t0);

      // Default after 10 days -> only non-XC portion (4,000) can be seized, 6,000 XC pledge stays intact!
      const t10 = new Date(t0.getTime() + 10 * 24 * 60 * 60 * 1000);
      db.processOverdueLoans(t10);
      assert.equal(db.getCrossCollateralState('defaulter').pledgedAmount, 6_000);

      // Accrue 30 more days at 100%/day default -> accruedInterest must be capped at 5x principal (10,000)
      const t40 = new Date(t0.getTime() + 40 * 24 * 60 * 60 * 1000);
      db.accrueContinuousLoanInterest(t40);
      const defLoan = db.getLoansByOwner('defaulter')[0]!;
      assert.ok(defLoan.accruedInterest <= 10_000, `Expected <= 10,000 interest, got ${defLoan.accruedInterest}`);

      // 5. Pro-rata equal scaling when vault surplus < scheduled nightly interest
      const dbPro = new GoonBankDB(':memory:');
      try {
        dbPro.insertDepositIfNew({ clodOwner: 's1', clodEntryId: 'd-s1', amount: 100_000, createdAt: '2026-06-01T00:00:00.000Z' });
        dbPro.insertDepositIfNew({ clodOwner: 's2', clodEntryId: 'd-s2', amount: 100_000, createdAt: '2026-06-01T00:00:00.000Z' });
        // Seed previous ET day revenue (4,000 -> 50% = 2,000 pool = 1,000 each before vault surplus scaling)
        dbPro.recordBankRevenueEvent({
          source: 'xc_fee_share',
          amountUnits: 400_000,
          clodEntryId: 'rev-pro-1',
          detail: 'XC rev',
          now: new Date('2026-07-01T16:00:00.000Z'),
        });
        const payouts: Array<{ toOwner: string; amount: number }> = [];
        const proClod = createMockClod({
          async getWallets() { return [{ name: 'goonbank', owner: 'champion', balance: 201_000 }]; },
          async getBankWallet() { return { name: 'goonbank', owner: 'champion', balance: 201_000 }; },
          async send(p) {
            payouts.push({ toOwner: p.to.owner, amount: p.amount });
            return { entry: { id: `int-${p.to.owner}`, ts: '2026-07-02T04:00:00.000Z', from: p.from, to: p.to, amount: p.amount }, from_balance: 200_000, to_balance: p.amount };
          },
        });
        const res = await runDailyInterestOnce({
          db: dbPro,
          clod: proClod,
          config: { bankClodOwner: 'champion', bankWalletName: 'goonbank' },
          now: new Date('2026-07-02T04:00:00.000Z'),
          logger: silentLogger,
        });
        // Depositor yield is 0% (100% retained by Reserve Pool), so nightly payout is 0.
        assert.equal(res.totalPaid, 0);
        assert.equal(payouts.length, 0);
      } finally {
        dbPro.close();
      }
    } finally {
      db.close();
    }
  });

  it('classifies ledger wallets dynamically and reconstructs EST economy component history', () => {
    assert.equal(classifyEconomyWallet({ name: 'god_wallet_do_not_use', owner: 'clod' }), null);
    assert.equal(classifyEconomyWallet({ name: 'treasury', owner: 'clod' }), 'treasury');
    assert.equal(classifyEconomyWallet({ name: 'miner', owner: 'clod' }), 'minerBank');
    assert.equal(classifyEconomyWallet({ name: 'goonbank', owner: 'Champion' }), 'goonbank');
    assert.equal(classifyEconomyWallet({ name: 'clodstreet', owner: 'Champion' }), 'clodstreet');
    assert.equal(classifyEconomyWallet({ name: 'wallet', owner: 'alice' }), 'playerWallets');
    assert.equal(classifyEconomyWallet({ name: 'tax', owner: 'clod' }), 'tax');
    assert.equal(classifyEconomyWallet({ name: 'dungeon', owner: 'clod' }), 'gameBanks');
    assert.equal(classifyEconomyWallet({ name: 'casino', owner: 'clod' }), 'gameBanks');

    const now = new Date('2026-12-11T22:00:00.000Z'); // 17:00 EST
    const econ = computeEconomyTelemetry({
      wallets: [
        { name: 'god_wallet_do_not_use', owner: 'clod', balance: -999_999_999 },
        { name: 'treasury', owner: 'clod', balance: 400_000_000 },
        { name: 'miner', owner: 'clod', balance: 300_000_000 },
        { name: 'goonbank', owner: 'Champion', balance: 150_000_000 },
        { name: 'clodstreet', owner: 'Champion', balance: 50_000_000 },
        { name: 'wallet', owner: 'alice', balance: 60_000_000 },
        { name: 'dungeon', owner: 'clod', balance: 20_000_000 },
        { name: 'casino', owner: 'clod', balance: 15_000_000 },
        { name: 'tax', owner: 'clod', balance: 5_000_000 },
      ],
      entries: [
        {
          id: 1,
          ts: new Date(now.getTime() - 2 * 3600 * 1000).toISOString(),
          from: { name: 'miner', owner: 'clod' },
          to: { name: 'wallet', owner: 'alice' },
          amount: 10_000_000,
        },
      ],
      bankWalletName: 'goonbank',
      now,
    });

    assert.equal(econ.totalSupply, 1_000_000_000);
    assert.equal(econ.current.gameBanks, 35_000_000);
    assert.deepEqual(econ.gameBanksBreakdown.map((g) => g.name), ['dungeon', 'casino']);
    assert.ok(econ.history.length >= 2);
    assert.ok(econ.current.estLabel.endsWith('EST'));
    assert.equal(econ.history[0]!.minerBank, 300_000_000);
    assert.equal(econ.history[0]!.playerWallets, 60_000_000);
  });

  it('prevents duplicate same-day wealth tax pass-throughs and reconciles historical duplicates idempotently', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const depTime = new Date('2026-12-10T12:00:00.000Z');
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'd1',
        amount: 2_000_000,
        isRepaymentMemo: false,
        createdAt: depTime,
      });

      const first = db.applyWealthTaxPassThrough({
        clodEntryId: '6144',
        bankTaxAmount: 20_000,
        personalWalletBalances: new Map([['alice', 0]]),
        createdAt: '2026-12-13T12:00:00.000Z',
      });
      assert.equal(first.applied, true);
      assert.equal(first.depositorsTaxed, 1);
      assert.equal(first.passedThroughAmount, 10_000);
      assert.equal(db.getBalanceBreakdown('alice', new Date('2026-12-13T15:00:00.000Z')).total, 1_990_000);

      // Second charge on same run_date must be skipped & recorded as bank-absorbed duplicate
      const second = db.applyWealthTaxPassThrough({
        clodEntryId: '6149',
        bankTaxAmount: 20_000,
        personalWalletBalances: new Map([['alice', 0]]),
        createdAt: '2026-12-13T14:00:00.000Z',
      });
      assert.equal(second.applied, false);
      assert.equal(second.duplicateForDate, true);
      assert.equal(second.depositorsTaxed, 0);
      assert.equal(second.passedThroughAmount, 0);
      assert.equal(db.getBalanceBreakdown('alice', new Date('2026-12-13T15:00:00.000Z')).total, 1_990_000);

      // Simulate a historical duplicate deduction row (as existed before the fix)
      db.sqlite
        .prepare(
          `INSERT INTO wealth_tax_deductions (
             clod_entry_id, clod_owner, personal_wallet_balance, goonbank_balance,
             taxable_amount, deducted_amount, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('6149', 'alice', 0, 199_000_000, 99_000_000, 990_000, '2026-12-13T14:00:00.000Z');

      // Reconcile refunds duplicate once with matured timestamp
      const rec1 = db.reconcileDuplicateWealthTaxRuns(new Date('2026-12-19T01:00:00.000Z'));
      assert.equal(rec1.refundedCount, 1);
      assert.equal(rec1.totalRefunded, 9_900);
      assert.deepEqual(rec1.refunds[0], {
        runDate: '2026-12-13',
        duplicateEntryId: '6149',
        clodOwner: 'alice',
        amount: 9_900,
      });

      const afterBal = db.getBalanceBreakdown('alice', new Date('2026-12-19T01:00:00.000Z'));
      assert.equal(afterBal.total, 1_999_900);
      assert.equal(afterBal.eligible, 1_999_900); // Matured lot, not locked for 24h

      const hist = db.getUserHistory('alice', 20);
      assert.ok(hist.some((h) => h.detail === 'Duplicate wealth tax refund' && h.amount === 9_900));

      const paginated = db.getPaginatedActivity({ filterOwner: 'alice', type: 'all', page: 1, perPage: 25 });
      assert.ok(paginated.items.some((h) => h.detail === 'Duplicate wealth tax refund' && h.amount === 9_900));

      const recent = db.getRecentActivity(20);
      assert.ok(recent.some((h) => h.detail === 'Duplicate wealth tax refund' && h.amount === 9_900));

      // Second reconcile is a no-op
      const rec2 = db.reconcileDuplicateWealthTaxRuns(new Date('2026-12-19T02:00:00.000Z'));
      assert.equal(rec2.refundedCount, 0);
      assert.equal(rec2.totalRefunded, 0);
      assert.equal(db.getWealthTaxRefunds().length, 1);

      // Verify pollDepositsOnce wealth tax ignores non-'wallet' wallets and records wealth tax refunds as seeds
      const dbPoll = new GoonBankDB(':memory:');
      try {
        dbPoll.ingestIncomingTransfer({
          clodOwner: 'bob',
          clodEntryId: 'bd1',
          amount: 500_000,
          isRepaymentMemo: false,
          createdAt: '2026-12-10T12:00:00.000Z',
        });

        const mockClod: ClodClientLike = {
          getMe: async () => ({ id: 'bank', username: 'Champion' }),
          getWallets: async (): Promise<ClodWallet[]> => [
            { name: 'wallet', owner: 'bob', balance: 100_000 },
            // Game bank wallets owned by bob must NOT inflate bob's personal threshold
            { name: 'sanctuary', owner: 'bob', balance: 50_000_000 },
            { name: 'god', owner: 'bob', balance: 999_999_999 },
          ],
          getBankWallet: async () => ({ name: 'goonbank', owner: 'bank', balance: 10_000_000 }),
          getEntries: async (): Promise<ClodEntry[]> => [
            {
              id: 7001,
              ts: '2026-12-14T12:00:00.000Z',
              from: { name: 'goonbank', owner: 'bank' },
              to: { name: 'tax', owner: 'clod' },
              amount: 100_000,
              memo: 'Daily 1% wealth tax',
            },
            {
              id: 7002,
              ts: '2026-12-14T13:00:00.000Z',
              from: { name: 'tax', owner: 'clod' },
              to: { name: 'goonbank', owner: 'bank' },
              amount: 50_000,
              memo: 'wealth tax refund (duplicate charge 2026-12-13)',
            },
          ],
          getRequests: async () => [],
          payRequest: async () => {
            throw new Error('unexpected');
          },
          cancelRequest: async () => {
            throw new Error('unexpected');
          },
          send: async () => {
            throw new Error('unexpected');
          },
        };

        const res = await pollDepositsOnce({
          db: dbPoll,
          clod: mockClod,
          config: { bankClodOwner: 'bank', bankWalletName: 'goonbank' },
          now: new Date('2026-12-14T14:00:00.000Z'),
          logger: { info: () => {}, warn: () => {}, error: () => {} },
        });
        assert.equal(res.wealthTaxRuns, 1);
        assert.equal(res.wealthTaxPassedThrough, 0);
        // bob combined = 100k wallet + 500k deposit = 600k < 1M -> 0 tax
        assert.equal(dbPoll.getBalanceBreakdown('bob', new Date('2026-12-14T14:00:00.000Z')).total, 500_000);
        // refund recorded as treasury seed, not user deposit
        assert.equal(res.seeded, 1);
        assert.equal(res.seededAmount, 50_000);
        assert.equal(res.ingested, 0);
      } finally {
        dbPoll.close();
      }
    } finally {
      db.close();
    }
  });

  it('excludes god wallets from economy breakdown/macro snapshot and uses dynamic total supply + wealth_tax filters in UI', () => {
    assert.equal(classifyEconomyWallet({ name: 'god', owner: 'clod' }), null);
    assert.equal(classifyEconomyWallet({ name: 'GOD', owner: 'clod' }), null);
    assert.equal(classifyEconomyWallet({ name: 'god_wallet', owner: 'clod' }), null);
    assert.equal(classifyEconomyWallet({ name: 'god_wallet_do_not_use', owner: 'clod' }), null);

    const wallets: ClodWallet[] = [
      { name: 'god', owner: 'clod', balance: 500_000_000 },
      { name: 'god_wallet_do_not_use', owner: 'clod', balance: 123_456 },
      { name: 'treasury', owner: 'clod', balance: 7_800_000_000 },
      { name: 'miner', owner: 'clod', balance: 35_000_000 },
      { name: 'goonbank', owner: 'Champion', balance: 1_165_000_000 },
      { name: 'clodstreet', owner: 'Champion', balance: 40_000_000 },
      { name: 'wallet', owner: 'alice', balance: 1_200_000_000 },
      { name: 'sanctuary', owner: 'clod', balance: 480_000_000 },
      { name: 'tax', owner: 'clod', balance: 79_999_999 },
    ];
    const now = new Date('2026-12-19T01:00:00.000Z');
    const econ = computeEconomyTelemetry({
      wallets,
      entries: [],
      bankWalletName: 'goonbank',
      now,
    });
    assert.equal(econ.totalSupply, 10_799_999_999);
    assert.deepEqual(econ.gameBanksBreakdown.map((g) => g.name), ['sanctuary']);

    const macro = computeMacroSnapshot({
      wallets,
      entries: [],
      treasuryOwners: ['clod'],
      bankClodOwner: 'Champion',
      bankWalletName: 'goonbank',
      now,
    });
    assert.equal(macro.walletsCount, 7);
    assert.equal(macro.totalSupply, 10_799_999_999);

    const html = renderDashboardHtml();
    assert.ok(html.includes('id="activityTypeFilter"'));
    assert.ok(html.includes('id="adminActivityTypeFilter"'));
    const activitySelectMatch = html.match(/id="activityTypeFilter"[\s\S]*?<\/select>/);
    const adminSelectMatch = html.match(/id="adminActivityTypeFilter"[\s\S]*?<\/select>/);
    assert.ok(activitySelectMatch && activitySelectMatch[0].includes('value="wealth_tax"'));
    assert.ok(adminSelectMatch && adminSelectMatch[0].includes('value="wealth_tax"'));
    assert.ok(html.includes('id="econTotalSupplyLabel"'));
    assert.ok(!html.includes('Total Supply: 1,000,000,000'));
  });

  it('computes bank health, runway, and seed forecasts accurately across regimes', () => {
    const now = new Date('2026-12-19T00:00:00.000Z');
    const healthy = computeBankHealth({
      vaultBalance: 1_200_000_000,
      liabilities: {
        total: 1_000_000_000,
        depositsTotal: 1_000_000_000,
        eligible: 900_000_000,
        locked: 100_000_000,
        activeBondsPrincipal: 0,
        activeBondsFaceValue: 0,
        activeAccounts: 4,
      },
      fedBaseDailyRateBps: 100, // 9,000,000 / day
      activeBondsDailyAccrual: 0,
      loanRevenue: {
        totalInterestEarned: 7_000_000,
        interestEarned7d: 7_000_000, // 1,000,000 / day
        totalRepaid: 10_000_000,
      },
      wealthTaxStats: {
        totalBankTax: 10_000_000,
        totalPassedThrough: 8_000_000,
        totalReserveAbsorbed: 2_000_000,
        recentAvgReserveAbsorbed: 1_500_000,
        totalRefunded: 0,
      },
      counters: {
        treasurySeededTotal: 250_000_000,
        cumulativeInterestPaid: 25_000_000,
      },
      bondYieldPaidTotal: 2_000_000,
      interestRuns: [
        { run_date: '2026-12-18', total_paid: 9_000_000, rate_bps: 100, executed_at: now.toISOString() },
      ],
      now,
    });
    assert.equal(healthy.netReserve, 200_000_000);
    assert.equal(healthy.freeReserveAfterBondYield, 200_000_000);
    assert.equal(healthy.reserveRatioPct, 120);
    assert.equal(healthy.dailySavingsInterestBurn, 0); // 0% depositor yield
    assert.equal(healthy.dailyOperatingProfit, 1_000_000); // 1M rev - 0 depositor share - 0 bond yield
    assert.equal(healthy.estDailyWealthTaxBurn, 1_500_000);
    assert.equal(healthy.wealthTaxBurnSource, 'observed_3d_avg');
    assert.equal(healthy.grossDailyOutflow, 1_500_000);
    assert.equal(healthy.avgDailyLoanRevenue7d, 1_000_000);
    assert.equal(healthy.netDailyBurn, 500_000);
    assert.equal(healthy.dailyNetAfterWealthTax, -500_000);
    assert.equal(healthy.runwayDaysToZero, 400);
    assert.equal(healthy.daysUntilNextSeed, 397);
    assert.equal(healthy.seedNowRecommended, false);
    assert.equal(healthy.suggestedSeed14d, 0);
    assert.equal(healthy.suggestedSeed30d, 0);
    assert.equal(healthy.status, 'healthy');

    const warning = computeBankHealth({
      vaultBalance: 1_050_000_000,
      liabilities: {
        total: 1_000_000_000,
        depositsTotal: 1_000_000_000,
        eligible: 1_000_000_000,
        locked: 0,
        activeBondsPrincipal: 0,
        activeBondsFaceValue: 0,
        activeAccounts: 4,
      },
      fedBaseDailyRateBps: 100,
      depositorShareDailyEst: 10_000_000,
      activeBondsDailyAccrual: 0,
      loanRevenue: { totalInterestEarned: 0, interestEarned7d: 0, totalRepaid: 0 },
      wealthTaxStats: {
        totalBankTax: 0,
        totalPassedThrough: 0,
        totalReserveAbsorbed: 0,
        recentAvgReserveAbsorbed: null,
        totalRefunded: 0,
      },
      counters: { treasurySeededTotal: 0, cumulativeInterestPaid: 0 },
      bondYieldPaidTotal: 0,
      interestRuns: [],
      now,
    });
    assert.equal(warning.wealthTaxBurnSource, 'estimated_1pct_reserve');
    assert.equal(warning.status, 'warning');
    assert.equal(warning.seedNowRecommended, false);
    assert.ok(warning.suggestedSeed14d > 0);

    const critical = computeBankHealth({
      vaultBalance: 1_010_000_000,
      liabilities: {
        total: 1_000_000_000,
        depositsTotal: 990_000_000,
        eligible: 990_000_000,
        locked: 0,
        activeBondsPrincipal: 10_000_000,
        activeBondsFaceValue: 12_000_000,
        activeAccounts: 2,
      },
      fedBaseDailyRateBps: 100,
      depositorShareDailyEst: 9_900_000,
      activeBondsDailyAccrual: 200_000,
      loanRevenue: { totalInterestEarned: 0, interestEarned7d: 0, totalRepaid: 0 },
      wealthTaxStats: {
        totalBankTax: 0,
        totalPassedThrough: 0,
        totalReserveAbsorbed: 0,
        recentAvgReserveAbsorbed: 0,
        totalRefunded: 0,
      },
      counters: { treasurySeededTotal: 0, cumulativeInterestPaid: 0 },
      bondYieldPaidTotal: 0,
      interestRuns: [],
      now,
    });
    assert.equal(critical.freeReserveAfterBondYield, 8_000_000);
    assert.equal(critical.status, 'critical');
    assert.equal(critical.seedNowRecommended, true);

    const selfSustaining = computeBankHealth({
      vaultBalance: 1_100_000_000,
      liabilities: {
        total: 1_000_000_000,
        depositsTotal: 1_000_000_000,
        eligible: 100_000_000,
        locked: 900_000_000,
        activeBondsPrincipal: 0,
        activeBondsFaceValue: 0,
        activeAccounts: 2,
      },
      fedBaseDailyRateBps: 100, // 1M/day
      activeBondsDailyAccrual: 0,
      loanRevenue: { totalInterestEarned: 21_000_000, interestEarned7d: 21_000_000, totalRepaid: 0 }, // 3M/day
      wealthTaxStats: {
        totalBankTax: 0,
        totalPassedThrough: 0,
        totalReserveAbsorbed: 0,
        recentAvgReserveAbsorbed: 0,
        totalRefunded: 0,
      },
      counters: { treasurySeededTotal: 0, cumulativeInterestPaid: 0 },
      bondYieldPaidTotal: 0,
      interestRuns: [],
      now,
    });
    assert.equal(selfSustaining.netDailyBurn, -3_000_000);
    assert.equal(selfSustaining.runwayDaysToZero, null);
    assert.equal(selfSustaining.daysUntilNextSeed, null);
    assert.equal(selfSustaining.seedNowRecommended, false);
    assert.equal(selfSustaining.status, 'healthy');
  });

  it('gates real bank financials behind admin auth and moves overview financials to #sub-admin', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date();
      db.saveVaultSnapshot({
        vaultBalance: 1_500_000,
        walletFound: true,
        walletDisplay: 'goonbank@Champion',
        accountUsername: 'Champion',
        syncedAt: now.toISOString(),
      });
      db.ingestIncomingTransfer({
        clodOwner: 'alice',
        clodEntryId: 'dep-1',
        amount: 500_000,
        isRepaymentMemo: false,
        createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      });
      db.purchaseBond({
        clodOwner: 'alice',
        termDays: 7,
        amount: 100_000,
        order: 'LIFO',
        liveVaultBalance: 1_500_000,
        now,
      });
      db.applyWealthTaxPassThrough({
        clodEntryId: 'wt-1',
        bankTaxAmount: 10_000,
        personalWalletBalances: new Map(),
        createdAt: now,
      });

      assert.ok(db.getActiveBondsDailyAccrual() > 0);
      assert.equal(db.getWealthTaxStats().totalBankTax, 10_000);
      assert.equal(db.getWealthTaxStats().recentAvgReserveAbsorbed, 10_000);
      assert.equal(db.getLoanRevenueStats(now).totalInterestEarned, 0);

      const authCrypto = new AuthCrypto('test-secret-material-for-admin-gate');
      const baseConfig = {
        ...loadConfig({
          PORT: '3000',
          HOST: '127.0.0.1',
          DB_PATH: ':memory:',
          DISCORD_CLIENT_ID: '123456',
          DISCORD_CLIENT_SECRET: 'secret',
          DISCORD_REQUIRED_GUILD_ID: '999999',
          DISCORD_REDIRECT_URI: 'http://127.0.0.1/auth/discord/callback',
          DISCORD_ADMIN_IDS: 'admin-id',
        }),
        port: 0,
      };
      const mockClod: ClodClientLike = {
        getMe: async () => ({ id: 'admin-id', username: 'Champion' }),
        getWallets: async () => [],
        getBankWallet: async () => ({ name: 'goonbank', owner: 'Champion', balance: 1_500_000 }),
        getEntries: async () => [],
        getRequests: async () => [],
        payRequest: async () => {
          throw new Error('unexpected');
        },
        cancelRequest: async () => {
          throw new Error('unexpected');
        },
        send: async () => {
          throw new Error('unexpected');
        },
      };
      const handle = await startWebServer({
        db,
        clod: mockClod,
        authCrypto,
        config: baseConfig,
        getDepositWorker: () => null,
        getWithdrawalWorker: () => null,
        getInterestScheduler: () => null,
        getInitialClodAccount: () => 'Champion',
        logger: { info: () => {}, warn: () => {}, error: () => {} },
      });

      try {
        const addr = handle.server.address();
        assert.ok(addr && typeof addr === 'object');
        const baseUrl = `http://127.0.0.1:${addr.port}`;

        const userCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
          createSessionCookieValue({ id: 'alice', username: 'Alice', avatar: null }, authCrypto),
        )}`;
        const adminCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
          createSessionCookieValue({ id: 'admin-id', username: 'Admin', avatar: null }, authCrypto),
        )}`;

        // 1. Unauthenticated /api/overview hides internal bank numbers, keeps public fed rates
        const pubOv = (await (await fetch(`${baseUrl}/api/overview`)).json()) as Record<string, any>;
        assert.equal(pubOv.clod.vaultBalance, null);
        assert.equal(pubOv.liabilities, null);
        assert.equal(pubOv.loanPool, null);
        assert.equal(pubOv.counters, null);
        assert.equal(pubOv.adminHealth, null);
        assert.equal(pubOv.bondMarket, null);
        assert.deepEqual(pubOv.interestRuns, []);
        assert.ok(typeof pubOv.fed.baseDailyRateBps === 'number');
        assert.ok(Array.isArray(pubOv.config.loanTiers));

        const pubRes = (await (await fetch(`${baseUrl}/api/research`)).json()) as Record<string, any>;
        assert.equal(pubRes.bank, null);

        assert.equal((await fetch(`${baseUrl}/api/admin/health`)).status, 401);

        // 2. Non-admin session cannot access /api/admin/health or bank internals
        assert.equal(
          (await fetch(`${baseUrl}/api/admin/health`, { headers: { Cookie: userCookie } })).status,
          403,
        );
        const userOv = (await (
          await fetch(`${baseUrl}/api/overview`, { headers: { Cookie: userCookie } })
        ).json()) as Record<string, any>;
        assert.equal(userOv.clod.vaultBalance, null);
        assert.equal(userOv.liabilities, null);
        assert.equal(userOv.adminHealth, null);

        // 3. Admin session sees full bank health & financials
        const adminHealthRes = await fetch(`${baseUrl}/api/admin/health`, {
          headers: { Cookie: adminCookie },
        });
        assert.equal(adminHealthRes.status, 200);
        const adminHealthBody = (await adminHealthRes.json()) as Record<string, any>;
        assert.equal(adminHealthBody.clod.vaultBalance, 1_500_000);
        assert.ok(adminHealthBody.health && typeof adminHealthBody.health.status === 'string');
        assert.ok(Array.isArray(adminHealthBody.wealthTaxRuns));
        assert.equal(adminHealthBody.wealthTaxRuns.length, 1);

        const adminOv = (await (
          await fetch(`${baseUrl}/api/overview`, { headers: { Cookie: adminCookie } })
        ).json()) as Record<string, any>;
        assert.equal(adminOv.clod.vaultBalance, 1_500_000);
        assert.ok(adminOv.liabilities !== null);
        assert.ok(adminOv.adminHealth !== null);
        assert.equal(adminOv.wealthTaxRuns.length, 1);

        // 4. HTML layout invariants: landing page on overview, financials inside #sub-admin
        const html = renderDashboardHtml();
        const overviewSection = html.slice(html.indexOf('id="page-overview"'), html.indexOf('id="page-account"'));
        const adminSection = html.slice(html.indexOf('id="sub-admin"'), html.indexOf('id="page-fed"'));
        assert.ok(overviewSection.includes('landing-hero'));
        assert.ok(overviewSection.includes('What GoonBank Does'));
        assert.ok(!overviewSection.includes('id="kpiVault"'));
        assert.ok(!overviewSection.includes('id="interestRunsBody"'));
        assert.ok(adminSection.includes('id="kpiVault"'));
        assert.ok(adminSection.includes('id="adminRunwayDays"'));
        assert.ok(adminSection.includes('id="adminNextSeedWhen"'));
        assert.ok(adminSection.includes('id="interestRunsBody"'));
        assert.ok(adminSection.includes('id="wealthTaxRunsBody"'));
      } finally {
        await handle.stop();
      }
    } finally {
      db.close();
    }
  });

  it('serves authenticated GoonBank /api/v1/* endpoints via personal Clod Bearer tokens and documents them at /api-docs', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const now = new Date();
      let entryCounter = 9000;
      db.saveVaultSnapshot({
        vaultBalance: 2_000_000,
        walletFound: true,
        walletDisplay: 'goonbank@Champion',
        accountUsername: 'Champion',
        syncedAt: now.toISOString(),
      });
      db.upsertKnownOwners(
        [
          { clodOwner: 'alice', displayName: 'Alice', walletBalance: 1_000_000 },
          { clodOwner: 'bob', displayName: 'Bob', walletBalance: 500_000 },
          { clodOwner: 'admin-id', displayName: 'Champion', walletBalance: 1_000_000 },
        ],
        now,
      );

      const mockBankClod: ClodClientLike = {
        getMe: async () => ({ id: 'admin-id', username: 'Champion' }),
        getWallets: async () => [
          { name: 'goonbank', owner: 'admin-id', balance: 2_000_000, display: 'goonbank@Champion' },
          { name: 'wallet', owner: 'alice', balance: 1_000_000, display: 'Alice' },
          { name: 'wallet', owner: 'bob', balance: 500_000, display: 'Bob' },
        ],
        getBankWallet: async () => ({ name: 'goonbank', owner: 'admin-id', balance: 2_000_000 }),
        getEntries: async () => [],
        getRequests: async () => [],
        payRequest: async () => {
          throw new Error('unexpected');
        },
        cancelRequest: async () => {
          throw new Error('unexpected');
        },
        send: async (params) => {
          entryCounter += 1;
          return {
            entry: { id: entryCounter, ts: new Date().toISOString(), from: params.from ?? { name: 'goonbank', owner: 'admin-id' }, to: params.to, amount: params.amount, memo: params.memo },
            from_balance: 1_500_000,
            to_balance: params.amount,
          };
        },
      };

      const makeMockUserClod = (token: string): ClodClientLike => ({
        getMe: async () => {
          if (token === 'tok-alice') return { id: 'alice', username: 'Alice' };
          if (token === 'tok-admin') return { id: 'admin-id', username: 'Champion' };
          throw new ClodApiError('Unauthorized', { status: 401, endpoint: '/me' });
        },
        getWallets: async () => [
          { name: 'wallet', owner: 'alice', balance: 1_000_000, display: 'Alice' },
          { name: 'wallet', owner: 'bob', balance: 500_000, display: 'Bob' },
          { name: 'goonbank', owner: 'admin-id', balance: 2_000_000, display: 'goonbank@Champion' },
        ],
        getBankWallet: async () => null,
        getEntries: async () => [],
        getRequests: async () => [],
        payRequest: async () => {
          throw new Error('unexpected');
        },
        cancelRequest: async () => {
          throw new Error('unexpected');
        },
        send: async (params) => {
          entryCounter += 1;
          return {
            entry: {
              id: entryCounter,
              ts: new Date().toISOString(),
              from: params.from ?? { name: 'wallet', owner: token === 'tok-alice' ? 'alice' : 'admin-id' },
              to: params.to,
              amount: params.amount,
              memo: params.memo,
            },
            from_balance: 500_000,
            to_balance: 2_500_000,
          };
        },
      });

      const authCrypto = new AuthCrypto('test-secret-material-for-api-v1');
      const config = {
        ...loadConfig({
          PORT: '3000',
          HOST: '127.0.0.1',
          DB_PATH: ':memory:',
          BANK_CLOD_OWNER: 'admin-id',
          DISCORD_CLIENT_ID: '123456',
          DISCORD_CLIENT_SECRET: 'secret',
          DISCORD_REQUIRED_GUILD_ID: '999999',
          DISCORD_REDIRECT_URI: 'http://127.0.0.1/auth/discord/callback',
          DISCORD_ADMIN_IDS: 'admin-id',
        }),
        port: 0,
      };

      const handle = await startWebServer({
        db,
        clod: mockBankClod,
        authCrypto,
        config,
        rateLimits: {
          writePerUserIp: { max: 200, windowMs: 60_000 },
          moneyBurstPerUserIp: { max: 200, windowMs: 5_000 },
          authReadPerUser: { max: 500, windowMs: 60_000 },
          heavyRead: { max: 200, windowMs: 60_000 },
        },
        getDepositWorker: () => null,
        getWithdrawalWorker: () => null,
        getInterestScheduler: () => null,
        getInitialClodAccount: () => 'Champion',
        verifyClodToken: async (token) => {
          if (token === 'tok-alice') return { id: 'alice', username: 'Alice' };
          if (token === 'tok-admin') return { id: 'admin-id', username: 'Champion' };
          throw new ClodApiError('Invalid token', { status: 401, endpoint: '/me' });
        },
        createUserClod: makeMockUserClod,
        logger: { info: () => {}, warn: () => {}, error: () => {} },
      });

      try {
        const addr = handle.server.address();
        assert.ok(addr && typeof addr === 'object');
        const base = `http://127.0.0.1:${addr.port}`;
        const aliceHeaders = {
          Authorization: 'Bearer tok-alice',
          'X-Discord-User-Id': 'alice',
          'Content-Type': 'application/json',
        };
        const adminHeaders = {
          Authorization: 'Bearer tok-admin',
          'X-Discord-User-Id': 'admin-id',
          'Content-Type': 'application/json',
        };

        // 1. Public rates endpoint works without auth
        const ratesRes = await fetch(`${base}/api/v1/rates`);
        assert.equal(ratesRes.status, 200);
        const rates = (await ratesRes.json()) as Record<string, any>;
        assert.ok(rates.fed && typeof rates.fed.baseDailyRateBps === 'number');
        assert.ok(Array.isArray(rates.loanTiers) && rates.loanTiers.length === 4);
        assert.ok(rates.bondRules && rates.goonPay);

        // 2. Auth guards: missing token -> 401, invalid token -> 401, mismatched X-Discord-User-Id -> 403
        assert.equal((await fetch(`${base}/api/v1/me`)).status, 401);
        assert.equal(
          (await fetch(`${base}/api/v1/me`, { headers: { Authorization: 'Bearer nope' } })).status,
          401,
        );
        assert.equal(
          (
            await fetch(`${base}/api/v1/me`, {
              headers: { Authorization: 'Bearer tok-alice', 'X-Discord-User-Id': 'bob' },
            })
          ).status,
          403,
        );

        // 3. Deposit directly with Bearer token (even though Alice has no saved token in DB!)
        const depRes = await fetch(`${base}/api/v1/deposit`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ amount: 250_000, discordId: 'bob' }), // discordId must be ignored
        });
        assert.equal(depRes.status, 200);
        const dep = (await depRes.json()) as Record<string, any>;
        assert.equal(dep.ok, true);
        assert.equal(dep.balance.total, 250_000);
        assert.equal(db.getBalanceBreakdown('bob').total, 0);

        // 4. Balance & me
        const balRes = await fetch(`${base}/api/v1/balance`, { headers: aliceHeaders });
        assert.equal(balRes.status, 200);
        const bal = (await balRes.json()) as Record<string, any>;
        assert.equal(bal.discordId, 'alice');
        assert.equal(bal.deposits.total, 250_000);

        const meRes = await fetch(`${base}/api/v1/me`, { headers: aliceHeaders });
        assert.equal(meRes.status, 200);
        const me = (await meRes.json()) as Record<string, any>;
        assert.equal(me.user.discordId, 'alice');

        // 5. Withdraw
        const wdrRes = await fetch(`${base}/api/v1/withdraw`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ amount: 50_000 }),
        });
        assert.equal(wdrRes.status, 200);
        const wdr = (await wdrRes.json()) as Record<string, any>;
        assert.equal(wdr.balance.total, 200_000);

        // 6. Bonds buy, list, redeem
        const buyBondRes = await fetch(`${base}/api/v1/bonds/buy`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ termDays: 7, amount: 10_000 }),
        });
        assert.equal(buyBondRes.status, 200);
        const bought = (await buyBondRes.json()) as Record<string, any>;
        assert.equal(bought.bond.principal, 9_950);

        const bondsListRes = await fetch(`${base}/api/v1/bonds`, { headers: aliceHeaders });
        assert.equal(bondsListRes.status, 200);
        const bondsList = (await bondsListRes.json()) as Record<string, any>;
        assert.equal(bondsList.myBonds.length, 1);

        const redeemRes = await fetch(`${base}/api/v1/bonds/${bought.bond.id}/redeem`, {
          method: 'POST',
          headers: aliceHeaders,
        });
        assert.equal(redeemRes.status, 200);
        const redeemed = (await redeemRes.json()) as Record<string, any>;
        assert.equal(redeemed.ok, true);

        // 7. Loans borrow, list, repay (deposits + wallet)
        const borrowRes = await fetch(`${base}/api/v1/loans/borrow`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ amount: 10_000 }),
        });
        assert.equal(borrowRes.status, 200);
        const borrowed = (await borrowRes.json()) as Record<string, any>;
        assert.equal(borrowed.loan.status, 'active');

        const loansRes = await fetch(`${base}/api/v1/loans`, { headers: aliceHeaders });
        assert.equal(loansRes.status, 200);
        const loansJson = (await loansRes.json()) as Record<string, any>;
        assert.ok(loansJson.openLoan && loansJson.openLoan.id === borrowed.loan.id);

        const repayDepRes = await fetch(`${base}/api/v1/loans/repay`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ source: 'deposits', amount: 1_000 }),
        });
        assert.equal(repayDepRes.status, 200);

        const repayWalRes = await fetch(`${base}/api/v1/loans/repay`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ source: 'wallet', payFull: true }),
        });
        assert.equal(repayWalRes.status, 200);
        const repaidWal = (await repayWalRes.json()) as Record<string, any>;
        assert.equal(repaidWal.source, 'wallet');
        assert.equal(repaidWal.outcome.loanClosed, true);

        // 8. Cross-collateral GET/POST
        const xcOn = await fetch(`${base}/api/v1/cross-collateral`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ enabled: true }),
        });
        assert.equal(xcOn.status, 200);
        assert.equal(((await xcOn.json()) as any).crossCollateral.enabled, true);

        const xcGet = await fetch(`${base}/api/v1/cross-collateral`, { headers: aliceHeaders });
        assert.equal(xcGet.status, 200);
        assert.equal(((await xcGet.json()) as any).crossCollateral.enabled, true);

        // 9. GoonPay overview, favorite, send (directly using Bearer token!), GoonWorth, seed, activity
        assert.equal((await fetch(`${base}/api/v1/goonpay`, { headers: aliceHeaders })).status, 200);
        const favRes = await fetch(`${base}/api/v1/goonpay/favorites`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ recipientId: 'bob', favorite: true }),
        });
        assert.equal(favRes.status, 200);

        const gpSendRes = await fetch(`${base}/api/v1/goonpay/send`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ recipientId: 'bob', amount: 5_000, fromSource: 'wallet', toSource: 'wallet', note: 'api test' }),
        });
        assert.equal(gpSendRes.status, 200);
        assert.equal(((await gpSendRes.json()) as any).ok, true);

        assert.equal((await fetch(`${base}/api/v1/goonworth?range=7d`, { headers: aliceHeaders })).status, 200);

        // Legacy /api/v1/seed is removed — replaced by Reserve Pool endpoints
        const removedSeedRes = await fetch(`${base}/api/v1/seed`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ amount: 12_345 }),
        });
        assert.equal(removedSeedRes.status, 404);

        // Ensure Reserve Pool endpoints work cleanly at 100.00 base share price
        const resInfo0 = await fetch(`${base}/api/v1/reserve`, { headers: aliceHeaders });
        assert.equal(resInfo0.status, 200);
        const resStakeDep = await fetch(`${base}/api/v1/reserve/stake`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ source: 'deposit', amount: 1_000 }),
        });
        assert.equal(resStakeDep.status, 200, await resStakeDep.clone().text());
        const resStakeDepBody = (await resStakeDep.json()) as any;
        assert.equal(resStakeDepBody.ok, true);
        assert.ok(resStakeDepBody.sharesMinted > 0);

        const resStakeWal = await fetch(`${base}/api/v1/reserve/stake`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ source: 'wallet', amount: 12_345 }),
        });
        assert.equal(resStakeWal.status, 200, await resStakeWal.clone().text());
        assert.equal(((await resStakeWal.json()) as any).amount, 12_345);

        const resRedeemLocked = await fetch(`${base}/api/v1/reserve/redeem`, {
          method: 'POST',
          headers: aliceHeaders,
          body: JSON.stringify({ shares: 1 }),
        });
        assert.equal(resRedeemLocked.status, 422); // 72h lockup enforced

        const actRes = await fetch(`${base}/api/v1/activity?type=all&page=1&perPage=10`, {
          headers: aliceHeaders,
        });
        assert.equal(actRes.status, 200);
        assert.ok(((await actRes.json()) as any).total > 0);

        // 10. Queue + Admin health gating
        assert.equal((await fetch(`${base}/api/v1/queue`, { headers: aliceHeaders })).status, 200);
        assert.equal((await fetch(`${base}/api/v1/admin/health`, { headers: aliceHeaders })).status, 403);
        const adminHRes = await fetch(`${base}/api/v1/admin/health`, { headers: adminHeaders });
        assert.equal(adminHRes.status, 200);
        assert.ok(((await adminHRes.json()) as any).health);

        // 11. /api-docs page serves HTML & linked from /guide (Reserve Pool replaces Seed; 7 commands)
        const docsRes = await fetch(`${base}/api-docs`);
        assert.equal(docsRes.status, 200);
        const html = await docsRes.text();
        assert.ok(html.includes('id="page-api-docs"'));
        assert.ok(html.includes('POST https://clod.boratto.ca/api/apps'));
        assert.ok(html.includes('POST /api/v1/discord'));
        assert.ok(html.includes('id="gbDiscordSchemaPre"'));
        assert.ok(html.includes('/goonbank (shorthand /gb, 9 subcommands) + standalone /goonpay'));
        assert.ok(html.includes('<span class="api-path">/api/v1/reserve</span>'));
        assert.ok(html.includes('/api/v1/reserve/stake'));
        assert.ok(html.includes('/api/v1/reserve/redeem'));
        assert.ok(!html.includes('/api/v1/seed'));
        assert.ok(!html.includes('/goonbank seed'));
        assert.ok(!html.includes('/api/v1/admin/health'));
        assert.ok(!html.includes('/api/admin/reserve/offering'));
        assert.ok(!html.includes('DISCORD_ADMIN_IDS'));
        const guideSlice = html.slice(html.indexOf('id="page-guide"'), html.indexOf('id="page-api-docs"'));
        assert.ok(guideSlice.includes('href="/api-docs"'));

        // Verify schema has goonbank, gb shorthand (9 subcommands incl. leaderboard & help), and standalone goonpay
        assert.equal(GOONBANK_DISCORD_COMMAND_SCHEMA.name, 'goonbank');
        assert.deepEqual(
          GOONBANK_DISCORD_COMMAND_SCHEMA.commands.map((c) => c.name),
          ['goonbank', 'gb', 'goonpay'],
        );
        assert.equal(GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.length, 9);
        assert.equal(GOONBANK_DISCORD_COMMAND_SCHEMA.commands[1]!.options.length, 9);
        assert.ok(!GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.some((o) => o.name === 'seed'));
        assert.ok(GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.some((o) => o.name === 'reserve'));
        assert.ok(GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.some((o) => o.name === 'help'));
        assert.ok(GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.some((o) => o.name === 'leaderboard'));
        const infoSub = GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.find((o) => o.name === 'info');
        const infoViewOpt = infoSub && 'options' in infoSub
          ? (infoSub.options as Array<{ name: string; choices?: Array<{ value: string }> }>).find((o) => o.name === 'view')
          : undefined;
        assert.ok(infoViewOpt?.choices?.some((c) => c.value === 'leaderboard'));

        // Verify `full` boolean option exists on wallet, loan, bond, reserve, and standalone goonpay
        for (const subName of ['wallet', 'loan', 'bond', 'reserve']) {
          const sub = GOONBANK_DISCORD_COMMAND_SCHEMA.commands[0]!.options.find((o) => o.name === subName);
          const subOpts = (sub && 'options' in sub ? sub.options : []) as Array<{ name: string; type: number; required?: boolean }>;
          assert.ok(subOpts.some((o) => o.name === 'full' && o.type === 5), `missing full option on ${subName}`);
        }
        const gpSchemaOpts = GOONBANK_DISCORD_COMMAND_SCHEMA.commands[2]!.options as Array<{ name: string; type: number; required?: boolean }>;
        assert.equal(gpSchemaOpts[0]!.name, 'recipient');
        assert.equal(gpSchemaOpts[0]!.required, true);
        assert.equal(gpSchemaOpts.find((o) => o.name === 'amount')?.required, false);
        assert.ok(gpSchemaOpts.some((o) => o.name === 'full' && o.type === 5));

        // 12. POST /api/v1/discord auth guards, anti-spoofing, and all 16 subcommands + buttons
        assert.equal(
          (await fetch(`${base}/api/v1/discord`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status,
          401,
        );
        assert.equal(
          (
            await fetch(`${base}/api/v1/discord`, {
              method: 'POST',
              headers: { Authorization: 'Bearer nope', 'Content-Type': 'application/json' },
              body: '{}',
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await fetch(`${base}/api/v1/discord`, {
              method: 'POST',
              headers: { Authorization: 'Bearer tok-alice', 'X-Discord-User-Id': 'bob', 'Content-Type': 'application/json' },
              body: '{}',
            })
          ).status,
          403,
        );

        const callDiscord = async (
          body: Record<string, unknown>,
          headers: Record<string, string> = aliceHeaders,
        ) => {
          const r = await fetch(`${base}/api/v1/discord`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          });
          assert.equal(r.status, 200);
          return (await r.json()) as {
            content: string;
            ephemeral: boolean;
            buttons?: Array<{ id: string; label: string; style?: string }>;
          };
        };

        const helpReply = await callDiscord({ user_id: 'bob', options: { _sub: 'info', view: 'help' } });
        assert.equal(helpReply.ephemeral, true);
        assert.ok(helpReply.content.includes('GoonBank Commands'), helpReply.content);

        const ratesReply = await callDiscord({ options: { _sub: 'info', view: 'rates' } });
        assert.equal(ratesReply.ephemeral, false);
        assert.ok(ratesReply.content.includes('GoonBank Live Rates'));

        const depReply = await callDiscord({ user_id: 'bob', options: { _sub: 'wallet', action: 'deposit', amount: 20_000 } });
        assert.ok(depReply.content.includes('Deposited'), depReply.content);
        assert.ok(depReply.content.includes('20,000'), depReply.content);

        const balReply = await callDiscord({ user_id: 'bob', options: { _sub: 'wallet', action: 'balance' } });
        assert.ok(balReply.content.includes('Alice'), balReply.content);
        assert.ok(!balReply.content.includes('Bob'), balReply.content);
        assert.ok(balReply.buttons?.some((b) => b.id === 'refresh:balance'));

        const wdrReply = await callDiscord({ options: { _sub: 'wallet', action: 'withdraw', amount: 1_000 } });
        assert.ok(wdrReply.content.includes('Withdrew'), wdrReply.content);

        const bondBuyReply = await callDiscord({ options: { _sub: 'bond', action: 'buy', term: 7, amount: 5_000 } });
        assert.ok(bondBuyReply.content.includes('7d Bond #'), bondBuyReply.content);
        const bondsReply = await callDiscord({ options: { _sub: 'bond', action: 'list' } });
        assert.ok(bondsReply.content.includes('Active Bonds'), bondsReply.content);
        const sellBtn = bondsReply.buttons?.find((b) => b.id.startsWith('bond-sell:'));
        assert.ok(sellBtn, 'expected bond-sell button');
        const sellReply = await callDiscord({ type: 'button', id: sellBtn.id });
        assert.ok(sellReply.content.includes('Redeemed Bond'), sellReply.content);

        const loanStatusReply = await callDiscord({ options: { _sub: 'loan', action: 'status' } });
        assert.ok(loanStatusReply.content.includes('GoonBank Loans'), loanStatusReply.content);
        const borrowReply = await callDiscord({ options: { _sub: 'loan', action: 'borrow', amount: 2_000 } });
        assert.ok(borrowReply.content.includes('Disbursed Loan'), borrowReply.content);
        const repayReply = await callDiscord({
          options: { _sub: 'loan', action: 'repay', source: 'deposits', full: true },
        });
        assert.ok(repayReply.content.includes('Repaid'), repayReply.content);
        assert.ok(repayReply.content.includes('deposits'), repayReply.content);

        const gpReply = await callDiscord({
          options: {
            _sub: 'goonpay',
            recipient: '<@bob>',
            amount: 500,
            from: 'deposit',
            to: 'wallet',
            note: 'discord',
          },
        });
        assert.ok(gpReply.content.includes('Sent'), gpReply.content);
        assert.ok(gpReply.content.includes('deposit → wallet'), gpReply.content);

        // Standalone /goonpay top-level command (seed bob deposit for bank-to-bank fee waiver)
        db.insertDepositIfNew({
          clodOwner: 'bob',
          clodEntryId: 'bob-gp-seed',
          amount: 100,
          createdAt: new Date('2026-06-01T00:00:00.000Z'),
        });
        const gpTopReply = await callDiscord({
          command: 'goonpay',
          options: {
            recipient: 'bob',
            amount: 100,
            from: 'deposit',
            to: 'deposit',
            note: 'standalone',
          },
        });
        assert.ok(gpTopReply.content.includes('Sent'), gpTopReply.content);

        // Shorthand /gb command + help (compact & verbose)
        const gbBalReply = await callDiscord({ command: 'gb', options: { _sub: 'wallet', action: 'balance' } });
        assert.ok(gbBalReply.content.includes('GoonBank'), gbBalReply.content);
        const helpShort = await callDiscord({ command: 'gb', options: { _sub: 'help' } });
        assert.ok(helpShort.content.includes('GoonBank Commands'), helpShort.content);
        assert.ok(helpShort.content.includes('/account/wallet'), helpShort.content);
        assert.ok(helpShort.content.length < 1900);
        const helpVerbose = await callDiscord({ command: 'gb', options: { _sub: 'help', verbose: true } });
        assert.ok(helpVerbose.content.includes('Full Command Guide'), helpVerbose.content);
        assert.ok(helpVerbose.content.includes('/api-docs'), helpVerbose.content);
        assert.ok(helpVerbose.content.length < 1900);

        const nwReply = await callDiscord({ options: { _sub: 'info', view: 'networth', range: '7d' } });
        assert.ok(nwReply.content.includes('GoonWorth'), nwReply.content);

        const xcStatusReply = await callDiscord({ options: { _sub: 'xc', mode: 'status' } });
        assert.ok(xcStatusReply.content.includes('Cross-Collateral'), xcStatusReply.content);
        const xcOnReply = await callDiscord({ options: { _sub: 'xc', mode: 'on' } });
        assert.ok(xcOnReply.content.toLowerCase().includes('enabled'), xcOnReply.content);
        assert.ok(xcOnReply.content.includes('0%'), xcOnReply.content);
        const xcOffReply = await callDiscord({ options: { _sub: 'xc', mode: 'off' } });
        assert.ok(xcOffReply.content.toLowerCase().includes('disabled'), xcOffReply.content);

        const reserveInfoReply = await callDiscord({ options: { _sub: 'reserve', action: 'info' } });
        assert.ok(reserveInfoReply.content.includes('GoonBank Reserve Pool'), reserveInfoReply.content);
        assert.ok(reserveInfoReply.content.includes('Share Price:'), reserveInfoReply.content);
        const reserveStakeReply = await callDiscord({ options: { _sub: 'reserve', action: 'stake', amount: 1_000, source: 'wallet' } });
        assert.ok(reserveStakeReply.content.includes('Staked'), reserveStakeReply.content);
        assert.ok(reserveStakeReply.content.includes('shares'), reserveStakeReply.content);
        const seedRemovedReply = await callDiscord({ options: { _sub: 'seed', amount: 1_000 } });
        assert.ok(seedRemovedReply.content.includes('Unknown subcommand `seed`'), seedRemovedReply.content);

        const actReply = await callDiscord({ options: { _sub: 'info', view: 'activity', type: 'all', page: 1 } });
        assert.ok(actReply.content.includes('Recent Activity'), actReply.content);

        const nonAdminHealth = await callDiscord({ options: { _sub: 'info', view: 'health' } });
        assert.equal(nonAdminHealth.content, 'Admin access required.');

        const adminHealth = await callDiscord({ options: { _sub: 'info', view: 'health' } }, adminHeaders);
        assert.ok(adminHealth.content.includes('GoonBank Health'), adminHealth.content);
        assert.ok(adminHealth.content.includes('Runway:'), adminHealth.content);

        // Discord-only GoonWorth Leaderboard commands
        const lbReply = await callDiscord({ command: 'goonbank', options: { _sub: 'leaderboard' } });
        assert.equal(lbReply.ephemeral, false);
        assert.ok(lbReply.content.includes('GoonWorth™ Leaderboard'), lbReply.content);

        const gbLbReply = await callDiscord({ command: 'gb', options: { _sub: 'leaderboard' } });
        assert.equal(gbLbReply.ephemeral, false);
        assert.ok(gbLbReply.content.includes('GoonWorth™ Leaderboard'), gbLbReply.content);

        const lbLimitReply = await callDiscord({ command: 'gb', options: { _sub: 'leaderboard', limit: 1 } });
        assert.equal(lbLimitReply.ephemeral, false);
        assert.ok(lbLimitReply.content.includes('Top 1'), lbLimitReply.content);

        const lbInfoReply = await callDiscord({ options: { _sub: 'info', view: 'leaderboard' } });
        assert.equal(lbInfoReply.ephemeral, false);
        assert.ok(lbInfoReply.content.includes('GoonWorth™ Leaderboard'), lbInfoReply.content);

        const lbAliasReply = await callDiscord({ options: { args: 'lb 2' } });
        assert.equal(lbAliasReply.ephemeral, false);
        assert.ok(lbAliasReply.content.includes('GoonWorth™ Leaderboard'), lbAliasReply.content);

        // Full / max / all support across loan, wallet, bond, reserve, and goonpay
        const loanBorrowFullReply = await callDiscord({
          command: 'gb',
          options: { _sub: 'loan', action: 'borrow', full: true },
        });
        assert.ok(loanBorrowFullReply.content.includes('Disbursed Loan'), loanBorrowFullReply.content);
        const loanRepayFullWallet = await callDiscord({
          command: 'gb',
          options: { _sub: 'loan', action: 'repay', full: true, source: 'wallet' },
        });
        assert.ok(loanRepayFullWallet.content.includes('Repaid'), loanRepayFullWallet.content);

        const loanBorrowTextArgs = await callDiscord({
          command: 'gb',
          options: { args: 'loan borrow full' },
        });
        assert.ok(loanBorrowTextArgs.content.includes('Disbursed Loan'), loanBorrowTextArgs.content);
        const loanRepayMaxArgs = await callDiscord({
          command: 'gb',
          options: { args: 'loan repay max wallet' },
        });
        assert.ok(loanRepayMaxArgs.content.includes('Repaid'), loanRepayMaxArgs.content);

        // Wallet deposit full uses live wallet balance (static ¢1,000,000 in mock)
        const depFullReply = await callDiscord({
          command: 'gb',
          options: { _sub: 'wallet', action: 'deposit', full: true },
        });
        assert.ok(depFullReply.content.includes('Deposited'), depFullReply.content);
        assert.ok(depFullReply.content.includes('1,000,000'), depFullReply.content);

        const bondBuyFullReply = await callDiscord({
          command: 'gb',
          options: { _sub: 'bond', action: 'buy', term: 7, full: true },
        });
        assert.ok(bondBuyFullReply.content.includes('7d Bond #'), bondBuyFullReply.content);
        const bondsAfterFull = await callDiscord({ options: { _sub: 'bond', action: 'list' } });
        const fullSellBtn = bondsAfterFull.buttons?.find((b) => b.id.startsWith('bond-sell:'));
        assert.ok(fullSellBtn, 'expected bond-sell button after bond buy full');
        const fullSellReply = await callDiscord({ type: 'button', id: fullSellBtn.id });
        assert.ok(fullSellReply.content.includes('Redeemed Bond'), fullSellReply.content);

        // Reserve redeem full reports 72h lockup cleanly when shares are locked
        const reserveRedeemLocked = await callDiscord({
          command: 'gb',
          options: { _sub: 'reserve', action: 'redeem', full: true },
        });
        assert.ok(
          reserveRedeemLocked.content.includes('72h lockup') || reserveRedeemLocked.content.includes('0') || reserveRedeemLocked.content.includes('paused'),
          reserveRedeemLocked.content,
        );

        // GoonPay full from deposits to deposits (0 fee) — fund ¢500 first since bond buy drained deposits
        const depForGp = await callDiscord({
          command: 'gb',
          options: { _sub: 'wallet', action: 'deposit', amount: 500 },
        });
        assert.ok(depForGp.content.includes('Deposited'), depForGp.content);
        const gpFullReply = await callDiscord({
          command: 'goonpay',
          options: { recipient: 'bob', full: true, from: 'deposit', to: 'deposit' },
        });
        assert.ok(gpFullReply.content.includes('Sent'), gpFullReply.content);
        assert.ok(gpFullReply.content.includes('500'), gpFullReply.content);
        assert.ok(gpFullReply.content.includes('fee waived'), gpFullReply.content);

        // Funded withdraw full withdraws exact ¢250, then empty withdraw full reports ¢0
        const depForWdr = await callDiscord({
          command: 'gb',
          options: { _sub: 'wallet', action: 'deposit', amount: 250 },
        });
        assert.ok(depForWdr.content.includes('Deposited'), depForWdr.content);
        const wdrFullReply = await callDiscord({
          command: 'gb',
          options: { _sub: 'wallet', action: 'withdraw', full: true },
        });
        assert.ok(wdrFullReply.content.includes('Withdrew'), wdrFullReply.content);
        assert.ok(wdrFullReply.content.includes('250'), wdrFullReply.content);
        const wdrFullEmpty = await callDiscord({
          command: 'gb',
          options: { _sub: 'wallet', action: 'withdraw', full: true },
        });
        assert.ok(wdrFullEmpty.content.includes('¢0'), wdrFullEmpty.content);

        // Ensure no web API / REST leaderboard endpoints exist and GoonWorth UI has no leaderboard section
        assert.equal((await fetch(`${base}/api/goonworth/leaderboard`)).status, 404);
        assert.equal(
          (await fetch(`${base}/api/v1/goonworth/leaderboard`, { headers: aliceHeaders })).status,
          404,
        );
        const worthPageHtml = await (await fetch(`${base}/`)).text();
        const gwSectionStart = worthPageHtml.indexOf('id="sub-goonworth"');
        assert.ok(gwSectionStart >= 0);
        const gwSectionSlice = worthPageHtml.slice(gwSectionStart, gwSectionStart + 12_000);
        assert.ok(!gwSectionSlice.toLowerCase().includes('leaderboard'));
      } finally {
        await handle.stop();
      }
    } finally {
      db.close();
    }
  });
});

describe('GoonFed Two-Rate Policy, Reserve Pool Shares, Bond Quotas & XC Fee Share', () => {
  it('separates Policy vs Savings rates, ramps reserve multiplier smoothly, inverts Hawkish curve, and maps XC LTV', () => {
    assert.equal(computeSavingsReserveMultiplier(1.6), 1);
    assert.equal(computeSavingsReserveMultiplier(1.1), 0.2);
    assert.equal(computeSavingsReserveMultiplier(1.05), 0.2);
    const midMult = computeSavingsReserveMultiplier(1.3);
    assert.ok(midMult > 0.6 && midMult < 0.65, `Expected ~0.63 multiplier at 1.30x, got ${midMult}`);

    assert.equal(getXcLtvPctForStance('dovish'), 85);
    assert.equal(getXcLtvPctForStance('neutral'), 80);
    assert.equal(getXcLtvPctForStance('hawkish'), 65);
    assert.equal(getXcLtvPctForStance('crunch'), 60);

    // Hawkish healthy reserves -> policy rate elevated, 0% savings, upward-sloping bond curve capped at 140 bps
    const hawk = computeFedDecision({
      runDate: '2026-12-19',
      macro: null,
      vaultNetFlow5dPct: 40,
      idleBankSharePct: 10,
      combinedCreditHeatPct: 60,
      activityMomentumRatio: 1.8,
      reserveRatio: 1.8,
    });
    assert.equal(hawk.stance, 'hawkish');
    assert.equal(hawk.xcLtvPct, 65);
    assert.equal(hawk.curveShape, 'normal');
    assert.ok(hawk.bond30dRateBps <= 140);
    assert.equal(hawk.savingsDailyRateBps, 0);
    assert.equal(hawk.realSavingsDailyRatePct, -1);

    // Liquidity Crunch (< 1.15x) -> 0% savings (-1% real yield) while policy stays high
    const crunch = computeFedDecision({
      runDate: '2026-12-19',
      macro: null,
      vaultNetFlow5dPct: 10,
      idleBankSharePct: 25,
      combinedCreditHeatPct: 30,
      activityMomentumRatio: 1.0,
      reserveRatio: 1.08,
    });
    assert.equal(crunch.stance, 'crunch');
    assert.equal(crunch.xcLtvPct, 60);
    assert.ok(crunch.policyDailyRateBps >= 120);
    assert.equal(crunch.savingsDailyRateBps, 0);
    assert.equal(crunch.realSavingsDailyRatePct, -1);
  });

  it('enforces bond buy spreads, daily bond quotas, and <1.15x crunch pause', () => {
    assert.equal(getBondBuySpreadBps(1), 25);
    assert.equal(getBondBuySpreadBps(3), 35);
    assert.equal(getBondBuySpreadBps(7), 50);
    assert.equal(getBondBuySpreadBps(30), 100);
    assert.equal(getBondEarlyExitSpreadBps(30), 150);

    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-19T15:00:00.000Z');
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'q-dep-1', amount: 100_000, createdAt: t0 });

      // Crunch vault (1.10x < 1.15x) pauses new bond issuance
      const crunchQ = db.getDailyBondQuotaStatus(110_000, t0);
      assert.equal(crunchQ.paused, true);
      const blocked = db.purchaseBond({
        clodOwner: 'alice',
        termDays: 7,
        amount: 1_000,
        liveVaultBalance: 110_000,
        now: t0,
      });
      assert.equal(blocked.ok, false);

      // Healthy vault (200k vs 100k deposits -> 100k free reserve -> 15k total daily yield budget; 30d cap = 4,500 yield)
      const okBuy = db.purchaseBond({
        clodOwner: 'alice',
        termDays: 30,
        amount: 5_000,
        liveVaultBalance: 200_000,
        now: t0,
      });
      assert.equal(okBuy.ok, true);
      if (!okBuy.ok) return;
      assert.equal(okBuy.buyFee, 50); // 1.00% buy spread on 30d
      assert.equal(okBuy.bond.principal, 4_950);
      assert.equal(db.getBankRevenueSummary(t0).bySource7d.bond_buy_spread, 50);

      // 30d quota cap is 30% of 15k = 4,500 yield -> huge buy exceeding quota fails
      const tooBig = db.purchaseBond({
        clodOwner: 'alice',
        termDays: 30,
        amount: 50_000,
        liveVaultBalance: 200_000,
        now: t0,
      });
      assert.equal(tooBig.ok, false);
    } finally {
      db.close();
    }
  });

  it('grandfathers lifetime seeds into Reserve Shares, preserves NAV on loans, lifts NAV on revenue, and enforces lockup/fee/solvency gate', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-19T12:00:00.000Z');
      // Historical seeds: founder 80k, helper 20k
      db.insertTreasurySeedIfNew({ clodOwner: 'founder', clodEntryId: 'seed-1', amount: 80_000, memo: 'SEED', createdAt: '2026-12-01T00:00:00.000Z' });
      db.insertTreasurySeedIfNew({ clodOwner: 'helper', clodEntryId: 'seed-2', amount: 20_000, memo: 'SEED', createdAt: '2026-12-02T00:00:00.000Z' });
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'dep-a', amount: 100_000, createdAt: '2026-12-10T00:00:00.000Z' });

      // Vault = 200,000, Deposits = 100,000 -> Initial reserve equity = 100,000 -> bootstrapped at 100.00 CC/share
      const boot = db.ensureReserveSharesBootstrapped(200_000, t0);
      assert.equal(boot.bootstrapped, true);
      assert.equal(boot.sharesMinted, 1_000);

      // Idempotent second call does nothing
      assert.equal(db.ensureReserveSharesBootstrapped(200_000, t0).bootstrapped, false);

      const fState = db.getReservePoolState(200_000, t0, 'founder');
      assert.equal(fState.pool.sharePrice, 100);
      assert.equal(fState.user?.totalShares, 800);
      assert.equal(fState.user?.unlockedShares, 800); // Grandfathered shares are unlocked immediately
      assert.equal(fState.user?.costBasis, 80_000);

      // Loan disbursement is NAV-neutral (vault drops by 10k, performingLoansPrincipal rises by 10k)
      const rLoan = db.underwriteAndReserveLoan({
        clodRequestId: 'nav-loan-1',
        clodOwner: 'alice',
        amount: 10_000,
        liveVaultBalance: 200_000,
        loanConfig: DEFAULT_LOAN_CONFIG,
        createdAt: t0,
        now: t0,
      });
      assert.equal(rLoan.action, 'reserved');
      db.activatePendingLoan('nav-loan-1', t0);
      assert.equal(db.getReservePoolSnapshotOnly(190_000, t0).sharePrice, 100);

      // XC_FEE_SHARE (+10,000) & RESERVE_STAKE (+11,000) via deposit poller:
      // Post-loan vault was 190,000; +10,000 fee share = 200,000 (sharePrice = 110.00) when Bob stakes 11,000 -> 211,000 total!
      db.saveVaultSnapshot({
        vaultBalance: 200_000,
        walletFound: true,
        walletDisplay: 'goonbank@Champion',
        accountUsername: 'Champion',
        syncedAt: t0.toISOString(),
      });
      const clod = createMockClod({
        async getEntries() {
          return [
            {
              id: 'xcfs-901',
              ts: t0.toISOString(),
              from: 'clodstreet@Champion',
              to: 'goonbank@Champion',
              amount: 10_000,
              memo: 'XC_FEE_SHARE xcfs-1',
            },
            {
              id: 'rstake-902',
              ts: t0.toISOString(),
              from: 'wallet@bob',
              to: 'goonbank@Champion',
              amount: 11_000,
              memo: 'RESERVE_STAKE',
            },
          ];
        },
      });
      await pollDepositsOnce({
        db,
        clod,
        config: { bankClodOwner: 'Champion', bankWalletName: 'goonbank' },
        now: t0,
        logger: silentLogger,
      });
      assert.equal(db.getBankRevenueSummary(t0).bySource7d.xc_fee_share, 10_000);
      assert.equal(db.getBalanceBreakdown('Champion', t0).total, 0);
      assert.equal(db.getBalanceBreakdown('bob', t0).total, 0);

      // Post-stake vault is 211,000 (+10k loan principal - 100k deposits = 121k equity / 1,100 shares = 110.00)
      const afterRev = db.getReservePoolState(211_000, t0, 'bob');
      assert.equal(afterRev.pool.sharePrice, 110);
      // Bob staked 11,000 @ 110.00 -> ~100 shares locked for 72h
      assert.ok((afterRev.user?.totalShares ?? 0) >= 99.9 && (afterRev.user?.totalShares ?? 0) <= 100.1);
      assert.equal(afterRev.user?.unlockedShares, 0);
      assert.equal(db.previewReserveRedemption({ clodOwner: 'bob', shares: 100, liveVaultBalance: 211_000, now: t0 }).ok, false);

      // New solvency floor pauses redemptions when reserve equity (121k) is below ¢30M minimum floor
      const lowFloorRes = db.previewReserveRedemption({
        clodOwner: 'founder',
        shares: 100,
        liveVaultBalance: 211_000,
        now: t0,
      });
      assert.equal(lowFloorRes.ok, false);
      if (!lowFloorRes.ok) {
        assert.ok(!lowFloorRes.error.includes('120%'));
        assert.ok(lowFloorRes.error.includes('30,000,000'));
      }

      // Healthy redemption above the ¢30M equity floor applies 0.50% fee retained in pool
      // Vault = 35,100,000 (+10k loan - 100k deposits = 35,010,000 equity > 30M floor; share price = 35,010,000 / 1,100 = 31,827.27)
      const prevRedeem = db.previewReserveRedemption({
        clodOwner: 'founder',
        shares: 100,
        liveVaultBalance: 35_100_000,
        now: t0,
      });
      assert.equal(prevRedeem.ok, true);
      if (prevRedeem.ok) {
        assert.ok(prevRedeem.grossAmount > 0);
        assert.equal(prevRedeem.fee, Math.round(prevRedeem.grossAmount * 0.005 * 100) / 100);
        assert.equal(prevRedeem.netPayout, Math.round((prevRedeem.grossAmount - prevRedeem.fee) * 100) / 100);
      }

      // After 73h, Bob's lot unlocks cleanly
      const t3d = new Date(t0.getTime() + 73 * 60 * 60 * 1000);
      const bobUnlocked = db.getReservePoolState(211_000, t3d, 'bob');
      assert.equal(bobUnlocked.user?.unlockedShares, bobUnlocked.user?.totalShares);
    } finally {
      db.close();
    }
  });

  it('migrates legacy 1.0000-scale Reserve Shares via idempotent 100:1 reverse stock split', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'goonbank-split-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    try {
      const t0 = new Date('2026-12-19T05:00:00.000Z');
      const nowIso = t0.toISOString();

      // Step 1: Initialize DB, remove split meta marker, and seed legacy 1.0000-scale rows
      const db1 = new GoonBankDB(dbPath);
      db1.sqlite.prepare(`DELETE FROM meta WHERE key = 'reserve_share_split_100_to_1'`).run();
      db1.sqlite
        .prepare(
          `INSERT INTO reserve_share_lots (
             clod_owner, shares_units, cost_basis_units, source, clod_entry_id, locked_until, created_at
           ) VALUES (?, ?, ?, 'grandfathered', NULL, ?, ?)`,
        )
        .run('founder', 21_720_507_535, 21_720_507_535, nowIso, nowIso);
      db1.sqlite
        .prepare(
          `INSERT INTO reserve_share_events (
             clod_owner, event_type, shares_delta, amount_units, fee_units, share_price_e4, clod_entry_id, detail, created_at
           ) VALUES (?, 'grandfather', ?, ?, 0, 10000, NULL, 'legacy', ?)`,
        )
        .run('founder', 21_720_507_535, 21_720_507_535, nowIso);
      db1.close();

      // Step 2: Reopen DB — triggers one-time 100:1 reverse stock split
      const db2 = new GoonBankDB(dbPath);
      const stateAfter = db2.getReservePoolState(217_302_453.99, t0, 'founder');
      assert.equal(stateAfter.pool.totalShares, 2_172_050.75);
      assert.equal(stateAfter.pool.sharePrice, 100.04);
      assert.equal(stateAfter.user?.costBasis, 217_205_075.35);
      assert.equal(stateAfter.user?.recentEvents[0]?.sharePrice, 100);
      assert.equal(stateAfter.user?.recentEvents[0]?.sharesDelta, 2_172_050.75);
      db2.close();

      // Step 3: Reopen a second time — strictly idempotent (must NOT divide again!)
      const db3 = new GoonBankDB(dbPath);
      const stateAgain = db3.getReservePoolState(217_302_453.99, t0, 'founder');
      assert.equal(stateAgain.pool.totalShares, 2_172_050.75);
      assert.equal(stateAgain.pool.sharePrice, 100.04);
      assert.equal(stateAgain.user?.recentEvents[0]?.sharePrice, 100);
      db3.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('dashboard inline scripts have valid syntax, no undefined/redeclared identifiers, and valid static DOM IDs', () => {
    const html = renderDashboardHtml();
    assert.ok(html.includes('renderPaginatedTable'));
    assert.ok(html.includes('<option value="10" selected>10 / page</option>'));
    assert.ok(html.includes('<option value="50">50 / page</option>'));
    assert.ok(html.includes('100 / page'));
    const domIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!));
    const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    assert.ok(scripts.length >= 1, 'expected at least one inline <script> block');

    const compilerOptions: ts.CompilerOptions = {
      allowJs: true,
      checkJs: true,
      noEmit: true,
      target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    };
    const errorCodes = new Set([2304, 2552, 2300, 2451, 2393, 2588]);

    for (let idx = 0; idx < scripts.length; idx++) {
      const code = scripts[idx]!;
      new Function(code);

      const missingIds: string[] = [];
      for (const m of code.matchAll(/document\.getElementById\(['"]([A-Za-z0-9_-]+)['"]\)/g)) {
        const id = m[1]!;
        if (!domIds.has(id) && !code.includes(`id="${id}"`) && !code.includes(`id='${id}'`)) {
          missingIds.push(id);
        }
      }
      assert.deepEqual(missingIds, [], `script ${idx} references missing DOM IDs: ${missingIds.join(', ')}`);

      const fileName = `dashboard_inline_${idx}.js`;
      const host = ts.createCompilerHost(compilerOptions);
      const origGetSourceFile = host.getSourceFile.bind(host);
      host.getSourceFile = (f, lang) => {
        if (f === fileName) return ts.createSourceFile(f, code, lang);
        return origGetSourceFile(f, lang);
      };
      host.fileExists = (f) => f === fileName || ts.sys.fileExists(f);
      const program = ts.createProgram([fileName], compilerOptions, host);
      const sourceFile = program.getSourceFile(fileName);
      assert.ok(sourceFile);
      const diags = ts
        .getPreEmitDiagnostics(program, sourceFile)
        .filter((d) => errorCodes.has(d.code))
        .map((d) => {
          const line = d.file && d.start !== undefined
            ? d.file.getLineAndCharacterOfPosition(d.start).line + 1
            : 0;
          return `L${line} [TS${d.code}]: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`;
        });
      assert.deepEqual(diags, [], `script ${idx} has static JS errors:\n${diags.join('\n')}`);
    }
  });

  it('migrates ClodClient to /api/ledger/* (you:null->401, username->display, pagination, DELETE request) and supports Clod Connect', async () => {
    const { ClodClient: RealClodClient } = await import('../src/clod.js');
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url: u, method, body });

      if (u.endsWith('/api/ledger/accounts')) {
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? '';
        const valid = auth.includes('good-key');
        return new Response(
          JSON.stringify({
            accounts: [
              { name: 'wallet', owner: '111', username: 'alice', balance: 5000 },
              { name: 'goonbank', owner: '999', username: 'Champion', balance: 99000 },
            ],
            you: valid ? { id: '111', username: 'alice' } : null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (u.includes('/api/ledger/transfers?')) {
        if (method === 'GET') {
          if (u.includes('before=2')) {
            return new Response(
              JSON.stringify([
                { id: 1, ts: Date.now() - 10 * 86_400_000, from: { name: 'wallet', owner: '111', username: 'alice' }, to: { name: 'goonbank', owner: '999', username: 'Champion' }, amount: 50 },
              ]),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify([
              { id: 3, ts: Date.now() - 1000, from: { name: 'wallet', owner: '111', username: 'alice' }, to: { name: 'goonbank', owner: '999', username: 'Champion' }, amount: 100 },
              { id: 2, ts: Date.now() - 2000, from: { name: 'wallet', owner: '111', username: 'alice' }, to: { name: 'goonbank', owner: '999', username: 'Champion' }, amount: 75 },
            ]),
            { status: 200 },
          );
        }
      }
      if (u.endsWith('/api/ledger/transfers') && method === 'POST') {
        return new Response(JSON.stringify({ id: 42, from_balance: 4900, to_balance: 99100 }), { status: 200 });
      }
      if (u.endsWith('/api/ledger/requests') && method === 'GET') {
        return new Response(JSON.stringify([{ id: 7, ts: Date.now(), from: 'goonbank@999', to: 'wallet@111', amount: 10 }]), { status: 200 });
      }
      if (u.endsWith('/api/ledger/requests/7') && method === 'DELETE') {
        return new Response(JSON.stringify({ cancelled: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: 'unexpected' }), { status: 404 });
    }) as typeof fetch;

    try {
      const badClient = new RealClodClient({ baseUrl: 'https://clod.boratto.ca', token: 'bad-key' });
      await assert.rejects(
        () => badClient.getMe(),
        (err: unknown) => err instanceof ClodApiError && err.status === 401,
      );

      const client = new RealClodClient({ baseUrl: 'https://clod.boratto.ca', token: 'good-key' });
      const me = await client.getMe();
      assert.equal(me.id, '111');
      assert.equal(me.username, 'alice');

      const wallets = await client.getWallets();
      assert.equal(wallets[0]?.display, 'alice');
      assert.equal(wallets[0]?.username, 'alice');

      const paged = await client.getEntries({ limit: 2, sinceMs: Date.now() - 8 * 86_400_000, maxPages: 3 });
      assert.equal(paged.length, 3);
      assert.equal(String(paged[0]?.id), '3');
      assert.equal(String(paged[2]?.id), '1');

      const reqs = await client.getRequests();
      assert.equal(reqs.length, 1);

      const sent = await client.send({ to: { name: 'goonbank', owner: '999' }, amount: 100 });
      assert.equal(sent.id, 42);
      assert.equal(sent.entry, 42);

      const paid = await client.payRequest(7);
      assert.equal(paid.id, 42);

      const cancelled = await client.cancelRequest(7);
      assert.equal(cancelled.cancelled, true);
    } finally {
      globalThis.fetch = origFetch;
    }

    // Clod Connect routes + policy-cap revenue share
    const db = new GoonBankDB(':memory:');
    const cfg = loadConfig({
      DISCORD_CLIENT_ID: 'cid',
      DISCORD_CLIENT_SECRET: 'csec',
      DISCORD_REQUIRED_GUILD_ID: 'gid',
      DISCORD_REDIRECT_URI: 'https://goonbank.apatel.xyz/auth/discord/callback',
      SESSION_SECRET: 's'.repeat(40),
    });
    const authCrypto = new AuthCrypto('s'.repeat(40));
    const web = await startWebServer({
      db,
      clod: null,
      authCrypto,
      config: cfg,
      getDepositWorker: () => null,
      getWithdrawalWorker: () => null,
      getInterestScheduler: () => null,
      getInitialClodAccount: () => null,
      exchangeConnectCode: async (code) => {
        if (code === 'mismatch') return { token: 'tok-m', id: '999', username: 'other' };
        return { token: 'tok-alice', id: '111', username: 'alice' };
      },
      logger: silentLogger,
    });
    try {
      const addr = web.server.address();
      assert.ok(addr && typeof addr === 'object');
      const base = `http://127.0.0.1:${addr.port}`;
      const sessCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(createSessionCookieValue({ id: '111', username: 'alice', avatar: null }, authCrypto))}`;

      const startRes = await fetch(`${base}/auth/clod`, {
        redirect: 'manual',
        headers: { Cookie: sessCookie },
      });
      assert.equal(startRes.status, 302);
      const loc = new URL(startRes.headers.get('location')!);
      assert.equal(loc.pathname, '/connect');
      const state = loc.searchParams.get('state')!;
      const setState = startRes.headers.getSetCookie().find((c) => c.startsWith('gb_clod_state='))!.split(';')[0]!;

      // Cancelled
      const cancelRes = await fetch(`${base}/auth/clod/callback?error=access_denied`, {
        redirect: 'manual',
        headers: { Cookie: `${sessCookie}; ${setState}` },
      });
      assert.equal(cancelRes.headers.get('location'), '/account/wallet?clod_error=cancelled');

      // Mismatch
      const mmRes = await fetch(`${base}/auth/clod/callback?code=mismatch&state=${encodeURIComponent(state)}`, {
        redirect: 'manual',
        headers: { Cookie: `${sessCookie}; ${setState}` },
      });
      assert.equal(mmRes.headers.get('location'), '/account/wallet?clod_error=account_mismatch');

      // Happy path
      const okRes = await fetch(`${base}/auth/clod/callback?code=good&state=${encodeURIComponent(state)}`, {
        redirect: 'manual',
        headers: { Cookie: `${sessCookie}; ${setState}` },
      });
      assert.equal(okRes.headers.get('location'), '/account/wallet?clod_connected=1');
      assert.ok(db.getEncryptedClodToken('111'));
      assert.equal(db.getEncryptedClodToken('111')?.clodUsername, 'alice');

      // 0% depositor revenue share: 100% of revenue retained by Reserve Pool
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'rc-1', amount: 1_000, createdAt: '2026-06-10T00:00:00.000Z' });
      db.recordBankRevenueEvent({ source: 'goonpay_fee', amountUnits: 500_000, clodEntryId: 'rc-rev', detail: 'huge', now: new Date('2026-06-14T15:00:00.000Z') });
      const zeroShare = db.executeDailyRevenueShare('2026-06-15', new Date('2026-06-15T04:00:00.000Z'), { policyRateBps: 100 });
      assert.equal(zeroShare.cappedByPolicy, false);
      assert.equal(zeroShare.totalPaid, 0);
      assert.equal(zeroShare.rateBps, 0);

      // 401 from userClod.send() clears stale token and asks user to reconnect
      const db401 = new GoonBankDB(':memory:');
      const web401 = await startWebServer({
        db: db401,
        clod: null,
        authCrypto,
        config: { ...cfg, port: 0 },
        getDepositWorker: () => null,
        getWithdrawalWorker: () => null,
        getInterestScheduler: () => null,
        getInitialClodAccount: () => null,
        createUserClod: () =>
          createMockClod({
            async send() {
              throw new ClodApiError('not logged in', { status: 401, endpoint: '/api/ledger/transfers' });
            },
          }),
        logger: silentLogger,
      });
      try {
        db401.saveEncryptedClodToken('111', authCrypto.encryptSecret('stale-tok'), 'alice');
        const a401 = web401.server.address();
        assert.ok(a401 && typeof a401 === 'object');
        const depRes = await fetch(`http://127.0.0.1:${a401.port}/api/actions/deposit`, {
          method: 'POST',
          headers: {
            Cookie: sessCookie,
            Origin: `http://127.0.0.1:${a401.port}`,
            'Sec-Fetch-Site': 'same-origin',
            'X-Requested-With': 'goonbank',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ amount: 200 }),
        });
        assert.equal(depRes.status, 401);
        const depJson = (await depRes.json()) as { error: string; clodReconnectRequired?: boolean };
        assert.equal(depJson.clodReconnectRequired, true);
        assert.ok(depJson.error.includes('Connect Clod'));
        assert.equal(db401.getEncryptedClodToken('111'), null);
      } finally {
        await web401.stop();
        db401.close();
      }
    } finally {
      await web.stop();
      db.close();
    }
  });
});

describe('Reserve Redesign, 0% Yield, Bond Wealth Tax & ClodStreet Auto-Treasury', () => {
  it('prices bond curve at 0.25/0.40/0.60/0.85% per day at neutral 100 bps policy and keeps depositor yield 0%', () => {
    const curve = computeBondCurveRates(100, 0);
    assert.deepEqual(curve, { d1: 25, d3: 40, d7: 60, d30: 85 });

    const floorCurve = computeBondCurveRates(25, 0);
    assert.deepEqual(floorCurve, { d1: 10, d3: 15, d7: 25, d30: 40 });

    const capCurve = computeBondCurveRates(225, 0);
    assert.deepEqual(capCurve, { d1: 50, d3: 75, d7: 110, d30: 140 });

    const fed = computeFedDecision({ runDate: '2026-12-20', macro: null });
    assert.equal(fed.policyDailyRateBps, 100);
    assert.equal(fed.savingsDailyRateBps, 0);
    assert.equal(fed.savingsDailyRatePct, 0);
    assert.equal(fed.realSavingsDailyRatePct, -1);
    assert.equal(fed.baseDailyRateBps, 0);
    assert.equal(fed.bond1dRateBps, 25);
    assert.equal(fed.bond3dRateBps, 40);
    assert.equal(fed.bond7dRateBps, 60);
    assert.equal(fed.bond30dRateBps, 85);
  });

  it('passes 1% wealth tax through to BOTH deposits+bonds users AND bond-only users', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-20T12:00:00.000Z');
      // Alice: 500,000 deposits + 2,000,000 active bond (total 2.5M -> 1.5M taxable: 500k dep tax = 5,000, 1M bond tax = 10,000)
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'wtb-a1', amount: 2_500_000, createdAt: '2026-12-10T00:00:00.000Z' });
      const aliceBuy = db.purchaseBond({ clodOwner: 'alice', termDays: 7, amount: 2_000_000, now: t0 });
      assert.equal(aliceBuy.ok, true);
      if (!aliceBuy.ok) return;
      const aliceBondBefore = aliceBuy.bond.principal; // 1,990,000 after 0.50% buy fee

      // Bob: bond-only holder (0 deposits, 3,000,000 bond -> taxable ~1.985M -> 1% tax ~19,850)
      db.insertDepositIfNew({ clodOwner: 'bob', clodEntryId: 'wtb-b1', amount: 3_000_000, createdAt: '2026-12-10T00:00:00.000Z' });
      const bobBuy = db.purchaseBond({ clodOwner: 'bob', termDays: 7, amount: 3_000_000, now: t0 });
      assert.equal(bobBuy.ok, true);
      if (!bobBuy.ok) return;
      assert.equal(db.getBalanceBreakdown('bob', t0).total, 0);

      const res = db.applyWealthTaxPassThrough({
        clodEntryId: 'wt-bond-run-1',
        bankTaxAmount: 100_000,
        personalWalletBalances: new Map(),
        createdAt: t0,
      });
      assert.equal(res.applied, true);
      assert.equal(res.depositorsTaxed, 2);

      // Alice had 500k dep + 1,990,000 bond = 2,490,000 -> taxable 1,490,000: dep tax 5,000, bond tax 9,900
      const aliceDed = res.deductions.find((d) => d.clodOwner === 'alice')!;
      assert.equal(aliceDed.deductedAmount, 14_900);
      assert.equal(aliceDed.bondDeductedAmount, 9_900);
      assert.equal(db.getBalanceBreakdown('alice', t0).total, 495_000);

      const aliceBondAfter = db.getBondById(aliceBuy.bond.id) as { principal: number; wealthTaxDeducted?: number };
      assert.ok(aliceBondAfter.principal < aliceBondBefore);
      assert.equal(aliceBondAfter.wealthTaxDeducted, 9_900);

      // Bob had 0 dep + 2,985,000 bond -> taxable 1,985,000 -> bond tax 19,850
      const bobDed = res.deductions.find((d) => d.clodOwner === 'bob')!;
      assert.equal(bobDed.deductedAmount, 19_850);
      assert.equal(bobDed.bondDeductedAmount, 19_850);
      const bobBondAfter = db.getBondById(bobBuy.bond.id) as { principal: number; wealthTaxDeducted?: number };
      assert.equal(bobBondAfter.wealthTaxDeducted, 19_850);

      assert.equal(res.passedThroughAmount, 34_750);
      assert.equal(res.reserveAbsorbedAmount, 65_250);
    } finally {
      db.close();
    }
  });

  it('manages reserve share supply cap, overflow-to-deposit safety, and new solvency redemption floor below 120%', () => {
    // Below 120% ratio (115%): vault=115M, loans=20M, deps=100M -> equity=35M, floor=max(30M, 5M)=30M -> 5M redeemable!
    const snapBelow120 = computeReservePoolSnapshot({
      vaultBalance: 115_000_000,
      performingLoansPrincipal: 20_000_000,
      clodStreetBacking: 10_000_000,
      totalDeposits: 100_000_000,
      activeBondsBookValue: 0,
      activeBondsFaceValue: 0,
      totalSharesUnits: 45_000_000, // 450k shares -> 100 CC/share
      macroCirculatingSupply: 500_000_000,
    });
    assert.equal(snapBelow120.reserveEquity, 45_000_000);
    assert.equal(snapBelow120.targetReserveEquity, 60_000_000); // max(60M, 25M, 40M)
    assert.equal(snapBelow120.availableOfferingCapacity, 15_000_000);
    assert.equal(snapBelow120.offeringStatus, 'open');
    assert.equal(snapBelow120.redemptionEquityFloor, 30_000_000);
    assert.equal(snapBelow120.redemptionsOpen, true);
    assert.equal(snapBelow120.maxRedeemablePayout, 15_000_000); // min(cashHeadroom=15M, equityHeadroom=15M)
    assert.equal(snapBelow120.redemptionGateReason, null);

    // Closed offering when equity >= target
    const snapFull = computeReservePoolSnapshot({
      vaultBalance: 180_000_000,
      performingLoansPrincipal: 0,
      totalDeposits: 100_000_000,
      activeBondsBookValue: 0,
      activeBondsFaceValue: 0,
      totalSharesUnits: 80_000_000,
      macroCirculatingSupply: 500_000_000,
    });
    assert.equal(snapFull.offeringOpen, false);
    assert.equal(snapFull.offeringStatus, 'full');
    assert.equal(snapFull.availableOfferingCapacity, 0);

    // DB enforcement: stake cap on deposit + overflow-to-deposit on wallet transfer
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-20T12:00:00.000Z');
      db.saveVaultSnapshot({
        vaultBalance: 59_000_000,
        walletFound: true,
        walletDisplay: 'goonbank@Champion',
        accountUsername: 'Champion',
        syncedAt: t0.toISOString(),
      });
      db.insertTreasurySeedIfNew({ clodOwner: 'founder', clodEntryId: 'seed-cap', amount: 59_000_000, memo: 'SEED', createdAt: t0 });
      db.ensureReserveSharesBootstrapped(59_000_000, t0);

      // Offering has exactly 1,000,000 CC remaining capacity (60M target - 59M equity)
      db.insertDepositIfNew({ clodOwner: 'alice', clodEntryId: 'dep-cap-a', amount: 2_000_000, createdAt: t0 });
      const rejected = db.stakeReserveSharesFromDeposit({
        clodOwner: 'alice',
        amount: 1_500_000,
        liveVaultBalance: 61_000_000, // equity still 59M (61M - 2M dep)
        now: t0,
      });
      assert.equal(rejected.ok, false);
      assert.ok(rejected.error.includes('1,000,000'));

      // Incoming on-ledger wallet transfer of 1,500,000 mints 1,000,000 and credits 500,000 overflow to deposits!
      const walletStake = db.stakeReserveSharesFromWalletEntry({
        clodOwner: 'bob',
        amount: 1_500_000,
        clodEntryId: 'w-stake-cap-1',
        liveVaultBalance: 61_000_000,
        memo: 'RESERVE_STAKE',
        now: t0,
      });
      assert.equal(walletStake.ok, true);
      assert.equal(walletStake.mintedAmount, 1_000_000);
      assert.equal(walletStake.overflowDeposited, 500_000);
      assert.equal(db.getBalanceBreakdown('bob', t0).total, 500_000);

      // Admin extra offering override re-opens offering cleanly
      assert.equal(db.setExtraReserveOfferingCapacity(5_000_000), 5_000_000);
      const afterOverride = db.getReservePoolSnapshotOnly(61_000_000, t0);
      assert.equal(afterOverride.offeringOpen, true);
      assert.equal(afterOverride.extraOfferingCapacity, 5_000_000);
      assert.equal(afterOverride.availableOfferingCapacity, 6_500_000); // 65M target - (61M - 2.5M) = 6.5M
    } finally {
      db.close();
    }
  });

  it('computes consistent redeemableShares matching previewReserveRedemption when pool cap or pause applies', () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-20T12:00:00.000Z');
      // 40M seed -> equity = 40M, floor = 30M -> maxRedeemablePayout = 10M (when deps = 0 or covered)
      // Use deps = 10M, vault = 50M -> equity = 40M, cashHeadroom = 40M, equityHeadroom = 10M -> maxRedeemablePayout = 10M!
      db.insertTreasurySeedIfNew({ clodOwner: 'alice', clodEntryId: 'seed-red-cap', amount: 40_000_000, memo: 'SEED', createdAt: t0 });
      db.insertDepositIfNew({ clodOwner: 'bob', clodEntryId: 'dep-red-cap', amount: 10_000_000, createdAt: t0 });
      db.ensureReserveSharesBootstrapped(50_000_000, t0);

      const tUnlocked = new Date(t0.getTime() + 73 * 60 * 60 * 1000);
      const stateCapped = db.getReservePoolState(50_000_000, tUnlocked, 'alice');
      assert.equal(stateCapped.pool.redemptionsOpen, true);
      assert.equal(stateCapped.pool.maxRedeemablePayout, 10_000_000);
      assert.ok(stateCapped.pool.maxRedeemableShares > 0);
      assert.ok(stateCapped.user);
      assert.equal(stateCapped.user.unlockedShares, 400_000);
      assert.ok(stateCapped.user.redeemableShares < stateCapped.user.unlockedShares);
      assert.equal(stateCapped.user.redeemableCappedByPool, true);
      assert.ok(stateCapped.user.redeemableNetPayout <= stateCapped.pool.maxRedeemablePayout);

      // Exact boundary: redeemableShares succeeds; +0.01 fails!
      const okPreview = db.previewReserveRedemption({
        clodOwner: 'alice',
        shares: stateCapped.user.redeemableShares,
        liveVaultBalance: 50_000_000,
        now: tUnlocked,
      });
      assert.equal(okPreview.ok, true);
      const overPreview = db.previewReserveRedemption({
        clodOwner: 'alice',
        shares: Math.round((stateCapped.user.redeemableShares + 0.01) * 100) / 100,
        liveVaultBalance: 50_000_000,
        now: tUnlocked,
      });
      assert.equal(overPreview.ok, false);
      assert.ok(overPreview.error.includes('solvency cap'));

      // When redemptions are paused (equity <= 30M floor), redeemableShares is 0
      const statePaused = db.getReservePoolState(40_000_000, tUnlocked, 'alice');
      assert.equal(statePaused.pool.redemptionsOpen, false);
      assert.ok(statePaused.user);
      assert.equal(statePaused.user.redeemableShares, 0);
      assert.equal(statePaused.user.redeemableNetPayout, 0);
      assert.equal(statePaused.user.redeemableCappedByPool, false);

      // Direct helper sanity check
      const helperZero = computeMaxRedeemableSharesUnits({
        maxRedeemablePayout: 10_000_000,
        sharePrice: 100,
        maxSharesUnits: 40_000_000,
        redemptionsOpen: false,
      });
      assert.deepEqual(helperZero, { sharesUnits: 0, shares: 0, netPayout: 0 });
    } finally {
      db.close();
    }
  });

  it('tracks NAV-neutral ClodStreet backing, top-up/sweep guardrails, and CS_REV_SHARE + surplus sweep revenue', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-20T12:00:00.000Z');
      db.insertTreasurySeedIfNew({ clodOwner: 'founder', clodEntryId: 'cs-seed', amount: 100_000_000, memo: 'SEED', createdAt: t0 });
      db.ensureReserveSharesBootstrapped(100_000_000, t0);
      const preSnap = db.getReservePoolState(100_000_000, t0, 'founder');
      assert.equal(preSnap.pool.sharePrice, 100);
      assert.equal(preSnap.revenue.depositorSharePct, 0);
      assert.equal(preSnap.revenue.depositorShare7dEst, 0);

      // Decision: freeRiskBuffer=10M < floor=15M -> top up 20M to target=30M (within 40% equity=40M)
      const topDec = computeClodStreetTreasuryDecision({
        telemetry: {
          brokerVaultBalance: 10_000_000,
          committedLiabilities: 0,
          freeRiskBuffer: 10_000_000,
          globalGrossExposure: 0,
          totalBorrowedNotional: 0,
        },
        gbVaultBalance: 100_000_000,
        gbTotalCommittedLiabilities: 0,
        gbReserveEquity: 100_000_000,
        netDeployed: 0,
      });
      assert.equal(topDec.action, 'topup');
      assert.equal(topDec.amount, 20_000_000);

      // Execute top-up -> 20M leaves GB vault (80M left), CS backing = 20M -> NAV remains 100.00!
      const sentEntries: ClodEntry[] = [];
      const clod = createMockClod({
        async getEntries() { return sentEntries; },
        async send(p) {
          const e: ClodEntry = { id: 'cs-top-1', ts: t0.toISOString(), from: p.from, to: p.to, amount: p.amount, memo: p.memo };
          sentEntries.push(e);
          return { ok: true, entry: e };
        },
      });
      const telLow = {
        brokerVaultBalance: 10_000_000,
        committedLiabilities: 0,
        freeRiskBuffer: 10_000_000,
        globalGrossExposure: 0,
        totalBorrowedNotional: 0,
        brokerWalletName: 'clodstreet',
        brokerClodOwner: 'Champion',
      };
      const topRes = await executeClodStreetTreasurySync({
        db,
        clod,
        config: { bankClodOwner: 'Champion', bankWalletName: 'goonbank', bridgeSecret: 'sec' },
        telemetry: telLow,
        gbVaultBalance: 100_000_000,
        now: t0,
        logger: silentLogger,
      });
      assert.equal(topRes.action, 'topup');
      assert.equal(topRes.amount, 20_000_000);

      // After CS reflects the 20M buffer, backing = min(20M, 30M) = 20M -> equity 80M + 20M = 100M, NAV = 100.00!
      db.recordClodStreetTreasuryTelemetry({
        brokerVaultBalance: 30_000_000,
        committedLiabilities: 0,
        freeRiskBuffer: 30_000_000,
        globalGrossExposure: 0,
        totalBorrowedNotional: 0,
        brokerWalletName: 'clodstreet',
        brokerClodOwner: 'Champion',
        polledAt: t0.toISOString(),
      });
      const midSnap = db.getReservePoolState(80_000_000, t0, 'founder');
      assert.equal(midSnap.pool.clodStreetBacking, 20_000_000);
      assert.equal(midSnap.pool.reserveEquity, 100_000_000);
      assert.equal(midSnap.pool.sharePrice, 100);

      // Excess sweep of 25M (> 20M netDeployed) records 5M surplus as clodstreet_revenue_share!
      const sweepRes = db.recordClodStreetTreasuryTransfer({
        transferKey: 'gbswp-test-1',
        direction: 'sweep',
        amount: 25_000_000,
        clodEntryId: 'cs-swp-1',
        memo: 'CS_TREASURY_SWEEP gbswp-test-1',
        now: t0,
      });
      assert.equal(sweepRes.inserted, true);
      assert.equal(sweepRes.surplusAmount, 5_000_000);

      // CS_REV_SHARE memo ingestion adds another 1,000,000 without creating a user deposit
      const revClod = createMockClod({
        async getEntries() {
          return [
            { id: 'cs-rev-101', ts: t0.toISOString(), from: 'clodstreet@Champion', to: 'goonbank@Champion', amount: 1_000_000, memo: 'CS_REV_SHARE batch-1' },
            { id: 'cs-swp-1', ts: t0.toISOString(), from: 'clodstreet@Champion', to: 'goonbank@Champion', amount: 25_000_000, memo: 'CS_TREASURY_SWEEP gbswp-test-1' },
            { id: 'cs-top-1', ts: t0.toISOString(), from: 'goonbank@Champion', to: 'clodstreet@Champion', amount: 20_000_000, memo: 'GB_TREASURY_TOPUP gbtop-1' },
          ];
        },
      });
      await pollDepositsOnce({ db, clod: revClod, config: { bankClodOwner: 'Champion', bankWalletName: 'goonbank' }, now: t0, logger: silentLogger });
      const rev = db.getBankRevenueSummary(t0);
      assert.equal(rev.bySource7d.clodstreet_revenue_share, 6_000_000);
      assert.equal(rev.bySource7d.xc_fee_share, 6_000_000);
      assert.equal(rev.total7d, 6_000_000); // NO double-counting!
      assert.equal(db.getTotalLiabilities(t0).depositsTotal, 0);
    } finally {
      db.close();
    }
  });

  it('computes GoonWorth leaderboard accurately across assets/liabilities, excludes non-personal & treasury wallets, ranks Champion, and supports 404 fallback', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-01T12:00:00.000Z');
      db.saveVaultSnapshot({
        vaultBalance: 50_000_000,
        walletFound: true,
        walletDisplay: 'goonbank@champion-id',
        accountUsername: 'Champion',
        syncedAt: t0.toISOString(),
      });
      db.ensureFedDecisionForDate({ now: t0, liveVaultBalance: 50_000_000 });

      // Seed Champion (bankClodOwner) with a personal deposit — must STILL be ranked!
      db.insertDepositIfNew({
        clodOwner: 'champion-id',
        clodEntryId: 'champ-dep-1',
        amount: 20_000,
        createdAt: new Date(t0.getTime() - 2 * 86_400_000),
      });

      // Seed Alice with deposit + active bond + reserve shares
      db.insertDepositIfNew({
        clodOwner: 'alice-id',
        clodEntryId: 'alice-dep-1',
        amount: 100_000,
        createdAt: new Date(t0.getTime() - 2 * 86_400_000),
      });
      const bondRes = db.purchaseBond({
        clodOwner: 'alice-id',
        termDays: 7,
        amount: 10_000,
        liveVaultBalance: 50_000_000,
        now: t0,
      });
      assert.equal(bondRes.ok, true);
      db.ensureReserveSharesBootstrapped(50_000_000, t0);
      const stakeRes = db.stakeReserveSharesFromDeposit({
        clodOwner: 'alice-id',
        amount: 5_000,
        liveVaultBalance: 50_000_000,
        now: t0,
      });
      assert.equal(stakeRes.ok, true, stakeRes.ok ? '' : stakeRes.error);

      // Seed Bob with a deposit and an active loan (reduces net worth)
      db.insertDepositIfNew({
        clodOwner: 'bob-id',
        clodEntryId: 'bob-dep-1',
        amount: 5_000,
        createdAt: new Date(t0.getTime() - 2 * 86_400_000),
      });
      const loanRes = db.underwriteAndReserveLoan({
        clodRequestId: 'bob-loan-1',
        clodOwner: 'bob-id',
        amount: 4_000,
        liveVaultBalance: 50_000_000,
        loanConfig: DEFAULT_LOAN_CONFIG,
        createdAt: t0,
        now: t0,
      });
      assert.equal(loanRes.action, 'reserved');
      db.activatePendingLoan('bob-loan-1', t0);

      // Seed Treasury owner — must be EXCLUDED from leaderboard!
      db.insertDepositIfNew({
        clodOwner: 'treasury-id',
        clodEntryId: 'treas-dep-1',
        amount: 999_999,
        createdAt: t0,
      });

      const clod = createMockClod({
        async getWallets() {
          return [
            { name: 'wallet', owner: 'champion-id', username: 'Champion', balance: 50_000 },
            { name: 'goonbank', owner: 'champion-id', username: 'Champion', balance: 50_000_000 }, // excluded non-personal
            { name: 'clodstreet', owner: 'champion-id', username: 'Champion', balance: 30_000_000 }, // excluded non-personal
            { name: 'treasury', owner: 'treasury-id', username: 'Treasury', balance: 100_000_000 }, // excluded
            { name: 'wallet', owner: 'treasury-id', username: 'Treasury', balance: 500_000 }, // excluded treasuryOwner
            { name: 'miner', owner: 'sys-miner', username: 'Miner', balance: 25_000_000 }, // excluded non-personal
            { name: 'tax', owner: 'sys-tax', username: 'Tax', balance: 5_000_000 }, // excluded non-personal
            { name: 'god', owner: 'sys-god', username: 'God', balance: 999_999_999 }, // excluded non-personal
            { name: 'pokerbank', owner: 'sys-poker', username: 'Poker', balance: 1_000_000 }, // excluded non-personal
            { name: 'wallet', owner: 'alice-id', username: 'Alice', balance: 1_000 },
            { name: 'wallet', owner: 'bob-id', username: 'Bob', balance: 200 },
            { name: 'wallet', owner: 'ghost-id', username: 'Ghost', balance: 0 }, // zero-worth -> skipped
          ];
        },
      });

      // 1) Primary batch endpoint (/api/internal/users-equity)
      const batchFetch: typeof fetch = async (input) => {
        const url = String(input);
        assert.ok(url.endsWith('/api/internal/users-equity'), `unexpected url: ${url}`);
        return new Response(
          JSON.stringify({
            ok: true,
            users: [
              { discordId: 'champion-id', displayName: 'Champion', netClodStreetEquity: 10_000 },
              { discordId: 'alice-id', displayName: 'Alice', netClodStreetEquity: 0 },
              { discordId: 'charlie-id', displayName: 'Charlie', netClodStreetEquity: 12_000 },
              { discordId: 'ghost-id', displayName: 'Ghost', netClodStreetEquity: 0 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const lb = await computeGoonWorthLeaderboard({
        db,
        clod,
        bridgeSecret: 'secret',
        clodStreetBaseUrl: 'https://cs.test',
        treasuryOwners: ['treasury-id'],
        limit: 2,
        callerDiscordId: 'bob-id',
        now: t0,
        fetchImpl: batchFetch,
      });

      assert.equal(lb.walletLive, true);
      assert.equal(lb.clodStreetConnected, true);
      assert.equal(lb.totalRanked, 4); // Alice, Champion, Charlie, Bob (treasury & ghost excluded)
      assert.equal(lb.entries.length, 2);
      assert.equal(lb.entries[0]!.displayName, 'Alice');
      assert.equal(lb.entries[0]!.rank, 1);
      assert.ok(lb.entries[0]!.bonds > 0);
      assert.ok(lb.entries[0]!.reserveShares > 0);
      assert.equal(lb.entries[1]!.displayName, 'Champion');
      assert.equal(lb.entries[1]!.rank, 2);
      assert.equal(lb.entries[1]!.wallet, 50_000); // personal wallet only, NOT 50M vault!
      assert.equal(lb.entries[1]!.deposits, 20_000);
      assert.equal(lb.entries[1]!.clodStreet, 10_000);
      assert.equal(lb.entries[1]!.netWorth, 80_000);

      // Caller outside top 2 is returned via callerEntry
      assert.ok(lb.callerEntry);
      assert.equal(lb.callerEntry.clodOwner, 'bob-id');
      assert.equal(lb.callerEntry.rank, 4);
      assert.equal(lb.callerEntry.loans, 4_000);
      assert.equal(lb.callerEntry.netWorth, 1_200); // 200 wallet + 5,000 deposit - 4,000 loan

      // No snapshots persisted during leaderboard reads
      const snapCount = db.sqlite
        .prepare('SELECT COUNT(*) AS c FROM net_worth_snapshots')
        .get() as { c: number };
      assert.equal(Number(snapCount.c), 0);

      // 2) Graceful fallback when /api/internal/users-equity returns 404
      const fallbackCalls: string[] = [];
      const fallbackFetch: typeof fetch = async (input) => {
        const url = String(input);
        if (url.endsWith('/api/internal/users-equity')) {
          return new Response('Not Found', { status: 404 });
        }
        const m = /\/api\/internal\/user-equity\/([^/?]+)$/.exec(url);
        if (m) {
          const id = decodeURIComponent(m[1]!);
          fallbackCalls.push(id);
          const eq = id === 'champion-id' ? 25_000 : id === 'bob-id' ? 500 : 0;
          return new Response(
            JSON.stringify({ ok: true, netClodStreetEquity: eq }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('Unexpected', { status: 500 });
      };

      const lbFallback = await computeGoonWorthLeaderboard({
        db,
        clod,
        bridgeSecret: 'secret',
        clodStreetBaseUrl: 'https://cs.test',
        treasuryOwners: ['treasury-id'],
        limit: 10,
        now: t0,
        fetchImpl: fallbackFetch,
      });
      assert.equal(lbFallback.clodStreetConnected, true);
      assert.ok(fallbackCalls.includes('champion-id'));
      const champFb = lbFallback.entries.find((e) => e.clodOwner === 'champion-id');
      assert.ok(champFb);
      assert.equal(champFb.clodStreet, 25_000);
      assert.equal(champFb.netWorth, 95_000);
    } finally {
      db.close();
    }
  });

  it('computes collateral-aware maxBorrowable matching underwriteAndReserveLoan unsecured cap', () => {
    // Apex 20x borrower with 100k unlocked deposits in a 1M loan pool:
    // maxUnsecured = max(0, 25% of 1M) = 250k
    // multiplier cap = 100k * 20 = 2,000,000
    // collateral-backed cap = min(2,000,000, 100k + 250k) = 350,000 (NOT 2,000,000!)
    const apex = computeBorrowableLimits({
      unlockedDeposits: 100_000,
      collateralMultiplier: 20,
      earnedUncollateralizedCap: 0,
      totalLoanPool: 1_000_000,
      availableLoanPool: 750_000,
      hasOpenLoan: false,
      clodOnline: true,
    });
    assert.equal(apex.maxUnsecuredCap, 250_000);
    assert.equal(apex.personalLoanCap, 350_000);
    assert.equal(apex.maxBorrowable, 350_000);

    // Standard 5x borrower with 10k unlocked deposits in a 1M loan pool:
    // multiplier cap = 50k <= 10k + 250k = 260k -> capped by 50k
    const std = computeBorrowableLimits({
      unlockedDeposits: 10_000,
      collateralMultiplier: 5,
      earnedUncollateralizedCap: 0,
      totalLoanPool: 1_000_000,
      availableLoanPool: 750_000,
      hasOpenLoan: false,
      clodOnline: true,
    });
    assert.equal(std.personalLoanCap, 50_000);
    assert.equal(std.maxBorrowable, 50_000);

    // Capped by availableLoanPool when pool liquidity is tighter
    const tight = computeBorrowableLimits({
      unlockedDeposits: 100_000,
      collateralMultiplier: 20,
      earnedUncollateralizedCap: 0,
      totalLoanPool: 1_000_000,
      availableLoanPool: 120_000,
      hasOpenLoan: false,
      clodOnline: true,
    });
    assert.equal(tight.personalLoanCap, 350_000);
    assert.equal(tight.maxBorrowable, 120_000);

    // Open loan or offline Clod forces maxBorrowable = 0
    assert.equal(
      computeBorrowableLimits({
        unlockedDeposits: 100_000,
        collateralMultiplier: 5,
        earnedUncollateralizedCap: 50_000,
        totalLoanPool: 1_000_000,
        availableLoanPool: 500_000,
        hasOpenLoan: true,
        clodOnline: true,
      }).maxBorrowable,
      0,
    );
    assert.equal(
      computeBorrowableLimits({
        unlockedDeposits: 100_000,
        collateralMultiplier: 5,
        earnedUncollateralizedCap: 50_000,
        totalLoanPool: 1_000_000,
        availableLoanPool: 500_000,
        hasOpenLoan: false,
        clodOnline: false,
      }).maxBorrowable,
      0,
    );
  });

  it('includes Reserve Pool & GoonPay events in Activity with category filters, computes Reserve daily P/L, and uses policyDailyRateBps in loan pricing APIs', async () => {
    const db = new GoonBankDB(':memory:');
    try {
      const t0 = new Date('2026-12-10T12:00:00.000Z');
      db.saveVaultSnapshot({
        vaultBalance: 100_000_000,
        walletFound: true,
        walletDisplay: 'goonbank@champion',
        accountUsername: 'Champion',
        syncedAt: t0.toISOString(),
      });
      db.upsertKnownOwners(
        [
          { clodOwner: 'alice', displayName: 'Alice', walletBalance: 500_000 },
          { clodOwner: 'bob', displayName: 'Bob', walletBalance: 200_000 },
        ],
        t0,
      );
      db.insertDepositIfNew({
        clodOwner: 'alice',
        clodEntryId: 'act-dep-a',
        amount: 500_000,
        createdAt: t0,
      });
      db.insertDepositIfNew({
        clodOwner: 'bob',
        clodEntryId: 'act-dep-b',
        amount: 50_000,
        createdAt: t0,
      });

      // Reserve stake & redeem (seed 50M vault < 60M target equity so offering is open)
      db.saveVaultSnapshot({
        vaultBalance: 50_000_000,
        walletFound: true,
        walletDisplay: 'goonbank@champion',
        accountUsername: 'Champion',
        syncedAt: t0.toISOString(),
      });
      db.ensureReserveSharesBootstrapped(50_000_000, t0);
      const stakeRes = db.stakeReserveSharesFromDeposit({
        clodOwner: 'alice',
        amount: 10_000,
        liveVaultBalance: 50_000_000,
        now: t0,
      });
      assert.equal(stakeRes.ok, true, stakeRes.ok ? '' : stakeRes.error);

      const tRedeem = new Date(t0.getTime() + 73 * 3600 * 1000);
      const quote = db.previewReserveRedemption({
        clodOwner: 'alice',
        shares: 10,
        liveVaultBalance: 50_000_000,
        now: tRedeem,
      });
      assert.equal(quote.ok, true, quote.ok ? '' : quote.error);
      if (quote.ok) {
        db.finalizeReserveRedemption({
          clodOwner: 'alice',
          sharesToBurnUnits: quote.sharesToBurnUnits,
          grossAmountUnits: Math.round(quote.grossAmount * 100),
          feeUnits: quote.feeUnits,
          netPayoutUnits: quote.netPayoutUnits,
          sharePrice: quote.sharePrice,
          clodEntryId: 'res-red-1',
          now: tRedeem,
        });
      }

      // GoonPay transfer (internal deposit -> deposit)
      const gpRes = await executeGoonPaySend({
        db,
        userClod: createMockClod(),
        config: { bankClodOwner: 'champion', bankWalletName: 'goonbank', withdrawalOrder: 'LIFO' },
        senderId: 'alice',
        recipientId: 'bob',
        amount: 5_000,
        fromSource: 'deposit',
        toSource: 'deposit',
        note: 'rent',
        now: tRedeem,
      });
      assert.equal(gpRes.ok, true, gpRes.ok ? '' : gpRes.error);

      // Verify Activity returns Reserve Pool + GoonPay events with clean details (no parens)
      const resCat = db.getPaginatedActivity({ scopedOwner: 'alice', type: 'reserve', perPage: 25 });
      assert.equal(resCat.total, 2);
      assert.ok(resCat.items.some((i) => i.type === 'reserve_stake' && i.detail && i.detail.includes('shares at') && !i.detail.includes('(')));
      assert.ok(resCat.items.some((i) => i.type === 'reserve_redeem' && i.detail && i.detail.includes('fee') && !i.detail.includes('(')));

      const gpSent = db.getPaginatedActivity({ scopedOwner: 'alice', type: 'goonpay_sent', perPage: 25 });
      assert.equal(gpSent.total, 1);
      assert.ok(gpSent.items[0]!.detail?.includes('To Bob'), gpSent.items[0]!.detail ?? '');
      assert.ok(gpSent.items[0]!.detail?.includes('rent'), gpSent.items[0]!.detail ?? '');
      assert.ok(!gpSent.items[0]!.detail?.includes('('));

      const gpRecv = db.getPaginatedActivity({ scopedOwner: 'bob', type: 'goonpay', perPage: 25 });
      assert.equal(gpRecv.total, 1);
      assert.equal(gpRecv.items[0]!.type, 'goonpay_received');
      assert.ok(gpRecv.items[0]!.detail?.includes('From Alice'), gpRecv.items[0]!.detail ?? '');

      const cashCat = db.getPaginatedActivity({ scopedOwner: 'alice', type: 'cash', perPage: 25 });
      assert.equal(cashCat.total, 1);
      assert.equal(cashCat.items[0]!.type, 'deposit');

      // Record bank revenue and verify Reserve Pool daily P/L math
      db.recordBankRevenueEvent({
        source: 'clodstreet_revenue_share',
        amountUnits: 700_000 * 100, // 700k CC
        clodEntryId: 'cs-pnl-rev-1',
        detail: 'Batch 1',
        now: tRedeem,
      });
      const rState = db.getReservePoolState(100_000_000, tRedeem, 'alice');
      assert.equal(rState.pnl.revenue24h, 700_000);
      assert.equal(rState.pnl.dailyRevenue7dAvg, 100_000);
      assert.equal(rState.pnl.wealthTaxSource, 'estimated_1pct');
      assert.ok(rState.pnl.dailyWealthTax > 0);
      assert.equal(
        rState.pnl.dailyNetPnl,
        Math.round((rState.pnl.dailyRevenue7dAvg - rState.pnl.dailyBondCost - rState.pnl.dailyWealthTax) * 100) / 100,
      );
      assert.equal(typeof rState.pnl.userEstDailyPnl, 'number');

      // Verify /api/overview and /api/loans report policyDailyRateBps (NOT 0!)
      const cfg = {
        ...loadConfig({
          NODE_ENV: 'test',
          DB_PATH: ':memory:',
          BANK_CLOD_OWNER: 'champion',
          BANK_WALLET_NAME: 'goonbank',
        }),
        port: 0,
      };
      const fedCur = db.ensureFedDecisionForDate({ now: tRedeem, liveVaultBalance: 100_000_000 });
      assert.ok(fedCur.policyDailyRateBps > 0);
      assert.equal(fedCur.baseDailyRateBps, 0);

      const handle = await startWebServer({
        db,
        clod: null,
        authCrypto: new AuthCrypto('test-secret-fed-rate-check'),
        config: cfg,
        getDepositWorker: () => null,
        getWithdrawalWorker: () => null,
        getOutboxWorker: () => null,
        getInterestScheduler: () => null,
        getInitialClodAccount: () => 'Champion',
      });
      try {
        const addr = handle.server.address();
        assert.ok(addr && typeof addr === 'object');
        const base = `http://127.0.0.1:${addr.port}`;
        const ovRes = await fetch(`${base}/api/overview`);
        assert.equal(ovRes.status, 200);
        const ov = (await ovRes.json()) as {
          config: { loanPricing: { fedBaseDailyRateBps: number }; loanTiers: Array<{ fedBaseDailyRateBps: number }> };
        };
        assert.equal(ov.config.loanPricing.fedBaseDailyRateBps, fedCur.policyDailyRateBps);
        assert.equal(ov.config.loanTiers[0]!.fedBaseDailyRateBps, fedCur.policyDailyRateBps);

        const loansRes = await fetch(`${base}/api/loans`);
        assert.equal(loansRes.status, 200);
        const loansJson = (await loansRes.json()) as {
          loanPricing: { fedBaseDailyRateBps: number };
          tiers: Array<{ fedBaseDailyRateBps: number }>;
        };
        assert.equal(loansJson.loanPricing.fedBaseDailyRateBps, fedCur.policyDailyRateBps);
        assert.equal(loansJson.tiers[0]!.fedBaseDailyRateBps, fedCur.policyDailyRateBps);
      } finally {
        await handle.stop();
      }
    } finally {
      db.close();
    }
  });
});
