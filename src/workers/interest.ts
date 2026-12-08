import { CronJob } from 'cron';
import type { AppConfig } from '../config.js';
import type { ClodClientLike } from '../clod.js';
import { getNewYorkDateString, INTEREST_TIMEZONE, type GoonBankDB } from '../db.js';
import type { WorkerStatus } from './deposits.js';

export { getNewYorkDateString, INTEREST_TIMEZONE };

export interface LoanInterestTickResult {
  runDate: string;
  loansDefaulted: number;
  loansTicked: number;
  loansAccrued: number;
  loanInterestAdded: number;
}

export interface InterestJobResult {
  executed: boolean;
  runDate: string;
  totalPaid: number;
  accountsPaid: number;
  loansDefaulted: number;
  loansAccrued: number;
  loanInterestAdded: number;
  underfundedWarning: boolean;
  totalLiabilities: number;
  liveVaultBalance: number | null;
}

export interface InterestSchedulerHandle {
  stop(): void;
  getNextRunIso(): string | null;
  runNow(): Promise<InterestJobResult>;
  tickLoansNow(): LoanInterestTickResult;
  getLoanTickerStatus(): WorkerStatus;
}

export function tickLoanInterestOnce(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config?: { defaultOutageGraceMs?: number };
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): LoanInterestTickResult {
  const { db, clod = null, config = {}, now = new Date(), logger = console } = deps;
  const runDate = getNewYorkDateString(now);
  const graceMs = config.defaultOutageGraceMs ?? 30 * 60 * 1000;
  const outageGraceActive = clod?.isOutageGraceActive?.(graceMs, now) ?? false;

  // 1. Flip overdue active loans (> 7d) to 'defaulted' unless Clod is in an outage grace window.
  const defaults = outageGraceActive ? [] : db.processOverdueLoans(now);
  for (const d of defaults) {
    logger.warn(
      `[interest] Defaulted overdue loan #${d.loanId} (${d.clodOwner}): seized=${d.seizedCollateral}, remainingOwed=${d.remainingOwed}`,
    );
  }

  // 2. Continuously compound interest on all currently active & defaulted loans up to `now`.
  const loanInterest = db.accrueContinuousLoanInterest(now, runDate);

  return {
    runDate,
    loansDefaulted: defaults.length,
    loansTicked: loanInterest.loansTicked,
    loansAccrued: loanInterest.loansAccrued,
    loanInterestAdded: loanInterest.totalInterestAdded,
  };
}

