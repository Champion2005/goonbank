import { CronJob } from 'cron';
import type { AppConfig } from '../config.js';
import type { ClodClientLike } from '../clod.js';
import type { GoonBankDB } from '../db.js';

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
}

export async function runDailyInterestOnce(deps: {
  db: GoonBankDB;
  clod?: ClodClientLike | null;
  config: Pick<AppConfig, 'bankClodOwner' | 'bankWalletName'>;
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<InterestJobResult> {
  const { db, clod = null, config, now = new Date(), logger = console } = deps;
  const runDate = getNewYorkDateString(now);

  // 1. Flip any overdue active loans (> 7d) to 'defaulted' and seize their GoonBank collateral first.
  const defaults = db.processOverdueLoans(now);
  for (const d of defaults) {
    logger.warn(
      `[interest] Defaulted overdue loan #${d.loanId} (${d.clodOwner}): seized=${d.seizedCollateral}, remainingOwed=${d.remainingOwed}`,
    );
  }

  // 2. Accrue daily loan interest (12% daily while active; 100% daily while defaulted), idempotent per (runDate, loanId).
  const loanInterest = db.executeDailyLoanInterest(runDate, now);
  if (loanInterest.loansAccrued > 0) {
    logger.info(
      `[interest] Accrued ${loanInterest.totalInterestAdded} loan interest across ${loanInterest.loansAccrued} loan(s) for ${runDate}.`,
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
      loansDefaulted: defaults.length,
      loansAccrued: loanInterest.loansAccrued,
      loanInterestAdded: loanInterest.totalInterestAdded,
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
    loansDefaulted: defaults.length,
    loansAccrued: loanInterest.loansAccrued,
    loanInterestAdded: loanInterest.totalInterestAdded,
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

  const nextIso = job.nextDate().toISO();
  logger.info(
    `[interest] Scheduled daily savings (1%) & loan (12% / 100% default) interest job at 00:00 ${INTEREST_TIMEZONE} (next: ${nextIso})`,
  );

  return {
    stop() {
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
  };
}
