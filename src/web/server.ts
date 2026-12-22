import crypto from 'node:crypto';
import http from 'node:http';
import type { AppConfig } from '../config.js';
import {
  computeBorrowableLimits,
  computeEffectiveUncollateralizedCap,
  computeLoanUtilizationSurchargeBps,
  getLoanTiers,
  type CreditEventType,
  type LoanRateContext,
} from '../credit.js';
import { BOND_EARLY_EXIT_SPREAD_BPS, BOND_MIN_PRINCIPAL } from '../bonds.js';
import { RESERVE_MIN_STAKE } from '../reserve.js';
import { buildGoonBankGuidePayload } from '../guide-data.js';
import { computeBankHealth } from '../health.js';
import {
  executeGoonPaySend,
  getGoonPayOverview,
  GOONPAY_FEE_RATE_PCT,
  GOONPAY_FEE_WAIVER_THRESHOLD,
  GOONPAY_FLAT_FEE,
  setGoonPayFavorite,
} from '../goonpay.js';
import {
  computeGoonWorth,
  computeGoonWorthLeaderboard,
  normalizeGoonWorthRange,
} from '../goonworth.js';
import type { MacroTelemetrySnapshot } from '../macro.js';
import {
  ClodApiError,
  ClodClient,
  exchangeClodConnectCode,
  isTransientClodError,
  type ClodCircuitState,
  type ClodClientLike,
  type ClodConnectTokenResponse,
  type ClodMe,
} from '../clod.js';
import { createClodBearerVerifier } from '../api-auth.js';
import { handleGoonBankDiscordCommand } from '../discord-app.js';
import type { ActivityFilterType, GoonBankDB } from '../db.js';
import { fromUnits, toUnits } from '../money.js';
import type { PollerHandle, WorkerStatus } from '../workers/deposits.js';
import { settleMaturedBondsOnLedger, settlingBondIds, type InterestSchedulerHandle } from '../workers/interest.js';
import { extractClodEntryId, syncVaultSnapshotOnce } from '../workers/outbox.js';
import {
  buildClodConnectAuthorizeUrl,
  buildCookie,
  buildDiscordAuthorizeUrl,
  CLOD_CONNECT_STATE_COOKIE_NAME,
  createAuthCrypto,
  createOAuthStateCookieValue,
  createSessionCookieValue,
  exchangeDiscordCodeAndVerifyGuild,
  isDiscordOAuthEnabled,
  OAUTH_STATE_COOKIE_NAME,
  readSessionFromRequest,
  SESSION_COOKIE_NAME,
  verifyClodState,
  verifyOAuthState,
  type AuthCrypto,
  type AuthSession,
} from './auth.js';
import {
  applyRateLimitHeaders,
  createRateLimiter,
  extractClientIp,
  isLoopbackAddress,
  pickTightestDecision,
  sendRateLimited,
  type RateLimitDecision,
  type RateLimitRule,
} from '../rate-limit.js';
import { renderDashboardHtml } from './dashboard.js';

export interface VaultStateSnapshot {
  configured: boolean;
  connected: boolean;
  circuitState: ClodCircuitState;
  outageGraceActive: boolean;
  walletFound: boolean;
  walletDisplay: string | null;
  accountUsername: string | null;
  vaultBalance: number | null;
  lastFetchedAt: string | null;
  lastError: string | null;
}

export interface RateLimitConfig {
  authPerIp?: RateLimitRule;
  failedAuthPerIp?: RateLimitRule;
  internalValidPerIp?: RateLimitRule;
  internalFailedPerIp?: RateLimitRule;
  publicPerIp?: RateLimitRule;
  authReadPerUser?: RateLimitRule;
  heavyRead?: RateLimitRule;
  writePerUserIp?: RateLimitRule;
  moneyBurstPerUserIp?: RateLimitRule;
  tokenRevealPerUserIp?: RateLimitRule;
}

export interface WebServerDeps {
  db: GoonBankDB;
  clod: ClodClientLike | null;
  authCrypto?: AuthCrypto;
  config: AppConfig;
  getDepositWorker: () => PollerHandle | null;
  getWithdrawalWorker: () => PollerHandle | null;
  getOutboxWorker?: () => PollerHandle | null;
  getInterestScheduler: () => InterestSchedulerHandle | null;
  getInitialClodAccount: () => string | null;
  verifyClodToken?: (token: string) => Promise<ClodMe>;
  exchangeConnectCode?: (code: string) => Promise<ClodConnectTokenResponse>;
  createUserClod?: (token: string) => ClodClientLike;
  rateLimits?: RateLimitConfig;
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

const MAX_BODY_BYTES = 16 * 1024;

const VALID_ACTIVITY_TYPES = new Set<ActivityFilterType>([
  'all',
  'cash',
  'goonpay',
  'reserve',
  'bonds',
  'loans',
  'other',
  'deposit',
  'withdrawal',
  'goonpay_sent',
  'goonpay_received',
  'reserve_stake',
  'reserve_redeem',
  'borrow',
  'repayment',
  'collateral_seizure',
  'interest',
  'seed',
  'bond_buy',
  'bond_mature',
  'bond_redeem',
  'cross_collateral_seizure',
  'wealth_tax',
]);

const VALID_CREDIT_EVENT_TYPES = new Set<CreditEventType>([
  'clodstreet_liquidation',
  'cross_collateral_seizure',
  'cross_collateral_clean_close',
  'bond_matured',
]);

function verifySameOriginBrowserRequest(
  req: http.IncomingMessage,
  expectedOrigin: string,
): { ok: true } | { ok: false; error: string } {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const secFetchSite =
    typeof req.headers['sec-fetch-site'] === 'string' ? req.headers['sec-fetch-site'].trim().toLowerCase() : '';
  const host = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  const isLocalHost = /^((localhost|127\.0\.0\.1)(:\d+)?)$/i.test(host);
  const allowedOrigins = isLocalHost ? [expectedOrigin, `http://${host}`] : [expectedOrigin];

  if (!originHeader || !allowedOrigins.includes(originHeader)) {
    return { ok: false, error: 'Forbidden: invalid or missing Origin header' };
  }
  if (secFetchSite !== 'same-origin') {
    return { ok: false, error: 'Forbidden: write endpoints only accept same-origin browser requests' };
  }
  return { ok: true };
}

function normalizeActivityPerPage(raw: string | null): 10 | 25 | 50 | 100 {
  const n = Number(raw);
  if (n === 10 || n === 25 || n === 50 || n === 100) return n;
  return 10;
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
  isHead = false,
): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(isHead ? undefined : JSON.stringify(body));
}

function redirect(
  res: http.ServerResponse,
  location: string,
  cookies?: string[],
): void {
  const headers: Record<string, string | string[]> = {
    Location: location,
    'Cache-Control': 'no-store',
  };
  if (cookies && cookies.length > 0) {
    headers['Set-Cookie'] = cookies;
  }
  res.writeHead(302, headers);
  res.end();
}

class BodyParseError extends Error {
  constructor(
    public readonly status: 400 | 413,
    message: string,
  ) {
    super(message);
    this.name = 'BodyParseError';
  }
}

function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

const V1_MONEY_MOVING_PATHS = new Set([
  '/api/v1/deposit',
  '/api/v1/withdraw',
  '/api/v1/loans/borrow',
  '/api/v1/loans/repay',
  '/api/v1/bonds/buy',
  '/api/v1/goonpay/send',
  '/api/v1/reserve/stake',
  '/api/v1/reserve/redeem',
]);

const API_MONEY_MOVING_PATHS = new Set([
  '/api/actions/deposit',
  '/api/actions/withdraw',
  '/api/actions/borrow',
  '/api/actions/repay',
  '/api/actions/reserve/stake',
  '/api/actions/reserve/redeem',
  '/api/bonds/buy',
  '/api/goonpay/send',
]);

function isV1MoneyMoving(pathname: string, method: string): boolean {
  if (method !== 'POST') return false;
  return V1_MONEY_MOVING_PATHS.has(pathname) || /^\/api\/v1\/bonds\/[^/]+\/redeem$/.test(pathname);
}

function isApiMoneyMoving(pathname: string, method: string): boolean {
  if (method !== 'POST') return false;
  return API_MONEY_MOVING_PATHS.has(pathname) || /^\/api\/bonds\/[^/]+\/redeem$/.test(pathname);
}

function setPublicCorsHeaders(res: http.ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new BodyParseError(413, 'Payload too large');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BodyParseError(400, 'Invalid JSON body');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new BodyParseError(400, 'Expected JSON object');
  }
  return parsed as Record<string, unknown>;
}

function makeCorrelationTag(): string {
  return `gb:${crypto.randomBytes(4).toString('hex')}`;
}

