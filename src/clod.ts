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
  entry: ClodEntry;
  from_balance: number;
  to_balance: number;
}

export interface ClodCancelResponse {
  cancelled: boolean;
}

export class ClodApiError extends Error {
  public readonly status: number;
  public readonly endpoint: string;
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;

  constructor(
    message: string,
    opts: { status: number; endpoint: string; isNetworkError?: boolean; isTimeout?: boolean },
  ) {
    super(message);
    this.name = 'ClodApiError';
    this.status = opts.status;
    this.endpoint = opts.endpoint;
    this.isNetworkError = Boolean(opts.isNetworkError);
    this.isTimeout = Boolean(opts.isTimeout);
  }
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
}

export class ClodClient implements ClodClientLike {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;

  constructor(opts: { baseUrl: string; token: string; timeoutMs?: number }) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.token = opts.token;
    this.timeoutMs = opts.timeoutMs ?? 15_000;
  }

  private async request<T>(method: 'GET' | 'POST', endpoint: string, body?: unknown): Promise<T> {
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
      throw new ClodApiError(
        `Clod API ${method} ${endpoint} failed: ${err?.message ?? String(error)}`,
        { status: 0, endpoint, isNetworkError: true, isTimeout },
      );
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
          : rawText || response.statusText;
      throw new ClodApiError(
        `Clod API ${method} ${endpoint} returned ${response.status}: ${apiErrMsg}`,
        { status: response.status, endpoint },
      );
    }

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
