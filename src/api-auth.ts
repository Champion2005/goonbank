import crypto from 'node:crypto';
import type http from 'node:http';
import { ClodClient, isTransientClodError, type ClodMe } from './clod.js';

export interface ApiAuthUser {
  discordId: string;
  username: string;
  avatar: string | null;
  isAdmin: boolean;
  clodToken: string;
}

export type ApiAuthResult =
  | { ok: true; user: ApiAuthUser }
  | { ok: false; status: 401 | 403 | 503; error: string };

interface CacheEntry {
  discordId: string;
  username: string;
  avatar: string | null;
  expiresAtMs: number;
}

export function extractBearerToken(req: http.IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function createClodBearerVerifier(opts: {
  clodApiBaseUrl: string;
  adminIds: string[];
  verifyToken?: (token: string) => Promise<ClodMe>;
  ttlMs?: number;
  maxEntries?: number;
  negativeTtlMs?: number;
  maxNegativeEntries?: number;
}): {
  authenticate(req: http.IncomingMessage): Promise<ApiAuthResult>;
  clearCache(): void;
} {
  const ttlMs = opts.ttlMs ?? 60_000;
  const maxEntries = opts.maxEntries ?? 500;
  const negativeTtlMs = opts.negativeTtlMs ?? 15_000;
  const maxNegativeEntries = opts.maxNegativeEntries ?? 1_000;
  const cache = new Map<string, CacheEntry>();
  const negativeCache = new Map<string, number>();

  const cacheNegative = (tokenHash: string, nowMs: number): void => {
    if (negativeCache.size >= maxNegativeEntries) {
      for (const [k, exp] of negativeCache) {
        if (exp <= nowMs) negativeCache.delete(k);
      }
      while (negativeCache.size >= maxNegativeEntries) {
        const oldestKey = negativeCache.keys().next().value;
        if (oldestKey === undefined) break;
        negativeCache.delete(oldestKey);
      }
    }
    negativeCache.set(tokenHash, nowMs + negativeTtlMs);
  };

  const verifyFn =
    opts.verifyToken ??
    (async (token: string): Promise<ClodMe> => {
      const client = new ClodClient({
        baseUrl: opts.clodApiBaseUrl,
        token,
      });
      return client.getMe();
    });

  return {
    async authenticate(req: http.IncomingMessage): Promise<ApiAuthResult> {
      const token = extractBearerToken(req);
      if (!token) {
        return {
          ok: false,
          status: 401,
          error: 'Missing Authorization: Bearer <clod_token> header',
        };
      }

      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const nowMs = Date.now();
      let identity: { discordId: string; username: string; avatar: string | null } | null = null;

      const cached = cache.get(tokenHash);
      if (cached && cached.expiresAtMs > nowMs) {
        identity = {
          discordId: cached.discordId,
          username: cached.username,
          avatar: cached.avatar,
        };
      } else {
        if (cached) cache.delete(tokenHash);
        const negExp = negativeCache.get(tokenHash);
        if (negExp !== undefined) {
          if (negExp > nowMs) {
            return {
              ok: false,
              status: 401,
              error: 'Invalid or expired Clod API token',
            };
          }
          negativeCache.delete(tokenHash);
        }
        try {
          const me = await verifyFn(token);
          const discordId = String(me?.id ?? '').trim();
          if (!discordId) {
            cacheNegative(tokenHash, nowMs);
            return {
              ok: false,
              status: 401,
              error: 'Invalid or expired Clod API token',
            };
          }
          identity = {
            discordId,
            username: typeof me.username === 'string' && me.username.trim() ? me.username.trim() : discordId,
            avatar: typeof me.avatar === 'string' && me.avatar.trim() ? me.avatar.trim() : null,
          };
          if (cache.size >= maxEntries) {
            const oldestKey = cache.keys().next().value;
            if (oldestKey !== undefined) cache.delete(oldestKey);
          }
          cache.set(tokenHash, {
            ...identity,
            expiresAtMs: nowMs + ttlMs,
          });
        } catch (err) {
          if (isTransientClodError(err)) {
            return {
              ok: false,
              status: 503,
              error: 'Clod API is temporarily unreachable; could not verify token',
            };
          }
          cacheNegative(tokenHash, nowMs);
          return {
            ok: false,
            status: 401,
            error: 'Invalid or expired Clod API token',
          };
        }
      }

      const expectedDiscordIdHeader = req.headers['x-discord-user-id'];
      if (typeof expectedDiscordIdHeader === 'string' && expectedDiscordIdHeader.trim() !== '') {
        if (expectedDiscordIdHeader.trim() !== identity.discordId) {
          return {
            ok: false,
            status: 403,
            error: 'Authenticated Clod token owner does not match X-Discord-User-Id header',
          };
        }
      }

      return {
        ok: true,
        user: {
          discordId: identity.discordId,
          username: identity.username,
          avatar: identity.avatar,
          isAdmin: opts.adminIds.includes(identity.discordId),
          clodToken: token,
        },
      };
    },
    clearCache(): void {
      cache.clear();
      negativeCache.clear();
    },
  };
}