function verifyBridgeAuth(req: http.IncomingMessage, secret: string | null): boolean {
  if (!secret) return false;
  const auth = req.headers.authorization;
  const headerToken =
    typeof auth === 'string' && auth.startsWith('Bearer ')
      ? auth.slice('Bearer '.length).trim()
      : typeof req.headers['x-bridge-secret'] === 'string'
        ? req.headers['x-bridge-secret'].trim()
        : '';
  if (!headerToken) return false;
  const expectedBuf = Buffer.from(secret, 'utf8');
  const providedBuf = Buffer.from(headerToken, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function startWebServer(deps: WebServerDeps): Promise<WebServerHandle> {
  const {
    db,
    clod,
    config,
    getDepositWorker,
    getWithdrawalWorker,
    getOutboxWorker = () => null,
    getInterestScheduler,
    getInitialClodAccount,
    logger = console,
  } = deps;

  const dashboardHtml = renderDashboardHtml();
  const scriptMatch = dashboardHtml.match(/<script>([\s\S]*?)<\/script>/);
  if (!scriptMatch) {
    throw new Error('Dashboard HTML is missing inline <script> block for CSP hash');
  }
  const scriptHash = crypto.createHash('sha256').update(scriptMatch[1]!, 'utf8').digest('base64');
  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'sha256-${scriptHash}'`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://cdn.discordapp.com",
    "connect-src 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');

  const loopbackNonce = crypto.randomBytes(32).toString('hex');
  const loopbackNonceBuf = Buffer.from(loopbackNonce, 'utf8');
  const isTrustedLoopback = (req: http.IncomingMessage): boolean => {
    if (!isLoopbackAddress(req.socket?.remoteAddress)) return false;
    const header = req.headers['x-internal-loopback'];
    if (typeof header !== 'string' || !header) return false;
    const providedBuf = Buffer.from(header, 'utf8');
    return providedBuf.length === loopbackNonceBuf.length && crypto.timingSafeEqual(providedBuf, loopbackNonceBuf);
  };

  const limiter = createRateLimiter();
  const rlCfg = {
    authPerIp: deps.rateLimits?.authPerIp ?? { max: 20, windowMs: 60_000 },
    failedAuthPerIp: deps.rateLimits?.failedAuthPerIp ?? { max: 15, windowMs: 300_000 },
    internalValidPerIp: deps.rateLimits?.internalValidPerIp ?? { max: 300, windowMs: 60_000 },
    internalFailedPerIp: deps.rateLimits?.internalFailedPerIp ?? { max: 10, windowMs: 300_000 },
    publicPerIp: deps.rateLimits?.publicPerIp ?? { max: 60, windowMs: 60_000 },
    authReadPerUser: deps.rateLimits?.authReadPerUser ?? { max: 120, windowMs: 60_000 },
    heavyRead: deps.rateLimits?.heavyRead ?? { max: 40, windowMs: 60_000 },
    writePerUserIp: deps.rateLimits?.writePerUserIp ?? { max: 20, windowMs: 60_000 },
    moneyBurstPerUserIp: deps.rateLimits?.moneyBurstPerUserIp ?? { max: 5, windowMs: 5_000 },
    tokenRevealPerUserIp: deps.rateLimits?.tokenRevealPerUserIp ?? { max: 5, windowMs: 60_000 },
  };

  const startedAtMs = Date.now();
  const redeemingBondIds = settlingBondIds;
  const redeemingReserveOwners = new Set<string>();
  const authCrypto = deps.authCrypto ?? createAuthCrypto(db, config.discord.sessionSecret);
  const oauthEnabled = isDiscordOAuthEnabled(config.discord);
  const expectedOrigin = new URL(config.discord.redirectUri).origin;
  const bearerVerifier = createClodBearerVerifier({
    clodApiBaseUrl: config.clodApiBaseUrl,
    adminIds: config.discord.adminIds,
    verifyToken: deps.verifyClodToken,
  });
  const makeUserClod =
    deps.createUserClod ??
    ((token: string): ClodClientLike =>
      new ClodClient({
        baseUrl: config.clodApiBaseUrl,
        token,
      }));
  const exchangeConnectCode =
    deps.exchangeConnectCode ??
    ((code: string) => exchangeClodConnectCode(config.clodApiBaseUrl, code));

  /**
   * Non-blocking snapshot reader: reads persisted SQLite vault snapshot + live circuit health
   * in <1ms so HTTP requests NEVER hang when clod.boratto.ca is throwing 502s or timing out.
   */
  function getNonBlockingVaultState(now: Date = new Date()): VaultStateSnapshot {
    if (!clod) {
      return {
        configured: false,
        connected: false,
        circuitState: 'closed',
        outageGraceActive: false,
        walletFound: false,
        walletDisplay: null,
        accountUsername: null,
        vaultBalance: null,
        lastFetchedAt: null,
        lastError: null,
      };
    }

    const persisted = db.getVaultSnapshot();
    const health = clod.getHealth?.() ?? {
      circuitState: 'closed' as ClodCircuitState,
      consecutiveFailures: 0,
      lastSuccessAt: persisted.syncedAt,
      lastFailureAt: null,
      lastError: null,
      nextProbeAt: null,
      recoveredAt: null,
    };
    const outageGraceActive =
      clod.isOutageGraceActive?.(config.defaultOutageGraceMs, now) ?? false;
    const isConnected = health.circuitState === 'closed' && health.consecutiveFailures === 0 && Boolean(persisted.syncedAt || health.lastSuccessAt);

    return {
      configured: true,
      connected: isConnected,
      circuitState: health.circuitState,
      outageGraceActive,
      walletFound: persisted.walletFound,
      walletDisplay:
        persisted.walletDisplay ??
        `${config.bankWalletName}@${getInitialClodAccount() ?? persisted.accountUsername ?? config.bankClodOwner}`,
      accountUsername: getInitialClodAccount() ?? persisted.accountUsername,
      vaultBalance: persisted.vaultBalance,
      lastFetchedAt: persisted.syncedAt ?? health.lastSuccessAt,
      lastError: health.lastError,
    };
  }

  function triggerBackgroundRefresh(): void {
    const outbox = getOutboxWorker();
    if (outbox) {
      void outbox.triggerNow();
    } else if (clod) {
      void syncVaultSnapshotOnce({
        db,
        clod,
        config,
        accountUsername: getInitialClodAccount(),
      }).catch(() => {});
    }
  }

  function buildPersonalSnapshot(
    session: AuthSession,
    vaultState: VaultStateSnapshot,
    ownerDisplayMap: Map<string, string>,
    now: Date,
    rateContext?: LoanRateContext,
  ) {
    const breakdown = db.getBalanceBreakdown(session.discordId, now);
    const loanPool = db.getLoanPoolMetrics(
      vaultState.vaultBalance,
      config.loans.poolUtilizationCap,
    );
    const effectiveRateContext: LoanRateContext = rateContext ?? {
      fedBaseDailyRateBps: db.ensureFedDecisionForDate({
        now,
        liveVaultBalance: vaultState.vaultBalance,
        poolUtilizationCap: config.loans.poolUtilizationCap,
      }).policyDailyRateBps,
      utilizationPct: loanPool.utilizationPct,
    };
    const goonScore = db.getGoonScore(session.discordId, config.loans, now, effectiveRateContext);
    const openLoan = db.getOpenLoanByOwner(session.discordId);
    const openLoanDetail = openLoan ? db.getLoanDetail(openLoan.id) : null;
    const tokenRow = db.getEncryptedClodToken(session.discordId);
    const cc = db.getCrossCollateralState(session.discordId);
    const depShare = db.getDepositorShareSummary(now);
    const userNonXcUnits = Math.max(0, toUnits(breakdown.total) - toUnits(cc.pledgedAmount));
    const userEligibleForShare = Math.min(breakdown.eligible, fromUnits(userNonXcUnits));
    const estDailyInterest =
      breakdown.activeLoanStatus !== 'defaulted' &&
      userEligibleForShare > 0 &&
      depShare.eligibleDepositsTotal > 0
        ? Math.floor(
            (toUnits(depShare.todayPool) * toUnits(userEligibleForShare)) /
              toUnits(depShare.eligibleDepositsTotal),
          ) / 100
        : 0;
    const unlockedDeposits = Math.max(0, breakdown.total - breakdown.collateralLocked - cc.pledgedAmount);
    const lifetimeRepaidLoanInterest = db.getEligibleRepaidLoanInterest(session.discordId);
    const earnedUncollateralizedCap = computeEffectiveUncollateralizedCap({
      tierCap: goonScore.tier.uncollateralizedCap,
      lifetimeInterestPaid: lifetimeRepaidLoanInterest,
      totalLoanPool: loanPool.totalLoanPool,
    });
    const { personalLoanCap: personalCap, maxBorrowable } = computeBorrowableLimits({
      unlockedDeposits,
      collateralMultiplier: goonScore.tier.collateralMultiplier,
      earnedUncollateralizedCap,
      totalLoanPool: loanPool.totalLoanPool,
      availableLoanPool: loanPool.availableLoanPool,
      hasOpenLoan: Boolean(openLoan),
      clodOnline: vaultState.circuitState === 'closed',
    });

    const clodWalletBalance = db.getKnownOwnerWalletBalance(session.discordId);
    const depositRepayCapacity = openLoan
      ? db.getMaxDepositRepayment(session.discordId, config.loans, now)
      : null;
    const goonScorePreview = openLoan
      ? db.getLoanRepaymentGoonScorePreview(session.discordId, config.loans, now)
      : null;
    const maxPledgeable =
      breakdown.activeLoanStatus === 'defaulted'
        ? 0
        : Math.max(0, Math.round((breakdown.total - breakdown.collateralLocked) * 100) / 100);
    const myLoans = db.getLoansByOwner(session.discordId, 200).map((l) => ({
      ...l,
      displayName: ownerDisplayMap.get(l.clodOwner) ?? session.username,
    }));

    return {
      account: {
        ...breakdown,
        displayName: ownerDisplayMap.get(session.discordId) ?? session.username,
        clodWalletBalance,
        goonScore,
        lifetimeRepaidLoanInterest,
        earnedUncollateralizedCap,
        tierUncollateralizedCap: goonScore.tier.uncollateralizedCap,
        personalLoanCap: personalCap,
        maxBorrowable,
        estDailyInterest,
      },
      openLoan: openLoanDetail
        ? {
            ...openLoanDetail,
            displayName: ownerDisplayMap.get(session.discordId) ?? session.username,
            depositRepayCapacity,
            goonScorePreview,
          }
        : null,
      myLoans,
      crossCollateral: {
        ...cc,
        maxPledgeable,
      },
      hasClodToken: Boolean(tokenRow),
      clodUsername: tokenRow?.clodUsername ?? null,
    };
  }

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const isHead = method === 'HEAD';
    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    } catch {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
      sendJson(res, 400, { error: 'Malformed request URL' }, isHead);
      return;
    }
    const isSecureReq =
      req.headers['x-forwarded-proto'] === 'https' ||
      config.discord.redirectUri.startsWith('https://');
    const clientIp = extractClientIp(req);
    const trustedLoopback = isTrustedLoopback(req);

    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

    try {
      // Rate limit /auth/* routes per IP
      if (url.pathname.startsWith('/auth/')) {
        const rl = limiter.consume(`auth:${clientIp}`, rlCfg.authPerIp);
        applyRateLimitHeaders(res, rl);
        if (!rl.allowed) {
          sendRateLimited(res, rl, isHead);
          return;
        }
      }

      // ---- Discord OAuth Routes ----
      if (url.pathname === '/auth/discord' && method === 'GET') {
        if (!oauthEnabled) {
          redirect(res, '/?auth_error=oauth_not_configured');
          return;
        }
        const { state, cookieValue } = createOAuthStateCookieValue(authCrypto);
        const stateCookie = buildCookie(OAUTH_STATE_COOKIE_NAME, cookieValue, {
          maxAgeSec: 600,
          secure: isSecureReq,
        });
        redirect(res, buildDiscordAuthorizeUrl(config.discord, state), [stateCookie]);
        return;
      }

      if (url.pathname === '/auth/discord/callback' && method === 'GET') {
        const clearState = buildCookie(OAUTH_STATE_COOKIE_NAME, '', {
          maxAgeSec: 0,
          secure: isSecureReq,
        });

        if (!oauthEnabled) {
          redirect(res, '/?auth_error=oauth_not_configured', [clearState]);
          return;
        }

        const errParam = url.searchParams.get('error');
        if (errParam) {
          redirect(res, '/?auth_error=cancelled', [clearState]);
          return;
        }

        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        if (!code || !verifyOAuthState(req, state, authCrypto)) {
          redirect(res, '/?auth_error=invalid_state', [clearState]);
          return;
        }

        const result = await exchangeDiscordCodeAndVerifyGuild(code, config.discord);
        if (!result.ok) {
          logger.warn(`[auth] Discord OAuth rejected: ${result.reason}`);
          redirect(res, `/?auth_error=${result.reason}`, [clearState]);
          return;
        }

        const sessionVal = createSessionCookieValue(result.user, authCrypto);
        const sessionCookie = buildCookie(SESSION_COOKIE_NAME, sessionVal, {
          maxAgeSec: 7 * 24 * 60 * 60,
          secure: isSecureReq,
        });
        logger.info(`[auth] Authenticated Discord user ${result.user.username} (${result.user.id})`);
        redirect(res, '/', [clearState, sessionCookie]);
        return;
      }

      if (url.pathname === '/auth/logout' && (method === 'POST' || method === 'GET')) {
        const clearSession = buildCookie(SESSION_COOKIE_NAME, '', {
          maxAgeSec: 0,
          secure: isSecureReq,
        });
        if (method === 'POST') {
          res.setHeader('Set-Cookie', clearSession);
          sendJson(res, 200, { ok: true });
          return;
        }
        redirect(res, '/', [clearSession]);
        return;
      }

      // ---- Clod Connect OAuth-style Routes ----
      if (url.pathname === '/auth/clod' && method === 'GET') {
        const currentSession = readSessionFromRequest(req, authCrypto, config.discord.adminIds);
        if (!currentSession) {
          redirect(res, '/auth/discord');
          return;
        }
        const { state, cookieValue } = createOAuthStateCookieValue(authCrypto);
        const stateCookie = buildCookie(CLOD_CONNECT_STATE_COOKIE_NAME, cookieValue, {
          maxAgeSec: 600,
          secure: isSecureReq,
        });
        const callbackUri = `${expectedOrigin}/auth/clod/callback`;
        redirect(
          res,
          buildClodConnectAuthorizeUrl(config.clodApiBaseUrl, callbackUri, state),
          [stateCookie],
        );
        return;
      }

      if (url.pathname === '/auth/clod/callback' && method === 'GET') {
        const clearState = buildCookie(CLOD_CONNECT_STATE_COOKIE_NAME, '', {
          maxAgeSec: 0,
          secure: isSecureReq,
        });
        const currentSession = readSessionFromRequest(req, authCrypto, config.discord.adminIds);
        if (!currentSession) {
          redirect(res, '/?auth_error=login_required', [clearState]);
          return;
        }
        const errParam = url.searchParams.get('error');
        if (errParam) {
          redirect(res, '/account/wallet?clod_error=cancelled', [clearState]);
          return;
        }
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        if (!code || !verifyClodState(req, state, authCrypto)) {
          redirect(res, '/account/wallet?clod_error=invalid_state', [clearState]);
          return;
        }
        try {
          const exchanged = await exchangeConnectCode(code);
          if (String(exchanged.id) !== currentSession.discordId) {
            logger.warn(
              `[auth] Clod Connect account mismatch: session=${currentSession.discordId} clod=${exchanged.id}`,
            );
            redirect(res, '/account/wallet?clod_error=account_mismatch', [clearState]);
            return;
          }
          const sealed = authCrypto.encryptSecret(exchanged.token);
          db.saveEncryptedClodToken(currentSession.discordId, sealed, exchanged.username);
          logger.info(
            `[auth] Connected Clod account for ${currentSession.username} (${currentSession.discordId}) via Clod Connect`,
          );
          redirect(res, '/account/wallet?clod_connected=1', [clearState]);
          return;
        } catch (error) {
          logger.warn(
            `[auth] Clod Connect token exchange failed for ${currentSession.discordId}: ${error instanceof Error ? error.message : String(error)}`,
          );
          redirect(res, '/account/wallet?clod_error=exchange_failed', [clearState]);
          return;
        }
      }

      // ---- Internal Partner Service Bridge (ClodStreet <-> GoonBank) ----
      if (url.pathname.startsWith('/api/internal/')) {
        if (!config.bridgeSecret) {
          sendJson(res, 503, { error: 'Internal bridge is not configured' }, isHead);
          return;
        }
        const failPeek = limiter.peek(`internal_fail:${clientIp}`, rlCfg.internalFailedPerIp);
        if (!failPeek.allowed) {
          sendRateLimited(res, failPeek, isHead);
          return;
        }
        if (!verifyBridgeAuth(req, config.bridgeSecret)) {
          const failRec = limiter.recordFailure(`internal_fail:${clientIp}`, rlCfg.internalFailedPerIp);
          if (!failRec.allowed) {
            sendRateLimited(res, failRec, isHead);
            return;
          }
          applyRateLimitHeaders(res, failRec);
          sendJson(res, 403, { error: 'Invalid bridge credentials' }, isHead);
          return;
        }
        const rl = limiter.consume(`internal_ok:${clientIp}`, rlCfg.internalValidPerIp);
        applyRateLimitHeaders(res, rl);
        if (!rl.allowed) {
          sendRateLimited(res, rl, isHead);
          return;
        }

        if (url.pathname.startsWith('/api/internal/user/') && (method === 'GET' || isHead)) {
          const decodedUserId = safeDecodeURIComponent(url.pathname.slice('/api/internal/user/'.length));
          const discordId = decodedUserId ? decodedUserId.trim() : '';
          if (!discordId || discordId.includes('/')) {
            sendJson(res, 400, { error: 'Invalid user ID' }, isHead);
            return;
          }
          const now = new Date();
          if (!clod) {
            db.settleMaturedBonds(now);
          }
          const vaultState = getNonBlockingVaultState(now);
          const fed = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const projectedFed = db.computeProjectedFedDecision({
            runDate: fed.runDate,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
            now,
          });
          const loanPool = db.getLoanPoolMetrics(
            vaultState.vaultBalance,
            config.loans.poolUtilizationCap,
          );
          const rateContext: LoanRateContext = {
            fedBaseDailyRateBps: fed.policyDailyRateBps,
            utilizationPct: loanPool.utilizationPct,
          };
          const balance = db.getBalanceBreakdown(discordId, now);
          const goonScore = db.getGoonScore(discordId, config.loans, now, rateContext);
          const cc = db.getCrossCollateralState(discordId);
          const depShare = db.getDepositorShareSummary(now, fed.policyDailyRateBps);
          const ownerMap = db.getKnownOwnersMap();
          const maxPledgeable =
            balance.activeLoanStatus === 'defaulted'
              ? 0
              : Math.max(0, Math.round((balance.total - balance.collateralLocked) * 100) / 100);
          sendJson(
            res,
            200,
            {
              discordId,
              displayName: ownerMap.get(discordId) ?? discordId,
              balance,
              goonScore,
              crossCollateral: {
                ...cc,
                maxPledgeable,
              },
              fed: {
                runDate: fed.runDate,
                baseDailyRateBps: fed.policyDailyRateBps,
                baseDailyRatePct: fed.policyDailyRatePct,
                fedPolicyRateBps: fed.policyDailyRateBps,
                fedSavingsRateBps: depShare.estDailyRateBps,
                projectedBaseDailyRateBps: projectedFed.policyDailyRateBps,
                projectedBaseDailyRatePct: projectedFed.policyDailyRatePct,
                stance: fed.stance,
                xcLtvPct: fed.xcLtvPct,
              },
              depositorShare: depShare,
              hasClodToken: Boolean(db.getEncryptedClodToken(discordId)),
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/internal/cross-collateral/opt-in' && method === 'POST') {
          const body = await readJsonBody(req);
          const discordId = typeof body.discordId === 'string' ? body.discordId.trim() : '';
          const enabled = Boolean(body.enabled);
          if (!discordId) {
            sendJson(res, 400, { error: 'Missing discordId' });
            return;
          }
          const resOpt = db.setCrossCollateralOptIn(discordId, enabled, new Date());
          if (!resOpt.ok) {
            sendJson(res, 422, { ok: false, error: resOpt.error });
            return;
          }
          const balance = db.getBalanceBreakdown(discordId);
          const maxPledgeable =
            balance.activeLoanStatus === 'defaulted'
              ? 0
              : Math.max(0, Math.round((balance.total - balance.collateralLocked) * 100) / 100);
          logger.info(`[bridge] Cross-collateral opt-in user=${discordId} enabled=${enabled}`);
          sendJson(res, 200, {
            ok: true,
            crossCollateral: { ...resOpt.state, maxPledgeable },
            balance,
          });
          return;
        }

        if (url.pathname === '/api/internal/cross-collateral/sync-lock' && method === 'POST') {
          const body = await readJsonBody(req);
          const discordId = typeof body.discordId === 'string' ? body.discordId.trim() : '';
          const pledgedAmount = Number(body.pledgedAmount);
          if (!discordId || !Number.isFinite(pledgedAmount) || pledgedAmount < 0) {
            sendJson(res, 400, { error: 'Invalid sync-lock parameters' });
            return;
          }
          const result = db.syncCrossCollateralLock({
            clodOwner: discordId,
            pledgedAmount,
            now: new Date(),
          });
          if (!result.ok) {
            sendJson(res, 422, { ok: false, error: result.error, maxPledgeable: result.maxPledgeable });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            crossCollateral: { ...result.state, maxPledgeable: result.maxPledgeable },
          });
          return;
        }

        if (url.pathname === '/api/internal/cross-collateral/seize' && method === 'POST') {
          const body = await readJsonBody(req);
          const seizureKey = typeof body.seizureKey === 'string' ? body.seizureKey.trim() : '';
          const discordId = typeof body.discordId === 'string' ? body.discordId.trim() : '';
          const seizeAmount = Number(body.seizeAmount);
          const nextPledgedAmount = Number(body.nextPledgedAmount ?? 0);
          const toWalletName = typeof body.toWalletName === 'string' ? body.toWalletName.trim() : '';
          const toWalletOwner = typeof body.toWalletOwner === 'string' ? body.toWalletOwner.trim() : '';
          const detail =
            typeof body.detail === 'string' && body.detail.trim()
              ? body.detail.trim()
              : 'ClodStreet cross-collateral settlement';
          if (
            !seizureKey ||
            !discordId ||
            !Number.isFinite(seizeAmount) ||
            seizeAmount < 0 ||
            !Number.isFinite(nextPledgedAmount) ||
            nextPledgedAmount < 0
          ) {
            sendJson(res, 400, { error: 'Invalid seize parameters' });
            return;
          }

          const outcome = db.seizeCrossCollateral({
            seizureKey,
            clodOwner: discordId,
            seizeAmount,
            nextPledgedAmount,
            detail,
            order: config.withdrawalOrder,
            now: new Date(),
          });

          if (!outcome.ok) {
            sendJson(res, 422, {
              ok: false,
              error: outcome.error ?? 'Cross-collateral seizure rejected',
              duplicate: false,
              seizedAmount: 0,
              entryId: null,
              crossCollateral: outcome.state,
            });
            return;
          }

          let entryId: string | null = null;
          if (!outcome.duplicate && outcome.seizedAmount > 0 && clod && toWalletName && toWalletOwner) {
            try {
              const transfer = await clod.send({
                from: { name: config.bankWalletName, owner: config.bankClodOwner },
                to: { name: toWalletName, owner: toWalletOwner },
                amount: outcome.seizedAmount,
                memo: `XC Seizure [${discordId}]`,
              });
              entryId = extractClodEntryId(transfer);
            } catch (err) {
              logger.warn(
                `[bridge] Cross-collateral Clod transfer deferred (${seizureKey}, ${outcome.seizedAmount}): ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }

          triggerBackgroundRefresh();
          logger.warn(
            `[bridge] Cross-collateral seizure user=${discordId} key=${seizureKey} seized=${outcome.seizedAmount} nextPledged=${outcome.state.pledgedAmount}`,
          );
          sendJson(res, 200, {
            ok: true,
            duplicate: outcome.duplicate,
            seizedAmount: outcome.seizedAmount,
            entryId,
            crossCollateral: outcome.state,
          });
          return;
        }

        if (url.pathname === '/api/internal/credit-event' && method === 'POST') {
          const body = await readJsonBody(req);
          const eventKey = typeof body.eventKey === 'string' ? body.eventKey.trim() : '';
          const discordId = typeof body.discordId === 'string' ? body.discordId.trim() : '';
          const eventType = typeof body.eventType === 'string' ? (body.eventType.trim() as CreditEventType) : null;
          const pointsDelta = Number(body.pointsDelta);
          const amount = Number(body.amount ?? 0);
          const detail = typeof body.detail === 'string' ? body.detail.trim() : null;
          if (
            !eventKey ||
            !discordId ||
            !eventType ||
            !VALID_CREDIT_EVENT_TYPES.has(eventType) ||
            !Number.isFinite(pointsDelta)
          ) {
            sendJson(res, 400, { error: 'Invalid credit-event parameters' });
            return;
          }
          const rec = db.recordCreditEvent({
            eventKey,
            clodOwner: discordId,
            eventType,
            pointsDelta,
            amount: Number.isFinite(amount) ? amount : 0,
            detail,
            now: new Date(),
          });
          const goonScore = db.getGoonScore(discordId, config.loans);
          logger.info(
            `[bridge] Credit event user=${discordId} type=${eventType} delta=${pointsDelta} inserted=${rec.inserted} score=${goonScore.score}`,
          );
          sendJson(res, 200, { ok: true, inserted: rec.inserted, goonScore });
          return;
        }

        if (url.pathname === '/api/internal/transfer-to-wallet' && method === 'POST') {
          if (!clod) {
            sendJson(res, 503, { error: 'Bank Clod API is not configured' });
            return;
          }
          const body = await readJsonBody(req);
          const discordId = typeof body.discordId === 'string' ? body.discordId.trim() : '';
          const toWalletName = typeof body.toWalletName === 'string' ? body.toWalletName.trim() : '';
          const toWalletOwner = typeof body.toWalletOwner === 'string' ? body.toWalletOwner.trim() : '';
          const amount = Number(body.amount);
          const memo = typeof body.memo === 'string' && body.memo.trim() ? body.memo.trim() : 'To ClodStreet';
          if (!discordId || !toWalletName || !toWalletOwner || !Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Invalid bridge transfer parameters' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const reqId = `br-wdr-${crypto.randomUUID()}`;
          const reservation = db.reserveWithdrawal({
            clodRequestId: reqId,
            clodOwner: discordId,
            amount: normalizedAmount,
            order: config.withdrawalOrder,
            createdAt: new Date(),
          });
          if (reservation.action !== 'reserved') {
            const msg =
              reservation.action === 'rejected'
                ? `${reservation.reason} (available: ${reservation.available})`
                : 'Duplicate transfer request';
            sendJson(res, 422, { error: msg });
            return;
          }
          try {
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: toWalletName, owner: toWalletOwner },
              amount: normalizedAmount,
              memo: `${memo} [for:${discordId}]`,
            });
            const entryId = extractClodEntryId(transfer);
            db.markWithdrawalCompleted(reqId, entryId);
            triggerBackgroundRefresh();
            logger.info(
              `[bridge] Transferred user=${discordId} amount=${normalizedAmount} to=${toWalletName}@${toWalletOwner} entry=${entryId}`,
            );
            const updatedBalance = db.getBalanceBreakdown(discordId);
            sendJson(res, 200, {
              ok: true,
              entryId,
              amount: normalizedAmount,
              remainingWithdrawable: updatedBalance.withdrawable,
            });
            return;
          } catch (error) {
            if (!isTransientClodError(error)) {
              db.refundPendingWithdrawal(reqId, reservation.deductedLots);
            }
            sendJson(res, 502, {
              error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        if (url.pathname === '/api/internal/credit-from-partner' && method === 'POST') {
          const body = await readJsonBody(req);
          const discordId = typeof body.discordId === 'string' ? body.discordId.trim() : '';
          const clodEntryId = typeof body.clodEntryId === 'string' ? body.clodEntryId.trim() : '';
          const amount = Number(body.amount);
          const createdAt = typeof body.createdAt === 'string' ? body.createdAt : new Date().toISOString();
          if (!discordId || !clodEntryId || !Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Invalid credit parameters' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const outcome = db.ingestIncomingTransfer({
            clodOwner: discordId,
            clodEntryId,
            amount: normalizedAmount,
            isRepaymentMemo: false,
            createdAt,
          });
          triggerBackgroundRefresh();
          logger.info(
            `[bridge] Credited user=${discordId} amount=${normalizedAmount} entry=${clodEntryId} action=${outcome.action}`,
          );
          sendJson(res, 200, { ok: true, outcome });
          return;
        }

        sendJson(res, 404, { error: 'Unknown internal bridge route' }, isHead);
        return;
      }

      // ---- Public & Bearer-Token Discord Bot / User API (/api/v1/*) ----
      if (url.pathname.startsWith('/api/v1/')) {
        // Public v1 rates endpoint (no Bearer token required; wildcard CORS allowed here only)
        if (url.pathname === '/api/v1/rates') {
          setPublicCorsHeaders(res);
          if (method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
          }
          if (method === 'GET' || isHead) {
            if (!trustedLoopback) {
              const rl = limiter.consume(`public:${clientIp}`, rlCfg.publicPerIp);
              applyRateLimitHeaders(res, rl);
              if (!rl.allowed) {
                sendRateLimited(res, rl, isHead);
                return;
              }
            }
          const now = new Date();
          const vaultState = getNonBlockingVaultState(now);
          const fedDecision = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const projectedFed = db.computeProjectedFedDecision({
            runDate: fedDecision.runDate,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
            now,
          });
          const loanPool = db.getLoanPoolMetrics(
            vaultState.vaultBalance,
            config.loans.poolUtilizationCap,
          );
          const rateContext: LoanRateContext = {
            fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
            utilizationPct: loanPool.utilizationPct,
          };
          const utilizationSurchargeBps = computeLoanUtilizationSurchargeBps(loanPool.utilizationPct);
          const depositorShare = db.getDepositorShareSummary(now, fedDecision.policyDailyRateBps);
          const fedWithShare = {
            ...fedDecision,
            savingsDailyRateBps: depositorShare.estDailyRateBps,
            savingsDailyRatePct: depositorShare.estDailyRatePct,
            realSavingsDailyRatePct: Math.round((depositorShare.estDailyRatePct - 1) * 100) / 100,
          };
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              fed: fedWithShare,
              projectedFed,
              depositorShare,
              bondRules: {
                minPrincipal: BOND_MIN_PRINCIPAL,
                earlyExitSpreadBps: BOND_EARLY_EXIT_SPREAD_BPS,
                buySpreadsBps: { '1d': 25, '3d': 35, '7d': 50, '30d': 100 },
                earlyExitSpreadsBps: { '1d': 50, '3d': 50, '7d': 100, '30d': 150 },
              },
              quotas: db.getDailyBondQuotaStatus(vaultState.vaultBalance, now),
              loanTiers: getLoanTiers(config.loans, rateContext),
              loanPricing: {
                fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
                fedPolicyRateBps: fedDecision.policyDailyRateBps,
                fedSavingsRateBps: depositorShare.estDailyRateBps,
                utilizationPct: loanPool.utilizationPct,
                utilizationSurchargeBps,
              },
              goonPay: {
                flatFee: GOONPAY_FLAT_FEE,
                feeRatePct: GOONPAY_FEE_RATE_PCT,
                feeWaiverThreshold: GOONPAY_FEE_WAIVER_THRESHOLD,
                internalDepositWaived: true,
                walletDeliveryAlwaysCharged: true,
              },
              nextInterestRunIso: getInterestScheduler()?.getNextRunIso() ?? null,
            },
            isHead,
          );
          return;
          }
        }

        if (method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }

        // Pre-check failed-auth lockout before verifying Bearer token upstream.
        if (!trustedLoopback) {
          const failPeek = limiter.peek(`v1_fail:${clientIp}`, rlCfg.failedAuthPerIp);
          if (!failPeek.allowed) {
            sendRateLimited(res, failPeek, isHead);
            return;
          }
        }

        // All other /api/v1/* endpoints strictly authenticate via personal Clod Bearer token.
        const authRes = await bearerVerifier.authenticate(req);
        if (!authRes.ok) {
          if (!trustedLoopback && (authRes.status === 401 || authRes.status === 403)) {
            const failRec = limiter.recordFailure(`v1_fail:${clientIp}`, rlCfg.failedAuthPerIp);
            if (!failRec.allowed) {
              sendRateLimited(res, failRec, isHead);
              return;
            }
            applyRateLimitHeaders(res, failRec);
          }
          sendJson(res, authRes.status, { error: authRes.error }, isHead);
          return;
        }
        const apiUser = authRes.user;
        if (!trustedLoopback) {
          const decisions: RateLimitDecision[] = [];
          if (method === 'GET' || isHead) {
            if (url.pathname === '/api/v1/goonworth') {
              decisions.push(limiter.consume(`heavy:v1:${apiUser.discordId}`, rlCfg.heavyRead));
            } else {
              decisions.push(limiter.consume(`v1_read:${apiUser.discordId}`, rlCfg.authReadPerUser));
            }
          } else if (method === 'POST' || method === 'DELETE') {
            decisions.push(
              limiter.consume(`v1_write:${apiUser.discordId}:${clientIp}`, rlCfg.writePerUserIp),
            );
            if (isV1MoneyMoving(url.pathname, method)) {
              decisions.push(
                limiter.consume(
                  `money_burst:${apiUser.discordId}:${clientIp}`,
                  rlCfg.moneyBurstPerUserIp,
                ),
              );
            }
          }
          if (decisions.length > 0) {
            const tightest = pickTightestDecision(decisions);
            applyRateLimitHeaders(res, tightest);
            if (!tightest.allowed) {
              sendRateLimited(res, tightest, isHead);
              return;
            }
          }
        }
        const apiSession: AuthSession = {
          discordId: apiUser.discordId,
          username: apiUser.username,
          avatar: apiUser.avatar,
          isAdmin: apiUser.isAdmin,
          exp: Math.floor(Date.now() / 1000) + 60,
        };

        if (url.pathname === '/api/v1/discord' && method === 'POST') {
          let body: Record<string, unknown>;
          try {
            body = await readJsonBody(req);
          } catch (err) {
            const status = err instanceof BodyParseError ? err.status : 400;
            sendJson(res, status, { error: err instanceof Error ? err.message : 'Invalid JSON body' });
            return;
          }
          const addr = server.address();
          if (!addr || typeof addr !== 'object') {
            sendJson(res, 503, { error: 'Server address unavailable' });
            return;
          }
          const loopbackHost = addr.address === '0.0.0.0' || addr.address === '::' || !addr.address
            ? '127.0.0.1'
            : addr.address.includes(':')
              ? `[${addr.address}]`
              : addr.address;
          const callV1 = async (v1Req: {
            method: 'GET' | 'POST' | 'DELETE';
            path: string;
            body?: Record<string, unknown>;
          }): Promise<{ status: number; data: Record<string, unknown> }> => {
            if (!v1Req.path.startsWith('/api/v1/') || v1Req.path.includes('..')) {
              throw new Error('Invalid internal v1 path');
            }
            const subRes = await fetch(`http://${loopbackHost}:${addr.port}${v1Req.path}`, {
              method: v1Req.method,
              headers: {
                Authorization: `Bearer ${apiUser.clodToken}`,
                'X-Discord-User-Id': apiUser.discordId,
                'X-Internal-Loopback': loopbackNonce,
                ...(v1Req.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
              },
              body: v1Req.body !== undefined ? JSON.stringify(v1Req.body) : undefined,
            });
            const parsed = (await subRes.json().catch(() => ({}))) as Record<string, unknown>;
            return { status: subRes.status, data: parsed };
          };
          const discordReply = await handleGoonBankDiscordCommand(
            {
              callV1,
              publicOrigin: expectedOrigin,
              getGoonWorthLeaderboard: ({ limit, callerDiscordId }) =>
                computeGoonWorthLeaderboard({
                  db,
                  clod,
                  bridgeSecret: config.bridgeSecret,
                  treasuryOwners: config.treasuryOwners,
                  poolUtilizationCap: config.loans.poolUtilizationCap,
                  limit,
                  callerDiscordId,
                }),
            },
            apiUser,
            body,
          );
          sendJson(res, 200, discordReply);
          return;
        }

        if (url.pathname === '/api/v1/me' && (method === 'GET' || isHead)) {
          const now = new Date();
          if (!clod) db.settleMaturedBonds(now);
          const vaultState = getNonBlockingVaultState(now);
          const fedDecision = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const loanPool = db.getLoanPoolMetrics(
            vaultState.vaultBalance,
            config.loans.poolUtilizationCap,
          );
          const rateContext: LoanRateContext = {
            fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
            utilizationPct: loanPool.utilizationPct,
          };
          const ownerDisplayMap = db.getKnownOwnersMap();
          const depositorShare = db.getDepositorShareSummary(now, fedDecision.policyDailyRateBps);
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              user: {
                discordId: apiUser.discordId,
                username: apiUser.username,
                avatar: apiUser.avatar,
                isAdmin: apiUser.isAdmin,
              },
              ...buildPersonalSnapshot(apiSession, vaultState, ownerDisplayMap, now, rateContext),
              queuedActions: db.getQueuedActions(apiUser.discordId, 20),
              fed: {
                ...fedDecision,
                savingsDailyRateBps: depositorShare.estDailyRateBps,
                savingsDailyRatePct: depositorShare.estDailyRatePct,
                realSavingsDailyRatePct: Math.round((depositorShare.estDailyRatePct - 1) * 100) / 100,
              },
              depositorShare,
              nextInterestRunIso: getInterestScheduler()?.getNextRunIso() ?? null,
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/v1/balance' && (method === 'GET' || isHead)) {
          const now = new Date();
          if (!clod) db.settleMaturedBonds(now);
          const vaultState = getNonBlockingVaultState(now);
          const fedDecision = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const loanPool = db.getLoanPoolMetrics(
            vaultState.vaultBalance,
            config.loans.poolUtilizationCap,
          );
          const rateContext: LoanRateContext = {
            fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
            utilizationPct: loanPool.utilizationPct,
          };
          const breakdown = db.getBalanceBreakdown(apiUser.discordId, now);
          const cc = db.getCrossCollateralState(apiUser.discordId);
          const depShare = db.getDepositorShareSummary(now, fedDecision.policyDailyRateBps);
          const userNonXcUnits = Math.max(0, toUnits(breakdown.total) - toUnits(cc.pledgedAmount));
          const userEligibleForShare = Math.min(breakdown.eligible, fromUnits(userNonXcUnits));
          const estShareTonight =
            breakdown.activeLoanStatus !== 'defaulted' &&
            userEligibleForShare > 0 &&
            depShare.eligibleDepositsTotal > 0
              ? Math.floor(
                  (toUnits(depShare.todayPool) * toUnits(userEligibleForShare)) /
                    toUnits(depShare.eligibleDepositsTotal),
                ) / 100
              : 0;
          const goonScore = db.getGoonScore(apiUser.discordId, config.loans, now, rateContext);
          const ownerDisplayMap = db.getKnownOwnersMap();
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              discordId: apiUser.discordId,
              displayName: ownerDisplayMap.get(apiUser.discordId) ?? apiUser.username,
              clodWalletBalance: db.getKnownOwnerWalletBalance(apiUser.discordId),
              deposits: {
                total: breakdown.total,
                eligible: breakdown.eligible,
                locked: breakdown.locked,
                collateralLocked: breakdown.collateralLocked,
                crossCollateralLocked: breakdown.crossCollateralLocked,
                withdrawable: breakdown.withdrawable,
                estimatedDailyInterest: estShareTonight,
              },
              depositorShare: depShare,
              activeLoan: {
                owed: breakdown.activeLoanOwed,
                status: breakdown.activeLoanStatus,
              },
              activeBonds: {
                count: breakdown.activeBondsCount,
                principal: breakdown.activeBondsPrincipal,
              },
              goonScore: {
                score: goonScore.score,
                tier: goonScore.tier.name,
              },
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/v1/deposit' && method === 'POST') {
          const body = await readJsonBody(req);
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid deposit amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const actionNow = new Date();
          const correlationTag = makeCorrelationTag();
          const clodHealth = clod?.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            const hasSaved = Boolean(db.getEncryptedClodToken(apiUser.discordId));
            if (hasSaved) {
              const queued = db.enqueueAction({
                id: `act-${crypto.randomUUID()}`,
                clodOwner: apiUser.discordId,
                actionType: 'deposit',
                amount: normalizedAmount,
                correlationTag,
                lastError: 'Clod API offline — queued for automatic execution on recovery',
              });
              sendJson(res, 202, {
                ok: true,
                queued: true,
                action: queued,
                message: 'Clod API is temporarily offline — your deposit is queued and will execute automatically when Clod recovers.',
              });
              return;
            }
            sendJson(res, 503, {
              error: 'Clod API is temporarily offline — please retry shortly (or save your token in GoonBank Wallet to enable auto-queuing).',
            });
            return;
          }

          const userClod = makeUserClod(apiUser.clodToken);
          try {
            const transfer = await userClod.send({
              from: { name: 'wallet', owner: apiUser.discordId },
              to: { name: config.bankWalletName, owner: config.bankClodOwner },
              amount: normalizedAmount,
              memo: `Deposit [${correlationTag}]`,
            });
            const entryId = extractClodEntryId(transfer);
            const outcome = db.ingestIncomingTransfer({
              clodOwner: apiUser.discordId,
              clodEntryId: entryId,
              amount: normalizedAmount,
              isRepaymentMemo: false,
              createdAt: actionNow,
            });
            triggerBackgroundRefresh();
            const balance = db.getBalanceBreakdown(apiUser.discordId, actionNow);
            logger.info(`[api-v1] Deposit user=${apiUser.discordId} amount=${normalizedAmount} entry=${entryId} action=${outcome.action}`);
            sendJson(res, 200, { ok: true, queued: false, entryId, amount: normalizedAmount, outcome, balance });
            return;
          } catch (error) {
            if (isTransientClodError(error)) {
              const hasSaved = Boolean(db.getEncryptedClodToken(apiUser.discordId));
              if (hasSaved) {
                const queued = db.enqueueAction({
                  id: `act-${crypto.randomUUID()}`,
                  clodOwner: apiUser.discordId,
                  actionType: 'deposit',
                  amount: normalizedAmount,
                  correlationTag,
                  lastError: error instanceof Error ? error.message : String(error),
                });
                sendJson(res, 202, {
                  ok: true,
                  queued: true,
                  action: queued,
                  message: 'Clod API is temporarily unreachable — your deposit was queued and will execute automatically on recovery.',
                });
                return;
              }
              sendJson(res, 503, {
                error: 'Clod API is temporarily unreachable — please retry shortly (or save your token in GoonBank Wallet to enable auto-queuing).',
              });
              return;
            }
            sendJson(res, 422, {
              error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        if (url.pathname === '/api/v1/withdraw' && method === 'POST') {
          if (!clod) {
            sendJson(res, 503, { error: 'Bank Clod API is not configured' });
            return;
          }
          const body = await readJsonBody(req);
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid withdrawal amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const reqId = `api-wdr-${crypto.randomUUID()}`;
          const correlationTag = makeCorrelationTag();
          const now = new Date();
          const reservation = db.reserveWithdrawal({
            clodRequestId: reqId,
            clodOwner: apiUser.discordId,
            amount: normalizedAmount,
            order: config.withdrawalOrder,
            createdAt: now,
          });
          if (reservation.action !== 'reserved') {
            const msg =
              reservation.action === 'rejected'
                ? `${reservation.reason} (available: ${reservation.available})`
                : 'Duplicate withdrawal request';
            sendJson(res, 422, { error: msg });
            return;
          }

          const clodHealth = clod.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            const queued = db.enqueueAction({
              id: `act-${crypto.randomUUID()}`,
              clodOwner: apiUser.discordId,
              actionType: 'withdraw',
              amount: normalizedAmount,
              correlationTag,
              withdrawalRequestId: reqId,
              lastError: 'Clod API offline — queued for automatic execution on recovery',
            });
            sendJson(res, 202, {
              ok: true,
              queued: true,
              action: queued,
              message: 'Clod API is temporarily offline — your withdrawal is queued and will send automatically when Clod recovers.',
            });
            return;
          }

          try {
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: apiUser.discordId },
              amount: normalizedAmount,
              memo: `Withdraw [${correlationTag}]`,
            });
            const entryId = extractClodEntryId(transfer);
            db.markWithdrawalCompleted(reqId, entryId);
            triggerBackgroundRefresh();
            const balance = db.getBalanceBreakdown(apiUser.discordId, now);
            logger.info(`[api-v1] Withdraw user=${apiUser.discordId} amount=${normalizedAmount} entry=${entryId}`);
            sendJson(res, 200, { ok: true, queued: false, entryId, amount: normalizedAmount, balance });
            return;
          } catch (error) {
            if (isTransientClodError(error)) {
              const queued = db.enqueueAction({
                id: `act-${crypto.randomUUID()}`,
                clodOwner: apiUser.discordId,
                actionType: 'withdraw',
                amount: normalizedAmount,
                correlationTag,
                withdrawalRequestId: reqId,
                lastError: error instanceof Error ? error.message : String(error),
              });
              sendJson(res, 202, {
                ok: true,
                queued: true,
                action: queued,
                message: 'Clod API is temporarily unreachable — your withdrawal was queued safely and will execute automatically on recovery.',
              });
              return;
            }
            db.refundPendingWithdrawal(reqId, reservation.deductedLots);
            sendJson(res, 422, {
              error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        if (url.pathname === '/api/v1/queue' && (method === 'GET' || isHead)) {
          sendJson(
            res,
            200,
            {
              generatedAt: new Date().toISOString(),
              items: db.getQueuedActions(apiUser.discordId, 25),
            },
            isHead,
          );
          return;
        }

        if (method === 'DELETE' && url.pathname.startsWith('/api/v1/queue/')) {
          const decodedActionId = safeDecodeURIComponent(url.pathname.slice('/api/v1/queue/'.length));
          const actionId = decodedActionId ? decodedActionId.trim() : '';
          if (!actionId) {
            sendJson(res, 400, { error: 'Invalid action ID' });
            return;
          }
          const cancelled = db.cancelQueuedAction(actionId, apiUser.discordId, apiUser.isAdmin);
          if (!cancelled.ok) {
            sendJson(res, cancelled.status, { error: cancelled.error });
            return;
          }
          logger.info(`[api-v1] Cancelled queued action id=${actionId} by=${apiUser.discordId}`);
          sendJson(res, 200, { ok: true, id: actionId });
          return;
        }

        if (url.pathname === '/api/v1/loans' && (method === 'GET' || isHead)) {
          const now = new Date();
          const vaultState = getNonBlockingVaultState(now);
          const fedDecision = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const loanPool = db.getLoanPoolMetrics(
            vaultState.vaultBalance,
            config.loans.poolUtilizationCap,
          );
          const rateContext: LoanRateContext = {
            fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
            utilizationPct: loanPool.utilizationPct,
          };
          const ownerDisplayMap = db.getKnownOwnersMap();
          const snap = buildPersonalSnapshot(apiSession, vaultState, ownerDisplayMap, now, rateContext);
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              goonScore: snap.account.goonScore,
              limits: {
                lifetimeRepaidLoanInterest: snap.account.lifetimeRepaidLoanInterest,
                earnedUncollateralizedCap: snap.account.earnedUncollateralizedCap,
                tierUncollateralizedCap: snap.account.tierUncollateralizedCap,
                personalLoanCap: snap.account.personalLoanCap,
                maxBorrowable: snap.account.maxBorrowable,
              },
              openLoan: snap.openLoan,
              loans: snap.myLoans,
              tiers: getLoanTiers(config.loans, rateContext),
              loanPricing: {
                fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
                utilizationPct: loanPool.utilizationPct,
                utilizationSurchargeBps: computeLoanUtilizationSurchargeBps(loanPool.utilizationPct),
              },
            },
            isHead,
          );
          return;
        }

        if (method === 'GET' && /^\/api\/v1\/loans\/\d+$/.test(url.pathname)) {
          const loanId = Number(url.pathname.slice('/api/v1/loans/'.length));
          const detail = db.getLoanDetail(loanId);
          if (!detail) {
            sendJson(res, 404, { error: 'Loan not found' }, isHead);
            return;
          }
          if (!apiUser.isAdmin && detail.clodOwner !== apiUser.discordId) {
            sendJson(res, 403, { error: 'Forbidden: you can only view your own loans' }, isHead);
            return;
          }
          const ownerDisplayMap = db.getKnownOwnersMap();
          sendJson(
            res,
            200,
            {
              generatedAt: new Date().toISOString(),
              loan: {
                ...detail,
                displayName: ownerDisplayMap.get(detail.clodOwner) ?? detail.clodOwner,
              },
              borrowerBalance: db.getBalanceBreakdown(detail.clodOwner),
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/v1/loans/borrow' && method === 'POST') {
          if (!clod) {
            sendJson(res, 503, { error: 'Bank Clod API is not configured' });
            return;
          }
          const health = clod.getHealth?.();
          if (health && health.circuitState !== 'closed') {
            sendJson(res, 503, {
              error: 'New loans are temporarily paused while Clod API is offline. Please try again once Clod recovers.',
            });
            return;
          }
          const body = await readJsonBody(req);
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid loan amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const now = new Date();
          if (!(clod.isOutageGraceActive?.(config.defaultOutageGraceMs, now) ?? false)) {
            db.processOverdueLoans(now);
          }

          let liveVaultBalance: number | null = null;
          try {
            const snapshot = await syncVaultSnapshotOnce({
              db,
              clod,
              config,
              accountUsername: getInitialClodAccount(),
            });
            liveVaultBalance = snapshot.vaultBalance;
          } catch {
            sendJson(res, 503, {
              error: 'New loans are temporarily paused while Clod API is unreachable. Please try again shortly.',
            });
            return;
          }

          const reqId = `api-loan-${crypto.randomUUID()}`;
          const reservation = db.underwriteAndReserveLoan({
            clodRequestId: reqId,
            clodOwner: apiUser.discordId,
            amount: normalizedAmount,
            liveVaultBalance,
            loanConfig: config.loans,
            createdAt: now,
            now,
          });
          if (reservation.action !== 'reserved') {
            sendJson(res, 422, {
              error: reservation.action === 'rejected' ? reservation.reason : 'Loan request skipped',
            });
            return;
          }
          try {
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: apiUser.discordId },
              amount: normalizedAmount,
              memo: `Loan #${reservation.loanId}`,
            });
            const entryId = extractClodEntryId(transfer);
            db.activatePendingLoan(reqId, now);
            triggerBackgroundRefresh();
            logger.info(`[api-v1] Loan disbursed loan=#${reservation.loanId} user=${apiUser.discordId} amount=${normalizedAmount} entry=${entryId}`);
            sendJson(res, 200, {
              ok: true,
              entryId,
              loan: db.getLoanDetail(reservation.loanId),
              balance: db.getBalanceBreakdown(apiUser.discordId, now),
            });
            return;
          } catch (error) {
            if (!isTransientClodError(error)) {
              db.rejectPendingLoan(
                reqId,
                error instanceof Error ? error.message : String(error),
                now,
              );
            }
            sendJson(res, 502, {
              error: `Loan disbursement failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        if (url.pathname === '/api/v1/loans/repay' && method === 'POST') {
          const body = await readJsonBody(req);
          const payFull = body.payFull === true;
          const repaySource = body.source === 'deposits' ? 'deposits' : 'wallet';
          const actionNow = new Date();
          const scoreBefore = db.getGoonScore(apiUser.discordId, config.loans, actionNow);

          if (repaySource === 'deposits') {
            const depOutcome = db.repayLoanFromDeposits({
              clodOwner: apiUser.discordId,
              amount: payFull ? undefined : Number(body.amount),
              payFull,
              order: config.withdrawalOrder,
              loanConfig: config.loans,
              now: actionNow,
            });
            if (!depOutcome.ok) {
              sendJson(res, 422, { error: depOutcome.error });
              return;
            }
            const scoreAfter = db.getGoonScore(apiUser.discordId, config.loans, actionNow);
            logger.info(`[api-v1] Repay from deposits user=${apiUser.discordId} loan=#${depOutcome.loanId} applied=${depOutcome.applied} closed=${depOutcome.loanClosed}`);
            sendJson(res, 200, {
              ok: true,
              queued: false,
              source: 'deposits',
              amount: depOutcome.applied,
              outcome: depOutcome,
              goonScoreChange: {
                before: scoreBefore.score,
                after: scoreAfter.score,
                delta: scoreAfter.score - scoreBefore.score,
                tierBefore: scoreBefore.tier.name,
                tierAfter: scoreAfter.tier.name,
                dailyCap: scoreAfter.dailyCap,
              },
              balance: db.getBalanceBreakdown(apiUser.discordId, actionNow),
            });
            return;
          }

          db.accrueContinuousLoanInterest(actionNow);
          const openLoan = db.getOpenLoanByOwner(apiUser.discordId);
          if (!openLoan || (openLoan.status !== 'active' && openLoan.status !== 'defaulted')) {
            sendJson(res, 400, { error: 'You do not have an active or defaulted loan to repay' });
            return;
          }
          let normalizedAmount: number;
          if (payFull) {
            normalizedAmount = openLoan.totalOwed;
            if (toUnits(normalizedAmount) <= 0) {
              sendJson(res, 400, { error: 'Your loan balance is already zero' });
              return;
            }
          } else {
            const amount = Number(body.amount);
            if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
              sendJson(res, 400, { error: 'Enter a valid repayment amount' });
              return;
            }
            normalizedAmount = toUnits(amount) / 100;
          }

          const correlationTag = makeCorrelationTag();
          const clodHealth = clod?.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            if (db.getEncryptedClodToken(apiUser.discordId)) {
              const queued = db.enqueueAction({
                id: `act-${crypto.randomUUID()}`,
                clodOwner: apiUser.discordId,
                actionType: 'repay',
                amount: normalizedAmount,
                correlationTag,
                lastError: 'Clod API offline — queued for automatic execution on recovery',
              });
              sendJson(res, 202, {
                ok: true,
                queued: true,
                source: 'wallet',
                action: queued,
                message: 'Clod API is temporarily offline — your repayment is queued and will execute automatically when Clod recovers.',
              });
              return;
            }
            sendJson(res, 503, {
              error: 'Clod API is temporarily offline — please retry shortly (or use source="deposits").',
            });
            return;
          }

          const userClod = makeUserClod(apiUser.clodToken);
          try {
            const transfer = await userClod.send({
              from: { name: 'wallet', owner: apiUser.discordId },
              to: { name: config.bankWalletName, owner: config.bankClodOwner },
              amount: normalizedAmount,
              memo: `Repay [${correlationTag}]`,
            });
            const entryId = extractClodEntryId(transfer);
            const outcome = db.ingestIncomingTransfer({
              clodOwner: apiUser.discordId,
              clodEntryId: entryId,
              amount: normalizedAmount,
              isRepaymentMemo: true,
              createdAt: actionNow,
            });
            triggerBackgroundRefresh();
            const scoreAfter = db.getGoonScore(apiUser.discordId, config.loans, actionNow);
            logger.info(`[api-v1] Repay from wallet user=${apiUser.discordId} amount=${normalizedAmount} entry=${entryId} action=${outcome.action}`);
            sendJson(res, 200, {
              ok: true,
              queued: false,
              source: 'wallet',
              entryId,
              amount: normalizedAmount,
              outcome,
              goonScoreChange: {
                before: scoreBefore.score,
                after: scoreAfter.score,
                delta: scoreAfter.score - scoreBefore.score,
                tierBefore: scoreBefore.tier.name,
                tierAfter: scoreAfter.tier.name,
                dailyCap: scoreAfter.dailyCap,
              },
              balance: db.getBalanceBreakdown(apiUser.discordId, actionNow),
            });
            return;
          } catch (error) {
            if (isTransientClodError(error)) {
              if (db.getEncryptedClodToken(apiUser.discordId)) {
                const queued = db.enqueueAction({
                  id: `act-${crypto.randomUUID()}`,
                  clodOwner: apiUser.discordId,
                  actionType: 'repay',
                  amount: normalizedAmount,
                  correlationTag,
                  lastError: error instanceof Error ? error.message : String(error),
                });
                sendJson(res, 202, {
                  ok: true,
                  queued: true,
                  source: 'wallet',
                  action: queued,
                  message: 'Clod API is temporarily unreachable — your repayment was queued and will execute automatically on recovery.',
                });
                return;
              }
              sendJson(res, 503, {
                error: 'Clod API is temporarily unreachable — please retry shortly (or use source="deposits").',
              });
              return;
            }
            sendJson(res, 422, {
              error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        if (url.pathname === '/api/v1/bonds' && (method === 'GET' || isHead)) {
          const now = new Date();
          if (!clod) db.settleMaturedBonds(now);
          const vaultState = getNonBlockingVaultState(now);
          const current = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const projected = db.computeProjectedFedDecision({
            runDate: current.runDate,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
            now,
          });
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              current,
              projected,
              bondRules: {
                minPrincipal: BOND_MIN_PRINCIPAL,
                earlyExitSpreadBps: BOND_EARLY_EXIT_SPREAD_BPS,
                buySpreadsBps: { '1d': 25, '3d': 35, '7d': 50, '30d': 100 },
                earlyExitSpreadsBps: { '1d': 50, '3d': 50, '7d': 100, '30d': 150 },
              },
              quotas: db.getDailyBondQuotaStatus(vaultState.vaultBalance, now),
              myBonds: db.getBondsByOwner(apiUser.discordId, current, now),
              balance: db.getBalanceBreakdown(apiUser.discordId, now),
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/v1/bonds/buy' && method === 'POST') {
          const body = await readJsonBody(req);
          const termDays = Number(body.termDays);
          const amount = Number(body.amount);
          const now = new Date();
          let liveVaultBalance: number | null | undefined = undefined;
          if (clod) {
            const health = clod.getHealth?.();
            if (health && health.circuitState !== 'closed') {
              sendJson(res, 503, {
                ok: false,
                error: 'GoonBank Bond purchases are temporarily paused while Clod API is offline. Please try again once Clod recovers.',
              });
              return;
            }
            await settleMaturedBondsOnLedger({ db, clod, config, now, logger }).catch(() => []);
            try {
              const snapshot = await syncVaultSnapshotOnce({
                db,
                clod,
                config,
                accountUsername: getInitialClodAccount(),
                now,
              });
              liveVaultBalance = snapshot.vaultBalance;
            } catch {
              sendJson(res, 503, {
                ok: false,
                error: 'GoonBank Bond purchases are temporarily paused while Clod API is unreachable. Please try again shortly.',
              });
              return;
            }
          } else {
            db.settleMaturedBonds(now);
          }

          const result = db.purchaseBond({
            clodOwner: apiUser.discordId,
            termDays,
            amount,
            order: config.withdrawalOrder,
            liveVaultBalance,
            now,
          });
          if (!result.ok) {
            sendJson(res, 422, { ok: false, error: result.error });
            return;
          }
          const balance = db.getBalanceBreakdown(apiUser.discordId, now);
          logger.info(`[api-v1] Bought ${result.bond.termDays}d Bond #${result.bond.id} user=${apiUser.discordId} principal=${result.bond.principal}`);
          sendJson(res, 200, { ok: true, bond: result.bond, curve: result.curve, balance });
          return;
        }

        if (method === 'POST' && /^\/api\/v1\/bonds\/\d+\/redeem$/.test(url.pathname)) {
          const bondId = Number(url.pathname.split('/')[4]);
          const now = new Date();
          if (!clod) {
            const result = db.redeemBondEarly({
              bondId,
              clodOwner: apiUser.discordId,
              now,
            });
            if (!result.ok) {
              sendJson(res, 422, { ok: false, error: result.error });
              return;
            }
            sendJson(res, 200, {
              ok: true,
              bond: result.bond,
              valuation: result.valuation,
              payout: result.payout,
              balance: db.getBalanceBreakdown(apiUser.discordId, now),
            });
            return;
          }

          const health = clod.getHealth?.();
          if (health && health.circuitState !== 'closed') {
            sendJson(res, 503, {
              ok: false,
              error: 'Clod API is currently offline — bond redemptions are temporarily paused until Clod recovers.',
            });
            return;
          }
          if (redeemingBondIds.has(bondId)) {
            sendJson(res, 409, { ok: false, error: 'This bond redemption is already in progress.' });
            return;
          }
          redeemingBondIds.add(bondId);
          try {
            const preview = db.previewBondRedemption({
              bondId,
              clodOwner: apiUser.discordId,
              now,
            });
            if (!preview.ok) {
              sendJson(res, 422, { ok: false, error: preview.error });
              return;
            }
            const memo =
              preview.targetStatus === 'matured'
                ? `Bond #${preview.bond.id} matured`
                : `Bond #${preview.bond.id} redeemed`;
            let entryId: string | null = null;
            if (preview.walletSendUnits > 0) {
              try {
                const transfer = await clod.send({
                  from: { name: config.bankWalletName, owner: config.bankClodOwner },
                  to: { name: 'wallet', owner: apiUser.discordId },
                  amount: fromUnits(preview.walletSendUnits),
                  memo,
                });
                entryId = extractClodEntryId(transfer);
              } catch (error) {
                const status = isTransientClodError(error) ? 503 : 502;
                sendJson(res, status, {
                  ok: false,
                  error: `On-ledger bond payout failed: ${error instanceof Error ? error.message : String(error)}`,
                });
                return;
              }
            }
            const fin = db.finalizeBondSettlement({
              bondId: preview.bond.id,
              status: preview.targetStatus,
              payoutUnits: preview.payoutUnits,
              settlementMarketRateBps: preview.marketRateBps,
              settlementEntryId: entryId,
              garnishUnits: preview.garnishUnits,
              earlyExitSpreadFeeUnits:
                preview.targetStatus === 'redeemed_early'
                  ? toUnits(preview.valuation.earlyExitSpreadFee)
                  : 0,
              awardCreditPoints: preview.targetStatus === 'matured',
              now,
            });
            if (!fin.ok) {
              sendJson(res, 422, { ok: false, error: fin.error });
              return;
            }
            triggerBackgroundRefresh();
            const payout = fromUnits(preview.payoutUnits);
            logger.info(`[api-v1] Redeemed Bond #${fin.bond.id} user=${apiUser.discordId} status=${fin.bond.status} payout=${payout} entry=${entryId ?? 'none'}`);
            sendJson(res, 200, {
              ok: true,
              bond: fin.bond,
              valuation: preview.valuation,
              payout,
              walletPayout: fromUnits(preview.walletSendUnits),
              garnishedAmount: fin.garnishedAmount,
              entryId,
              balance: db.getBalanceBreakdown(apiUser.discordId, now),
            });
            return;
          } finally {
            redeemingBondIds.delete(bondId);
          }
        }

        if (url.pathname === '/api/v1/goonpay' && (method === 'GET' || isHead)) {
          const payload = await getGoonPayOverview({
            db,
            clod,
            config,
            discordId: apiUser.discordId,
          });
          sendJson(res, 200, payload, isHead);
          return;
        }

        if (url.pathname === '/api/v1/goonpay/favorites' && method === 'POST') {
          const body = await readJsonBody(req);
          const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
          const favorite = body.favorite !== false;
          const result = setGoonPayFavorite({
            sqlite: db.sqlite,
            clodOwner: apiUser.discordId,
            recipientId,
            favorite,
          });
          if (!result.ok) {
            sendJson(res, 400, { error: result.error });
            return;
          }
          sendJson(res, 200, result);
          return;
        }

        if (url.pathname === '/api/v1/goonpay/send' && method === 'POST') {
          const body = await readJsonBody(req);
          const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
          const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
          const note = typeof body.note === 'string' ? body.note : undefined;
          const rawFrom = typeof body.fromSource === 'string' ? body.fromSource.trim() : 'wallet';
          const rawTo = typeof body.toSource === 'string' ? body.toSource.trim() : 'wallet';
          if (rawFrom !== 'wallet' && rawFrom !== 'deposit') {
            sendJson(res, 400, { error: 'Invalid fromSource' });
            return;
          }
          if (rawTo !== 'wallet' && rawTo !== 'deposit') {
            sendJson(res, 400, { error: 'Invalid toSource' });
            return;
          }
          const result = await executeGoonPaySend({
            db,
            clod,
            authCrypto,
            config,
            senderId: apiUser.discordId,
            senderUsername: apiUser.username,
            recipientId,
            amount,
            note,
            fromSource: rawFrom,
            toSource: rawTo,
            userClodToken: apiUser.clodToken,
            createUserClod: makeUserClod,
            logger,
          });
          if (!result.ok) {
            sendJson(res, result.status, { error: result.error });
            return;
          }
          triggerBackgroundRefresh();
          sendJson(res, 200, result);
          return;
        }

        if (url.pathname === '/api/v1/goonworth' && (method === 'GET' || isHead)) {
          const range = normalizeGoonWorthRange(url.searchParams.get('range'));
          const payload = await computeGoonWorth({
            db,
            clodOwner: apiUser.discordId,
            clod,
            bridgeSecret: config.bridgeSecret,
            poolUtilizationCap: config.loans.poolUtilizationCap,
            range,
          });
          sendJson(res, 200, payload, isHead);
          return;
        }

        if (url.pathname === '/api/v1/cross-collateral' && (method === 'GET' || isHead)) {
          const now = new Date();
          const balance = db.getBalanceBreakdown(apiUser.discordId, now);
          const cc = db.getCrossCollateralState(apiUser.discordId);
          const maxPledgeable =
            balance.activeLoanStatus === 'defaulted'
              ? 0
              : Math.max(0, Math.round((balance.total - balance.collateralLocked) * 100) / 100);
          const ltvLimit = Math.floor(maxPledgeable * 0.8 * 100) / 100;
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              crossCollateral: { ...cc, maxPledgeable, ltvLimit },
              balance,
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/v1/cross-collateral' && method === 'POST') {
          const body = await readJsonBody(req);
          if (typeof body.enabled !== 'boolean') {
            sendJson(res, 400, { error: 'Missing boolean "enabled" flag' });
            return;
          }
          const now = new Date();
          const resOpt = db.setCrossCollateralOptIn(apiUser.discordId, body.enabled, now);
          if (!resOpt.ok) {
            sendJson(res, 422, { ok: false, error: resOpt.error });
            return;
          }
          const balance = db.getBalanceBreakdown(apiUser.discordId, now);
          const maxPledgeable =
            balance.activeLoanStatus === 'defaulted'
              ? 0
              : Math.max(0, Math.round((balance.total - balance.collateralLocked) * 100) / 100);
          const ltvLimit = Math.floor(maxPledgeable * 0.8 * 100) / 100;
          logger.info(`[api-v1] Cross-collateral opt-in user=${apiUser.discordId} enabled=${body.enabled}`);
          sendJson(res, 200, {
            ok: true,
            crossCollateral: { ...resOpt.state, maxPledgeable, ltvLimit },
            balance,
          });
          return;
        }

        if (url.pathname === '/api/v1/reserve' && (method === 'GET' || isHead)) {
          const now = new Date();
          const vaultState = getNonBlockingVaultState(now);
          const state = db.getReservePoolState(vaultState.vaultBalance, now, apiUser.discordId);
          sendJson(res, 200, { generatedAt: now.toISOString(), ...state }, isHead);
          return;
        }

        if (url.pathname === '/api/v1/reserve/stake' && method === 'POST') {
          const body = await readJsonBody(req);
          const source = String(body.source ?? 'deposit').toLowerCase() === 'wallet' ? 'wallet' : 'deposit';
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid stake amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const actionNow = new Date();
          const vaultState = getNonBlockingVaultState(actionNow);
          if (source === 'deposit') {
            const resStake = db.stakeReserveSharesFromDeposit({
              clodOwner: apiUser.discordId,
              amount: normalizedAmount,
              order: config.withdrawalOrder,
              liveVaultBalance: vaultState.vaultBalance,
              now: actionNow,
            });
            if (!resStake.ok) {
              sendJson(res, 422, { ok: false, error: resStake.error });
              return;
            }
            triggerBackgroundRefresh();
            sendJson(res, 200, { ...resStake, source: 'deposit' });
            return;
          }
          const preSnap = db.getReservePoolSnapshotOnly(vaultState.vaultBalance, actionNow);
          if (!preSnap.offeringOpen) {
            sendJson(res, 422, {
              ok: false,
              error: `Reserve share offering is currently full (¢${preSnap.availableOfferingCapacity.toLocaleString('en-US')} remaining capacity below minimum stake ¢${RESERVE_MIN_STAKE}).`,
              availableOfferingCapacity: preSnap.availableOfferingCapacity,
              offeringStatus: preSnap.offeringStatus,
            });
            return;
          }
          if (normalizedAmount > preSnap.availableOfferingCapacity + 0.01) {
            sendJson(res, 422, {
              ok: false,
              error: `Stake exceeds remaining Reserve Share offering capacity (¢${preSnap.availableOfferingCapacity.toLocaleString('en-US')} remaining of ¢${preSnap.targetReserveEquity.toLocaleString('en-US')} target equity).`,
              availableOfferingCapacity: preSnap.availableOfferingCapacity,
              offeringStatus: preSnap.offeringStatus,
            });
            return;
          }
          const clodHealth = clod?.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            sendJson(res, 503, { error: 'Clod API is currently offline — try staking from wallet once Clod recovers.' });
            return;
          }
          const userClod = makeUserClod(apiUser.clodToken);
          try {
            const transfer = await userClod.send({
              from: { name: 'wallet', owner: apiUser.discordId },
              to: { name: config.bankWalletName, owner: config.bankClodOwner },
              amount: normalizedAmount,
              memo: 'RESERVE_STAKE',
            });
            const entryId = extractClodEntryId(transfer);
            const mint = db.stakeReserveSharesFromWalletEntry({
              clodOwner: apiUser.discordId,
              amount: normalizedAmount,
              clodEntryId: entryId,
              liveVaultBalance: vaultState.vaultBalance,
              memo: 'RESERVE_STAKE',
              now: actionNow,
            });
            triggerBackgroundRefresh();
            sendJson(res, 200, {
              ok: true,
              source: 'wallet',
              entryId,
              amount: normalizedAmount,
              mintedAmount: mint.mintedAmount ?? normalizedAmount,
              overflowDeposited: mint.overflowDeposited ?? 0,
              sharesMinted: mint.sharesMinted,
              sharePrice: mint.sharePrice,
            });
            return;
          } catch (error) {
            if (error instanceof ClodApiError && error.status === 401) {
              sendJson(res, 401, {
                error: "Your Clod Connect authorization expired or was revoked. Reconnect your Clod account and try again.",
                clodReconnectRequired: true,
              });
              return;
            }
            const status = isTransientClodError(error) ? 503 : 422;
            sendJson(res, status, { error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}` });
            return;
          }
        }

        if (url.pathname === '/api/v1/reserve/redeem' && method === 'POST') {
          if (!clod) {
            sendJson(res, 503, { error: 'Clod API is not configured for on-ledger redemptions.' });
            return;
          }
          if (redeemingReserveOwners.has(apiUser.discordId)) {
            sendJson(res, 409, { error: 'A reserve redemption is already in progress for your account.' });
            return;
          }
          const body = await readJsonBody(req);
          const shares = typeof body.shares === 'number' ? body.shares : Number(body.shares);
          const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
          const actionNow = new Date();
          redeemingReserveOwners.add(apiUser.discordId);
          try {
            const snap = await syncVaultSnapshotOnce({
              db,
              clod,
              config,
              accountUsername: getInitialClodAccount(),
              now: actionNow,
            });
            const preview = db.previewReserveRedemption({
              clodOwner: apiUser.discordId,
              shares: Number.isFinite(shares) && shares > 0 ? shares : undefined,
              amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
              liveVaultBalance: snap.vaultBalance,
              now: actionNow,
            });
            if (!preview.ok) {
              sendJson(res, 422, { ok: false, error: preview.error });
              return;
            }
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: apiUser.discordId },
              amount: preview.netPayout,
              memo: 'Reserve Pool redemption',
            });
            const entryId = extractClodEntryId(transfer);
            const fin = db.finalizeReserveRedemption({
              clodOwner: apiUser.discordId,
              sharesToBurnUnits: preview.sharesToBurnUnits,
              netPayoutUnits: preview.netPayoutUnits,
              feeUnits: preview.feeUnits,
              sharePrice: preview.sharePrice,
              clodEntryId: entryId,
              now: actionNow,
            });
            if (!fin.ok) {
              sendJson(res, 422, { ok: false, error: fin.error });
              return;
            }
            triggerBackgroundRefresh();
            sendJson(res, 200, { ...fin, entryId, fee: preview.fee, sharePrice: preview.sharePrice });
            return;
          } catch (error) {
            const status = isTransientClodError(error) ? 503 : 502;
            sendJson(res, status, { error: `Redemption payout failed: ${error instanceof Error ? error.message : String(error)}` });
            return;
          } finally {
            redeemingReserveOwners.delete(apiUser.discordId);
          }
        }

        if (url.pathname === '/api/v1/activity' && (method === 'GET' || isHead)) {
          const now = new Date();
          const rawPage = Number(url.searchParams.get('page') ?? '1');
          const perPage = normalizeActivityPerPage(url.searchParams.get('perPage'));
          const rawType = (url.searchParams.get('type') ?? 'all').trim() as ActivityFilterType;
          const type: ActivityFilterType = VALID_ACTIVITY_TYPES.has(rawType) ? rawType : 'all';
          const result = db.getPaginatedActivity({
            scopedOwner: apiUser.discordId,
            type,
            page: Number.isFinite(rawPage) ? rawPage : 1,
            perPage,
          });
          const ownerDisplayMap = db.getKnownOwnersMap();
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              page: result.page,
              perPage: result.perPage,
              total: result.total,
              totalPages: result.totalPages,
              items: result.items.map((item) => ({
                ...item,
                displayName: ownerDisplayMap.get(item.clodOwner) ?? item.clodOwner,
              })),
            },
            isHead,
          );
          return;
        }

        if (url.pathname === '/api/v1/admin/health' && (method === 'GET' || isHead)) {
          if (!apiUser.isAdmin) {
            sendJson(res, 403, { error: 'Admin access required' }, isHead);
            return;
          }
          const now = new Date();
          if (!clod) db.settleMaturedBonds(now);
          const vaultState = getNonBlockingVaultState(now);
          const fedDecision = db.ensureFedDecisionForDate({
            now,
            liveVaultBalance: vaultState.vaultBalance,
            poolUtilizationCap: config.loans.poolUtilizationCap,
          });
          const bondMarket = db.getBondMarketSummary();
          const liabilities = db.getTotalLiabilities(now);
          const interestRuns = db.getInterestRuns(200);
          const wealthTaxRuns = db.getWealthTaxRuns(200);
          const counters = db.getSummaryCounters();
          const loanPool = db.getLoanPoolMetrics(
            vaultState.vaultBalance,
            config.loans.poolUtilizationCap,
          );
          const health = computeBankHealth({
            vaultBalance: vaultState.vaultBalance,
            liabilities,
            fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
            activeBondsDailyAccrual: db.getActiveBondsDailyAccrual(),
            loanRevenue: db.getLoanRevenueStats(now),
            bankRevenue: db.getBankRevenueSummary(now),
            wealthTaxStats: db.getWealthTaxStats(),
            counters,
            bondYieldPaidTotal: bondMarket.totalYieldPaid,
            interestRuns,
            now,
          });
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              clod: vaultState,
              liabilities,
              loanPool,
              counters,
              bondMarket,
              health,
              depositorShare: db.getDepositorShareSummary(now, fedDecision.policyDailyRateBps),
              clodStreetTreasury: db.getClodStreetBackingState(15),
              interestRuns,
              wealthTaxRuns,
              workers: {
                deposits: getDepositWorker()?.getStatus() ?? PAUSED_WORKER,
                withdrawals: getWithdrawalWorker()?.getStatus() ?? PAUSED_WORKER,
                loanInterest: getInterestScheduler()?.getLoanTickerStatus() ?? PAUSED_WORKER,
              },
            },
            isHead,
          );
          return;
        }

        sendJson(res, 404, { error: 'Unknown API v1 endpoint' }, isHead);
        return;
      }

      // ---- Health ----
      if (url.pathname === '/health' && (method === 'GET' || isHead)) {
        const vault = getNonBlockingVaultState();
        sendJson(
          res,
          200,
          {
            status: 'ok',
            service: 'goonbank',
            clodConfigured: Boolean(clod),
            clodConnected: vault.connected,
            clodCircuitState: vault.circuitState,
            queuedActionsCount: db.getPendingQueuedActions().length,
            oauthEnabled,
            uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
            timestamp: new Date().toISOString(),
          },
          isHead,
        );
        return;
      }

      const session = readSessionFromRequest(req, authCrypto, config.discord.adminIds);
      const canSeeAdmin = Boolean(session?.isAdmin || !oauthEnabled);

      if (url.pathname === '/api/guide' && method === 'OPTIONS') {
        setPublicCorsHeaders(res);
        res.writeHead(204);
        res.end();
        return;
      }

      if (url.pathname.startsWith('/api/') && (method === 'GET' || isHead)) {
        if (url.pathname === '/api/guide') {
          setPublicCorsHeaders(res);
        }
        let rl: RateLimitDecision;
        if (
          url.pathname === '/api/guide' ||
          url.pathname === '/api/fed' ||
          url.pathname === '/api/research'
        ) {
          rl = limiter.consume(`public:${clientIp}`, rlCfg.publicPerIp);
        } else if (url.pathname === '/api/reserve' && !session) {
          rl = limiter.consume(`public:${clientIp}`, rlCfg.publicPerIp);
        } else if (url.pathname === '/api/overview' || url.pathname === '/api/goonworth') {
          rl = limiter.consume(`heavy:${session ? session.discordId : clientIp}`, rlCfg.heavyRead);
        } else {
          rl = limiter.consume(
            `api_read:${session ? session.discordId : clientIp}`,
            rlCfg.authReadPerUser,
          );
        }
        applyRateLimitHeaders(res, rl);
        if (!rl.allowed) {
          sendRateLimited(res, rl, isHead);
          return;
        }
      }

      // ---- Read-Only / Scoped GET APIs (100% Non-Blocking!) ----
      if (url.pathname === '/api/admin/reserve/offering' && method === 'POST') {
        if (oauthEnabled && !session) {
          sendJson(res, 401, { error: 'Sign in with Discord first' });
          return;
        }
        if (!canSeeAdmin) {
          sendJson(res, 403, { error: 'Admin access required' });
          return;
        }
        const originCheck = verifySameOriginBrowserRequest(req, expectedOrigin);
        if (!originCheck.ok) {
          sendJson(res, 403, { error: originCheck.error });
          return;
        }
        if (req.headers['x-requested-with'] !== 'goonbank') {
          sendJson(res, 403, { error: 'Missing required CSRF header' });
          return;
        }
        const rl = limiter.consume(
          `api_write:${session ? session.discordId : 'anon'}:${clientIp}`,
          rlCfg.writePerUserIp,
        );
        applyRateLimitHeaders(res, rl);
        if (!rl.allowed) {
          sendRateLimited(res, rl, isHead);
          return;
        }
        const body = await readJsonBody(req);
        const rawVal = body.extraOfferingCapacity ?? body.amount ?? body.extraOfferingCc ?? null;
        let nextExtra: number | null = null;
        if (rawVal === null || rawVal === '' || rawVal === 0 || rawVal === '0') {
          nextExtra = null;
        } else {
          const parsed = Number(rawVal);
          if (!Number.isFinite(parsed) || parsed < 0) {
            sendJson(res, 400, { error: 'extraOfferingCapacity must be a non-negative number or null to clear.' });
            return;
          }
          nextExtra = parsed === 0 ? null : parsed;
        }
        const saved = db.setExtraReserveOfferingCapacity(nextExtra);
        const now = new Date();
        const vaultState = getNonBlockingVaultState(now);
        const pool = db.getReservePoolSnapshotOnly(vaultState.vaultBalance, now);
        sendJson(res, 200, {
          ok: true,
          extraOfferingCapacity: saved,
          targetReserveEquity: pool.targetReserveEquity,
          availableOfferingCapacity: pool.availableOfferingCapacity,
          availableSharesToMint: pool.availableSharesToMint,
          authorizedShares: pool.authorizedShares,
          offeringOpen: pool.offeringOpen,
          offeringStatus: pool.offeringStatus,
        });
        return;
      }

      if (url.pathname === '/api/admin/health' && (method === 'GET' || isHead)) {
        if (oauthEnabled && !session) {
          sendJson(res, 401, { error: 'Sign in with Discord first' }, isHead);
          return;
        }
        if (!canSeeAdmin) {
          sendJson(res, 403, { error: 'Admin access required' }, isHead);
          return;
        }
        const now = new Date();
        if (!clod) {
          db.settleMaturedBonds(now);
        }
        const vaultState = getNonBlockingVaultState(now);
        const fedDecision = db.ensureFedDecisionForDate({
          now,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
        });
        const bondMarket = db.getBondMarketSummary();
        const liabilities = db.getTotalLiabilities(now);
        const interestRuns = db.getInterestRuns(200);
        const wealthTaxRuns = db.getWealthTaxRuns(200);
        const counters = db.getSummaryCounters();
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const health = computeBankHealth({
          vaultBalance: vaultState.vaultBalance,
          liabilities,
          fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
          activeBondsDailyAccrual: db.getActiveBondsDailyAccrual(),
          loanRevenue: db.getLoanRevenueStats(now),
          bankRevenue: db.getBankRevenueSummary(now),
          wealthTaxStats: db.getWealthTaxStats(),
          counters,
          bondYieldPaidTotal: bondMarket.totalYieldPaid,
          interestRuns,
          now,
        });
        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            clod: vaultState,
            liabilities,
            loanPool,
            counters,
            bondMarket,
            health,
            depositorShare: db.getDepositorShareSummary(now, fedDecision.policyDailyRateBps),
            clodStreetTreasury: db.getClodStreetBackingState(15),
            interestRuns,
            wealthTaxRuns,
            workers: {
              deposits: getDepositWorker()?.getStatus() ?? PAUSED_WORKER,
              withdrawals: getWithdrawalWorker()?.getStatus() ?? PAUSED_WORKER,
              loanInterest: getInterestScheduler()?.getLoanTickerStatus() ?? PAUSED_WORKER,
            },
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/overview' && (method === 'GET' || isHead)) {
        const now = new Date();
        if (!clod) {
          db.settleMaturedBonds(now);
        }
        const vaultState = getNonBlockingVaultState(now);
        const fedDecision = db.ensureFedDecisionForDate({
          now,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
        });
        const bondMarket = db.getBondMarketSummary();
        const ownerDisplayMap = db.getKnownOwnersMap();
        const liabilities = db.getTotalLiabilities(now);
        const interestRuns = db.getInterestRuns(200);
        const counters = db.getSummaryCounters();
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const rateContext: LoanRateContext = {
          fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
          utilizationPct: loanPool.utilizationPct,
        };
        const utilizationSurchargeBps = computeLoanUtilizationSurchargeBps(loanPool.utilizationPct);

        let accounts: Array<ReturnType<GoonBankDB['getBalanceBreakdown']> & { displayName: string }> =
          [];
        let loans: Array<ReturnType<GoonBankDB['getAllLoans']>[number] & { displayName: string }> =
          [];
        let recentActivity: Array<
          ReturnType<GoonBankDB['getRecentActivity']>[number] & { displayName: string }
        > = [];
        let queuedActions: Array<
          ReturnType<GoonBankDB['getQueuedActions']>[number] & { displayName: string }
        > = [];
        let me: ReturnType<typeof buildPersonalSnapshot> | null = null;

        if (session) {
          me = buildPersonalSnapshot(session, vaultState, ownerDisplayMap, now, rateContext);
          if (session.isAdmin) {
            accounts = db.getAllAccountBalances(now).map((a) => ({
              ...a,
              displayName: ownerDisplayMap.get(a.clodOwner) ?? a.clodOwner,
            }));
            loans = db.getAllLoans(200).map((l) => ({
              ...l,
              displayName: ownerDisplayMap.get(l.clodOwner) ?? l.clodOwner,
            }));
            recentActivity = db.getRecentActivity(60).map((item) => ({
              ...item,
              displayName: ownerDisplayMap.get(item.clodOwner) ?? item.clodOwner,
            }));
            queuedActions = db.getQueuedActions(undefined, 30).map((q) => ({
              ...q,
              displayName: ownerDisplayMap.get(q.clodOwner) ?? q.clodOwner,
            }));
          } else {
            accounts = [me.account];
            loans = db.getLoansByOwner(session.discordId, 200).map((l) => ({
              ...l,
              displayName: ownerDisplayMap.get(l.clodOwner) ?? session.username,
            }));
            recentActivity = db.getUserHistory(session.discordId, 40).map((item) => ({
              ...item,
              displayName: ownerDisplayMap.get(item.clodOwner) ?? session.username,
            }));
            queuedActions = db.getQueuedActions(session.discordId, 20).map((q) => ({
              ...q,
              displayName: ownerDisplayMap.get(q.clodOwner) ?? session.username,
            }));
          }
        } else if (!oauthEnabled) {
          accounts = db.getAllAccountBalances(now).map((a) => ({
            ...a,
            displayName: ownerDisplayMap.get(a.clodOwner) ?? a.clodOwner,
          }));
          loans = db.getAllLoans(200).map((l) => ({
            ...l,
            displayName: ownerDisplayMap.get(l.clodOwner) ?? l.clodOwner,
          }));
          recentActivity = db.getRecentActivity(60).map((item) => ({
            ...item,
            displayName: ownerDisplayMap.get(item.clodOwner) ?? item.clodOwner,
          }));
          queuedActions = db.getQueuedActions(undefined, 30).map((q) => ({
            ...q,
            displayName: ownerDisplayMap.get(q.clodOwner) ?? q.clodOwner,
          }));
        }

        const depositorShare = db.getDepositorShareSummary(now, fedDecision.policyDailyRateBps);
        const estNextTotalInterest = depositorShare.todayPool;
        const wealthTaxRuns = canSeeAdmin ? db.getWealthTaxRuns(200) : [];
        const adminHealth = canSeeAdmin
          ? computeBankHealth({
              vaultBalance: vaultState.vaultBalance,
              liabilities,
              fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
              activeBondsDailyAccrual: db.getActiveBondsDailyAccrual(),
              loanRevenue: db.getLoanRevenueStats(now),
              bankRevenue: db.getBankRevenueSummary(now),
              wealthTaxStats: db.getWealthTaxStats(),
              counters,
              bondYieldPaidTotal: bondMarket.totalYieldPaid,
              interestRuns,
              now,
            })
          : null;

        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            auth: {
              enabled: oauthEnabled,
              authenticated: Boolean(session),
              user: session
                ? {
                    discordId: session.discordId,
                    username: session.username,
                    avatar: session.avatar,
                    isAdmin: session.isAdmin,
                  }
                : null,
            },
            config: {
              bankClodOwner: config.bankClodOwner,
              bankWalletName: config.bankWalletName,
              withdrawalOrder: config.withdrawalOrder,
              withdrawalRequestDirection: config.withdrawalRequestDirection,
              pollIntervalMs: config.pollIntervalMs,
              loanInterestTickMs: config.loanInterestTickMs,
              clodApiBaseUrl: config.clodApiBaseUrl,
              loans: config.loans,
              loanTiers: getLoanTiers(config.loans, rateContext),
              loanPricing: {
                fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
                fedPolicyRateBps: fedDecision.policyDailyRateBps,
                fedSavingsRateBps: depositorShare.estDailyRateBps,
                utilizationPct: loanPool.utilizationPct,
                utilizationSurchargeBps,
              },
            },
            clod: canSeeAdmin ? vaultState : { ...vaultState, vaultBalance: null },
            fed: {
              ...fedDecision,
              savingsDailyRateBps: depositorShare.estDailyRateBps,
              savingsDailyRatePct: depositorShare.estDailyRatePct,
              realSavingsDailyRatePct: Math.round((depositorShare.estDailyRatePct - 1) * 100) / 100,
            },
            depositorShare,
            bondMarket: canSeeAdmin ? bondMarket : null,
            liabilities: canSeeAdmin ? liabilities : null,
            estNextTotalInterest: canSeeAdmin ? estNextTotalInterest : null,
            loanPool: canSeeAdmin ? loanPool : null,
            counters: canSeeAdmin ? counters : null,
            adminHealth,
            me,
            accounts,
            loans,
            queuedActions,
            interestRuns: canSeeAdmin ? interestRuns : [],
            wealthTaxRuns,
            recentActivity,
            nextInterestRunIso: getInterestScheduler()?.getNextRunIso() ?? null,
            workers: canSeeAdmin
              ? {
                  deposits: getDepositWorker()?.getStatus() ?? PAUSED_WORKER,
                  withdrawals: getWithdrawalWorker()?.getStatus() ?? PAUSED_WORKER,
                  loanInterest: getInterestScheduler()?.getLoanTickerStatus() ?? PAUSED_WORKER,
                }
              : null,
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/loans' && (method === 'GET' || isHead)) {
        const now = new Date();
        const vaultState = getNonBlockingVaultState(now);
        const ownerDisplayMap = db.getKnownOwnersMap();
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const fedDecision = db.ensureFedDecisionForDate({
          now,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
        });
        const rateContext: LoanRateContext = {
          fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
          utilizationPct: loanPool.utilizationPct,
        };
        const utilizationSurchargeBps = computeLoanUtilizationSurchargeBps(loanPool.utilizationPct);
        const loansList = session
          ? (session.isAdmin
              ? db.getAllLoans(200)
              : db.getLoansByOwner(session.discordId, 200)
            ).map((l) => ({
              ...l,
              displayName: ownerDisplayMap.get(l.clodOwner) ?? l.clodOwner,
            }))
          : !oauthEnabled
            ? db.getAllLoans(200).map((l) => ({
                ...l,
                displayName: ownerDisplayMap.get(l.clodOwner) ?? l.clodOwner,
              }))
            : [];

        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            terms: config.loans,
            tiers: getLoanTiers(config.loans, rateContext),
            loanPricing: {
              fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
              utilizationPct: loanPool.utilizationPct,
              utilizationSurchargeBps,
            },
            loanPool: canSeeAdmin ? loanPool : null,
            loans: loansList,
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/guide' && (method === 'GET' || isHead)) {
        const now = new Date();
        const vaultState = getNonBlockingVaultState(now);
        const fedDecision = db.ensureFedDecisionForDate({
          now,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
        });
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const vaultDisplay =
          vaultState.walletDisplay ??
          `${config.bankWalletName}@${vaultState.accountUsername ?? config.bankClodOwner}`;
        const topic = url.searchParams.get('topic') ?? url.searchParams.get('section');
        const payload = buildGoonBankGuidePayload({
          config,
          vaultDisplay,
          fedDecision,
          utilizationPct: loanPool.utilizationPct,
          now,
          topic,
        });
        res.setHeader('Access-Control-Allow-Origin', '*');
        sendJson(res, 200, payload, isHead);
        return;
      }

      if (url.pathname === '/api/reserve' && (method === 'GET' || isHead)) {
        const now = new Date();
        const vaultState = getNonBlockingVaultState(now);
        const state = db.getReservePoolState(
          vaultState.vaultBalance,
          now,
          session?.discordId ?? null,
        );
        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            ...state,
            hasClodToken: session ? Boolean(db.getEncryptedClodToken(session.discordId)) : false,
            balance: session ? db.getBalanceBreakdown(session.discordId, now) : null,
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/fed' && (method === 'GET' || isHead)) {
        const now = new Date();
        if (!clod) {
          db.settleMaturedBonds(now);
        }
        const vaultState = getNonBlockingVaultState(now);
        const current = db.ensureFedDecisionForDate({
          now,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
        });
        const projected = db.computeProjectedFedDecision({
          runDate: current.runDate,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
          now,
        });
        const history = db.listFedDecisions(200);
        const bondMarket = db.getBondMarketSummary();
        const ownerDisplayMap = db.getKnownOwnersMap();

        const myBonds = session ? db.getBondsByOwner(session.discordId, current, now) : [];
        const allBonds =
          session?.isAdmin || !oauthEnabled
            ? db.listAllBonds(current, now, 100).map((b) => ({
                ...b,
                displayName: ownerDisplayMap.get(b.clodOwner) ?? b.clodOwner,
              }))
            : [];
        const myBalance = session ? db.getBalanceBreakdown(session.discordId, now) : null;
        const myCrossCollateral = session ? db.getCrossCollateralState(session.discordId) : null;
        const myGoonScore = session ? db.getGoonScore(session.discordId, config.loans) : null;
        const depositorShare = db.getDepositorShareSummary(now, current.policyDailyRateBps);

        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            current: {
              ...current,
              savingsDailyRateBps: depositorShare.estDailyRateBps,
              savingsDailyRatePct: depositorShare.estDailyRatePct,
              realSavingsDailyRatePct: Math.round((depositorShare.estDailyRatePct - 1) * 100) / 100,
            },
            projected,
            depositorShare,
            projectedDeltaBps: projected.policyDailyRateBps - current.policyDailyRateBps,
            projectedSavingsDeltaBps: projected.savingsDailyRateBps - depositorShare.estDailyRateBps,
            history,
            bondMarket,
            quotas: db.getDailyBondQuotaStatus(vaultState.vaultBalance, now),
            bondRules: {
              minPrincipal: BOND_MIN_PRINCIPAL,
              earlyExitSpreadBps: BOND_EARLY_EXIT_SPREAD_BPS,
              buySpreadsBps: {
                '1d': 25,
                '3d': 35,
                '7d': 50,
                '30d': 100,
              },
              earlyExitSpreadsBps: {
                '1d': 50,
                '3d': 50,
                '7d': 100,
                '30d': 150,
              },
            },
            myBonds,
            allBonds,
            myBalance,
            myCrossCollateral,
            myGoonScore,
            economy: db.getEconomyTelemetry(),
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/research' && (method === 'GET' || isHead)) {
        const now = new Date();
        const vaultState = getNonBlockingVaultState(now);
        const liabilities = db.getTotalLiabilities(now);
        const counters = db.getSummaryCounters();
        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const credit = db.getCreditDistribution(config.loans);
        const macro = db.getMacroSnapshot<MacroTelemetrySnapshot>();
        const reserveRatioPct =
          vaultState.vaultBalance !== null && liabilities.total > 0
            ? Number(((vaultState.vaultBalance / liabilities.total) * 100).toFixed(2))
            : null;
        const netReserve =
          vaultState.vaultBalance !== null
            ? Number((vaultState.vaultBalance - liabilities.total).toFixed(2))
            : null;

        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            clodConnected: vaultState.connected,
            macro,
            bank: canSeeAdmin
              ? {
                  vaultBalance: vaultState.vaultBalance,
                  totalLiabilities: liabilities.total,
                  depositsTotal: liabilities.depositsTotal,
                  activeBondsPrincipal: liabilities.activeBondsPrincipal,
                  activeBondsFaceValue: liabilities.activeBondsFaceValue,
                  reserveRatioPct,
                  netReserve,
                  treasurySeededTotal: counters.treasurySeededTotal,
                  cumulativeInterestPaid: counters.cumulativeInterestPaid,
                  loanPool,
                }
              : null,
            credit,
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/activity' && (method === 'GET' || isHead)) {
        const now = new Date();
        const rawPage = Number(url.searchParams.get('page') ?? '1');
        const perPage = normalizeActivityPerPage(url.searchParams.get('perPage'));
        const rawType = (url.searchParams.get('type') ?? 'all').trim() as ActivityFilterType;
        const type: ActivityFilterType = VALID_ACTIVITY_TYPES.has(rawType) ? rawType : 'all';
        const rawOwner = (url.searchParams.get('owner') ?? 'all').trim();

        if (oauthEnabled && !session) {
          sendJson(
            res,
            200,
            {
              generatedAt: now.toISOString(),
              page: 1,
              perPage,
              total: 0,
              totalPages: 1,
              people: [],
              items: [],
            },
            isHead,
          );
          return;
        }

        const scopeParam = (url.searchParams.get('scope') ?? 'all').trim().toLowerCase();
        const isScopedUser = Boolean(session && (!session.isAdmin || scopeParam === 'mine'));
        const scopedOwner = isScopedUser ? session!.discordId : null;
        const filterOwner = isScopedUser ? null : rawOwner && rawOwner !== 'all' ? rawOwner : null;

        const result = db.getPaginatedActivity({
          scopedOwner,
          filterOwner,
          type,
          page: Number.isFinite(rawPage) ? rawPage : 1,
          perPage,
        });

        const ownerDisplayMap = db.getKnownOwnersMap();
        const people = result.uniqueOwners
          .map((clodOwner) => ({
            clodOwner,
            displayName: ownerDisplayMap.get(clodOwner) ?? clodOwner,
          }))
          .sort((a, b) =>
            a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }),
          );

        const items = result.items.map((item) => ({
          ...item,
          displayName: ownerDisplayMap.get(item.clodOwner) ?? item.clodOwner,
        }));

        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            page: result.page,
            perPage: result.perPage,
            total: result.total,
            totalPages: result.totalPages,
            people,
            items,
          },
          isHead,
        );
        return;
      }

      if (url.pathname.startsWith('/api/loans/') && (method === 'GET' || isHead)) {
        if (oauthEnabled && !session) {
          sendJson(res, 401, { error: 'Sign in with Discord to view loan details' }, isHead);
          return;
        }
        const rawId = url.pathname.slice('/api/loans/'.length).trim();
        const loanId = Number(rawId);
        if (!Number.isInteger(loanId) || loanId <= 0) {
          sendJson(res, 400, { error: 'Invalid loan ID' }, isHead);
          return;
        }
        const ownerDisplayMap = db.getKnownOwnersMap();
        const detail = db.getLoanDetail(loanId);
        if (!detail) {
          sendJson(res, 404, { error: 'Loan not found' }, isHead);
          return;
        }
        if (oauthEnabled && session && !session.isAdmin && detail.clodOwner !== session.discordId) {
          sendJson(res, 403, { error: 'Forbidden: you can only view your own loans' }, isHead);
          return;
        }
        const borrowerBalance = db.getBalanceBreakdown(detail.clodOwner);
        sendJson(
          res,
          200,
          {
            generatedAt: new Date().toISOString(),
            loan: {
              ...detail,
              displayName: ownerDisplayMap.get(detail.clodOwner) ?? detail.clodOwner,
            },
            borrowerBalance,
          },
          isHead,
        );
        return;
      }

      if (url.pathname.startsWith('/api/accounts/') && (method === 'GET' || isHead)) {
        if (oauthEnabled && !session) {
          sendJson(res, 401, { error: 'Sign in with Discord to view account details' }, isHead);
          return;
        }
        const rawQuery = url.pathname.slice('/api/accounts/'.length);
        const decodedQuery = safeDecodeURIComponent(rawQuery);
        const query = decodedQuery ? decodedQuery.trim() : '';
        if (!query || query.includes('/')) {
          sendJson(res, 400, { error: 'Invalid account identifier' }, isHead);
          return;
        }
        const now = new Date();
        const vaultState = getNonBlockingVaultState(now);
        const ownerDisplayMap = db.getKnownOwnersMap();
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

        if (oauthEnabled && session && !session.isAdmin && resolvedOwner !== session.discordId) {
          sendJson(res, 403, { error: 'Forbidden: you can only view your own account' }, isHead);
          return;
        }

        const loanPool = db.getLoanPoolMetrics(
          vaultState.vaultBalance,
          config.loans.poolUtilizationCap,
        );
        const fedDecision = db.ensureFedDecisionForDate({
          now,
          liveVaultBalance: vaultState.vaultBalance,
          poolUtilizationCap: config.loans.poolUtilizationCap,
        });
        const breakdown = db.getBalanceBreakdown(resolvedOwner, now);
        const goonScore = db.getGoonScore(resolvedOwner, config.loans, now, {
          fedBaseDailyRateBps: fedDecision.policyDailyRateBps,
          utilizationPct: loanPool.utilizationPct,
        });
        const openLoan = db.getOpenLoanByOwner(resolvedOwner);
        const openLoanDetail = openLoan ? db.getLoanDetail(openLoan.id) : null;
        const loans = db.getLoansByOwner(resolvedOwner, 200);
        const history = db.getUserHistory(resolvedOwner, 25);
        const cc = db.getCrossCollateralState(resolvedOwner);
        const unlockedDeposits = Math.max(0, breakdown.total - breakdown.collateralLocked - cc.pledgedAmount);
        const lifetimeRepaidLoanInterest = db.getEligibleRepaidLoanInterest(resolvedOwner);
        const earnedUncollateralizedCap = computeEffectiveUncollateralizedCap({
          tierCap: goonScore.tier.uncollateralizedCap,
          lifetimeInterestPaid: lifetimeRepaidLoanInterest,
          totalLoanPool: loanPool.totalLoanPool,
        });
        const { personalLoanCap: personalCap, maxBorrowable } = computeBorrowableLimits({
          unlockedDeposits,
          collateralMultiplier: goonScore.tier.collateralMultiplier,
          earnedUncollateralizedCap,
          totalLoanPool: loanPool.totalLoanPool,
          availableLoanPool: loanPool.availableLoanPool,
          hasOpenLoan: Boolean(openLoan),
          clodOnline: vaultState.circuitState === 'closed',
        });

        sendJson(
          res,
          200,
          {
            generatedAt: now.toISOString(),
            account: {
              ...breakdown,
              displayName: ownerDisplayMap.get(resolvedOwner) ?? resolvedOwner,
              goonScore,
              lifetimeRepaidLoanInterest,
              earnedUncollateralizedCap,
              tierUncollateralizedCap: goonScore.tier.uncollateralizedCap,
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
          },
          isHead,
        );
        return;
      }

      if (url.pathname === '/api/goonpay' && (method === 'GET' || isHead)) {
        if (!session) {
          sendJson(res, 401, { error: 'Sign in with Discord first' }, isHead);
          return;
        }
        const payload = await getGoonPayOverview({
          db,
          clod,
          config,
          discordId: session.discordId,
        });
        sendJson(res, 200, payload, isHead);
        return;
      }

      if (url.pathname === '/api/goonworth' && (method === 'GET' || isHead)) {
        if (!session) {
          sendJson(res, 401, { error: 'Sign in with Discord first' }, isHead);
          return;
        }
        const range = normalizeGoonWorthRange(url.searchParams.get('range'));
        const payload = await computeGoonWorth({
          db,
          clodOwner: session.discordId,
          clod,
          bridgeSecret: config.bridgeSecret,
          poolUtilizationCap: config.loans.poolUtilizationCap,
          range,
        });
        sendJson(res, 200, payload, isHead);
        return;
      }

      // ---- Authenticated Mutating Actions (Same-Origin Browser + CSRF + Session) ----
      if (method === 'POST' || method === 'DELETE') {
        const originCheck = verifySameOriginBrowserRequest(req, expectedOrigin);
        if (!originCheck.ok) {
          sendJson(res, 403, { error: originCheck.error });
          return;
        }
        if (req.headers['x-requested-with'] !== 'goonbank') {
          sendJson(res, 403, { error: 'Missing required CSRF header' });
          return;
        }
        if (!session) {
          sendJson(res, 401, { error: 'Sign in with Discord first' });
          return;
        }

        {
          const decisions: RateLimitDecision[] = [
            limiter.consume(`api_write:${session.discordId}:${clientIp}`, rlCfg.writePerUserIp),
          ];
          if (method === 'POST' && url.pathname === '/api/me/clod-token/reveal') {
            decisions.push(
              limiter.consume(
                `token_reveal:${session.discordId}:${clientIp}`,
                rlCfg.tokenRevealPerUserIp,
              ),
            );
          } else if (isApiMoneyMoving(url.pathname, method)) {
            decisions.push(
              limiter.consume(
                `money_burst:${session.discordId}:${clientIp}`,
                rlCfg.moneyBurstPerUserIp,
              ),
            );
          }
          const tightest = pickTightestDecision(decisions);
          applyRateLimitHeaders(res, tightest);
          if (!tightest.allowed) {
            sendRateLimited(res, tightest, isHead);
            return;
          }
        }

        // Cancel a queued outbox action before Clod executes it
        if (method === 'DELETE' && url.pathname.startsWith('/api/actions/queue/')) {
          const decodedActionId = safeDecodeURIComponent(
            url.pathname.slice('/api/actions/queue/'.length),
          );
          const actionId = decodedActionId ? decodedActionId.trim() : '';
          if (!actionId) {
            sendJson(res, 400, { error: 'Invalid action ID' });
            return;
          }
          const cancelled = db.cancelQueuedAction(actionId, session.discordId, session.isAdmin);
          if (!cancelled.ok) {
            sendJson(res, cancelled.status, { error: cancelled.error });
            return;
          }
          logger.info(`[actions] Cancelled queued action id=${actionId} by=${session.discordId}`);
          sendJson(res, 200, { ok: true, id: actionId });
          return;
        }

        // Reveal personal Clod API token on explicit user request (never included in /api/overview)
        if (method === 'POST' && url.pathname === '/api/me/clod-token/reveal') {
          const stored = db.getEncryptedClodToken(session.discordId);
          if (!stored) {
            sendJson(res, 404, { error: 'No Clod Connect account linked' });
            return;
          }
          const rawToken = authCrypto.decryptSecret(stored.encryptedToken);
          if (!rawToken) {
            sendJson(res, 500, { error: 'Saved token could not be decrypted — please remove and re-save it' });
            return;
          }
          sendJson(res, 200, { ok: true, token: rawToken, clodUsername: stored.clodUsername });
          return;
        }

        // Save or delete personal encrypted Clod API token
        if (url.pathname === '/api/me/clod-token') {
          if (method === 'DELETE') {
            db.deleteEncryptedClodToken(session.discordId);
            sendJson(res, 200, { ok: true, hasClodToken: false });
            return;
          }

          const body = await readJsonBody(req);
          const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
          if (!rawToken) {
            sendJson(res, 400, { error: 'Clod API token is required' });
            return;
          }

          const userClod = new ClodClient({
            baseUrl: config.clodApiBaseUrl,
            token: rawToken,
          });
          let clodMe;
          try {
            clodMe = await userClod.getMe();
          } catch (error) {
            const status = isTransientClodError(error) ? 503 : 400;
            sendJson(res, status, {
              error: isTransientClodError(error)
                ? 'Clod API is currently offline — try saving your token again in a moment.'
                : `Invalid Clod API token: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }

          if (String(clodMe.id) !== session.discordId) {
            sendJson(res, 403, {
              error: `This Clod token belongs to ${clodMe.username} (${clodMe.id}), which does not match your Discord account (${session.discordId})`,
            });
            return;
          }

          const sealed = authCrypto.encryptSecret(rawToken);
          db.saveEncryptedClodToken(session.discordId, sealed, clodMe.username);
          logger.info(`[auth] Saved encrypted Clod token for ${session.username} (${session.discordId})`);
          sendJson(res, 200, { ok: true, hasClodToken: true, clodUsername: clodMe.username });
          return;
        }

        if (method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }

        // 1-click Withdraw (with automatic outbox queueing if Clod is down/502)
        if (url.pathname === '/api/actions/withdraw') {
          if (!clod) {
            sendJson(res, 503, { error: 'Bank Clod API is not configured' });
            return;
          }
          const body = await readJsonBody(req);
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid withdrawal amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const reqId = `ui-wdr-${crypto.randomUUID()}`;
          const correlationTag = makeCorrelationTag();

          const reservation = db.reserveWithdrawal({
            clodRequestId: reqId,
            clodOwner: session.discordId,
            amount: normalizedAmount,
            order: config.withdrawalOrder,
            createdAt: new Date(),
          });

          if (reservation.action !== 'reserved') {
            const msg =
              reservation.action === 'rejected'
                ? `${reservation.reason} (available: ${reservation.available})`
                : 'Duplicate withdrawal request';
            sendJson(res, 422, { error: msg });
            return;
          }

          // If Clod circuit is already OPEN, queue immediately without blocking the user!
          const clodHealth = clod.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            const queued = db.enqueueAction({
              id: `act-${crypto.randomUUID()}`,
              clodOwner: session.discordId,
              actionType: 'withdraw',
              amount: normalizedAmount,
              correlationTag,
              withdrawalRequestId: reqId,
              lastError: 'Clod API offline — queued for automatic execution on recovery',
            });
            sendJson(res, 202, {
              ok: true,
              queued: true,
              action: queued,
              message:
                'Clod API is temporarily offline — your withdrawal is queued and will send automatically when Clod recovers.',
            });
            return;
          }

          try {
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: session.discordId },
              amount: normalizedAmount,
              memo: `Withdraw [${correlationTag}]`,
            });
            const entryId = extractClodEntryId(transfer);
            db.markWithdrawalCompleted(reqId, entryId);
            triggerBackgroundRefresh();
            logger.info(
              `[actions] UI withdrawal user=${session.discordId} amount=${normalizedAmount} entry=${entryId}`,
            );
            sendJson(res, 200, { ok: true, queued: false, entryId, amount: normalizedAmount });
            return;
          } catch (error) {
            if (isTransientClodError(error)) {
              const queued = db.enqueueAction({
                id: `act-${crypto.randomUUID()}`,
                clodOwner: session.discordId,
                actionType: 'withdraw',
                amount: normalizedAmount,
                correlationTag,
                withdrawalRequestId: reqId,
                lastError: error instanceof Error ? error.message : String(error),
              });
              sendJson(res, 202, {
                ok: true,
                queued: true,
                action: queued,
                message:
                  'Clod API is temporarily unreachable — your withdrawal was queued safely and will execute automatically on recovery.',
              });
              return;
            }
            db.refundPendingWithdrawal(reqId, reservation.deductedLots);
            sendJson(res, 422, {
              error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        // 1-click Borrow (paused while Clod circuit is OPEN so we never over-lend on stale liquidity)
        if (url.pathname === '/api/actions/borrow') {
          if (!clod) {
            sendJson(res, 503, { error: 'Bank Clod API is not configured' });
            return;
          }
          const health = clod.getHealth?.();
          if (health && health.circuitState !== 'closed') {
            sendJson(res, 503, {
              error:
                'New loans are temporarily paused while Clod API is offline. Please try again once Clod recovers.',
            });
            return;
          }

          const body = await readJsonBody(req);
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid loan amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const now = new Date();
          if (!(clod.isOutageGraceActive?.(config.defaultOutageGraceMs, now) ?? false)) {
            db.processOverdueLoans(now);
          }

          let liveVaultBalance: number | null = null;
          try {
            const snapshot = await syncVaultSnapshotOnce({
              db,
              clod,
              config,
              accountUsername: getInitialClodAccount(),
            });
            liveVaultBalance = snapshot.vaultBalance;
          } catch {
            sendJson(res, 503, {
              error:
                'New loans are temporarily paused while Clod API is unreachable. Please try again shortly.',
            });
            return;
          }

          const reqId = `ui-loan-${crypto.randomUUID()}`;
          const reservation = db.underwriteAndReserveLoan({
            clodRequestId: reqId,
            clodOwner: session.discordId,
            amount: normalizedAmount,
            liveVaultBalance,
            loanConfig: config.loans,
            createdAt: now,
            now,
          });

          if (reservation.action !== 'reserved') {
            const msg =
              reservation.action === 'rejected' ? reservation.reason : 'Loan request skipped';
            sendJson(res, 422, { error: msg });
            return;
          }

          try {
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: session.discordId },
              amount: normalizedAmount,
              memo: `Loan #${reservation.loanId}`,
            });
            const entryId = extractClodEntryId(transfer);
            db.activatePendingLoan(reqId, now);
            triggerBackgroundRefresh();
            logger.info(
              `[actions] UI loan disbursed loan=#${reservation.loanId} user=${session.discordId} amount=${normalizedAmount} entry=${entryId}`,
            );
            sendJson(res, 200, {
              ok: true,
              entryId,
              loan: db.getLoanDetail(reservation.loanId),
            });
            return;
          } catch (error) {
            if (!isTransientClodError(error)) {
              db.rejectPendingLoan(
                reqId,
                error instanceof Error ? error.message : String(error),
                now,
              );
            }
            sendJson(res, 502, {
              error: `Loan disbursement failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        // 1-click Deposit or Repay (with automatic outbox queueing if Clod is down/502)
        if (url.pathname === '/api/actions/deposit' || url.pathname === '/api/actions/repay') {
          const isRepay = url.pathname === '/api/actions/repay';
          const body = await readJsonBody(req);
          const payFull = isRepay && body.payFull === true;
          const actionNow = new Date();
          const scoreBefore = isRepay ? db.getGoonScore(session.discordId, config.loans, actionNow) : null;
          let normalizedAmount: number;

          if (isRepay) {
            const repaySource = body.source === 'deposits' ? 'deposits' : 'wallet';
            if (repaySource === 'deposits') {
              const depOutcome = db.repayLoanFromDeposits({
                clodOwner: session.discordId,
                amount: payFull ? undefined : Number(body.amount),
                payFull,
                order: config.withdrawalOrder,
                loanConfig: config.loans,
                now: actionNow,
              });
              if (!depOutcome.ok) {
                sendJson(res, 422, { error: depOutcome.error });
                return;
              }
              const scoreAfter = db.getGoonScore(session.discordId, config.loans, actionNow);
              const goonScoreChange = scoreBefore
                ? {
                    before: scoreBefore.score,
                    after: scoreAfter.score,
                    delta: scoreAfter.score - scoreBefore.score,
                    tierBefore: scoreBefore.tier.name,
                    tierAfter: scoreAfter.tier.name,
                    dailyCap: scoreAfter.dailyCap,
                  }
                : null;
              logger.info(
                `[actions] UI repay-from-deposits user=${session.discordId} loan=#${depOutcome.loanId} applied=${depOutcome.applied} closed=${depOutcome.loanClosed}`,
              );
              sendJson(res, 200, {
                ok: true,
                queued: false,
                source: 'deposits',
                amount: depOutcome.applied,
                outcome: depOutcome,
                goonScoreChange,
              });
              return;
            }

            // Wallet repayment: bring continuous loan interest up to the exact moment of repayment.
            db.accrueContinuousLoanInterest(actionNow);
            const openLoan = db.getOpenLoanByOwner(session.discordId);
            if (!openLoan || (openLoan.status !== 'active' && openLoan.status !== 'defaulted')) {
              sendJson(res, 400, { error: 'You do not have an active or defaulted loan to repay' });
              return;
            }
            if (payFull) {
              normalizedAmount = openLoan.totalOwed;
              if (toUnits(normalizedAmount) <= 0) {
                sendJson(res, 400, { error: 'Your loan balance is already zero' });
                return;
              }
            } else {
              const amount = Number(body.amount);
              if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
                sendJson(res, 400, { error: 'Enter a valid amount' });
                return;
              }
              normalizedAmount = toUnits(amount) / 100;
            }
          } else {
            const amount = Number(body.amount);
            if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
              sendJson(res, 400, { error: 'Enter a valid amount' });
              return;
            }
            normalizedAmount = toUnits(amount) / 100;
          }

          const stored = db.getEncryptedClodToken(session.discordId);
          if (!stored) {
            sendJson(res, 400, {
              error:
                'Save your personal Clod API token in My Account first to enable 1-click deposits and repayments',
            });
            return;
          }
          const decryptedToken = authCrypto.decryptSecret(stored.encryptedToken);
          if (!decryptedToken) {
            sendJson(res, 500, {
              error: 'Your Clod Connect session could not be decrypted — please reconnect your Clod account.',
            });
            return;
          }

          const correlationTag = makeCorrelationTag();
          const clodHealth = clod?.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            const queued = db.enqueueAction({
              id: `act-${crypto.randomUUID()}`,
              clodOwner: session.discordId,
              actionType: isRepay ? 'repay' : 'deposit',
              amount: normalizedAmount,
              correlationTag,
              lastError: 'Clod API offline — queued for automatic execution on recovery',
            });
            sendJson(res, 202, {
              ok: true,
              queued: true,
              action: queued,
              message: `Clod API is temporarily offline — your ${isRepay ? 'repayment' : 'deposit'} is queued and will execute automatically when Clod recovers.`,
            });
            return;
          }

          const userClod = new ClodClient({
            baseUrl: config.clodApiBaseUrl,
            token: decryptedToken,
          });

          try {
            const transfer = await userClod.send({
              from: { name: 'wallet', owner: session.discordId },
              to: { name: config.bankWalletName, owner: config.bankClodOwner },
              amount: normalizedAmount,
              memo: `${isRepay ? 'Repay' : 'Deposit'} [${correlationTag}]`,
            });
            const entryId = extractClodEntryId(transfer);
            const outcome = db.ingestIncomingTransfer({
              clodOwner: session.discordId,
              clodEntryId: entryId,
              amount: normalizedAmount,
              isRepaymentMemo: isRepay,
              createdAt: actionNow,
            });
            triggerBackgroundRefresh();
            const scoreAfter = isRepay ? db.getGoonScore(session.discordId, config.loans, actionNow) : null;
            const goonScoreChange =
              scoreBefore && scoreAfter
                ? {
                    before: scoreBefore.score,
                    after: scoreAfter.score,
                    delta: scoreAfter.score - scoreBefore.score,
                    tierBefore: scoreBefore.tier.name,
                    tierAfter: scoreAfter.tier.name,
                    dailyCap: scoreAfter.dailyCap,
                  }
                : null;
            logger.info(
              `[actions] UI ${isRepay ? 'repay' : 'deposit'} user=${session.discordId} amount=${normalizedAmount} entry=${entryId} action=${outcome.action}`,
            );
            sendJson(res, 200, {
              ok: true,
              queued: false,
              entryId,
              amount: normalizedAmount,
              outcome,
              goonScoreChange,
            });
            return;
          } catch (error) {
            if (error instanceof ClodApiError && error.status === 401) {
              db.deleteEncryptedClodToken(session.discordId);
              sendJson(res, 401, {
                error: "Your Clod connection expired or was revoked. Click 'Connect Clod' to reconnect.",
                clodReconnectRequired: true,
              });
              return;
            }
            if (isTransientClodError(error)) {
              const queued = db.enqueueAction({
                id: `act-${crypto.randomUUID()}`,
                clodOwner: session.discordId,
                actionType: isRepay ? 'repay' : 'deposit',
                amount: normalizedAmount,
                correlationTag,
                lastError: error instanceof Error ? error.message : String(error),
              });
              sendJson(res, 202, {
                ok: true,
                queued: true,
                action: queued,
                message: `Clod API is temporarily unreachable — your ${isRepay ? 'repayment' : 'deposit'} was queued and will execute automatically on recovery.`,
              });
              return;
            }
            sendJson(res, 422, {
              error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}`,
            });
            return;
          }
        }

        if (url.pathname === '/api/actions/reserve/stake') {
          const body = await readJsonBody(req);
          const source = String(body.source ?? 'deposit').toLowerCase() === 'wallet' ? 'wallet' : 'deposit';
          const amount = Number(body.amount);
          if (!Number.isFinite(amount) || toUnits(amount) <= 0) {
            sendJson(res, 400, { error: 'Enter a valid stake amount' });
            return;
          }
          const normalizedAmount = toUnits(amount) / 100;
          const actionNow = new Date();
          const vaultState = getNonBlockingVaultState(actionNow);
          if (source === 'deposit') {
            const resStake = db.stakeReserveSharesFromDeposit({
              clodOwner: session.discordId,
              amount: normalizedAmount,
              order: config.withdrawalOrder,
              liveVaultBalance: vaultState.vaultBalance,
              now: actionNow,
            });
            if (!resStake.ok) {
              sendJson(res, 422, { ok: false, error: resStake.error });
              return;
            }
            triggerBackgroundRefresh();
            sendJson(res, 200, { ...resStake, source: 'deposit' });
            return;
          }
          const stored = db.getEncryptedClodToken(session.discordId);
          if (!stored) {
            sendJson(res, 400, { error: 'Save your personal Clod API token in Wallet first to stake from wallet.' });
            return;
          }
          const decryptedToken = authCrypto.decryptSecret(stored.encryptedToken);
          if (!decryptedToken) {
            sendJson(res, 500, { error: 'Your Clod Connect session could not be decrypted — please reconnect your Clod account.' });
            return;
          }
          const preSnap = db.getReservePoolSnapshotOnly(vaultState.vaultBalance, actionNow);
          if (!preSnap.offeringOpen) {
            sendJson(res, 422, {
              ok: false,
              error: `Reserve share offering is currently full (¢${preSnap.availableOfferingCapacity.toLocaleString('en-US')} remaining capacity below minimum stake ¢${RESERVE_MIN_STAKE}).`,
              availableOfferingCapacity: preSnap.availableOfferingCapacity,
              offeringStatus: preSnap.offeringStatus,
            });
            return;
          }
          if (normalizedAmount > preSnap.availableOfferingCapacity + 0.01) {
            sendJson(res, 422, {
              ok: false,
              error: `Stake exceeds remaining Reserve Share offering capacity (¢${preSnap.availableOfferingCapacity.toLocaleString('en-US')} remaining of ¢${preSnap.targetReserveEquity.toLocaleString('en-US')} target equity).`,
              availableOfferingCapacity: preSnap.availableOfferingCapacity,
              offeringStatus: preSnap.offeringStatus,
            });
            return;
          }
          const clodHealth = clod?.getHealth?.();
          if (clodHealth && clodHealth.circuitState !== 'closed') {
            sendJson(res, 503, { error: 'Clod API is currently offline — try staking from wallet once Clod recovers.' });
            return;
          }
          const userClod = new ClodClient({ baseUrl: config.clodApiBaseUrl, token: decryptedToken });
          try {
            const transfer = await userClod.send({
              from: { name: 'wallet', owner: session.discordId },
              to: { name: config.bankWalletName, owner: config.bankClodOwner },
              amount: normalizedAmount,
              memo: 'RESERVE_STAKE',
            });
            const entryId = extractClodEntryId(transfer);
            const mint = db.stakeReserveSharesFromWalletEntry({
              clodOwner: session.discordId,
              amount: normalizedAmount,
              clodEntryId: entryId,
              liveVaultBalance: vaultState.vaultBalance,
              memo: 'RESERVE_STAKE',
              now: actionNow,
            });
            triggerBackgroundRefresh();
            sendJson(res, 200, {
              ok: true,
              source: 'wallet',
              entryId,
              amount: normalizedAmount,
              mintedAmount: mint.mintedAmount ?? normalizedAmount,
              overflowDeposited: mint.overflowDeposited ?? 0,
              sharesMinted: mint.sharesMinted,
              sharePrice: mint.sharePrice,
            });
            return;
          } catch (error) {
            if (error instanceof ClodApiError && error.status === 401) {
              db.deleteEncryptedClodToken(session.discordId);
              sendJson(res, 401, {
                error: "Your Clod connection expired or was revoked. Click 'Connect Clod' to reconnect.",
                clodReconnectRequired: true,
              });
              return;
            }
            const status = isTransientClodError(error) ? 503 : 422;
            sendJson(res, status, { error: `Clod transfer failed: ${error instanceof Error ? error.message : String(error)}` });
            return;
          }
        }

        if (url.pathname === '/api/actions/reserve/redeem') {
          if (!clod) {
            sendJson(res, 503, { error: 'Clod API is not configured for on-ledger redemptions.' });
            return;
          }
          if (redeemingReserveOwners.has(session.discordId)) {
            sendJson(res, 409, { error: 'A reserve redemption is already in progress for your account.' });
            return;
          }
          const body = await readJsonBody(req);
          const shares = typeof body.shares === 'number' ? body.shares : Number(body.shares);
          const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
          const actionNow = new Date();
          redeemingReserveOwners.add(session.discordId);
          try {
            const snap = await syncVaultSnapshotOnce({
              db,
              clod,
              config,
              accountUsername: getInitialClodAccount(),
              now: actionNow,
            });
            const preview = db.previewReserveRedemption({
              clodOwner: session.discordId,
              shares: Number.isFinite(shares) && shares > 0 ? shares : undefined,
              amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
              liveVaultBalance: snap.vaultBalance,
              now: actionNow,
            });
            if (!preview.ok) {
              sendJson(res, 422, { ok: false, error: preview.error });
              return;
            }
            const transfer = await clod.send({
              from: { name: config.bankWalletName, owner: config.bankClodOwner },
              to: { name: 'wallet', owner: session.discordId },
              amount: preview.netPayout,
              memo: 'Reserve Pool redemption',
            });
            const entryId = extractClodEntryId(transfer);
            const fin = db.finalizeReserveRedemption({
              clodOwner: session.discordId,
              sharesToBurnUnits: preview.sharesToBurnUnits,
              netPayoutUnits: preview.netPayoutUnits,
              feeUnits: preview.feeUnits,
              sharePrice: preview.sharePrice,
              clodEntryId: entryId,
              now: actionNow,
            });
            if (!fin.ok) {
              sendJson(res, 422, { ok: false, error: fin.error });
              return;
            }
            triggerBackgroundRefresh();
            sendJson(res, 200, { ...fin, entryId, fee: preview.fee, sharePrice: preview.sharePrice });
            return;
          } catch (error) {
            const status = isTransientClodError(error) ? 503 : 502;
            sendJson(res, status, { error: `Redemption payout failed: ${error instanceof Error ? error.message : String(error)}` });
            return;
          } finally {
            redeemingReserveOwners.delete(session.discordId);
          }
        }

        if (method === 'POST' && url.pathname === '/api/actions/cross-collateral/opt-in') {
          const body = await readJsonBody(req);
          const enabled = Boolean(body.enabled);
          const now = new Date();
          const resOpt = db.setCrossCollateralOptIn(session.discordId, enabled, now);
          if (!resOpt.ok) {
            sendJson(res, 422, { ok: false, error: resOpt.error });
            return;
          }
          const balance = db.getBalanceBreakdown(session.discordId, now);
          const maxPledgeable =
            balance.activeLoanStatus === 'defaulted'
              ? 0
              : Math.max(0, Math.round((balance.total - balance.collateralLocked) * 100) / 100);
          logger.info(`[actions] UI cross-collateral opt-in user=${session.discordId} enabled=${enabled}`);
          sendJson(res, 200, {
            ok: true,
            crossCollateral: { ...resOpt.state, maxPledgeable },
            balance,
          });
          return;
        }

        if (method === 'POST' && url.pathname === '/api/bonds/buy') {
          const body = await readJsonBody(req);
          const termDays = Number(body.termDays);
          const amount = Number(body.amount);
          const now = new Date();

          let liveVaultBalance: number | null | undefined = undefined;
          if (clod) {
            const health = clod.getHealth?.();
            if (health && health.circuitState !== 'closed') {
              sendJson(res, 503, {
                ok: false,
                error:
                  'GoonBank Bond purchases are temporarily paused while Clod API is offline. Please try again once Clod recovers.',
              });
              return;
            }
            await settleMaturedBondsOnLedger({ db, clod, config, now, logger }).catch(() => []);
            try {
              const snapshot = await syncVaultSnapshotOnce({
                db,
                clod,
                config,
                accountUsername: getInitialClodAccount(),
                now,
              });
              liveVaultBalance = snapshot.vaultBalance;
            } catch {
              sendJson(res, 503, {
                ok: false,
                error:
                  'GoonBank Bond purchases are temporarily paused while Clod API is unreachable. Please try again shortly.',
              });
              return;
            }
          } else {
            db.settleMaturedBonds(now);
          }

          const result = db.purchaseBond({
            clodOwner: session.discordId,
            termDays,
            amount,
            order: config.withdrawalOrder,
            liveVaultBalance,
            now,
          });
          if (!result.ok) {
            sendJson(res, 422, { ok: false, error: result.error });
            return;
          }
          const balance = db.getBalanceBreakdown(session.discordId, now);
          logger.info(
            `[bonds] Bought ${result.bond.termDays}d GoonBank Bond #${result.bond.id} user=${session.discordId} principal=${result.bond.principal} @ ${(result.bond.lockedDailyRateBps / 100).toFixed(2)}%/d -> face=${result.bond.faceValue}`,
          );
          sendJson(res, 200, { ok: true, bond: result.bond, curve: result.curve, balance });
          return;
        }

        if (method === 'POST' && /^\/api\/bonds\/\d+\/redeem$/.test(url.pathname)) {
          const bondId = Number(url.pathname.split('/')[3]);
          const now = new Date();

          if (!clod) {
            const result = db.redeemBondEarly({
              bondId,
              clodOwner: session.discordId,
              now,
            });
            if (!result.ok) {
              sendJson(res, 422, { ok: false, error: result.error });
              return;
            }
            const balance = db.getBalanceBreakdown(session.discordId, now);
            logger.info(
              `[bonds] Offline buyback GoonBank Bond #${result.bond.id} user=${session.discordId} status=${result.bond.status} payout=${result.payout}`,
            );
            sendJson(res, 200, {
              ok: true,
              bond: result.bond,
              valuation: result.valuation,
              payout: result.payout,
              balance,
            });
            return;
          }

          const health = clod.getHealth?.();
          if (health && health.circuitState !== 'closed') {
            sendJson(res, 503, {
              ok: false,
              error:
                'Clod API is currently offline — bond redemptions are temporarily paused until Clod recovers.',
            });
            return;
          }

          if (redeemingBondIds.has(bondId)) {
            sendJson(res, 409, { ok: false, error: 'This bond redemption is already in progress.' });
            return;
          }

          redeemingBondIds.add(bondId);
          try {
            const preview = db.previewBondRedemption({
              bondId,
              clodOwner: session.discordId,
              now,
            });
            if (!preview.ok) {
              sendJson(res, 422, { ok: false, error: preview.error });
              return;
            }

            const memo =
              preview.targetStatus === 'matured'
                ? `Bond #${preview.bond.id} matured`
                : `Bond #${preview.bond.id} redeemed`;
            let entryId: string | null = null;

            if (preview.walletSendUnits > 0) {
              try {
                const transfer = await clod.send({
                  from: { name: config.bankWalletName, owner: config.bankClodOwner },
                  to: { name: 'wallet', owner: session.discordId },
                  amount: fromUnits(preview.walletSendUnits),
                  memo,
                });
                entryId = extractClodEntryId(transfer);
              } catch (error) {
                const status = isTransientClodError(error) ? 503 : 502;
                sendJson(res, status, {
                  ok: false,
                  error: `On-ledger bond payout failed: ${error instanceof Error ? error.message : String(error)}`,
                });
                return;
              }
            }

            const fin = db.finalizeBondSettlement({
              bondId: preview.bond.id,
              status: preview.targetStatus,
              payoutUnits: preview.payoutUnits,
              settlementMarketRateBps: preview.marketRateBps,
              settlementEntryId: entryId,
              garnishUnits: preview.garnishUnits,
              earlyExitSpreadFeeUnits:
                preview.targetStatus === 'redeemed_early'
                  ? toUnits(preview.valuation.earlyExitSpreadFee)
                  : 0,
              awardCreditPoints: preview.targetStatus === 'matured',
              now,
            });
            if (!fin.ok) {
              sendJson(res, 422, { ok: false, error: fin.error });
              return;
            }

            triggerBackgroundRefresh();
            const balance = db.getBalanceBreakdown(session.discordId, now);
            const payout = fromUnits(preview.payoutUnits);
            logger.info(
              `[bonds] Direct wallet buyback GoonBank Bond #${fin.bond.id} user=${session.discordId} status=${fin.bond.status} payout=${payout} walletPayout=${fromUnits(preview.walletSendUnits)} garnished=${fin.garnishedAmount} entry=${entryId ?? 'none'}`,
            );
            sendJson(res, 200, {
              ok: true,
              bond: fin.bond,
              valuation: preview.valuation,
              payout,
              walletPayout: fromUnits(preview.walletSendUnits),
              garnishedAmount: fin.garnishedAmount,
              entryId,
              balance,
            });
            return;
          } finally {
            redeemingBondIds.delete(bondId);
          }
        }

        if (method === 'POST' && url.pathname === '/api/goonpay/favorites') {
          const body = await readJsonBody(req);
          const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
          const favorite = body.favorite !== false;
          const result = setGoonPayFavorite({
            sqlite: db.sqlite,
            clodOwner: session.discordId,
            recipientId,
            favorite,
          });
          if (!result.ok) {
            sendJson(res, 400, { error: result.error });
            return;
          }
          sendJson(res, 200, result);
          return;
        }

        if (method === 'POST' && url.pathname === '/api/goonpay/send') {
          const body = await readJsonBody(req);
          const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
          const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount);
          const note = typeof body.note === 'string' ? body.note : undefined;
          const rawFrom = typeof body.fromSource === 'string' ? body.fromSource.trim() : 'wallet';
          const rawTo = typeof body.toSource === 'string' ? body.toSource.trim() : 'wallet';
          if (rawFrom !== 'wallet' && rawFrom !== 'deposit') {
            sendJson(res, 400, { error: 'Invalid fromSource' });
            return;
          }
          if (rawTo !== 'wallet' && rawTo !== 'deposit') {
            sendJson(res, 400, { error: 'Invalid toSource' });
            return;
          }
          const result = await executeGoonPaySend({
            db,
            clod,
            authCrypto,
            config,
            senderId: session.discordId,
            senderUsername: session.username,
            recipientId,
            amount,
            note,
            fromSource: rawFrom,
            toSource: rawTo,
            logger,
          });
          if (!result.ok) {
            sendJson(res, result.status, { error: result.error });
            return;
          }
          triggerBackgroundRefresh();
          sendJson(res, 200, result);
          return;
        }

        sendJson(res, 404, { error: 'Not found' });
        return;
      }

      // ---- Legacy /docs redirect -> /guide ----
      if ((method === 'GET' || isHead) && url.pathname === '/docs') {
        redirect(res, '/guide');
        return;
      }

      // ---- Dashboard HTML Pages ----
      if (
        (method === 'GET' || isHead) &&
        (url.pathname === '/' ||
          url.pathname === '/index.html' ||
          url.pathname === '/account' ||
          url.pathname === '/account/wallet' ||
          url.pathname === '/account/goonpay' ||
          url.pathname === '/account/worth' ||
          url.pathname === '/account/goonworth' ||
          url.pathname === '/account/loans' ||
          url.pathname === '/account/bonds' ||
          url.pathname === '/account/collateral' ||
          url.pathname === '/account/seed' ||
          url.pathname === '/account/activity' ||
          url.pathname === '/account/admin' ||
          url.pathname === '/goonpay' ||
          url.pathname === '/worth' ||
          url.pathname === '/goonworth' ||
          url.pathname === '/loans' ||
          url.pathname === '/fed' ||
          url.pathname === '/bonds' ||
          url.pathname === '/research' ||
          url.pathname === '/activity' ||
          url.pathname === '/guide' ||
          url.pathname === '/api-docs')
      ) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Security-Policy': cspHeader,
        });
        res.end(isHead ? undefined : dashboardHtml);
        return;
      }

      sendJson(res, 404, { error: 'Not found' }, isHead);
    } catch (error) {
      if (error instanceof BodyParseError) {
        sendJson(res, error.status, { error: error.message }, isHead);
        return;
      }
      logger.error(
        `[web] Request error on ${url.pathname}: ${error instanceof Error ? error.message : String(error)}`,
      );
      sendJson(res, 500, { error: 'Internal server error' }, isHead);
    }
  });

  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.off('error', reject);
      logger.info(
        `[web] Dashboard listening on http://${config.host}:${config.port} (discordOAuth=${oauthEnabled})`,
      );
      resolve({
        server,
        stop: () =>
          new Promise<void>((res, rej) => {
            limiter.stop();
            server.close((err) => (err ? rej(err) : res()));
          }),
      });
    });
  });
}
