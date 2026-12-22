import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig, WithdrawalOrder } from './config.js';
import {
  ClodApiError,
  ClodClient,
  isTransientClodError,
  type ClodClientLike,
  type ClodWallet,
} from './clod.js';
import type { GoonBankDB } from './db.js';
import { formatClod, fromUnits, toUnits } from './money.js';
import type { AuthCrypto } from './web/auth.js';
import { extractClodEntryId } from './workers/outbox.js';

export const GOONPAY_FLAT_FEE = 100_000;
export const GOONPAY_FEE_RATE = 0; // 0%
export const GOONPAY_FEE_RATE_PCT = 0;
export const GOONPAY_FEE_WAIVER_THRESHOLD = 10_000_000; // strictly > 10,000,000 CC in GoonBank deposits (wallet -> deposit only)
export const GOONPAY_MAX_NOTE_LENGTH = 60;

export type GoonPayFeeWaiverReason = 'internal_deposit' | 'deposit_threshold' | null;

export interface GoonPayFeeQuote {
  amount: number;
  amountUnits: number;
  fee: number;
  feeUnits: number;
  total: number;
  totalUnits: number;
  feeWaived: boolean;
  waiverReason: GoonPayFeeWaiverReason;
  feeWaiverThreshold: number;
  flatFee: number;
  feeRatePct: number;
}

export type GoonPayChannel = 'wallet' | 'deposit';

export interface GoonPayDirectoryEntry {
  discordId: string;
  username: string;
  isFavorite: boolean;
  lastSentAt: string | null;
  hasGoonBankDeposits: boolean;
}

export interface GoonPayTransferRecord {
  id: number;
  direction: 'sent' | 'received';
  fromSource: GoonPayChannel;
  toSource: GoonPayChannel;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  counterpartyId: string;
  counterpartyName: string;
  amount: number;
  fee: number;
  feeWaived: boolean;
  transferEntryId: string | null;
  feeEntryId: string | null;
  memo: string | null;
  createdAt: string;
}

export interface GoonPayOverviewPayload {
  walletBalance: number | null;
  goonBankDeposits: number;
  withdrawableDeposits: number;
  hasGoonBankDeposits: boolean;
  feeWaived: boolean;
  feeWaiverThreshold: number;
  flatFee: number;
  feeRatePct: number;
  hasClodToken: boolean;
  clodOnline: boolean;
  favorites: GoonPayDirectoryEntry[];
  recipients: GoonPayDirectoryEntry[];
  recentTransfers: GoonPayTransferRecord[];
}

export type GoonPayFavoriteResult =
  | { ok: true; status: 200; recipientId: string; favorite: boolean }
  | { ok: false; status: number; error: string };

export type GoonPaySendResult =
  | {
      ok: true;
      status: 200;
      fromSource: GoonPayChannel;
      toSource: GoonPayChannel;
      amount: number;
      fee: number;
      feeWaived: boolean;
      totalDebited: number;
      transferEntryId: string | null;
      feeEntryId: string | null;
      recipientId: string;
      recipientName: string;
      newWalletBalance: number | null;
      newGoonBankDeposits: number;
      newWithdrawableDeposits: number;
      feeWarning?: string;
    }
  | { ok: false; status: number; error: string };

const initializedDbs = new WeakSet<DatabaseSync>();
const inFlightSenders = new Set<string>();

function ensureGoonPayTables(sqlite: DatabaseSync): void {
  if (initializedDbs.has(sqlite)) return;
  initGoonPayTables(sqlite);
}

