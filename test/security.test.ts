import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type http from 'node:http';
import { GoonBankDB } from '../src/db.js';
import { loadConfig } from '../src/config.js';
import { createClodBearerVerifier } from '../src/api-auth.js';
import { ClodApiError } from '../src/clod.js';
import {
  createRateLimiter,
  extractClientIp,
  isLoopbackAddress,
} from '../src/rate-limit.js';
import {
  AuthCrypto,
  createSessionCookieValue,
  parseCookies,
  SESSION_COOKIE_NAME,
} from '../src/web/auth.js';
import { startWebServer, type RateLimitConfig } from '../src/web/server.js';

const silentLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};

function makeTempDb(): { db: GoonBankDB; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-sec-'));
  const dbPath = path.join(dir, 'test.sqlite');
  const db = new GoonBankDB(dbPath);
  return {
    db,
    cleanup: () => {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function makeFakeReq(headers: Record<string, string | string[] | undefined>, remoteAddress = '10.0.0.1'): http.IncomingMessage {
  return {
    headers,
    socket: { remoteAddress },
  } as unknown as http.IncomingMessage;
}

describe('rate-limit unit helpers', () => {
  it('extracts client IP safely (cf-connecting-ip > rightmost x-forwarded-for > remoteAddress)', () => {
    assert.equal(
      extractClientIp(makeFakeReq({ 'cf-connecting-ip': ' 203.0.113.5 ', 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })),
      '203.0.113.5',
    );
    assert.equal(
      extractClientIp(makeFakeReq({ 'x-forwarded-for': '198.51.100.99, 198.51.100.1, 10.20.30.40' })),
      '10.20.30.40',
    );
    assert.equal(
      extractClientIp(makeFakeReq({ 'x-forwarded-for': '  198.51.100.7 , ' }, '127.0.0.1')),
      '198.51.100.7',
    );
    assert.equal(extractClientIp(makeFakeReq({}, '192.0.2.42')), '192.0.2.42');
    assert.equal(extractClientIp(makeFakeReq({}, '')), 'unknown');
  });

  it('matches loopback addresses strictly', () => {
    assert.equal(isLoopbackAddress('127.0.0.1'), true);
    assert.equal(isLoopbackAddress('::1'), true);
    assert.equal(isLoopbackAddress('::ffff:127.0.0.1'), true);
    assert.equal(isLoopbackAddress('127.0.0.2'), false);
    assert.equal(isLoopbackAddress('10.0.0.1'), false);
    assert.equal(isLoopbackAddress(undefined), false);
  });

  it('bounds bucket map size by evicting expired then oldest entries', () => {
    let nowMs = 1_000;
    const limiter = createRateLimiter({ maxBuckets: 3, sweepIntervalMs: 60_000, now: () => nowMs });
    try {
      const rule = { max: 5, windowMs: 10_000 };
      assert.equal(limiter.consume('k1', rule).allowed, true);
      assert.equal(limiter.consume('k2', rule).allowed, true);
      assert.equal(limiter.consume('k3', rule).allowed, true);
      // Consume k4 -> evicts oldest (k1)
      assert.equal(limiter.consume('k4', rule).allowed, true);
      assert.equal(limiter.peek('k1', rule).remaining, 5);
      assert.equal(limiter.peek('k2', rule).remaining, 4);
      // Advance past window -> expired entries swept cleanly
      nowMs += 11_000;
      assert.equal(limiter.peek('k4', rule).remaining, 5);
    } finally {
      limiter.stop();
    }
  });
});

describe('parseCookies malformed input safety', () => {
  it('skips malformed percent-encoded cookie values without throwing', () => {
    const req = makeFakeReq({ cookie: 'bad=%E0%A4%A; good=hello%20world; broken=%ZZ' });
    const parsed = parseCookies(req);
    assert.equal(parsed.bad, undefined);
    assert.equal(parsed.broken, undefined);
    assert.equal(parsed.good, 'hello world');
  });
});

describe('negative auth cache (src/api-auth.ts)', () => {
  it('caches non-transient 401 rejections and never caches transient 503 errors', async () => {
    let calls = 0;
    const verifier = createClodBearerVerifier({
      clodApiBaseUrl: 'https://clod.example',
      adminIds: [],
      negativeTtlMs: 15_000,
      maxNegativeEntries: 1_000,
      verifyToken: async (token) => {
        calls += 1;
        if (token === 'invalid-tok') {
          throw new ClodApiError('Unauthorized', { status: 401, endpoint: '/api/me' });
        }
        if (token === 'transient-tok') {
          throw new ClodApiError('Bad gateway', { status: 502, endpoint: '/api/me' });
        }
        return { id: 'u1', username: 'alice', avatar: null };
      },
    });

    // Repeated invalid token hits upstream only once
    const r1 = await verifier.authenticate(makeFakeReq({ authorization: 'Bearer invalid-tok' }));
    const r2 = await verifier.authenticate(makeFakeReq({ authorization: 'Bearer invalid-tok' }));
    assert.equal(r1.ok, false);
    assert.equal(r1.status, 401);
    assert.equal(r2.ok, false);
    assert.equal(r2.status, 401);
    assert.equal(calls, 1);

    // Transient 502 -> 503 must NOT be cached
    const t1 = await verifier.authenticate(makeFakeReq({ authorization: 'Bearer transient-tok' }));
    const t2 = await verifier.authenticate(makeFakeReq({ authorization: 'Bearer transient-tok' }));
    assert.equal(t1.ok, false);
    assert.equal(t1.status, 503);
    assert.equal(t2.ok, false);
    assert.equal(t2.status, 503);
    assert.equal(calls, 3);

    // clearCache resets negative cache
    verifier.clearCache();
    await verifier.authenticate(makeFakeReq({ authorization: 'Bearer invalid-tok' }));
    assert.equal(calls, 4);
  });
});

describe('GoonBank web server security hardening', () => {
  async function startTestServer(opts?: {
    rateLimits?: RateLimitConfig;
    verifyClodToken?: (token: string) => Promise<{ id: string; username: string; avatar: string | null }>;
    bridgeSecret?: string;
    adminIds?: string[];
  }) {
    const { db, cleanup } = makeTempDb();
    const secret = 's'.repeat(40);
    const authCrypto = new AuthCrypto(secret);
    const cfg = loadConfig({
      HOST: '127.0.0.1',
      DISCORD_CLIENT_ID: 'cid',
      DISCORD_CLIENT_SECRET: 'csec',
      DISCORD_REQUIRED_GUILD_ID: 'gid',
      DISCORD_REDIRECT_URI: 'https://goonbank.apatel.xyz/auth/discord/callback',
      DISCORD_ADMIN_IDS: (opts?.adminIds ?? ['admin1']).join(','),
      SESSION_SECRET: secret,
      GOONBANK_BRIDGE_SECRET: opts?.bridgeSecret ?? 'test-bridge-secret-1234',
    });
    cfg.port = 0;

    const handle = await startWebServer({
      db,
      clod: null,
      authCrypto,
      config: cfg,
      getDepositWorker: () => null,
      getWithdrawalWorker: () => null,
      getInterestScheduler: () => null,
      getInitialClodAccount: () => null,
      verifyClodToken:
        opts?.verifyClodToken ??
        (async (token) => {
          if (token === 'tok-alice') return { id: 'alice', username: 'Alice', avatar: null };
          if (token === 'tok-bob') return { id: 'bob', username: 'Bob', avatar: null };
          throw new ClodApiError('Unauthorized', { status: 401, endpoint: '/api/me' });
        }),
      rateLimits: opts?.rateLimits,
      logger: silentLogger,
    });

    const addr = handle.server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;
    return {
      db,
      authCrypto,
      handle,
      base,
      close: async () => {
        await handle.stop();
        cleanup();
      },
    };
  }

  it('sets HTTP server timeouts, dynamic SHA-256 CSP on HTML, and Permissions-Policy on all responses', async () => {
    const ctx = await startTestServer();
    try {
      assert.equal(ctx.handle.server.headersTimeout, 10_000);
      assert.equal(ctx.handle.server.requestTimeout, 30_000);
      assert.equal(ctx.handle.server.keepAliveTimeout, 5_000);

      const htmlRes = await fetch(`${ctx.base}/`);
      assert.equal(htmlRes.status, 200);
      assert.equal(
        htmlRes.headers.get('permissions-policy'),
        'camera=(), microphone=(), geolocation=(), payment=()',
      );
      const csp = htmlRes.headers.get('content-security-policy');
      assert.ok(csp, 'CSP header must be present on HTML response');
      assert.ok(csp.includes("object-src 'none'"));
      assert.ok(csp.includes("frame-ancestors 'self'"));
      assert.ok(csp.includes("base-uri 'self'"));
      assert.ok(csp.includes("form-action 'self'"));

      const html = await htmlRes.text();
      const match = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(match, 'HTML must contain inline <script> block');
      const expectedHash = crypto.createHash('sha256').update(match[1]!, 'utf8').digest('base64');
      assert.ok(
        csp.includes(`script-src 'self' 'sha256-${expectedHash}'`),
        `CSP must contain matching sha256 hash`,
      );

      const healthRes = await fetch(`${ctx.base}/health`);
      assert.equal(healthRes.status, 200);
      assert.equal(
        healthRes.headers.get('permissions-policy'),
        'camera=(), microphone=(), geolocation=(), payment=()',
      );
    } finally {
      await ctx.close();
    }
  });

  it('tightens wildcard CORS strictly to public read-only routes', async () => {
    const ctx = await startTestServer();
    try {
      for (const pub of ['/api/v1/rates', '/api/guide']) {
        const g = await fetch(`${ctx.base}${pub}`);
        assert.equal(g.status, 200);
        assert.equal(g.headers.get('access-control-allow-origin'), '*');

        const o = await fetch(`${ctx.base}${pub}`, { method: 'OPTIONS' });
        assert.equal(o.status, 204);
        assert.equal(o.headers.get('access-control-allow-origin'), '*');
      }

      const privPost = await fetch(`${ctx.base}/api/v1/withdraw`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok-alice',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount: 10 }),
      });
      assert.equal(privPost.headers.get('access-control-allow-origin'), null);

      const privOpt = await fetch(`${ctx.base}/api/v1/withdraw`, { method: 'OPTIONS' });
      assert.equal(privOpt.headers.get('access-control-allow-origin'), null);

      const meOpt = await fetch(`${ctx.base}/api/v1/me`, { method: 'OPTIONS' });
      assert.equal(meOpt.headers.get('access-control-allow-origin'), null);
    } finally {
      await ctx.close();
    }
  });

  it('enforces CSRF header X-Requested-With: goonbank on POST /api/admin/reserve/offering', async () => {
    const ctx = await startTestServer({ adminIds: ['admin1'] });
    try {
      const adminCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
        createSessionCookieValue({ id: 'admin1', username: 'Admin', avatar: null }, ctx.authCrypto),
      )}`;

      // Missing X-Requested-With even with valid admin session + Origin + Sec-Fetch-Site -> 403
      const blocked = await fetch(`${ctx.base}/api/admin/reserve/offering`, {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: 'https://goonbank.apatel.xyz',
          'Sec-Fetch-Site': 'same-origin',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ extraOfferingCapacity: 100 }),
      });
      assert.equal(blocked.status, 403);

      // With X-Requested-With: goonbank -> 200
      const allowed = await fetch(`${ctx.base}/api/admin/reserve/offering`, {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: 'https://goonbank.apatel.xyz',
          'Sec-Fetch-Site': 'same-origin',
          'X-Requested-With': 'goonbank',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ extraOfferingCapacity: 100 }),
      });
      assert.equal(allowed.status, 200);
      const data = (await allowed.json()) as { ok: boolean; extraOfferingCapacity: number | null };
      assert.equal(data.ok, true);
      assert.equal(data.extraOfferingCapacity, 100);
    } finally {
      await ctx.close();
    }
  });

  it('enforces tiered rate limits with X-RateLimit-* and Retry-After headers, exempts /health, and resists XFF spoofing', async () => {
    const ctx = await startTestServer({
      rateLimits: {
        publicPerIp: { max: 2, windowMs: 60_000 },
        authPerIp: { max: 2, windowMs: 60_000 },
        failedAuthPerIp: { max: 2, windowMs: 60_000 },
        internalFailedPerIp: { max: 2, windowMs: 60_000 },
        writePerUserIp: { max: 2, windowMs: 60_000 },
        moneyBurstPerUserIp: { max: 5, windowMs: 5_000 },
        tokenRevealPerUserIp: { max: 5, windowMs: 60_000 },
      },
    });
    try {
      // /health exempt even under heavy repeat
      for (let i = 0; i < 5; i++) {
        const h = await fetch(`${ctx.base}/health`);
        assert.equal(h.status, 200);
      }

      // Public route: rightmost XFF determines client IP (leftmost spoof cannot bypass)
      const r1 = await fetch(`${ctx.base}/api/v1/rates`, {
        headers: { 'X-Forwarded-For': '1.1.1.1, 198.51.100.10' },
      });
      assert.equal(r1.status, 200);
      assert.equal(r1.headers.get('x-ratelimit-limit'), '2');
      assert.equal(r1.headers.get('x-ratelimit-remaining'), '1');
      assert.ok(Number(r1.headers.get('x-ratelimit-reset')) > 0);

      const r2 = await fetch(`${ctx.base}/api/v1/rates`, {
        headers: { 'X-Forwarded-For': '2.2.2.2, 198.51.100.10' },
      });
      assert.equal(r2.status, 200);
      assert.equal(r2.headers.get('x-ratelimit-remaining'), '0');

      const r3 = await fetch(`${ctx.base}/api/v1/rates`, {
        headers: { 'X-Forwarded-For': '3.3.3.3, 198.51.100.10' },
      });
      assert.equal(r3.status, 429);
      assert.ok(Number(r3.headers.get('retry-after')) >= 1);
      const r3Body = (await r3.json()) as { error: string };
      assert.equal(r3Body.error, 'Too many requests. Please slow down and try again shortly.');

      // Different IP is unaffected
      const rOther = await fetch(`${ctx.base}/api/v1/rates`, {
        headers: { 'X-Forwarded-For': '198.51.100.20' },
      });
      assert.equal(rOther.status, 200);

      // /auth/* limited per IP
      assert.equal(
        (await fetch(`${ctx.base}/auth/discord`, { redirect: 'manual', headers: { 'X-Forwarded-For': '198.51.100.30' } })).status,
        302,
      );
      assert.equal(
        (await fetch(`${ctx.base}/auth/discord`, { redirect: 'manual', headers: { 'X-Forwarded-For': '198.51.100.30' } })).status,
        302,
      );
      assert.equal(
        (await fetch(`${ctx.base}/auth/discord`, { redirect: 'manual', headers: { 'X-Forwarded-For': '198.51.100.30' } })).status,
        429,
      );

      // Failed auth lockout on /api/v1/*
      const failIp = '198.51.100.40';
      const f1 = await fetch(`${ctx.base}/api/v1/me`, {
        headers: { Authorization: 'Bearer bad-1', 'X-Forwarded-For': failIp },
      });
      assert.equal(f1.status, 401);
      const f2 = await fetch(`${ctx.base}/api/v1/me`, {
        headers: { Authorization: 'Bearer bad-2', 'X-Forwarded-For': failIp },
      });
      assert.equal(f2.status, 429);
      // Even a valid token from the locked-out IP returns 429
      const f3 = await fetch(`${ctx.base}/api/v1/me`, {
        headers: { Authorization: 'Bearer tok-alice', 'X-Forwarded-For': failIp },
      });
      assert.equal(f3.status, 429);

      // Failed bridge auth lockout on /api/internal/*
      const bridgeFailIp = '198.51.100.50';
      const b1 = await fetch(`${ctx.base}/api/internal/user/alice`, {
        headers: { 'X-Bridge-Secret': 'wrong', 'X-Forwarded-For': bridgeFailIp },
      });
      assert.equal(b1.status, 403);
      const b2 = await fetch(`${ctx.base}/api/internal/user/alice`, {
        headers: { 'X-Bridge-Secret': 'wrong', 'X-Forwarded-For': bridgeFailIp },
      });
      assert.equal(b2.status, 429);

      // Write rate limit on /api/v1/withdraw (clod is null -> 503 after passing limiter)
      const wIp = '198.51.100.60';
      const w1 = await fetch(`${ctx.base}/api/v1/withdraw`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-alice', 'X-Forwarded-For': wIp, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 1 }),
      });
      assert.notEqual(w1.status, 429);
      const w2 = await fetch(`${ctx.base}/api/v1/withdraw`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-alice', 'X-Forwarded-For': wIp, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 1 }),
      });
      assert.notEqual(w2.status, 429);
      const w3 = await fetch(`${ctx.base}/api/v1/withdraw`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-alice', 'X-Forwarded-For': wIp, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 1 }),
      });
      assert.equal(w3.status, 429);

      // /api/me/clod-token/reveal limited to 5 req / 60s
      const ctxReveal = await startTestServer();
      try {
        ctxReveal.db.saveEncryptedClodToken('alice', ctxReveal.authCrypto.encryptSecret('tok-secret'), 'Alice');
        const aliceCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
          createSessionCookieValue({ id: 'alice', username: 'Alice', avatar: null }, ctxReveal.authCrypto),
        )}`;
        for (let i = 0; i < 5; i++) {
          const rev = await fetch(`${ctxReveal.base}/api/me/clod-token/reveal`, {
            method: 'POST',
            headers: {
              Cookie: aliceCookie,
              Origin: 'https://goonbank.apatel.xyz',
              'Sec-Fetch-Site': 'same-origin',
              'X-Requested-With': 'goonbank',
            },
          });
          assert.equal(rev.status, 200);
        }
        const rev6 = await fetch(`${ctxReveal.base}/api/me/clod-token/reveal`, {
          method: 'POST',
          headers: {
            Cookie: aliceCookie,
            Origin: 'https://goonbank.apatel.xyz',
            'Sec-Fetch-Site': 'same-origin',
            'X-Requested-With': 'goonbank',
          },
        });
        assert.equal(rev6.status, 429);
        assert.ok(Number(rev6.headers.get('retry-after')) >= 1);
      } finally {
        await ctxReveal.close();
      }
    } finally {
      await ctx.close();
    }
  });

  it('does not double-count internal /api/v1/discord loopback calls and rejects forged X-Internal-Loopback', async () => {
    const ctx = await startTestServer({
      rateLimits: {
        authReadPerUser: { max: 1, windowMs: 60_000 },
        writePerUserIp: { max: 1, windowMs: 60_000 },
        publicPerIp: { max: 1, windowMs: 60_000 },
      },
    });
    try {
      // Forging X-Internal-Loopback externally must NOT bypass rate limits
      const g1 = await fetch(`${ctx.base}/api/v1/rates`, {
        headers: { 'X-Internal-Loopback': 'a'.repeat(64) },
      });
      assert.equal(g1.status, 200);
      const g2 = await fetch(`${ctx.base}/api/v1/rates`, {
        headers: { 'X-Internal-Loopback': 'a'.repeat(64) },
      });
      assert.equal(g2.status, 429);

      // Call POST /api/v1/discord with `/goonbank wallet` (internally calls GET /api/v1/balance)
      const discordRes = await fetch(`${ctx.base}/api/v1/discord`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok-alice',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          command: 'goonbank',
          subcommand: 'wallet',
          options: { action: 'balance' },
        }),
      });
      assert.equal(discordRes.status, 200);

      // Inner loopback sub-call must NOT have consumed alice's authReadPerUser quota
      const balRes = await fetch(`${ctx.base}/api/v1/balance`, {
        headers: { Authorization: 'Bearer tok-alice' },
      });
      assert.equal(balRes.status, 200);
      assert.equal(balRes.headers.get('x-ratelimit-limit'), '1');
      assert.equal(balRes.headers.get('x-ratelimit-remaining'), '0');
    } finally {
      await ctx.close();
    }
  });

  it('prevents negative auth cache from amplifying verifyToken upstream calls', async () => {
    let verifyCalls = 0;
    const ctx = await startTestServer({
      verifyClodToken: async () => {
        verifyCalls += 1;
        throw new ClodApiError('Unauthorized', { status: 401, endpoint: '/api/me' });
      },
      rateLimits: {
        failedAuthPerIp: { max: 10, windowMs: 60_000 },
      },
    });
    try {
      for (let i = 0; i < 4; i++) {
        const res = await fetch(`${ctx.base}/api/v1/me`, {
          headers: { Authorization: 'Bearer repeated-bad-token' },
        });
        assert.equal(res.status, 401);
      }
      assert.equal(verifyCalls, 1, 'verifyClodToken must only be called once for repeated invalid token');
    } finally {
      await ctx.close();
    }
  });

  it('handles malformed cookies, malformed URL paths, invalid JSON (400), and oversized payloads (413) without 500', async () => {
    const ctx = await startTestServer();
    try {
      // Malformed cookies
      const badCookieHtml = await fetch(`${ctx.base}/`, { headers: { Cookie: 'gb_session=%E0%A4%A' } });
      assert.equal(badCookieHtml.status, 200);
      const badCookieOverview = await fetch(`${ctx.base}/api/overview`, { headers: { Cookie: 'gb_session=%E0%A4%A' } });
      assert.notEqual(badCookieOverview.status, 500);

      // Malformed path params
      const aliceCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
        createSessionCookieValue({ id: 'alice', username: 'Alice', avatar: null }, ctx.authCrypto),
      )}`;
      assert.equal(
        (await fetch(`${ctx.base}/api/internal/user/%E0%A4%A`, { headers: { 'X-Bridge-Secret': 'test-bridge-secret-1234' } })).status,
        400,
      );
      assert.equal(
        (await fetch(`${ctx.base}/api/accounts/%E0%A4%A`, { headers: { Cookie: aliceCookie } })).status,
        400,
      );
      assert.equal(
        (await fetch(`${ctx.base}/api/v1/queue/%E0%A4%A`, {
          method: 'DELETE',
          headers: { Authorization: 'Bearer tok-alice' },
        })).status,
        400,
      );
      assert.equal(
        (await fetch(`${ctx.base}/api/actions/queue/%E0%A4%A`, {
          method: 'DELETE',
          headers: {
            Cookie: aliceCookie,
            Origin: 'https://goonbank.apatel.xyz',
            'Sec-Fetch-Site': 'same-origin',
            'X-Requested-With': 'goonbank',
          },
        })).status,
        400,
      );

      // Malformed JSON and non-object JSON -> 400
      for (const route of ['/api/v1/discord', '/api/v1/deposit']) {
        const badJson = await fetch(`${ctx.base}${route}`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
          body: '{not-valid-json',
        });
        assert.equal(badJson.status, 400, `expected 400 on malformed JSON for ${route}`);

        const arrJson = await fetch(`${ctx.base}${route}`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
          body: '[1,2,3]',
        });
        assert.equal(arrJson.status, 400, `expected 400 on non-object JSON for ${route}`);

        const huge = await fetch(`${ctx.base}${route}`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
          body: JSON.stringify({ pad: 'x'.repeat(20 * 1024) }),
        });
        assert.equal(huge.status, 413, `expected 413 on oversized payload for ${route}`);
      }

      // Also test admin offering route with huge payload and malformed JSON
      const adminCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
        createSessionCookieValue({ id: 'admin1', username: 'Admin', avatar: null }, ctx.authCrypto),
      )}`;
      const adminBad = await fetch(`${ctx.base}/api/admin/reserve/offering`, {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: 'https://goonbank.apatel.xyz',
          'Sec-Fetch-Site': 'same-origin',
          'X-Requested-With': 'goonbank',
          'Content-Type': 'application/json',
        },
        body: '{bad',
      });
      assert.equal(adminBad.status, 400);

      const adminHuge = await fetch(`${ctx.base}/api/admin/reserve/offering`, {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: 'https://goonbank.apatel.xyz',
          'Sec-Fetch-Site': 'same-origin',
          'X-Requested-With': 'goonbank',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pad: 'x'.repeat(20 * 1024) }),
      });
      assert.equal(adminHuge.status, 413);
    } finally {
      await ctx.close();
    }
  });
});
