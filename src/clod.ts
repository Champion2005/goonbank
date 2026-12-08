export interface ClodWalletRef {
  owner: string;
  name: string;
  display?: string;
}

export interface ClodWallet {
  name: string;
  owner: string;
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
  entry: ClodEntry | string | number;
  from_balance: number;
  to_balance: number;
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
    display: ref.display,
  };
}

export interface ClodClientLike {
  getMe(): Promise<ClodMe>;
  getWallets(): Promise<ClodWallet[]>;
  getBankWallet(owner: string, walletName: string): Promise<ClodWallet | null>;
  getEntries(): Promise<ClodEntry[]>;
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

  private async request<T>(method: 'GET' | 'POST', endpoint: string, body?: unknown): Promise<T> {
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

  public async getMe(): Promise<ClodMe> {
    return this.request<ClodMe>('GET', '/me');
  }

  public async getWallets(): Promise<ClodWallet[]> {
    const data = await this.request<{ wallets: ClodWallet[] }>('GET', '/wallets');
    return Array.isArray(data?.wallets) ? data.wallets : [];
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
          (typeof w.display === 'string' && w.display.toLowerCase() === displayTarget),
      ) ?? null
    );
  }

  public async getEntries(): Promise<ClodEntry[]> {
    const data = await this.request<{ entries: ClodEntry[] }>('GET', '/entries');
    return Array.isArray(data?.entries) ? data.entries : [];
  }

  public async getRequests(): Promise<ClodRequest[]> {
    const data = await this.request<{ requests: ClodRequest[] }>('GET', '/requests');
    return Array.isArray(data?.requests) ? data.requests : [];
  }

  public async payRequest(id: string | number): Promise<ClodTransferResponse> {
    return this.request<ClodTransferResponse>('POST', '/request/pay', { id });
  }

  public async cancelRequest(id: string | number): Promise<ClodCancelResponse> {
    return this.request<ClodCancelResponse>('POST', '/request/cancel', { id });
  }

  public async send(params: {
    from?: { name: string; owner: string };
    to: { name: string; owner: string };
    amount: number;
    memo?: string;
  }): Promise<ClodTransferResponse> {
    return this.request<ClodTransferResponse>('POST', '/send', params);
  }
}
