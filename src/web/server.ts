import http from 'node:http';
import type { AppConfig } from '../config.js';
import type { ClodClientLike } from '../clod.js';
import type { GoonBankDB } from '../db.js';
import type { PollerHandle, WorkerStatus } from '../workers/deposits.js';
import type { InterestSchedulerHandle } from '../workers/interest.js';
import { renderDashboardHtml } from './dashboard.js';

export interface VaultStateSnapshot {
  configured: boolean;
  connected: boolean;
  walletFound: boolean;
  walletDisplay: string | null;
  accountUsername: string | null;
  vaultBalance: number | null;
  lastFetchedAt: string | null;
  lastError: string | null;
}

export interface WebServerDeps {
  db: GoonBankDB;
  clod: ClodClientLike | null;
  config: AppConfig;
  getDepositWorker: () => PollerHandle | null;
  getWithdrawalWorker: () => PollerHandle | null;
  getInterestScheduler: () => InterestSchedulerHandle | null;
  getInitialClodAccount: () => string | null;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}

export interface WebServerHandle {
  server: http.Server;
  stop(): Promise<void>;
}

const PAUSED_WORKER: WorkerStatus = {
  running: false,
  lastRunAt: null,
  lastSuccessAt: null,
  lastError: null,
  processedTotal: 0,
};

