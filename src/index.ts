import { loadConfig } from './config.js';
import { ClodClient, normalizeWalletRef } from './clod.js';
import { GoonBankDB } from './db.js';
import { startDepositPoller, type PollerHandle } from './workers/deposits.js';
import { startWithdrawalPoller } from './workers/withdrawals.js';
import { startInterestScheduler, type InterestSchedulerHandle } from './workers/interest.js';
import { startDiscordBot, type BotHandle } from './bot/index.js';
import { startWebServer, type WebServerHandle } from './web/server.js';

async function main(): Promise<void> {
  const config = loadConfig();
  console.info(
    `[goonbank] Booting GoonBank (bank=${config.bankClodOwner}/${config.bankWalletName}, order=${config.withdrawalOrder}, poll=${config.pollIntervalMs}ms, db=${config.dbPath})`,
  );

  const db = new GoonBankDB(config.dbPath);
  const clod = config.clodApiToken
    ? new ClodClient({
        baseUrl: config.clodApiBaseUrl,
        token: config.clodApiToken,
      })
    : null;

  let initialClodAccount: string | null = null;
  let depositPoller: PollerHandle | null = null;
  let withdrawalPoller: PollerHandle | null = null;
  let interestScheduler: InterestSchedulerHandle | null = null;
  let botHandle: BotHandle | null = null;
  let webHandle: WebServerHandle | null = null;

  // Start read-only dashboard immediately so health checks pass even while connecting to external APIs.
  webHandle = await startWebServer({
    db,
    clod,
    config,
    getDepositWorker: () => depositPoller,
    getWithdrawalWorker: () => withdrawalPoller,
    getInterestScheduler: () => interestScheduler,
    getInitialClodAccount: () => initialClodAccount,
  });

  // Always arm the midnight America/New_York daily interest scheduler.
  interestScheduler = startInterestScheduler({ db, clod, config });

  if (clod) {
    // Startup sanity check: GET /me and GET /wallets on Clod, logging live GoonBank balance.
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
          `[clod] Live ${bankWallet.owner}/${bankWallet.name} vault balance: ${bankWallet.balance.toLocaleString('en-US')}`,
        );
      } else {
        console.warn(
          `[clod] Wallet ${config.bankClodOwner}/${config.bankWalletName} not found among ${wallets.length} returned wallet(s): ${wallets.map((w) => `${w.owner}/${w.name}`).join(', ') || '(none)'}`,
        );
      }

      // Inspect sample pending request direction if any open requests exist on startup.
      try {
        const openRequests = await clod.getRequests();
        if (openRequests.length > 0) {
          const sample = openRequests[0]!;
          const from = normalizeWalletRef(sample.from);
          const to = normalizeWalletRef(sample.to);
          console.info(
            `[clod] Open requests on startup: ${openRequests.length} (sample id=${sample.id} from=${from.owner}/${from.name} to=${to.owner}/${to.name} amount=${sample.amount})`,
          );
        }
      } catch {
        // Non-fatal on startup; withdrawal poller will log if /requests fails.
      }
    } catch (error) {
      console.error(
        `[clod] Startup sanity check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    depositPoller = startDepositPoller({ db, clod, config });
    withdrawalPoller = startWithdrawalPoller({ db, clod, config });
  } else {
    console.warn(
      '[goonbank] CLOD_API_TOKEN is not set — deposit and withdrawal pollers are paused until configured.',
    );
  }

  try {
    botHandle = await startDiscordBot({ db, clod, config });
  } catch (error) {
    console.error(
      `[discord] Failed to start Discord bot: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`[goonbank] Received ${signal} — shutting down gracefully...`);

    depositPoller?.stop();
    withdrawalPoller?.stop();
    interestScheduler?.stop();

    if (botHandle) {
      await botHandle.stop().catch(() => {});
    }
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