export function initGoonPayTables(sqlite: DatabaseSync): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS goonpay_favorites (
      clod_owner TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (clod_owner, recipient_id)
    );

    CREATE TABLE IF NOT EXISTS goonpay_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      from_source TEXT NOT NULL DEFAULT 'wallet',
      to_source TEXT NOT NULL DEFAULT 'wallet',
      amount INTEGER NOT NULL,
      fee INTEGER NOT NULL,
      fee_waived INTEGER NOT NULL DEFAULT 0,
      transfer_entry_id TEXT,
      fee_entry_id TEXT,
      memo TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_goonpay_transfers_sender_created
      ON goonpay_transfers (sender_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_goonpay_transfers_recipient_created
      ON goonpay_transfers (recipient_id, created_at DESC);
  `);

  const transferCols = sqlite.prepare('PRAGMA table_info(goonpay_transfers)').all() as Array<{
    name: string;
  }>;
  if (!transferCols.some((c) => c.name === 'from_source')) {
    sqlite.exec(`ALTER TABLE goonpay_transfers ADD COLUMN from_source TEXT NOT NULL DEFAULT 'wallet';`);
  }
  if (!transferCols.some((c) => c.name === 'to_source')) {
    sqlite.exec(`ALTER TABLE goonpay_transfers ADD COLUMN to_source TEXT NOT NULL DEFAULT 'wallet';`);
  }

  initializedDbs.add(sqlite);
}

/**
 * Flat fee: 100,000 CC.
 * Waived (0 CC) if:
 *  - deposit -> deposit (GoonBank account to GoonBank account), OR
 *  - wallet -> deposit and sender's total GoonBank deposits strictly exceed 10,000,000 CC.
 * Always charged (100,000 CC flat) when delivering to a Clod wallet, regardless of deposits.
 */
export function computeGoonPayFee(
  amount: number,
  goonBankDeposits: number,
  options?: { fromSource?: GoonPayChannel; toSource?: GoonPayChannel },
): GoonPayFeeQuote {
  const fromSource = options?.fromSource ?? 'wallet';
  const toSource = options?.toSource ?? 'wallet';
  const amountUnits = toUnits(amount);
  const normalizedAmount = fromUnits(amountUnits);

  let feeWaived = false;
  let waiverReason: GoonPayFeeWaiverReason = null;

  if (toSource === 'wallet') {
    feeWaived = false;
    waiverReason = null;
  } else if (fromSource === 'deposit') {
    feeWaived = true;
    waiverReason = 'internal_deposit';
  } else if (Number.isFinite(goonBankDeposits) && goonBankDeposits > GOONPAY_FEE_WAIVER_THRESHOLD) {
    feeWaived = true;
    waiverReason = 'deposit_threshold';
  }

  let feeUnits = 0;
  if (!feeWaived && amountUnits > 0) {
    feeUnits = toUnits(GOONPAY_FLAT_FEE);
  }

  const totalUnits = amountUnits + feeUnits;

  return {
    amount: normalizedAmount,
    amountUnits,
    fee: fromUnits(feeUnits),
    feeUnits,
    total: fromUnits(totalUnits),
    totalUnits,
    feeWaived,
    waiverReason,
    feeWaiverThreshold: GOONPAY_FEE_WAIVER_THRESHOLD,
    flatFee: GOONPAY_FLAT_FEE,
    feeRatePct: GOONPAY_FEE_RATE_PCT,
  };
}

function cleanDisplayUsername(raw: string | null | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.replace(/^wallet@/i, '') || fallback;
}

export function getGoonPayDirectory(params: {
  sqlite: DatabaseSync;
  knownOwners: Map<string, string>;
  wallets: ClodWallet[];
  selfId: string;
  treasuryOwners?: string[];
}): GoonPayDirectoryEntry[] {
  const { sqlite, knownOwners, wallets, selfId, treasuryOwners = [] } = params;
  ensureGoonPayTables(sqlite);

  const selfLower = selfId.trim().toLowerCase();
  const excludedLower = new Set(
    treasuryOwners.map((owner) => owner.trim().toLowerCase()).filter(Boolean),
  );

  const favRows = sqlite
    .prepare('SELECT recipient_id FROM goonpay_favorites WHERE clod_owner = ?')
    .all(selfId) as Array<{ recipient_id: string }>;
  const favoriteSet = new Set(favRows.map((r) => r.recipient_id.toLowerCase()));

  const lastSentRows = sqlite
    .prepare(
      `SELECT recipient_id, MAX(created_at) AS last_sent_at
       FROM goonpay_transfers
       WHERE sender_id = ?
       GROUP BY recipient_id`,
    )
    .all(selfId) as Array<{ recipient_id: string; last_sent_at: string | null }>;
  const lastSentMap = new Map<string, string>();
  for (const r of lastSentRows) {
    if (r.recipient_id && r.last_sent_at) {
      lastSentMap.set(r.recipient_id.toLowerCase(), r.last_sent_at);
    }
  }

  const ownersSeenInWallets = new Set<string>();
  const ownersWithPersonalWallet = new Set<string>();
  const candidates = new Map<string, { discordId: string; username: string }>();

  for (const w of wallets) {
    const owner = (w.owner ?? '').trim();
    if (!owner) continue;
    const ownerLower = owner.toLowerCase();
    ownersSeenInWallets.add(ownerLower);
    if ((w.name ?? '').trim().toLowerCase() !== 'wallet') continue;
    ownersWithPersonalWallet.add(ownerLower);
    if (ownerLower === selfLower || excludedLower.has(ownerLower)) continue;

    const knownName = knownOwners.get(owner);
    const username = cleanDisplayUsername(w.username ?? w.display ?? knownName, owner);
    const existing = candidates.get(ownerLower);
    if (!existing || existing.username === existing.discordId) {
      candidates.set(ownerLower, { discordId: owner, username });
    }
  }

  const hasLiveWallets = wallets.length > 0;
  for (const [owner, displayName] of knownOwners.entries()) {
    const trimmedOwner = owner.trim();
    if (!trimmedOwner) continue;
    const ownerLower = trimmedOwner.toLowerCase();
    if (ownerLower === selfLower || excludedLower.has(ownerLower)) continue;
    // If live wallets were returned and this owner exists ONLY as non-personal system/service wallets, skip it.
    if (
      hasLiveWallets &&
      ownersSeenInWallets.has(ownerLower) &&
      !ownersWithPersonalWallet.has(ownerLower)
    ) {
      continue;
    }

    const username = cleanDisplayUsername(displayName, trimmedOwner);
    const existing = candidates.get(ownerLower);
    if (!existing) {
      candidates.set(ownerLower, { discordId: trimmedOwner, username });
    } else if (existing.username === existing.discordId && username !== trimmedOwner) {
      existing.username = username;
    }
  }

  const depositorRows = sqlite
    .prepare(
      `SELECT clod_owner
       FROM deposits
       WHERE remaining_amount > 0
       GROUP BY clod_owner
       HAVING SUM(remaining_amount) > 0`,
    )
    .all() as Array<{ clod_owner: string }>;
  const depositorSet = new Set(depositorRows.map((r) => r.clod_owner.trim().toLowerCase()));

  for (const r of depositorRows) {
    const trimmedOwner = r.clod_owner.trim();
    if (!trimmedOwner) continue;
    const ownerLower = trimmedOwner.toLowerCase();
    if (ownerLower === selfLower || excludedLower.has(ownerLower)) continue;
    if (!candidates.has(ownerLower)) {
      const username = cleanDisplayUsername(knownOwners.get(trimmedOwner), trimmedOwner);
      candidates.set(ownerLower, { discordId: trimmedOwner, username });
    }
  }

  const entries: GoonPayDirectoryEntry[] = [];
  for (const [ownerLower, item] of candidates.entries()) {
    entries.push({
      discordId: item.discordId,
      username: item.username,
      isFavorite: favoriteSet.has(ownerLower),
      lastSentAt: lastSentMap.get(ownerLower) ?? null,
      hasGoonBankDeposits: depositorSet.has(ownerLower),
    });
  }

  entries.sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    if (a.lastSentAt && b.lastSentAt && a.lastSentAt !== b.lastSentAt) {
      return a.lastSentAt > b.lastSentAt ? -1 : 1;
    }
    if (a.lastSentAt && !b.lastSentAt) return -1;
    if (!a.lastSentAt && b.lastSentAt) return 1;
    return a.username.localeCompare(b.username, undefined, { sensitivity: 'base' });
  });

  return entries;
}

export function getRecentGoonPayTransfers(params: {
  sqlite: DatabaseSync;
  clodOwner: string;
  knownOwners: Map<string, string>;
  limit?: number;
}): GoonPayTransferRecord[] {
  const { sqlite, clodOwner, knownOwners, limit = 50 } = params;
  ensureGoonPayTables(sqlite);

  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const rows = sqlite
    .prepare(
      `SELECT id, sender_id, recipient_id, from_source, to_source, amount, fee, fee_waived,
              transfer_entry_id, fee_entry_id, memo, created_at
       FROM goonpay_transfers
       WHERE sender_id = ? OR recipient_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
    )
    .all(clodOwner, clodOwner, safeLimit) as Array<{
    id: number;
    sender_id: string;
    recipient_id: string;
    from_source: string | null;
    to_source: string | null;
    amount: number;
    fee: number;
    fee_waived: number;
    transfer_entry_id: string | null;
    fee_entry_id: string | null;
    memo: string | null;
    created_at: string;
  }>;

  const ownerLower = clodOwner.toLowerCase();
  return rows.map((r) => {
    const isSent = r.sender_id.toLowerCase() === ownerLower;
    const senderName = cleanDisplayUsername(knownOwners.get(r.sender_id), r.sender_id);
    const recipientName = cleanDisplayUsername(knownOwners.get(r.recipient_id), r.recipient_id);
    const fromSource: GoonPayChannel = r.from_source === 'deposit' ? 'deposit' : 'wallet';
    const toSource: GoonPayChannel = r.to_source === 'deposit' ? 'deposit' : 'wallet';
    return {
      id: Number(r.id),
      direction: isSent ? 'sent' : 'received',
      fromSource,
      toSource,
      senderId: r.sender_id,
      senderName,
      recipientId: r.recipient_id,
      recipientName,
      counterpartyId: isSent ? r.recipient_id : r.sender_id,
      counterpartyName: isSent ? recipientName : senderName,
      amount: fromUnits(Number(r.amount)),
      fee: fromUnits(Number(r.fee)),
      feeWaived: Boolean(r.fee_waived),
      transferEntryId: r.transfer_entry_id,
      feeEntryId: r.fee_entry_id,
      memo: r.memo,
      createdAt: r.created_at,
    };
  });
}