export async function runDailyInterestOnce(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'> & { defaultOutageGraceMs?: number };
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<InterestJobResult> {
  const { db, clod = null, config, now = new Date(), logger = console } = deps;
  const runDate = getNewYorkDateString(now);
  const graceMs = config.defaultOutageGraceMs ?? 30 * 60 * 1000;
  const outageGraceActive = clod?.isOutageGraceActive?.(graceMs, now) ?? false;

  if (outageGraceActive) {
    logger.info('[interest] Outage grace window active — deferring 7d loan default transitions.');
  }

  // 1 & 2. Process overdue loan defaults (unless in outage grace) and bring continuous loan interest up to `now`.
  const loanTick = tickLoanInterestOnce({ db, clod, config, now, logger });
  if (loanTick.loansAccrued > 0) {
    logger.info(
      `[interest] Accrued ${loanTick.loanInterestAdded} continuous loan interest across ${loanTick.loansAccrued} loan(s) at ${runDate} check.`,
    );
  }

  // 3. Pay 1% daily compounding savings interest on >= 24h eligible deposits (idempotent per runDate).
  const execution = db.executeDailyInterest(runDate, now);
  const liabilities = db.getTotalLiabilities(now).total;

  if (!execution.executed) {
    logger.info(`[interest] Savings interest run for ${runDate} already executed — skipping.`);
    return {
      executed: false,
      runDate,
      totalPaid: 0,
      accountsPaid: 0,
      loansDefaulted: loanTick.loansDefaulted,
      loansAccrued: loanTick.loansAccrued,
      loanInterestAdded: loanTick.loanInterestAdded,
      underfundedWarning: false,
      totalLiabilities: liabilities,
      liveVaultBalance: null,
    };
  }

  logger.info(
    `[interest] Executed ${runDate}: paid ${execution.totalPaid} savings interest across ${execution.accountsPaid} account(s). Total liabilities: ${liabilities}.`,
  );

  let liveVaultBalance: number | null = null;
  let underfundedWarning = false;

  if (clod) {
    try {
      const wallet = await clod.getBankWallet(config.bankClodOwner, config.bankWalletName);
      if (wallet) {
        liveVaultBalance = wallet.balance;
        if (liabilities > wallet.balance) {
          underfundedWarning = true;
          logger.warn(
            `[interest] RESERVE WARNING: Total user liabilities (${liabilities}) exceed live ${config.bankClodOwner}/${config.bankWalletName} balance (${wallet.balance}) by ${liabilities - wallet.balance}!`,
          );
        }
      } else {
        logger.warn(
          `[interest] Could not locate live Clod wallet ${config.bankClodOwner}/${config.bankWalletName} for reserve check.`,
        );
      }
    } catch (error) {
      logger.warn(
        `[interest] Failed to fetch live Clod balance for reserve check: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return {
    executed: true,
    runDate,
    totalPaid: execution.totalPaid,
    accountsPaid: execution.accountsPaid,
    loansDefaulted: loanTick.loansDefaulted,
    loansAccrued: loanTick.loansAccrued,
    loanInterestAdded: loanTick.loanInterestAdded,
    underfundedWarning,
    totalLiabilities: liabilities,
    liveVaultBalance,
  };
}

export function startInterestScheduler(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config: AppConfig;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): InterestSchedulerHandle {
  const { db, clod = null, config, logger = console } = deps;
  const tickIntervalMs = config.loanInterestTickMs ?? config.pollIntervalMs;

  const job = CronJob.from({
    cronTime: '0 0 * * *',
    timeZone: INTEREST_TIMEZONE,
    start: true,
    onTick: () => {
      void runDailyInterestOnce({ db, clod, config, logger }).catch((error) => {
        logger.error(
          `[interest] Scheduled midnight job failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    },
  });

  let stopped = false;
  const tickerStatus: WorkerStatus = {
    running: true,
    lastRunAt: null,
    lastSuccessAt: null,
    lastError: null,
    processedTotal: 0,
  };

  const runLoanTick = (): LoanInterestTickResult => {
    const now = new Date();
    tickerStatus.lastRunAt = now.toISOString();
    try {
      const result = tickLoanInterestOnce({ db, clod, config, now, logger });
      tickerStatus.lastSuccessAt = new Date().toISOString();
      tickerStatus.lastError = null;
      tickerStatus.processedTotal += result.loansAccrued;
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      tickerStatus.lastError = message;
      logger.error(`[interest] Continuous loan interest tick failed: ${message}`);
      throw error;
    }
  };

  // Run an initial catch-up tick immediately on startup, then tick continuously every interval.
  try {
    runLoanTick();
  } catch {
    // Error already logged in runLoanTick.
  }

  const loanTimer = setInterval(() => {
    if (stopped) return;
    try {
      runLoanTick();
    } catch {
      // Error already logged in runLoanTick.
    }
  }, tickIntervalMs);
  loanTimer.unref?.();

  const nextIso = job.nextDate().toISO();
  logger.info(
    `[interest] Scheduled daily savings (1%) at 00:00 ${INTEREST_TIMEZONE} (next: ${nextIso}) & continuous loan interest ticker (${config.loans.dailyRateBps / 100}%/day active, ${config.loans.defaultDailyRateBps / 100}%/day default) every ${tickIntervalMs}ms`,
  );

  return {
    stop() {
      stopped = true;
      tickerStatus.running = false;
      clearInterval(loanTimer);
      job.stop();
    },
    getNextRunIso() {
      try {
        return job.nextDate().toISO();
      } catch {
        return null;
      }
    },
    async runNow() {
      return runDailyInterestOnce({ db, clod, config, logger });
    },
    tickLoansNow() {
      return runLoanTick();
    },
    getLoanTickerStatus() {
      return { ...tickerStatus };
    },
  };
}
