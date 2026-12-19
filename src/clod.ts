export interface ClodWalletRef {
  owner: string;
  name: string;
  username?: string | null;
  display?: string;
}

export interface ClodWallet {
  name: string;
  owner: string;
  username?: string | null;
  display?: string;
  balance: number;
}

export interface ClodEntry {
  id: string | number;
  ts: string | number;
  from: ClodWalletRef | string;
  to: ClodWalletRef | string;
  amount: number;
  memo?: string | null;
}

export interface ClodRequest {
  id: string | number;
  ts: string | number;
  from: ClodWalletRef | string;
  to: ClodWalletRef | string;
  amount: number;
  memo?: string | null;
}

export interface ClodMe {
  id: string;
  username: string;
  avatar?: string | null;
}

export interface ClodTransferResponse {
  id?: string | number;
  entry?: ClodEntry | string | number;
  from_balance: number;
  to_balance: number;
}

export interface ClodEntriesOptions {
  limit?: number;
  before?: string | number;
  sinceMs?: number;
  maxPages?: number;
}

export interface ClodConnectTokenResponse {
  token: string;
  id: string;
  username: string;
}

export interface ClodCancelResponse {
  cancelled: boolean;
}

export type ClodCircuitState = 'closed' | 'open' | 'half_open';

export interface ClodHealthStatus {
  circuitState: ClodCircuitState;
  consecutiveFailures: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  nextProbeAt: string | null;
  recoveredAt: string | null;
}

export class ClodApiError extends Error {
  public readonly status: number;
  public readonly endpoint: string;
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;
  public readonly isCircuitOpen: boolean;

  constructor(
    message: string,
    opts: {
      status: number;
      endpoint: string;
      isNetworkError?: boolean;
      isTimeout?: boolean;
      isCircuitOpen?: boolean;
    },
  ) {
    super(message);
    this.name = 'ClodApiError';
    this.status = opts.status;
    this.endpoint = opts.endpoint;
    this.isNetworkError = Boolean(opts.isNetworkError);
    this.isTimeout = Boolean(opts.isTimeout);
    this.isCircuitOpen = Boolean(opts.isCircuitOpen);
  }
}

export function isTransientClodError(error: unknown): boolean {
  if (!(error instanceof ClodApiError)) return true;
  if (error.isNetworkError || error.isTimeout || error.isCircuitOpen) return true;
  return error.status === 0 || error.status === 429 || error.status >= 500;
}

export function normalizeWalletRef(ref: ClodWalletRef | string): ClodWalletRef {
  if (typeof ref === 'string') {
    const trimmed = ref.trim();
    const atIdx = trimmed.indexOf('@');
    if (atIdx !== -1) {
      return {
        name: trimmed.slice(0, atIdx) || 'wallet',
        owner: trimmed.slice(atIdx + 1),
        display: trimmed,
      };
    }
    const slashIdx = trimmed.indexOf('/');
    if (slashIdx !== -1) {
      return {
        owner: trimmed.slice(0, slashIdx),
        name: trimmed.slice(slashIdx + 1) || 'wallet',
      };
    }
    return { owner: trimmed, name: 'wallet' };
  }
  return {
    owner: ref.owner,
    name: ref.name,
    username: ref.username ?? undefined,
    display: ref.display ?? ref.username ?? undefined,
  };
}