export function startWebServer(deps: WebServerDeps): Promise<WebServerHandle> {
  const {
    db,
    clod,
    config,
    getDepositWorker,
    getWithdrawalWorker,
    getInterestScheduler,
    getInitialClodAccount,
    logger = console,
  } = deps;

  const dashboardHtml = renderDashboardHtml();
  const startedAtMs = Date.now();

  // Cache live Clod vault balance briefly (5s) so concurrent dashboard viewers never hammer Clod.
  const VAULT_CACHE_TTL_MS = 5_000;
  let cachedVault: VaultStateSnapshot = {
    configured: Boolean(clod),
    connected: false,
    walletFound: false,
    walletDisplay: null,
    accountUsername: getInitialClodAccount(),
    vaultBalance: null,
    lastFetchedAt: null,
    lastError: null,
  };
  let ownerDisplayMap = new Map<string, string>();
  let lastVaultFetchMs = 0;

  async function getLiveVaultState(): Promise<VaultStateSnapshot> {
    if (!clod) {
      return {
        configured: false,
        connected: false,
        walletFound: false,
        walletDisplay: null,
        accountUsername: null,
        vaultBalance: null,
        lastFetchedAt: null,
        lastError: null,
      };
    }

    const nowMs = Date.now();
    if (nowMs - lastVaultFetchMs < VAULT_CACHE_TTL_MS && cachedVault.lastFetchedAt) {
      return cachedVault;
    }

    lastVaultFetchMs = nowMs;
    try {
      const wallets = await clod.getWallets();
      const nextMap = new Map<string, string>();
      for (const w of wallets) {
        if (w.owner && w.display && w.name.toLowerCase() === 'wallet') {
          nextMap.set(w.owner, w.display);
        } else if (w.owner && w.display && !nextMap.has(w.owner)) {
          nextMap.set(w.owner, w.display);
        }
      }
      ownerDisplayMap = nextMap;

      const ownerLower = config.bankClodOwner.toLowerCase();
      const nameLower = config.bankWalletName.toLowerCase();
      const displayTarget = `${nameLower}@${ownerLower}`;
      const wallet =
        wallets.find(
          (w) =>
            (w.owner.toLowerCase() === ownerLower && w.name.toLowerCase() === nameLower) ||
            (typeof w.display === 'string' && w.display.toLowerCase() === displayTarget),
        ) ?? null;

      const accountUsername = getInitialClodAccount() ?? nextMap.get(config.bankClodOwner) ?? null;
      cachedVault = {
        configured: true,
        connected: true,
        walletFound: Boolean(wallet),
        walletDisplay: `${config.bankWalletName}@${accountUsername ?? wallet?.display ?? config.bankClodOwner}`,
        accountUsername,
        vaultBalance: wallet ? wallet.balance : null,
        lastFetchedAt: new Date(nowMs).toISOString(),
        lastError: wallet
          ? null
          : `Wallet "${config.bankWalletName}" for owner "${accountUsername ?? config.bankClodOwner}" not found yet on Clod`,
      };
    } catch (error) {
      cachedVault = {
        ...cachedVault,
        configured: true,
        connected: false,
        lastFetchedAt: new Date(nowMs).toISOString(),
        lastError: error instanceof Error ? error.message : String(error),
      };
    }
    return cachedVault;
  }

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer');

    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Read-only dashboard: only GET requests are allowed' }));
      return;
    }

    try {
      if (url.pathname === '/health') {
        const payload = {
          status: 'ok',
          service: 'goonbank',
          clodConfigured: Boolean(clod),
          clodConnected: cachedVault.connected,
          uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
          timestamp: new Date().toISOString(),
        };
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(method === 'HEAD' ? undefined : JSON.stringify(payload));
        return;
      }

      if (url.pathname === '/api/overview') {
        const now = new Date();
        const [vaultState, liabilities, accounts, interestRuns, recentActivity, counters, loans] =
          await Promise.all([
            getLiveVaultState(),
            Promise.resolve(db.getTotalLiabilities(now)),
            Promise.resolve(db.getAllAccountBalances(now)),
            Promise.resolve(db.getInterestRuns(30)),
            Promise.resolve(db.getRecentActivity(60)),
            Promise.resolve(db.getSummaryCounters()),
            Promise.resolve(db.getAllLoans(50)),
          ]);

        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );

        const enrichedAccounts = accounts.map((a) => ({
          ...a,
          displayName: ownerDisplayMap.get(a.clodOwner) ?? a.clodOwner,
        }));
        const enrichedActivity = recentActivity.map((item) => ({
          ...item,
          displayName: ownerDisplayMap.get(item.clodOwner) ?? item.clodOwner,
        }));
        const enrichedLoans = loans.map((l) => ({
          ...l,
          displayName: ownerDisplayMap.get(l.clodOwner) ?? l.clodOwner,
        }));

        const payload = {
          generatedAt: now.toISOString(),
          config: {
            bankClodOwner: config.bankClodOwner,
            bankWalletName: config.bankWalletName,
            withdrawalOrder: config.withdrawalOrder,
            withdrawalRequestDirection: config.withdrawalRequestDirection,
            pollIntervalMs: config.pollIntervalMs,
            clodApiBaseUrl: config.clodApiBaseUrl,
            loans: config.loans,
          },
          clod: vaultState,
          liabilities,
          loanPool,
          counters,
          accounts: enrichedAccounts,
          loans: enrichedLoans,
          interestRuns,
          recentActivity: enrichedActivity,
          nextInterestRunIso: getInterestScheduler()?.getNextRunIso() ?? null,
          workers: {
            deposits: getDepositWorker()?.getStatus() ?? PAUSED_WORKER,
            withdrawals: getWithdrawalWorker()?.getStatus() ?? PAUSED_WORKER,
          },
        };

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(method === 'HEAD' ? undefined : JSON.stringify(payload));
        return;
      }

      if (url.pathname === '/api/loans') {
        const now = new Date();
        const vaultState = await getLiveVaultState();
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const loans = db.getAllLoans(100).map((l) => ({
          ...l,
          displayName: ownerDisplayMap.get(l.clodOwner) ?? l.clodOwner,
        }));
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          method === 'HEAD'
            ? undefined
            : JSON.stringify({
                generatedAt: now.toISOString(),
                terms: config.loans,
                loanPool,
                loans,
              }),
        );
        return;
      }

      if (url.pathname.startsWith('/api/loans/')) {
        const rawId = url.pathname.slice('/api/loans/'.length).trim();
        const loanId = Number(rawId);
        if (!Number.isInteger(loanId) || loanId <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid loan ID' }));
          return;
        }
        await getLiveVaultState();
        const detail = db.getLoanDetail(loanId);
        if (!detail) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Loan not found' }));
          return;
        }
        const borrowerBalance = db.getBalanceBreakdown(detail.clodOwner);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          method === 'HEAD'
            ? undefined
            : JSON.stringify({
                generatedAt: new Date().toISOString(),
                loan: {
                  ...detail,
                  displayName: ownerDisplayMap.get(detail.clodOwner) ?? detail.clodOwner,
                },
                borrowerBalance,
              }),
        );
        return;
      }

      if (url.pathname.startsWith('/api/accounts/')) {
        const rawQuery = url.pathname.slice('/api/accounts/'.length);
        const query = decodeURIComponent(rawQuery).trim();
        if (!query || query.includes('/')) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid account identifier' }));
          return;
        }
        const vaultState = await getLiveVaultState();
        // Resolve by exact owner ID or case-insensitive Clod display name (e.g. "Champion" or "b4").
        let resolvedOwner = query;
        if (!ownerDisplayMap.has(query)) {
          const qLower = query.toLowerCase();
          for (const [ownerId, display] of ownerDisplayMap.entries()) {
            if (display.toLowerCase() === qLower) {
              resolvedOwner = ownerId;
              break;
            }
          }
        }

        const now = new Date();
        const breakdown = db.getBalanceBreakdown(resolvedOwner, now);
        const openLoan = db.getOpenLoanByOwner(resolvedOwner);
        const openLoanDetail = openLoan ? db.getLoanDetail(openLoan.id) : null;
        const loans = db.getLoansByOwner(resolvedOwner, 25);
        const history = db.getUserHistory(resolvedOwner, 25);
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const personalCap = Math.max(
          config.loans.uncollateralizedCap,
          Math.floor(breakdown.total * config.loans.collateralMultiplier * 100) / 100,
        );
        const maxBorrowable = openLoan ? 0 : Math.min(personalCap, loanPool.availableLoanPool);

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          method === 'HEAD'
            ? undefined
            : JSON.stringify({
                generatedAt: now.toISOString(),
                account: {
                  ...breakdown,
                  displayName: ownerDisplayMap.get(resolvedOwner) ?? resolvedOwner,
                  personalLoanCap: personalCap,
                  maxBorrowable,
                },
                openLoan: openLoanDetail
                  ? {
                      ...openLoanDetail,
                      displayName: ownerDisplayMap.get(resolvedOwner) ?? resolvedOwner,
                    }
                  : null,
                loans,
                history,
              }),
        );
        return;
      }

      if (
        url.pathname === '/' ||
        url.pathname === '/index.html' ||
        url.pathname === '/loans' ||
        url.pathname === '/activity' ||
        url.pathname === '/docs'
      ) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(method === 'HEAD' ? undefined : dashboardHtml);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (error) {
      logger.error(`[web] Request error on ${url.pathname}: ${error instanceof Error ? error.message : String(error)}`);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.off('error', reject);
      logger.info(`[web] Read-only dashboard listening on http://${config.host}:${config.port}`);
      resolve({
        server,
        stop: () =>
          new Promise<void>((res, rej) => {
            server.close((err) => (err ? rej(err) : res()));
          }),
      });
    });
  });
}