export function setGoonPayFavorite(params: {
  sqlite: DatabaseSync;
  clodOwner: string;
  recipientId: string;
  favorite: boolean;
  now?: Date;
}): GoonPayFavoriteResult {
  const { sqlite, clodOwner, favorite, now = new Date() } = params;
  ensureGoonPayTables(sqlite);

  const recipientId = typeof params.recipientId === 'string' ? params.recipientId.trim() : '';
  if (!recipientId) {
    return { ok: false, status: 400, error: 'Recipient ID is required' };
  }
  if (recipientId.toLowerCase() === clodOwner.trim().toLowerCase()) {
    return { ok: false, status: 400, error: 'You cannot favourite yourself' };
  }

  if (favorite) {
    sqlite
      .prepare(
        `INSERT INTO goonpay_favorites (clod_owner, recipient_id, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(clod_owner, recipient_id) DO NOTHING`,
      )
      .run(clodOwner, recipientId, now.toISOString());
  } else {
    sqlite
      .prepare('DELETE FROM goonpay_favorites WHERE clod_owner = ? AND recipient_id = ?')
      .run(clodOwner, recipientId);
  }

  return { ok: true, status: 200, recipientId, favorite: Boolean(favorite) };
}

export async function getGoonPayOverview(params: {
  db: GoonBankDB;
  clod: ClodClientLike | null;
  config: Pick<AppConfig, 'treasuryOwners'>;
  discordId: string;
  wallets?: ClodWallet[];
  now?: Date;
}): Promise<GoonPayOverviewPayload> {
  const { db, clod, config, discordId, now = new Date() } = params;
  ensureGoonPayTables(db.sqlite);

  const breakdown = db.getBalanceBreakdown(discordId, now);
  const goonBankDeposits = breakdown.total;
  const feeWaived = goonBankDeposits > GOONPAY_FEE_WAIVER_THRESHOLD;
  const hasClodToken = Boolean(db.getEncryptedClodToken(discordId));
  const knownOwners = db.getKnownOwnersMap();

  const clodHealth = clod?.getHealth?.();
  const clodOnline = Boolean(clod && (!clodHealth || clodHealth.circuitState === 'closed'));

  let wallets: ClodWallet[] = params.wallets ?? [];
  if (!params.wallets && clod && clodOnline) {
    try {
      wallets = await clod.getWallets();
    } catch {
      wallets = [];
    }
  }

  // Prefer live wallet balance from /wallets, falling back to cached known_owners balance.
  const selfLower = discordId.trim().toLowerCase();
  const liveSelfWallet = wallets.find(
    (w) =>
      (w.owner ?? '').trim().toLowerCase() === selfLower &&
      (w.name ?? '').trim().toLowerCase() === 'wallet' &&
      typeof w.balance === 'number' &&
      Number.isFinite(w.balance),
  );
  const walletBalance = liveSelfWallet
    ? fromUnits(toUnits(liveSelfWallet.balance))
    : db.getKnownOwnerWalletBalance(discordId);

  const recipients = getGoonPayDirectory({
    sqlite: db.sqlite,
    knownOwners,
    wallets,
    selfId: discordId,
    treasuryOwners: config.treasuryOwners,
  });
  const favorites = recipients.filter((r) => r.isFavorite);

  // Merge live wallet display names into lookup map for recent transfer labels.
  const transferNameMap = new Map(knownOwners);
  for (const r of recipients) {
    if (!transferNameMap.has(r.discordId) || transferNameMap.get(r.discordId) === r.discordId) {
      transferNameMap.set(r.discordId, r.username);
    }
  }

  const recentTransfers = getRecentGoonPayTransfers({
    sqlite: db.sqlite,
    clodOwner: discordId,
    knownOwners: transferNameMap,
    limit: 200,
  });

  return {
    walletBalance,
    goonBankDeposits,
    withdrawableDeposits: breakdown.withdrawable,
    hasGoonBankDeposits: toUnits(goonBankDeposits) > 0,
    feeWaived,
    feeWaiverThreshold: GOONPAY_FEE_WAIVER_THRESHOLD,
    flatFee: GOONPAY_FLAT_FEE,
    feeRatePct: GOONPAY_FEE_RATE_PCT,
    hasClodToken,
    clodOnline,
    favorites,
    recipients,
    recentTransfers,
  };
}

