import crypto from 'node:crypto';
import type http from 'node:http';
import type { DiscordOAuthConfig } from '../config.js';
import type { GoonBankDB } from '../db.js';

export const SESSION_COOKIE_NAME = 'gb_session';
export const OAUTH_STATE_COOKIE_NAME = 'gb_oauth_state';
export const CLOD_CONNECT_STATE_COOKIE_NAME = 'gb_clod_state';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 days
const OAUTH_STATE_TTL_SEC = 10 * 60; // 10 minutes

export interface AuthSession {
  discordId: string;
  username: string;
  avatar: string | null;
  isAdmin: boolean;
  exp: number;
}

export class AuthCrypto {
  private readonly hmacKey: Buffer;
  private readonly aesKey: Buffer;

  constructor(secretMaterial: string) {
    this.hmacKey = Buffer.from(
      crypto.hkdfSync('sha256', secretMaterial, 'goonbank-salt-v1', 'session-hmac', 32),
    );
    this.aesKey = Buffer.from(
      crypto.hkdfSync('sha256', secretMaterial, 'goonbank-salt-v1', 'clod-token-aes', 32),
    );
  }

  public signPayload(payloadObj: object): string {
    const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.hmacKey).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  public verifyPayload<T>(token: string): T | null {
    const dot = token.indexOf('.');
    if (dot <= 0) return null;
    const encoded = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expected = crypto.createHmac('sha256', this.hmacKey).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    } catch {
      return null;
    }
  }

  public encryptSecret(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.aesKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${ciphertext.toString('base64url')}`;
  }

  public decryptSecret(sealed: string): string | null {
    const parts = sealed.split('.');
    if (parts.length !== 3) return null;
    try {
      const iv = Buffer.from(parts[0]!, 'base64url');
      const authTag = Buffer.from(parts[1]!, 'base64url');
      const ciphertext = Buffer.from(parts[2]!, 'base64url');
      const decipher = crypto.createDecipheriv('aes-256-gcm', this.aesKey, iv);
      decipher.setAuthTag(authTag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return plaintext.toString('utf8');
    } catch {
      return null;
    }
  }
}

export function createAuthCrypto(db: GoonBankDB, configuredSecret: string | null): AuthCrypto {
  const secret =
    configuredSecret ||
    db.getOrCreateMeta('session_secret', () => crypto.randomBytes(32).toString('hex'));
  return new AuthCrypto(secret);
}

export function isDiscordOAuthEnabled(discord: DiscordOAuthConfig): boolean {
  return Boolean(discord.clientId && discord.clientSecret && discord.requiredGuildIds.length > 0);
}

export function parseCookies(req: http.IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      // Skip malformed percent-encoded cookie values
    }
  }
  return out;
}

export function buildCookie(
  name: string,
  value: string,
  opts: { maxAgeSec?: number; secure?: boolean; sameSite?: 'Lax' | 'Strict' } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly'];
  parts.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
  if (opts.secure !== false) parts.push('Secure');
  if (opts.maxAgeSec !== undefined) parts.push(`Max-Age=${opts.maxAgeSec}`);
  return parts.join('; ');
}

export function readSessionFromRequest(
  req: http.IncomingMessage,
  authCrypto: AuthCrypto,
  adminIds: string[],
): AuthSession | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return null;
  const parsed = authCrypto.verifyPayload<{
    sub: string;
    username: string;
    avatar: string | null;
    exp: number;
  }>(raw);
  if (!parsed || !parsed.sub || typeof parsed.exp !== 'number') return null;
  if (Date.now() / 1000 >= parsed.exp) return null;

  return {
    discordId: parsed.sub,
    username: parsed.username,
    avatar: parsed.avatar ?? null,
    isAdmin: adminIds.includes(parsed.sub),
    exp: parsed.exp,
  };
}

export function createSessionCookieValue(
  user: { id: string; username: string; avatar: string | null },
  authCrypto: AuthCrypto,
): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  return authCrypto.signPayload({
    sub: user.id,
    username: user.username,
    avatar: user.avatar,
    exp,
  });
}

export function createOAuthStateCookieValue(authCrypto: AuthCrypto): {
  state: string;
  cookieValue: string;
} {
  const state = crypto.randomBytes(24).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + OAUTH_STATE_TTL_SEC;
  return {
    state,
    cookieValue: authCrypto.signPayload({ state, exp }),
  };
}

export function verifyStateCookie(
  req: http.IncomingMessage,
  cookieName: string,
  incomingState: string | null,
  authCrypto: AuthCrypto,
): boolean {
  if (!incomingState) return false;
  const cookies = parseCookies(req);
  const raw = cookies[cookieName];
  if (!raw) return false;
  const parsed = authCrypto.verifyPayload<{ state: string; exp: number }>(raw);
  if (!parsed || Date.now() / 1000 >= parsed.exp) return false;
  const a = Buffer.from(parsed.state);
  const b = Buffer.from(incomingState);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyOAuthState(
  req: http.IncomingMessage,
  incomingState: string | null,
  authCrypto: AuthCrypto,
): boolean {
  return verifyStateCookie(req, OAUTH_STATE_COOKIE_NAME, incomingState, authCrypto);
}

export function verifyClodState(
  req: http.IncomingMessage,
  incomingState: string | null,
  authCrypto: AuthCrypto,
): boolean {
  return verifyStateCookie(req, CLOD_CONNECT_STATE_COOKIE_NAME, incomingState, authCrypto);
}

export function buildClodConnectAuthorizeUrl(
  clodApiBaseUrl: string,
  redirectUri: string,
  state: string,
): string {
  const base = clodApiBaseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    redirect: redirectUri,
    state,
  });
  return `${base}/connect?${params.toString()}`;
}

export function buildDiscordAuthorizeUrl(discord: DiscordOAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: discord.clientId!,
    response_type: 'code',
    redirect_uri: discord.redirectUri,
    scope: 'identify guilds',
    state,
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export async function exchangeDiscordCodeAndVerifyGuild(
  code: string,
  discord: DiscordOAuthConfig,
): Promise<
  | { ok: true; user: { id: string; username: string; avatar: string | null } }
  | { ok: false; reason: 'token_exchange_failed' | 'user_fetch_failed' | 'not_in_server' }
> {
  const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: discord.clientId!,
      client_secret: discord.clientSecret!,
      grant_type: 'authorization_code',
      code,
      redirect_uri: discord.redirectUri,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!tokenRes.ok) {
    return { ok: false, reason: 'token_exchange_failed' };
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return { ok: false, reason: 'token_exchange_failed' };
  }

  const authHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: 'application/json',
  };

  const [userRes, guildsRes] = await Promise.all([
    fetch('https://discord.com/api/v10/users/@me', {
      headers: authHeaders,
      signal: AbortSignal.timeout(15_000),
    }),
    fetch('https://discord.com/api/v10/users/@me/guilds', {
      headers: authHeaders,
      signal: AbortSignal.timeout(15_000),
    }),
  ]);

  if (!userRes.ok || !guildsRes.ok) {
    return { ok: false, reason: 'user_fetch_failed' };
  }

  const userData = (await userRes.json()) as {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
  };
  const guilds = (await guildsRes.json()) as Array<{ id: string }>;

  const isMember =
    Array.isArray(guilds) && guilds.some((g) => discord.requiredGuildIds.includes(g.id));
  if (!isMember) {
    return { ok: false, reason: 'not_in_server' };
  }

  const avatarUrl = userData.avatar
    ? `https://cdn.discordapp.com/avatars/${userData.id}/${userData.avatar}.png?size=64`
    : null;

  return {
    ok: true,
    user: {
      id: userData.id,
      username: userData.global_name || userData.username,
      avatar: avatarUrl,
    },
  };
}
