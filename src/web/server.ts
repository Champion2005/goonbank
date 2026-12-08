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
    accountUsername: getInitialClodAccount(),
    vaultBalance: null,
    lastFetchedAt: null,
    lastError: null,
  };
  let lastVaultFetchMs = 0;

  async function getLiveVaultState(): Promise<VaultStateSnapshot> {
    if (!clod) {
      return {
        configured: false,
        connected: false,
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
      const wallet = await clod.getBankWallet(config.bankClodOwner, config.bankWalletName);
      cachedVault = {
        configured: true,
        connected: true,
        accountUsername: getInitialClodAccount() ?? wallet?.owner ?? config.bankClodOwner,
        vaultBalance: wallet ? wallet.balance : null,
        lastFetchedAt: new Date(nowMs).toISOString(),
        lastError: wallet ? null : `Wallet ${config.bankClodOwner}/${config.bankWalletName} not found`,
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
        const [vaultState, liabilities, accounts, interestRuns, recentActivity, counters] =
          await Promise.all([
            getLiveVaultState(),
            Promise.resolve(db.getTotalLiabilities(now)),
            Promise.resolve(db.getAllAccountBalances(now)),
            Promise.resolve(db.getInterestRuns(30)),
            Promise.resolve(db.getRecentActivity(50)),
            Promise.resolve(db.getSummaryCounters()),
          ]);

        const payload = {
          generatedAt: now.toISOString(),
          config: {
            bankClodOwner: config.bankClodOwner,
            bankWalletName: config.bankWalletName,
            withdrawalOrder: config.withdrawalOrder,
            withdrawalRequestDirection: config.withdrawalRequestDirection,
            pollIntervalMs: config.pollIntervalMs,
            clodApiBaseUrl: config.clodApiBaseUrl,
          },
          clod: vaultState,
          liabilities,
          counters,
          accounts,
          interestRuns,
          recentActivity,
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

      if (url.pathname.startsWith('/api/accounts/')) {
        const rawOwner = url.pathname.slice('/api/accounts/'.length);
        const clodOwner = decodeURIComponent(rawOwner).trim();
        if (!clodOwner || clodOwner.includes('/')) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid clodOwner path parameter' }));
          return;
        }
        const now = new Date();
        const breakdown = db.getBalanceBreakdown(clodOwner, now);
        const history = db.getUserHistory(clodOwner, 25);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          method === 'HEAD'
            ? undefined
            : JSON.stringify({
                generatedAt: now.toISOString(),
                account: breakdown,
                history,
              }),
        );
        return;
      }

      if (url.pathname === '/' || url.pathname === '/index.html') {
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