export async function executeGoonPaySend(params: {
  db: GoonBankDB;
  clod: ClodClientLike | null;
  authCrypto: AuthCrypto;
  config: Pick<AppConfig, 'clodApiBaseUrl' | 'bankClodOwner' | 'bankWalletName'> & {
    withdrawalOrder?: WithdrawalOrder;
  };
  senderId: string;
  senderUsername?: string | null;
  recipientId: string;
  amount: number;
  note?: string | null;
  fromSource?: GoonPayChannel;
  toSource?: GoonPayChannel;
  userClodToken?: string;
  createUserClod?: (token: string) => ClodClientLike;
  now?: Date;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<GoonPaySendResult> {
  const {
    db,
    clod,
    authCrypto,
    config,
    senderId,
    senderUsername = null,
    fromSource = 'wallet',
    toSource = 'wallet',
    createUserClod = (token) => new ClodClient({ baseUrl: config.clodApiBaseUrl, token }),
    now = new Date(),
    logger = console,
  } = params;
  ensureGoonPayTables(db.sqlite);

  if (fromSource !== 'wallet' && fromSource !== 'deposit') {
    return { ok: false, status: 400, error: 'Invalid send source' };
  }
  if (toSource !== 'wallet' && toSource !== 'deposit') {
    return { ok: false, status: 400, error: 'Invalid delivery destination' };
  }

  const trimmedSender = senderId.trim();
  const trimmedRecipient = typeof params.recipientId === 'string' ? params.recipientId.trim() : '';
  if (!trimmedRecipient || /\s/.test(trimmedRecipient)) {
    return { ok: false, status: 400, error: 'Select a valid recipient' };
  }
  if (trimmedRecipient.toLowerCase() === trimmedSender.toLowerCase()) {
    return { ok: false, status: 400, error: 'You cannot send a GoonPay™ transfer to yourself' };
  }

  const rawAmount = Number(params.amount);
  if (!Number.isFinite(rawAmount) || toUnits(rawAmount) <= 0) {
    return { ok: false, status: 400, error: 'Enter a valid transfer amount greater than 0' };
  }

  const needsToken = fromSource === 'wallet';
  const needsClod = fromSource === 'wallet' || toSource === 'wallet';

  let decryptedToken = '';
  if (needsToken) {
    if (typeof params.userClodToken === 'string' && params.userClodToken.trim().length > 0) {
      decryptedToken = params.userClodToken.trim();
    } else {
      const storedToken = db.getEncryptedClodToken(trimmedSender);
      if (!storedToken) {
        return {
          ok: false,
          status: 400,
          error: 'Save your personal Clod API token in My Account → Wallet first to send from your Clod wallet',
        };
      }
      const dec = authCrypto.decryptSecret(storedToken.encryptedToken);
      if (!dec) {
        return {
          ok: false,
          status: 500,
          error: 'Saved Clod token could not be decrypted — please re-save your token in Wallet',
        };
      }
      decryptedToken = dec;
    }
  }

  if (needsClod) {
    if (toSource === 'wallet' && fromSource === 'deposit' && !clod) {
      return {
        ok: false,
        status: 503,
        error: 'Bank Clod API is not configured — try delivering to GoonBank Deposits instead.',
      };
    }
    const clodHealth = clod?.getHealth?.();
    if (clodHealth && clodHealth.circuitState !== 'closed') {
      return {
        ok: false,
        status: 503,
        error: 'Clod API is currently offline — try your GoonPay™ transfer again once Clod recovers.',
      };
    }
  }

  const senderLockKey = trimmedSender.toLowerCase();
  if (inFlightSenders.has(senderLockKey)) {
    return {
      ok: false,
      status: 409,
      error: 'A GoonPay™ transfer is already in progress for your account — please wait a moment.',
    };
  }

  inFlightSenders.add(senderLockKey);
  try {
    const breakdown = db.getBalanceBreakdown(trimmedSender, now);
    const quote = computeGoonPayFee(rawAmount, breakdown.total, { fromSource, toSource });
    const knownOwners = db.getKnownOwnersMap();

    // Enforce recipient deposit eligibility before moving any funds.
    if (toSource === 'deposit') {
      const recipBreakdown = db.getBalanceBreakdown(trimmedRecipient, now);
      if (toUnits(recipBreakdown.total) <= 0) {
        return {
          ok: false,
          status: 422,
          error: 'Recipient has no existing GoonBank deposits — send to their Clod wallet instead.',
        };
      }
    }

    // Enforce sender deposit eligibility before moving any funds.
    if (fromSource === 'deposit') {
      if (toUnits(breakdown.total) <= 0) {
        return {
          ok: false,
          status: 422,
          error: 'You have no GoonBank deposits to send from.',
        };
      }
      if (toUnits(breakdown.withdrawable) < quote.totalUnits) {
        const needMsg = quote.feeWaived
          ? `${formatClod(quote.totalUnits)} CC`
          : `${formatClod(quote.totalUnits)} CC (${formatClod(quote.amountUnits)} + ${formatClod(quote.feeUnits)} fee)`;
        return {
          ok: false,
          status: 422,
          error: `Insufficient withdrawable GoonBank deposits: need ${needMsg}, have ${formatClod(toUnits(breakdown.withdrawable))} CC.`,
        };
      }
    }

    const cleanNote =
      typeof params.note === 'string'
        ? params.note.trim().replace(/\s+/g, ' ').slice(0, GOONPAY_MAX_NOTE_LENGTH)
        : '';
    const withdrawalOrder = config.withdrawalOrder ?? 'LIFO';
    const createdAtIso = now.toISOString();

    // Route 1: GoonBank Deposits -> GoonBank Deposits (instant internal book transfer)
    if (fromSource === 'deposit' && toSource === 'deposit') {
      const transferRes = db.transferDepositsInternal({
        fromOwner: trimmedSender,
        toOwner: trimmedRecipient,
        amount: quote.amount,
        fee: quote.fee,
        feeRecipient: config.bankClodOwner,
        order: withdrawalOrder,
        now,
      });
      if (!transferRes.ok) {
        return { ok: false, status: 422, error: transferRes.reason };
      }

      const recipientName = cleanDisplayUsername(knownOwners.get(trimmedRecipient), trimmedRecipient);
      db.sqlite
        .prepare(
          `INSERT INTO goonpay_transfers (
            sender_id, recipient_id, from_source, to_source, amount, fee, fee_waived,
            transfer_entry_id, fee_entry_id, memo, created_at
          ) VALUES (?, ?, 'deposit', 'deposit', ?, ?, ?, NULL, NULL, ?, ?)`,
        )
        .run(
          trimmedSender,
          trimmedRecipient,
          quote.amountUnits,
          quote.feeUnits,
          quote.feeWaived ? 1 : 0,
          cleanNote || null,
          createdAtIso,
        );

      const updatedSender = db.getBalanceBreakdown(trimmedSender, now);
      const totalDebited = fromUnits(quote.amountUnits + quote.feeUnits);
      logger.info(
        `[goonpay] Sent ${quote.amount} CC (${trimmedSender} [deposit] -> ${trimmedRecipient} [deposit]) fee=${quote.fee} waived=${quote.feeWaived}`,
      );

      return {
        ok: true,
        status: 200,
        fromSource: 'deposit',
        toSource: 'deposit',
        amount: quote.amount,
        fee: quote.fee,
        feeWaived: quote.feeWaived,
        totalDebited,
        transferEntryId: null,
        feeEntryId: null,
        recipientId: trimmedRecipient,
        recipientName,
        newWalletBalance: null,
        newGoonBankDeposits: updatedSender.total,
        newWithdrawableDeposits: updatedSender.withdrawable,
      };
    }

    // Route 2: GoonBank Deposits -> Clod Wallet (bank vault disburses to recipient wallet)
    if (fromSource === 'deposit' && toSource === 'wallet') {
      if (!clod) {
        return { ok: false, status: 503, error: 'Bank Clod API is not configured' };
      }
      const reqId = `gp-wdr-${crypto.randomUUID()}`;
      const reservation = db.reserveWithdrawal({
        clodRequestId: reqId,
        clodOwner: trimmedSender,
        amount: quote.total,
        order: withdrawalOrder,
        createdAt: now,
      });
      if (reservation.action !== 'reserved') {
        const msg =
          reservation.action === 'rejected'
            ? `${reservation.reason} (available: ${reservation.available})`
            : 'Duplicate transfer request';
        return { ok: false, status: 422, error: msg };
      }

      const senderLabel = cleanDisplayUsername(
        knownOwners.get(trimmedSender) ?? senderUsername,
        trimmedSender,
      );
      const memo = cleanNote ? `GoonPay from ${senderLabel}: ${cleanNote}` : `GoonPay from ${senderLabel}`;

      let transferEntryId: string;
      try {
        const transfer1 = await clod.send({
          from: { name: config.bankWalletName, owner: config.bankClodOwner },
          to: { name: 'wallet', owner: trimmedRecipient },
          amount: quote.amount,
          memo,
        });
        transferEntryId = extractClodEntryId(transfer1);
      } catch (error) {
        if (!isTransientClodError(error)) {
          db.refundPendingWithdrawal(reqId, reservation.deductedLots);
        }
        const status = isTransientClodError(error) ? 503 : 422;
        return {
          ok: false,
          status,
          error: `GoonPay™ transfer failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }

      db.markWithdrawalCompleted(reqId, transferEntryId);
      if (quote.feeUnits > 0) {
        db.recordBankRevenueEvent({
          source: 'goonpay_fee',
          amountUnits: quote.feeUnits,
          clodEntryId: `gp-dep-${transferEntryId}`,
          detail: `GoonPay fee (${quote.amount} CC transfer)`,
          now,
        });
      }

      const recipientName = cleanDisplayUsername(knownOwners.get(trimmedRecipient), trimmedRecipient);
      db.sqlite
        .prepare(
          `INSERT INTO goonpay_transfers (
            sender_id, recipient_id, from_source, to_source, amount, fee, fee_waived,
            transfer_entry_id, fee_entry_id, memo, created_at
          ) VALUES (?, ?, 'deposit', 'wallet', ?, ?, ?, ?, NULL, ?, ?)`,
        )
        .run(
          trimmedSender,
          trimmedRecipient,
          quote.amountUnits,
          quote.feeUnits,
          quote.feeWaived ? 1 : 0,
          transferEntryId,
          cleanNote || null,
          createdAtIso,
        );

      const updatedSender = db.getBalanceBreakdown(trimmedSender, now);
      const totalDebited = fromUnits(quote.amountUnits + quote.feeUnits);
      logger.info(
        `[goonpay] Sent ${quote.amount} CC (${trimmedSender} [deposit] -> ${trimmedRecipient} [wallet]) fee=${quote.fee} waived=${quote.feeWaived} entry=${transferEntryId}`,
      );

      return {
        ok: true,
        status: 200,
        fromSource: 'deposit',
        toSource: 'wallet',
        amount: quote.amount,
        fee: quote.fee,
        feeWaived: quote.feeWaived,
        totalDebited,
        transferEntryId,
        feeEntryId: null,
        recipientId: trimmedRecipient,
        recipientName,
        newWalletBalance: null,
        newGoonBankDeposits: updatedSender.total,
        newWithdrawableDeposits: updatedSender.withdrawable,
      };
    }

    // Routes 3 & 4: From Clod Wallet -> Clod Wallet or GoonBank Deposits
    const userClod = createUserClod(decryptedToken);

    let wallets: ClodWallet[];
    try {
      wallets = await userClod.getWallets();
    } catch (error) {
      if (error instanceof ClodApiError && error.status === 401) {
        if (!params.userClodToken) db.deleteEncryptedClodToken(trimmedSender);
        return {
          ok: false,
          status: 401,
          error: "Your Clod connection expired or was revoked. Click 'Connect Clod' in Wallet to reconnect.",
        };
      }
      const status = isTransientClodError(error) ? 503 : 502;
      return {
        ok: false,
        status,
        error: isTransientClodError(error)
          ? 'Clod API is currently unreachable — please try again shortly.'
          : `Failed to verify Clod wallet balance: ${error instanceof Error ? error.message : String(error)}`,
      };
    }

    const senderWallet = wallets.find(
      (w) =>
        (w.owner ?? '').trim().toLowerCase() === senderLockKey &&
        (w.name ?? '').trim().toLowerCase() === 'wallet',
    );
    const balanceUnits =
      senderWallet && typeof senderWallet.balance === 'number' && Number.isFinite(senderWallet.balance)
        ? toUnits(senderWallet.balance)
        : 0;

    if (!senderWallet || balanceUnits < quote.totalUnits) {
      const needMsg = quote.feeWaived
        ? `${formatClod(quote.totalUnits)} CC`
        : `${formatClod(quote.totalUnits)} CC (${formatClod(quote.amountUnits)} + ${formatClod(quote.feeUnits)} fee)`;
      return {
        ok: false,
        status: 422,
        error: `Insufficient Clod wallet balance: need ${needMsg}, have ${formatClod(balanceUnits)} CC.`,
      };
    }

    const recipientWallet = wallets.find(
      (w) =>
        (w.owner ?? '').trim().toLowerCase() === trimmedRecipient.toLowerCase() &&
        (w.name ?? '').trim().toLowerCase() === 'wallet',
    );
    const recipientName = cleanDisplayUsername(
      recipientWallet?.username ?? recipientWallet?.display ?? knownOwners.get(trimmedRecipient),
      trimmedRecipient,
    );

    const transferTarget =
      toSource === 'deposit'
        ? { name: config.bankWalletName, owner: config.bankClodOwner }
        : { name: 'wallet', owner: trimmedRecipient };
    const transferMemo =
      toSource === 'deposit'
        ? cleanNote
          ? `GoonPay: ${cleanNote} [for:${trimmedRecipient}]`
          : `GoonPay [for:${trimmedRecipient}]`
        : cleanNote
          ? `GoonPay: ${cleanNote}`
          : 'GoonPay';

    let transferEntryId: string;
    let latestFromBalance: number | null = null;
    try {
      const transfer1 = await userClod.send({
        from: { name: 'wallet', owner: trimmedSender },
        to: transferTarget,
        amount: quote.amount,
        memo: transferMemo,
      });
      transferEntryId = extractClodEntryId(transfer1);
      if (typeof transfer1.from_balance === 'number' && Number.isFinite(transfer1.from_balance)) {
        latestFromBalance = fromUnits(toUnits(transfer1.from_balance));
      }
      if (toSource === 'deposit') {
        db.ingestIncomingTransfer({
          clodOwner: trimmedRecipient,
          clodEntryId: transferEntryId,
          amount: quote.amount,
          isRepaymentMemo: false,
          createdAt: now,
        });
      }
    } catch (error) {
      if (error instanceof ClodApiError && error.status === 401) {
        if (!params.userClodToken) db.deleteEncryptedClodToken(trimmedSender);
        return {
          ok: false,
          status: 401,
          error: "Your Clod connection expired or was revoked. Click 'Connect Clod' in Wallet to reconnect.",
        };
      }
      const status = isTransientClodError(error) ? 503 : 422;
      return {
        ok: false,
        status,
        error: `GoonPay™ transfer failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }

    let feeEntryId: string | null = null;
    let collectedFeeUnits = 0;
    let feeWarning: string | undefined;

    if (quote.feeUnits > 0) {
      try {
        const transfer2 = await userClod.send({
          from: { name: 'wallet', owner: trimmedSender },
          to: { name: config.bankWalletName, owner: config.bankClodOwner },
          amount: quote.fee,
          memo: 'GoonPay fee',
        });
        feeEntryId = extractClodEntryId(transfer2);
        collectedFeeUnits = quote.feeUnits;
        if (typeof transfer2.from_balance === 'number' && Number.isFinite(transfer2.from_balance)) {
          latestFromBalance = fromUnits(toUnits(transfer2.from_balance));
        }
        db.recordBankRevenueEvent({
          source: 'goonpay_fee',
          amountUnits: quote.feeUnits,
          clodEntryId: feeEntryId,
          detail: `GoonPay fee (${quote.amount} CC transfer)`,
          now,
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        logger.warn(
          `[goonpay] Transfer #${transferEntryId} succeeded (${trimmedSender} -> ${trimmedRecipient}, ${quote.amount}), but fee transfer (${quote.fee}) failed: ${errMsg}`,
        );
        feeWarning = 'Main transfer succeeded, but fee collection encountered a Clod error.';
      }
    }

    db.sqlite
      .prepare(
        `INSERT INTO goonpay_transfers (
          sender_id, recipient_id, from_source, to_source, amount, fee, fee_waived,
          transfer_entry_id, fee_entry_id, memo, created_at
        ) VALUES (?, ?, 'wallet', ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        trimmedSender,
        trimmedRecipient,
        toSource,
        quote.amountUnits,
        collectedFeeUnits,
        quote.feeWaived ? 1 : 0,
        transferEntryId,
        feeEntryId,
        cleanNote || null,
        createdAtIso,
      );

    if (latestFromBalance !== null) {
      const senderDisplay = cleanDisplayUsername(
        senderWallet.display ?? knownOwners.get(trimmedSender) ?? senderUsername,
        trimmedSender,
      );
      db.upsertKnownOwners(
        [{ clodOwner: trimmedSender, displayName: senderDisplay, walletBalance: latestFromBalance }],
        now,
      );
    }

    const updatedSender = db.getBalanceBreakdown(trimmedSender, now);
    const actualFee = fromUnits(collectedFeeUnits);
    const totalDebited = fromUnits(quote.amountUnits + collectedFeeUnits);

    logger.info(
      `[goonpay] Sent ${quote.amount} CC (${trimmedSender} [wallet] -> ${trimmedRecipient} [${toSource}]) fee=${actualFee} waived=${quote.feeWaived} entry=${transferEntryId} feeEntry=${feeEntryId ?? 'none'}`,
    );

    return {
      ok: true,
      status: 200,
      fromSource: 'wallet',
      toSource,
      amount: quote.amount,
      fee: actualFee,
      feeWaived: quote.feeWaived,
      totalDebited,
      transferEntryId,
      feeEntryId,
      recipientId: trimmedRecipient,
      recipientName,
      newWalletBalance: latestFromBalance,
      newGoonBankDeposits: updatedSender.total,
      newWithdrawableDeposits: updatedSender.withdrawable,
      ...(feeWarning ? { feeWarning } : {}),
    };
  } finally {
    inFlightSenders.delete(senderLockKey);
  }
}
