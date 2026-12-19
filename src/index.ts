import { loadConfig } from './config.js';
import { ClodClient, normalizeWalletRef } from './clod.js';
import { GoonBankDB } from './db.js';
import { startDepositPoller, type PollerHandle } from './workers/deposits.js';
import { startWithdrawalPoller } from './workers/withdrawals.js';
import { startInterestScheduler, type InterestSchedulerHandle } from './workers/interest.js';
import { startOutboxAndVaultSyncWorker } from './workers/outbox.js';
import { createAuthCrypto } from './web/auth.js';
import { startWebServer, type WebServerHandle } from './web/server.js';

async function main(): Promise<void> {
  const config = loadConfig();
  console.info(
    `[goonbank] Booting GoonBank (bank=${config.bankClodOwner}/${config.bankWalletName}, order=${config.withdrawalOrder}, poll=${config.pollIntervalMs}ms, db=${config.dbPath})`,
  );

  const db = new GoonBankDB(config.dbPath);
  const wtReconcile = db.reconcileDuplicateWealthTaxRuns();
  if (wtReconcile.refundedCount > 0) {
    console.info(
      `[wealth-tax] Auto-refunded duplicate wealth tax charges: count=${wtReconcile.refundedCount} total=${wtReconcile.totalRefunded}`,
    );
    for (const r of wtReconcile.refunds) {
      console.info(
        `[wealth-tax] Auto-refunded duplicate date=${r.runDate} entry=${r.duplicateEntryId} owner=${r.clodOwner} amount=${r.amount}`,
      );
    }
  }
  const authCrypto = createAuthCrypto(db, config.discord.sessionSecret);
  const clod = config.clodApiToken
    ? new ClodClient({
        baseUrl: config.clodApiBaseUrl,
        token: config.clodApiToken,
      })
    : null;

  let initialClodAccount: string | null = db.getVaultSnapshot().accountUsername;
  let depositPoller: PollerHandle | null = null;
  let withdrawalPoller: PollerHandle | null = null;
  let outboxSyncWorker: PollerHandle | null = null;
  let interestScheduler: InterestSchedulerHandle | null = null;
  let webHandle: WebServerHandle | null = null;

  // Start dashboard immediately (non-blocking — reads from SQLite cache even if Clod is down).
  webHandle = await startWebServer({
    db,
    clod,
    authCrypto,
    config,
    getDepositWorker: () => depositPoller,
    getWithdrawalWorker: () => withdrawalPoller,
    getOutboxWorker: () => outboxSyncWorker,
    getInterestScheduler: () => interestScheduler,
    getInitialClodAccount: () => initialClodAccount,
  });

  // Always arm the midnight America/New_York daily interest scheduler.
  interestScheduler = startInterestScheduler({ db, clod, config });

  if (clod) {
    // Immediate catch-up sync whenever Clod recovers from a circuit-open outage.
    clod.onRecover(() => {
      void outboxSyncWorker?.triggerNow();
      void depositPoller?.triggerNow();
      void withdrawalPoller?.triggerNow();
    });

    // Startup sanity check (non-fatal if Clod is temporarily down during boot).
    try {
      const me = await clod.getMe();
      initialClodAccount = me.username;
      console.info(`[clod] Authenticated as ${me.username} (id=${me.id})`);

      const wallets = await clod.getWallets();
      const bankWallet = wallets.find(
        (w) =>
          w.owner.toLowerCase() === config.bankClodOwner.toLowerCase() &&
          w.name.toLowerCase() === config.bankWalletName.toLowerCase(),
      );
      if (bankWallet) {
        console.info(
          `[clod] Live ${bankWallet.name}@${bankWallet.owner} vault balance: ${bankWallet.balance.toLocaleString('en-US')}`,
        );
      } else {
        console.warn(
          `[clod] Wallet ${config.bankWalletName}@${config.bankClodOwner} not found among ${wallets.length} returned wallet(s).`,
        );
      }

      try {
        const openRequests = await clod.getRequests();
        if (openRequests.length > 0) {
          const sample = openRequests[0]!;
          const from = normalizeWalletRef(sample.from);
          const to = normalizeWalletRef(sample.to);
          console.info(
            `[clod] Open requests on startup: ${openRequests.length} (sample id=${sample.id} from=${from.name}@${from.owner} to=${to.name}@${to.owner} amount=${sample.amount})`,
          );
        }
      } catch {
        // Non-fatal on startup.
      }
    } catch (error) {
      console.warn(
        `[clod] Startup sanity check failed (will retry automatically via background sync): ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    outboxSyncWorker = startOutboxAndVaultSyncWorker({
      db,
      clod,
      authCrypto,
      config,
      getAccountUsername: () => initialClodAccount,
    });
    depositPoller = startDepositPoller({ db, clod, config });
    withdrawalPoller = startWithdrawalPoller({ db, clod, config });
  } else {
    console.warn(
      '[goonbank] CLOD_API_TOKEN is not set — deposit, withdrawal, and outbox workers are paused until configured.',
    );
  }

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`[goonbank] Received ${signal} — shutting down gracefully...`);

    outboxSyncWorker?.stop();
    depositPoller?.stop();
    withdrawalPoller?.stop();
    interestScheduler?.stop();

    if (webHandle) {
      await webHandle.stop().catch(() => {});
    }

    db.close();
    console.info('[goonbank] Shutdown complete.');
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[goonbank] Fatal startup error:', error);
  process.exit(1);
});