function parseTransferTsMs(ts: string | number | undefined): number {
  if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
  if (typeof ts === 'string') {
    const num = Number(ts);
    if (Number.isFinite(num)) return num < 1e12 ? num * 1000 : num;
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function extractRawTransferId(raw: { id?: unknown; entry?: unknown }): string | number | undefined {
  if (raw.id !== undefined && raw.id !== null) {
    return typeof raw.id === 'number' || typeof raw.id === 'string' ? raw.id : String(raw.id);
  }
  if (raw.entry !== undefined && raw.entry !== null) {
    if (typeof raw.entry === 'object' && 'id' in raw.entry) {
      const nested = (raw.entry as { id?: unknown }).id;
      if (nested !== undefined && nested !== null) {
        return typeof nested === 'number' || typeof nested === 'string' ? nested : String(nested);
      }
    }
    return typeof raw.entry === 'number' || typeof raw.entry === 'string'
      ? raw.entry
      : String(raw.entry);
  }
  return undefined;
}

function normalizeTransferResponse(raw: {
  id?: string | number;
  entry?: ClodEntry | string | number;
  from_balance: number;
  to_balance: number;
}): ClodTransferResponse {
  const id = extractRawTransferId(raw);
  return {
    id,
    entry: raw.entry ?? id,
    from_balance: raw.from_balance,
    to_balance: raw.to_balance,
  };
}

export async function exchangeClodConnectCode(
  baseUrl: string,
  code: string,
  timeoutMs = 10_000,
): Promise<ClodConnectTokenResponse> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const endpoint = '/api/connect/token';
  let response: Response;
  try {
    response = await fetch(`${cleanBase}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const err = error as Error & { name?: string };
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    throw new ClodApiError(
      `Clod API POST ${endpoint} failed: ${err?.message ?? String(error)}`,
      { status: 0, endpoint, isNetworkError: true, isTimeout },
    );
  }
  const rawText = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const msg = parsed && 'error' in parsed ? String(parsed.error) : rawText.slice(0, 220) || response.statusText;
    throw new ClodApiError(`Clod API POST ${endpoint} returned ${response.status}: ${msg}`, {
      status: response.status,
      endpoint,
    });
  }
  const token = typeof parsed?.token === 'string' ? parsed.token.trim() : '';
  const id = parsed?.id !== undefined && parsed?.id !== null ? String(parsed.id).trim() : '';
  const username =
    typeof parsed?.username === 'string' && parsed.username.trim()
      ? parsed.username.trim()
      : id;
  if (!token || !id) {
    throw new ClodApiError('Clod API /api/connect/token returned incomplete credentials', {
      status: 502,
      endpoint,
    });
  }
  return { token, id, username };
}

export interface ClodClientLike {
  getMe(): Promise<ClodMe>;
  getWallets(): Promise<ClodWallet[]>;
  getBankWallet(owner: string, walletName: string): Promise<ClodWallet | null>;
  getEntries(opts?: ClodEntriesOptions): Promise<ClodEntry[]>;
  getRequests(): Promise<ClodRequest[]>;
  payRequest(id: string | number): Promise<ClodTransferResponse>;
  cancelRequest(id: string | number): Promise<ClodCancelResponse>;
  send(params: {
    from?: { name: string; owner: string };
    to: { name: string; owner: string };
    amount: number;
    memo?: string;
  }): Promise<ClodTransferResponse>;
  getHealth?(): ClodHealthStatus;
  isOutageGraceActive?(graceWindowMs: number, now?: Date): boolean;
  onRecover?(listener: () => void): void;
}

export class ClodClient implements ClodClientLike {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly failureThreshold: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly logger: Pick<Console, 'info' | 'warn' | 'error'>;

  private circuitState: ClodCircuitState = 'closed';
  private consecutiveFailures = 0;
  private openCycleCount = 0;
  private nextProbeAtMs: number | null = null;
  private lastSuccessAtMs: number | null = null;
  private lastFailureAtMs: number | null = null;
  private lastError: string | null = null;
  private recoveredAtMs: number | null = null;
  private recoverListeners: Array<() => void> = [];

  constructor(opts: {
    baseUrl: string;
    token: string;
    timeoutMs?: number;
    failureThreshold?: number;
    baseBackoffMs?: number;
    maxBackoffMs?: number;
    logger?: Pick<Console, 'info' | 'warn' | 'error'>;
  }) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.token = opts.token;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.failureThreshold = opts.failureThreshold ?? 3;
    this.baseBackoffMs = opts.baseBackoffMs ?? 15_000;
    this.maxBackoffMs = opts.maxBackoffMs ?? 60_000;
    this.logger = opts.logger ?? console;
  }

  public onRecover(listener: () => void): void {
    this.recoverListeners.push(listener);
  }

  public getHealth(): ClodHealthStatus {
    return {
      circuitState: this.circuitState,
      consecutiveFailures: this.consecutiveFailures,
      lastSuccessAt: this.lastSuccessAtMs ? new Date(this.lastSuccessAtMs).toISOString() : null,
      lastFailureAt: this.lastFailureAtMs ? new Date(this.lastFailureAtMs).toISOString() : null,
      lastError: this.lastError,
      nextProbeAt: this.nextProbeAtMs ? new Date(this.nextProbeAtMs).toISOString() : null,
      recoveredAt: this.recoveredAtMs ? new Date(this.recoveredAtMs).toISOString() : null,
    };
  }

  public isOutageGraceActive(graceWindowMs: number, now: Date = new Date()): boolean {
    if (this.circuitState !== 'closed') return true;
    if (graceWindowMs <= 0) return false;
    if (this.recoveredAtMs === null) return false;
    return now.getTime() - this.recoveredAtMs < graceWindowMs;
  }

  private recordSuccess(): void {
    const wasDegraded = this.circuitState !== 'closed';
    this.consecutiveFailures = 0;
    this.openCycleCount = 0;
    this.nextProbeAtMs = null;
    this.lastSuccessAtMs = Date.now();
    this.lastError = null;
    this.circuitState = 'closed';

    if (wasDegraded) {
      this.recoveredAtMs = this.lastSuccessAtMs;
      this.logger.info('[clod] Circuit CLOSED — Clod API recovered; triggering catch-up sync.');
      for (const listener of this.recoverListeners) {
        try {
          listener();
        } catch {
          // Ignore listener errors.
        }
      }
    }
  }

  private recordTransientFailure(message: string): void {
    const nowMs = Date.now();
    this.consecutiveFailures += 1;
    this.lastFailureAtMs = nowMs;
    this.lastError = message;

    if (
      this.circuitState === 'half_open' ||
      this.consecutiveFailures >= this.failureThreshold
    ) {
      const wasClosed = this.circuitState === 'closed';
      this.circuitState = 'open';
      const exp = Math.min(this.openCycleCount, 4);
      const rawDelay = Math.min(this.maxBackoffMs, this.baseBackoffMs * 2 ** exp);
      const jitter = Math.round(rawDelay * (0.85 + Math.random() * 0.3));
      this.openCycleCount += 1;
      this.nextProbeAtMs = nowMs + jitter;

      if (wasClosed) {
        this.logger.warn(
          `[clod] Circuit OPEN after ${this.consecutiveFailures} transient failures (backing off ${Math.round(jitter / 1000)}s): ${message}`,
        );
      }
    }
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    endpoint: string,
    body?: unknown,
  ): Promise<T> {
    const nowMs = Date.now();
    if (this.circuitState === 'open') {
      if (this.nextProbeAtMs !== null && nowMs < this.nextProbeAtMs) {
        throw new ClodApiError(
          `Clod API circuit open (retrying in ${Math.max(1, Math.ceil((this.nextProbeAtMs - nowMs) / 1000))}s)`,
          { status: 503, endpoint, isNetworkError: true, isCircuitOpen: true },
        );
      }
      this.circuitState = 'half_open';
    }

    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/json',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const err = error as Error & { name?: string };
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      const apiErr = new ClodApiError(
        `Clod API ${method} ${endpoint} failed: ${err?.message ?? String(error)}`,
        { status: 0, endpoint, isNetworkError: true, isTimeout },
      );
      this.recordTransientFailure(apiErr.message);
      throw apiErr;
    }

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      const apiErrMsg =
        typeof parsed === 'object' && parsed !== null && 'error' in parsed
          ? String((parsed as { error: unknown }).error)
          : rawText.slice(0, 220) || response.statusText;
      const apiErr = new ClodApiError(
        `Clod API ${method} ${endpoint} returned ${response.status}: ${apiErrMsg}`,
        { status: response.status, endpoint },
      );
      if (response.status >= 500 || response.status === 429) {
        this.recordTransientFailure(apiErr.message);
      } else {
        // 4xx means Clod origin IS reachable and responding normally.
        this.recordSuccess();
      }
      throw apiErr;
    }

    this.recordSuccess();
    return parsed as T;
  }

  private async fetchAccountsResponse(): Promise<{
    accounts?: ClodWallet[];
    wallets?: ClodWallet[];
    you?: { id?: string | number; username?: string | null; avatar?: string | null } | null;
  }> {
    return this.request('GET', '/api/ledger/accounts');
  }

  public async getMe(): Promise<ClodMe> {
    const data = await this.fetchAccountsResponse();
    const you = data?.you;
    const id = you?.id !== undefined && you?.id !== null ? String(you.id).trim() : '';
    if (!id) {
      throw new ClodApiError('Invalid or expired Clod API token', {
        status: 401,
        endpoint: '/api/ledger/accounts',
      });
    }
    return {
      id,
      username:
        typeof you?.username === 'string' && you.username.trim() ? you.username.trim() : id,
      avatar: typeof you?.avatar === 'string' && you.avatar.trim() ? you.avatar.trim() : null,
    };
  }

  public async getWallets(): Promise<ClodWallet[]> {
    const data = await this.fetchAccountsResponse();
    const list = Array.isArray(data?.accounts)
      ? data.accounts
      : Array.isArray(data?.wallets)
        ? data.wallets
        : [];
    return list.map((a) => ({
      name: a.name,
      owner: a.owner,
      username: a.username ?? null,
      display: a.username ?? a.display ?? undefined,
      balance: Number(a.balance),
    }));
  }

  public async getBankWallet(owner: string, walletName: string): Promise<ClodWallet | null> {
    const wallets = await this.getWallets();
    const ownerLower = owner.toLowerCase();
    const nameLower = walletName.toLowerCase();
    const displayTarget = `${nameLower}@${ownerLower}`;
    return (
      wallets.find(
        (w) =>
          (w.owner.toLowerCase() === ownerLower && w.name.toLowerCase() === nameLower) ||
          (typeof w.display === 'string' && w.display.toLowerCase() === displayTarget) ||
          (typeof w.username === 'string' && w.username.toLowerCase() === ownerLower && w.name.toLowerCase() === nameLower),
      ) ?? null
    );
  }

  public async getEntries(opts?: ClodEntriesOptions): Promise<ClodEntry[]> {
    const limit = Math.max(1, Math.min(2000, Math.round(opts?.limit ?? (opts?.sinceMs ? 2000 : 500))));
    const maxPages = Math.max(1, Math.min(20, Math.round(opts?.maxPages ?? (opts?.sinceMs ? 4 : 1))));
    const sinceMs = opts?.sinceMs;

    const seen = new Set<string>();
    const collected: ClodEntry[] = [];
    let before = opts?.before;

    for (let page = 0; page < maxPages; page += 1) {
      const qs = new URLSearchParams({ limit: String(limit) });
      if (before !== undefined && before !== null && String(before).trim() !== '') {
        qs.set('before', String(before));
      }
      const raw = await this.request<ClodEntry[] | { entries?: ClodEntry[] }>(
        'GET',
        `/api/ledger/transfers?${qs.toString()}`,
      );
      const batch = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.entries)
          ? raw.entries
          : [];
      if (batch.length === 0) break;

      let oldestEntry: ClodEntry | null = null;
      let oldestTsMs = Number.POSITIVE_INFINITY;
      for (const entry of batch) {
        const key = String(entry.id);
        if (!seen.has(key)) {
          seen.add(key);
          collected.push(entry);
        }
        const tsMs = parseTransferTsMs(entry.ts);
        if (tsMs > 0 && tsMs < oldestTsMs) {
          oldestTsMs = tsMs;
          oldestEntry = entry;
        }
      }

      if (sinceMs === undefined) break;
      if (batch.length < limit) break;
      if (oldestTsMs <= sinceMs) break;
      const lastInBatch = oldestEntry ?? batch[batch.length - 1]!;
      const nextBefore = lastInBatch.id;
      if (nextBefore === undefined || nextBefore === null || String(nextBefore) === String(before)) {
        break;
      }
      before = nextBefore;
    }

    return collected;
  }

  public async getRequests(): Promise<ClodRequest[]> {
    const raw = await this.request<ClodRequest[] | { requests?: ClodRequest[] }>(
      'GET',
      '/api/ledger/requests',
    );
    if (Array.isArray(raw)) return raw;
    return Array.isArray(raw?.requests) ? raw.requests : [];
  }

  public async payRequest(id: string | number): Promise<ClodTransferResponse> {
    const raw = await this.request<{
      id?: string | number;
      entry?: ClodEntry | string | number;
      from_balance: number;
      to_balance: number;
    }>('POST', '/api/ledger/transfers', { request: id });
    return normalizeTransferResponse(raw);
  }

  public async cancelRequest(id: string | number): Promise<ClodCancelResponse> {
    const raw = await this.request<{ cancelled?: boolean }>(
      'DELETE',
      `/api/ledger/requests/${encodeURIComponent(String(id))}`,
    );
    return { cancelled: Boolean(raw?.cancelled ?? true) };
  }

  public async send(params: {
    from?: { name: string; owner: string };
    to: { name: string; owner: string };
    amount: number;
    memo?: string;
  }): Promise<ClodTransferResponse> {
    const raw = await this.request<{
      id?: string | number;
      entry?: ClodEntry | string | number;
      from_balance: number;
      to_balance: number;
    }>('POST', '/api/ledger/transfers', params);
    return normalizeTransferResponse(raw);
  }
}
