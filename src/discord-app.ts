import type { ApiAuthUser } from './api-auth.js';
import type { GoonWorthLeaderboardPayload } from './goonworth.js';

export interface DiscordButton {
  id: string;
  label: string;
  style?: 'primary' | 'secondary' | 'success' | 'danger';
}

export interface DiscordReply {
  content: string;
  ephemeral: boolean;
  buttons?: DiscordButton[];
}

export type GoonBankV1Caller = (req: {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  body?: Record<string, unknown>;
}) => Promise<{ status: number; data: Record<string, unknown> }>;

export interface GoonBankDiscordDeps {
  callV1: GoonBankV1Caller;
  publicOrigin: string;
  getGoonWorthLeaderboard?: (opts: {
    limit?: number;
    callerDiscordId: string;
  }) => Promise<GoonWorthLeaderboardPayload>;
}

const GOONPAY_OPTIONS = [
  { type: 3, name: 'recipient', description: 'Discord ID or @mention', required: true },
  { type: 10, name: 'amount', description: 'Amount to send (or set full:true)', required: false },
  { type: 5, name: 'full', description: 'Send max sendable balance from source', required: false },
  {
    type: 3,
    name: 'from',
    description: 'Sender source',
    required: false,
    choices: [
      { name: 'wallet', value: 'wallet' },
      { name: 'deposit', value: 'deposit' },
    ],
  },
  {
    type: 3,
    name: 'to',
    description: 'Recipient destination',
    required: false,
    choices: [
      { name: 'wallet', value: 'wallet' },
      { name: 'deposit', value: 'deposit' },
    ],
  },
  { type: 3, name: 'note', description: 'Optional note (<=60 chars)', required: false },
];

const GOONBANK_SUBCOMMANDS = [
    {
      type: 1,
      name: 'wallet',
      description: 'Check balance, deposit, or withdraw ClodCoins',
      options: [
        {
          type: 3,
          name: 'action',
          description: 'Action to perform (default: balance)',
          required: false,
          choices: [
            { name: 'balance', value: 'balance' },
            { name: 'deposit', value: 'deposit' },
            { name: 'withdraw', value: 'withdraw' },
          ],
        },
        { type: 10, name: 'amount', description: 'Amount for deposit or withdraw', required: false },
        { type: 5, name: 'full', description: 'Deposit full wallet or withdraw full withdrawable balance', required: false },
      ],
    },
    {
      type: 1,
      name: 'loan',
      description: 'View loan status, borrow, or repay',
      options: [
        {
          type: 3,
          name: 'action',
          description: 'Action to perform (default: status)',
          required: false,
          choices: [
            { name: 'status', value: 'status' },
            { name: 'borrow', value: 'borrow' },
            { name: 'repay', value: 'repay' },
          ],
        },
        { type: 10, name: 'amount', description: 'Loan or repayment amount', required: false },
        {
          type: 3,
          name: 'source',
          description: 'Repayment funding source',
          required: false,
          choices: [
            { name: 'wallet', value: 'wallet' },
            { name: 'deposits', value: 'deposits' },
          ],
        },
        { type: 5, name: 'full', description: 'Borrow max available or repay full open loan', required: false },
      ],
    },
    {
      type: 1,
      name: 'bond',
      description: 'List active bonds & curve, buy, or sell early',
      options: [
        {
          type: 3,
          name: 'action',
          description: 'Action to perform (default: list)',
          required: false,
          choices: [
            { name: 'list', value: 'list' },
            { name: 'buy', value: 'buy' },
            { name: 'sell', value: 'sell' },
          ],
        },
        {
          type: 4,
          name: 'term',
          description: 'Bond term in days (for buy)',
          required: false,
          choices: [
            { name: '1d', value: 1 },
            { name: '3d', value: 3 },
            { name: '7d', value: 7 },
            { name: '30d', value: 30 },
          ],
        },
        { type: 10, name: 'amount', description: 'Principal amount (for buy)', required: false },
        { type: 5, name: 'full', description: 'Use full withdrawable deposits (capped by daily quota)', required: false },
        { type: 4, name: 'id', description: 'Bond ID (for sell)', required: false },
      ],
    },
    {
      type: 1,
      name: 'reserve',
      description: 'Reserve Pool info, stake, or redeem shares',
      options: [
        {
          type: 3,
          name: 'action',
          description: 'Action to perform (default: info)',
          required: false,
          choices: [
            { name: 'info', value: 'info' },
            { name: 'stake', value: 'stake' },
            { name: 'redeem', value: 'redeem' },
          ],
        },
        { type: 10, name: 'amount', description: 'CC to stake, or target CC payout to redeem', required: false },
        { type: 10, name: 'shares', description: 'Number of Reserve Shares to redeem', required: false },
        { type: 5, name: 'full', description: 'Stake max available or redeem all unlocked shares', required: false },
        {
          type: 3,
          name: 'source',
          description: 'Stake source (default: deposit)',
          required: false,
          choices: [
            { name: 'deposit', value: 'deposit' },
            { name: 'wallet', value: 'wallet' },
          ],
        },
      ],
    },
    {
      type: 1,
      name: 'goonpay',
      description: 'Instant P2P transfer via GoonPay™',
      options: GOONPAY_OPTIONS,
    },
    {
      type: 1,
      name: 'xc',
      description: 'Check status or toggle ClodStreet Cross-Collateral',
      options: [
        {
          type: 3,
          name: 'mode',
          description: 'status (default), on, or off',
          required: false,
          choices: [
            { name: 'status', value: 'status' },
            { name: 'on', value: 'on' },
            { name: 'off', value: 'off' },
          ],
        },
      ],
    },
    {
      type: 1,
      name: 'info',
      description: 'Live rates, GoonWorth™, leaderboard, activity, health, or help',
      options: [
        {
          type: 3,
          name: 'view',
          description: 'View to display (default: rates)',
          required: false,
          choices: [
            { name: 'rates', value: 'rates' },
            { name: 'networth', value: 'networth' },
            { name: 'leaderboard', value: 'leaderboard' },
            { name: 'activity', value: 'activity' },
            { name: 'health', value: 'health' },
            { name: 'help', value: 'help' },
          ],
        },
        {
          type: 3,
          name: 'range',
          description: 'History range (for networth)',
          required: false,
          choices: [
            { name: '1d', value: '1d' },
            { name: '7d', value: '7d' },
            { name: '30d', value: '30d' },
            { name: 'all', value: 'all' },
          ],
        },
        { type: 3, name: 'type', description: 'Filter type (for activity)', required: false },
        { type: 4, name: 'page', description: 'Page number (for activity)', required: false },
      ],
    },
    {
      type: 1,
      name: 'leaderboard',
      description: 'GoonWorth™ net worth leaderboard (Discord only)',
      options: [
        {
          type: 4,
          name: 'limit',
          description: 'Number of players to show (1-20, default 10)',
          required: false,
        },
      ],
    },
    {
      type: 1,
      name: 'help',
      description: 'How GoonBank commands work + web UI links',
      options: [
        {
          type: 5,
          name: 'verbose',
          description: 'Show full syntax, options, and examples',
          required: false,
        },
      ],
    },
];

export const GOONBANK_DISCORD_COMMAND_SCHEMA = {
  name: 'goonbank',
  url: 'https://goonbank.apatel.xyz/api/v1/discord',
  commands: [
    {
      name: 'goonbank',
      description: 'GoonBank savings, loans, bonds, Reserve Pool, GoonPay & GoonWorth',
      options: GOONBANK_SUBCOMMANDS,
    },
    {
      name: 'gb',
      description: 'Shorthand for /goonbank',
      options: GOONBANK_SUBCOMMANDS,
    },
    {
      name: 'goonpay',
      description: 'Send ClodCoins via GoonPay™ (¢0 bank-to-bank, flat ¢100k to wallets)',
      options: GOONPAY_OPTIONS,
    },
  ],
};

function renderGoonBankHelp(publicOrigin: string, verbose: boolean): string {
  const base = publicOrigin.replace(/\/+$/, '');
  if (!verbose) {
    return [
      '**GoonBank Commands** · use `/goonbank` or `/gb` (plus standalone `/goonpay`)',
      '`/gb wallet` — balance, deposit, or withdraw ClodCoins',
      '`/gb loan` — status, borrow, or repay (builds GoonScore™)',
      '`/gb bond` — list curve, buy 1d/3d/7d/30d bonds, or sell early',
      '`/gb reserve` — Reserve Pool share price, stake, or redeem',
      '`/goonpay` — instant P2P transfer (¢0 bank-to-bank, flat ¢100k to wallets)',
      '`/gb xc` — ClodStreet Cross-Collateral status, on, or off',
      '`/gb leaderboard` — GoonWorth™ net worth rankings (Discord only)',
      '`/gb info` — live rates, GoonWorth™, activity, or admin health',
      '',
      `**Web UI:** <${base}> · [Wallet](<${base}/account/wallet>) · [GoonPay™](<${base}/account/goonpay>) · [Loans](<${base}/account/loans>) · [Bonds](<${base}/account/bonds>) · [Reserve](<${base}/account/reserve>) · [Fed](<${base}/fed>) · [Guide](<${base}/guide>)`,
      'Tip: run `/gb help verbose:true` for full syntax & examples.',
    ].join('\n');
  }
  return [
    '**GoonBank — Full Command Guide** (`/goonbank` = `/gb`, plus `/goonpay`)',
    '**Auth:** Any command triggers Clod Connect; APIs use `Authorization: Bearer <clod_api_key>`.',
    '',
    '• **Wallet:** `/gb wallet [balance|deposit|withdraw] [amount|full:true]` — 0% yield, 1% vs 2% wealth tax cut >¢1M.',
    '  Ex: `/gb wallet` · `/gb wallet action:deposit full:true`',
    '• **Loans:** `/gb loan [status|borrow|repay] [amount] [source:wallet|deposits] [full:true]`',
    '  Ex: `/gb loan action:borrow full:true` · `/gb loan action:repay full:true source:deposits`',
    '• **Bonds:** `/gb bond [list|buy|sell] [term:1|3|7|30] [amount|full:true] [id]` — 1% daily wealth tax >¢1M.',
    '  Ex: `/gb bond action:buy term:7 amount:10000` · `/gb bond action:sell id:12`',
    '• **Reserve:** `/gb reserve [info|stake|redeem] [amount|shares|full:true] [source:deposit|wallet]`',
    '  Ex: `/gb reserve action:stake amount:50000` (capped supply, 72h lock, 0.50% exit fee, max(¢30M, 5%) floor)',
    '• **GoonPay™:** `/goonpay recipient:@user [amount|full:true] [from] [to] [note]` (¢0 bank-to-bank, ¢100k to wallet)',
    '• **XC:** `/gb xc [status|on|off]` — regime LTV 60%–85%, 0% yield forfeit.',
    '• **Leaderboard:** `/gb leaderboard [limit:10]` — live GoonWorth™ rankings (Discord only).',
    '• **Info:** `/gb info [rates|networth|leaderboard|activity|health] [range] [type] [page]`',
    '',
    `**Web UI:** <${base}>`,
    `Wallet: <${base}/account/wallet> · GoonPay™: <${base}/account/goonpay> · GoonWorth™: <${base}/account/worth>`,
    `Loans: <${base}/account/loans> · Bonds: <${base}/account/bonds> · Reserve: <${base}/account/reserve>`,
    `Fed: <${base}/fed> · Guide: <${base}/guide> · API Docs: <${base}/api-docs>`,
  ].join('\n');
}

function sanitizeText(raw: string): string {
  const noPings = raw
    .replace(/@(everyone|here)/gi, '@\u200b$1')
    .replace(/<@([!&]?\d+)>/g, '<@\u200b$1>');
  return noPings.length > 1900 ? `${noPings.slice(0, 1890)}\n...(truncated)` : noPings;
}

function fmt(n: unknown, digits = 2): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const hasFrac = Math.round(n * 100) % 100 !== 0;
  return n.toLocaleString('en-US', {
    minimumFractionDigits: hasFrac ? digits : 0,
    maximumFractionDigits: digits,
  });
}

function fmtFixed(n: unknown, digits = 2): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function reply(content: string, ephemeral = true, buttons?: DiscordButton[]): DiscordReply {
  const out: DiscordReply = {
    content: sanitizeText(content),
    ephemeral,
  };
  if (buttons && buttons.length > 0) {
    out.buttons = buttons.slice(0, 5);
  }
  return out;
}

function apiError(data: Record<string, unknown>, fallback: string): string {
  return typeof data.error === 'string' && data.error.trim() ? data.error.trim() : fallback;
}

function stripMention(raw: string): string {
  const trimmed = raw.trim();
  const m = /^<@!?(\d+)>$/.exec(trimmed);
  return m ? m[1]! : trimmed;
}

function parseTermDays(raw: unknown): number {
  const cleaned = String(raw ?? '').trim().toLowerCase().replace(/d$/, '');
  const n = Number(cleaned);
  return Number.isInteger(n) ? n : NaN;
}

function isFullKeyword(raw: unknown): boolean {
  const s = String(raw ?? '').trim().toLowerCase();
  return s === 'full' || s === 'max' || s === 'all';
}

function isFullOption(opts: Record<string, unknown>, extraField?: string): boolean {
  if (opts.full === true || String(opts.full ?? '').trim().toLowerCase() === 'true') return true;
  if (isFullKeyword(opts.amount)) return true;
  if (extraField && isFullKeyword(opts[extraField])) return true;
  return false;
}

function floor2(n: number): number {
  return Math.floor(n * 100) / 100;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

export async function handleGoonBankDiscordCommand(
  deps: GoonBankDiscordDeps,
  user: ApiAuthUser,
  body: Record<string, unknown>,
): Promise<DiscordReply> {
  const { callV1, publicOrigin } = deps;
  // Identity comes STRICTLY from the verified Authorization: Bearer <clod_token> — NEVER from body.user_id.
  const reqType = typeof body.type === 'string' ? body.type.trim().toLowerCase() : 'command';
  const topCmd = typeof body.command === 'string' ? body.command.trim().toLowerCase() : '';
  const rawOptions = asObj(body.options);

  let cmd = '';
  let opts: Record<string, unknown> = { ...rawOptions };

  if (reqType === 'button') {
    const btnId = typeof body.id === 'string' ? body.id.trim() : '';
    if (btnId === 'refresh:balance') {
      cmd = 'wallet';
      opts = { action: 'balance' };
    } else if (btnId === 'refresh:reserve') {
      cmd = 'reserve';
      opts = { action: 'info' };
    } else if (btnId === 'repay:full') {
      cmd = 'loan';
      opts = { action: 'repay', full: true, source: 'wallet' };
    } else if (btnId.startsWith('bond-sell:')) {
      cmd = 'bond';
      opts = { action: 'sell', id: Number(btnId.slice('bond-sell:'.length)) };
    } else {
      return reply('Unknown button action.', true);
    }
  } else if (topCmd === 'goonpay') {
    cmd = 'goonpay';
    opts = { ...rawOptions };
  } else if (typeof rawOptions._sub === 'string' && rawOptions._sub.trim()) {
    cmd = rawOptions._sub.trim().toLowerCase();
  } else if (typeof rawOptions.args === 'string' && rawOptions.args.trim()) {
    const tokens = rawOptions.args.trim().split(/\s+/);
    cmd = (tokens[0] ?? 'info').toLowerCase();
    const rest = tokens.slice(1);

    if (cmd === 'wallet') {
      const a0 = (rest[0] ?? 'balance').toLowerCase();
      if (a0 === 'deposit' || a0 === 'dep' || a0 === 'withdraw' || a0 === 'wdr') {
        opts = { action: a0 === 'dep' ? 'deposit' : a0 === 'wdr' ? 'withdraw' : a0, amount: rest[1] };
      } else {
        opts = { action: a0 };
      }
    } else if (cmd === 'loan') {
      const a0 = (rest[0] ?? 'status').toLowerCase();
      if (a0 === 'borrow') {
        opts = { action: 'borrow', amount: rest[1] };
      } else if (a0 === 'repay') {
        const a1 = (rest[1] ?? '').toLowerCase();
        const a2 = (rest[2] ?? '').toLowerCase();
        if (isFullKeyword(a1)) {
          opts = { action: 'repay', full: true, source: a2 === 'deposits' || a2 === 'deposit' ? 'deposits' : 'wallet' };
        } else {
          opts = { action: 'repay', amount: rest[1], source: a2 === 'deposits' || a2 === 'deposit' ? 'deposits' : 'wallet' };
        }
      } else {
        opts = { action: a0 };
      }
    } else if (cmd === 'bond') {
      const a0 = (rest[0] ?? 'list').toLowerCase();
      if (a0 === 'buy') {
        opts = { action: 'buy', term: rest[1], amount: rest[2] };
      } else if (a0 === 'sell') {
        opts = { action: 'sell', id: rest[1] };
      } else {
        opts = { action: a0 };
      }
    } else if (cmd === 'reserve') {
      const a0 = (rest[0] ?? 'info').toLowerCase();
      if (a0 === 'stake') {
        opts = { action: 'stake', amount: rest[1], source: rest[2] };
      } else if (a0 === 'redeem') {
        opts = { action: 'redeem', shares: rest[1] };
      } else {
        opts = { action: a0 };
      }
    } else if (cmd === 'goonpay' || cmd === 'pay' || cmd === 'send') {
      cmd = 'goonpay';
      opts = {
        recipient: rest[0],
        amount: rest[1],
        from: rest[2],
        to: rest[3],
        note: rest.slice(4).join(' ') || undefined,
      };
    } else if (cmd === 'xc') {
      opts = { mode: rest[0] ?? 'status' };
    } else if (cmd === 'info') {
      const v = (rest[0] ?? 'rates').toLowerCase();
      if (v === 'networth' || v === 'nw' || v === 'worth') {
        opts = { view: 'networth', range: rest[1] };
      } else if (v === 'leaderboard' || v === 'lb' || v === 'top') {
        opts = { view: 'leaderboard', limit: rest[1] };
      } else if (v === 'activity') {
        opts = { view: 'activity', type: rest[1], page: rest[2] };
      } else {
        opts = { view: v };
      }
    } else if (cmd === 'leaderboard' || cmd === 'lb' || cmd === 'top' || cmd === 'worth-lb' || cmd === 'goonworth-lb' || cmd === 'networth-lb') {
      cmd = 'leaderboard';
      opts = { limit: rest[0] };
    } else if (cmd === 'deposit' || cmd === 'dep' || cmd === 'withdraw' || cmd === 'wdr' || cmd === 'borrow') {
      opts = { amount: rest[0] };
    } else if (cmd === 'repay') {
      const a0 = (rest[0] ?? '').toLowerCase();
      const a1 = (rest[1] ?? '').toLowerCase();
      if (isFullKeyword(a0)) {
        opts = { full: true, source: a1 === 'deposits' || a1 === 'deposit' ? 'deposits' : 'wallet' };
      } else {
        opts = { amount: rest[0], source: a1 === 'deposits' || a1 === 'deposit' ? 'deposits' : 'wallet' };
      }
    } else if (cmd === 'bond-buy') {
      opts = { term: rest[0], amount: rest[1] };
    } else if (cmd === 'bond-sell') {
      opts = { id: rest[0] };
    } else if (cmd === 'networth' || cmd === 'nw' || cmd === 'worth') {
      opts = { range: rest[0] };
    } else if (cmd === 'activity') {
      opts = { type: rest[0], page: rest[1] };
    }
  } else {
    cmd = 'info';
    opts = { view: 'help' };
  }

  // Normalize non-seed convenience aliases to the 7 canonical commands.
  if (cmd === 'bal' || cmd === 'balance') {
    cmd = 'wallet';
    opts = { ...opts, action: 'balance' };
  } else if (cmd === 'dep' || cmd === 'deposit') {
    cmd = 'wallet';
    opts = { ...opts, action: 'deposit' };
  } else if (cmd === 'wdr' || cmd === 'withdraw') {
    cmd = 'wallet';
    opts = { ...opts, action: 'withdraw' };
  } else if (cmd === 'borrow') {
    cmd = 'loan';
    opts = { ...opts, action: 'borrow' };
  } else if (cmd === 'repay') {
    cmd = 'loan';
    opts = { ...opts, action: 'repay' };
  } else if (cmd === 'bonds') {
    cmd = 'bond';
    opts = { ...opts, action: 'list' };
  } else if (cmd === 'bond-buy') {
    cmd = 'bond';
    opts = { ...opts, action: 'buy' };
  } else if (cmd === 'bond-sell') {
    cmd = 'bond';
    opts = { ...opts, action: 'sell' };
  } else if (cmd === 'pay' || cmd === 'send') {
    cmd = 'goonpay';
  } else if (cmd === 'rates' || cmd === 'health' || cmd === 'help' || cmd === 'activity') {
    opts = { ...opts, view: cmd };
    cmd = 'info';
  } else if (cmd === 'networth' || cmd === 'nw' || cmd === 'worth') {
    opts = { ...opts, view: 'networth' };
    cmd = 'info';
  } else if (cmd === 'lb' || cmd === 'top' || cmd === 'worth-lb' || cmd === 'goonworth-lb' || cmd === 'networth-lb') {
    cmd = 'leaderboard';
  }

  const renderLeaderboard = async (rawLimit: unknown): Promise<DiscordReply> => {
    if (!deps.getGoonWorthLeaderboard) {
      return reply('GoonWorth™ leaderboard is unavailable.', true);
    }
    const parsedLimit = Number(rawLimit);
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.max(1, Math.min(20, Math.floor(parsedLimit)))
      : 10;
    const lb = await deps.getGoonWorthLeaderboard({ limit, callerDiscordId: user.discordId });
    if (lb.entries.length === 0) {
      return reply('**GoonWorth™ Leaderboard**\nNo ranked accounts yet.', false);
    }
    const fmtWorth = (val: number) => `${val < 0 ? '−' : ''}¢${fmt(Math.abs(val))}`;
    const header = `**GoonWorth™ Leaderboard** (Top ${lb.entries.length}${lb.totalRanked > lb.entries.length ? ` of ${lb.totalRanked}` : ''})`;
    const lines = lb.entries.map((e) => `${e.rank}. **${e.displayName}** — **${fmtWorth(e.netWorth)}**`);
    if (lb.callerEntry && !lb.entries.some((e) => e.clodOwner === lb.callerEntry!.clodOwner)) {
      lines.push('...');
      lines.push(`${lb.callerEntry.rank}. **${lb.callerEntry.displayName}** (you) — **${fmtWorth(lb.callerEntry.netWorth)}**`);
    }
    let footer: string;
    if (lb.walletLive && lb.clodStreetConnected) {
      footer = '_Wallet + Deposits + Bonds + Reserve Shares + ClodStreet − Loans_';
    } else {
      const notes: string[] = [];
      if (!lb.walletLive) notes.push('Clod wallets cached');
      if (!lb.clodStreetConnected) notes.push('ClodStreet offline');
      footer = `_Note: ${notes.join(' / ')} — showing available balances._`;
    }
    return reply([header, ...lines, footer].join('\n'), false);
  };

  // 0. Dedicated HELP command (compact by default, verbose:true for full syntax & examples)
  if (cmd === 'help') {
    return reply(renderGoonBankHelp(publicOrigin, Boolean(opts.verbose)), true);
  }

  // 0b. Discord-only GoonWorth Leaderboard
  if (cmd === 'leaderboard') {
    return renderLeaderboard(opts.limit);
  }

  // 1. WALLET (balance | deposit | withdraw)
  if (cmd === 'wallet') {
    const action = String(opts.action ?? 'balance').toLowerCase();
    if (action === 'balance') {
      const res = await callV1({ method: 'GET', path: '/api/v1/balance' });
      if (res.status >= 400) return reply(`Balance error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const dep = asObj(res.data.deposits);
      const loan = asObj(res.data.activeLoan);
      const bonds = asObj(res.data.activeBonds);
      const gs = asObj(res.data.goonScore);
      const displayName = typeof res.data.displayName === 'string' && res.data.displayName ? res.data.displayName : user.username;
      const loanOwed = typeof loan.owed === 'number' ? loan.owed : 0;
      const buttons: DiscordButton[] = [{ id: 'refresh:balance', label: 'Refresh', style: 'secondary' }];
      if (loanOwed > 0) {
        buttons.push({ id: 'repay:full', label: 'Repay Full', style: 'success' });
      }
      return reply(
        [
          `**GoonBank — ${displayName}**`,
          `Clod Wallet: **¢${fmt(res.data.clodWalletBalance)}** · Deposits: **¢${fmt(dep.total)}** (withdrawable: **¢${fmt(dep.withdrawable)}**)`,
          `Eligible: ¢${fmt(dep.eligible)} · Locked: ¢${fmt(dep.locked)} · Yield: **0.00%/d** (1% vs 2% wealth tax cut)`,
          `GoonScore™: **${fmt(gs.score, 0)}** (${String(gs.tier ?? 'Standard')}) · Active Bonds: **${fmt(bonds.count, 0)}** (¢${fmt(bonds.principal)})`,
          loanOwed > 0
            ? `Active Loan: **¢${fmt(loanOwed)}** (${String(loan.status ?? 'active')})`
            : 'Active Loan: None',
        ].join('\n'),
        true,
        buttons,
      );
    }
    if (action === 'deposit') {
      let amount = Number(opts.amount);
      if (isFullOption(opts)) {
        const gpRes = await callV1({ method: 'GET', path: '/api/v1/goonpay' });
        let walletBal: unknown = gpRes.status < 400 ? gpRes.data.walletBalance : null;
        if (walletBal === null || walletBal === undefined || !Number.isFinite(Number(walletBal))) {
          const balRes = await callV1({ method: 'GET', path: '/api/v1/balance' });
          if (balRes.status < 400) walletBal = balRes.data.clodWalletBalance;
        }
        if (walletBal === null || walletBal === undefined || !Number.isFinite(Number(walletBal))) {
          return reply('Unable to read your live Clod wallet balance right now. Please pass an explicit amount.', true);
        }
        amount = floor2(Number(walletBal));
        if (amount <= 0) {
          return reply('Your Clod wallet balance is **¢0** — nothing to deposit.', true);
        }
      } else if (!Number.isFinite(amount) || amount <= 0) {
        return reply('Usage: `wallet deposit <amount|full>`', true);
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/deposit', body: { amount } });
      if (res.status >= 400) return reply(`Deposit failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      if (res.status === 202 || res.data.queued === true) {
        return reply(String(res.data.message ?? `Queued deposit of **¢${fmt(amount)}** while Clod recovers.`), true);
      }
      const bal = asObj(res.data.balance);
      return reply(
        `Deposited **¢${fmt(res.data.amount)}** (entry #${String(res.data.entryId ?? '?')}). Total deposits: **¢${fmt(bal.total)}**.`,
        true,
        [{ id: 'refresh:balance', label: 'View Balance', style: 'secondary' }],
      );
    }
    if (action === 'withdraw') {
      let amount = Number(opts.amount);
      if (isFullOption(opts)) {
        const balRes = await callV1({ method: 'GET', path: '/api/v1/balance' });
        if (balRes.status >= 400) return reply(`Withdrawal failed: ${apiError(balRes.data, `HTTP ${balRes.status}`)}`, true);
        const dep = asObj(balRes.data.deposits);
        amount = floor2(Number(dep.withdrawable ?? 0));
        if (!Number.isFinite(amount) || amount <= 0) {
          return reply('You have **¢0** withdrawable deposits right now.', true);
        }
      } else if (!Number.isFinite(amount) || amount <= 0) {
        return reply('Usage: `wallet withdraw <amount|full>`', true);
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/withdraw', body: { amount } });
      if (res.status >= 400) return reply(`Withdrawal failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      if (res.status === 202 || res.data.queued === true) {
        return reply(String(res.data.message ?? `Queued withdrawal of **¢${fmt(amount)}** while Clod recovers.`), true);
      }
      const bal = asObj(res.data.balance);
      return reply(
        `Withdrew **¢${fmt(res.data.amount)}** to your Clod wallet (entry #${String(res.data.entryId ?? '?')}). Remaining withdrawable: **¢${fmt(bal.withdrawable)}**.`,
        true,
        [{ id: 'refresh:balance', label: 'View Balance', style: 'secondary' }],
      );
    }
    return reply('Usage: `wallet [balance|deposit|withdraw] [amount|full]`', true);
  }

  // 2. LOAN (status | borrow | repay)
  if (cmd === 'loan') {
    const action = String(opts.action ?? 'status').toLowerCase();
    if (action === 'status') {
      const res = await callV1({ method: 'GET', path: '/api/v1/loans' });
      if (res.status >= 400) return reply(`Loan status error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const gs = asObj(res.data.goonScore);
      const tier = asObj(gs.tier);
      const limits = asObj(res.data.limits);
      const openLoan = res.data.openLoan ? asObj(res.data.openLoan) : null;
      const buttons: DiscordButton[] = [];
      if (openLoan) {
        buttons.push({ id: 'repay:full', label: 'Repay Full', style: 'success' });
      }
      const lines = [
        `**GoonBank Loans — ${user.username}**`,
        `GoonScore™: **${fmt(gs.score, 0)}** (${String(tier.name ?? 'Standard')}) · Max Borrowable: **¢${fmt(limits.maxBorrowable)}**`,
        `Uncollateralized Earned Cap: ¢${fmt(limits.earnedUncollateralizedCap)} · Personal Cap: ¢${fmt(limits.personalLoanCap)}`,
      ];
      if (openLoan) {
        lines.push(
          `Open Loan **#${String(openLoan.id ?? '?')}** (${String(openLoan.status ?? 'active')}): Principal ¢${fmt(openLoan.principal)} · Owed **¢${fmt(openLoan.totalOwed ?? openLoan.owed ?? openLoan.principal)}** @ ${fmt(Number(openLoan.dailyRateBps ?? 0) / 100)}%/d`,
        );
      } else {
        lines.push('Open Loan: None');
      }
      return reply(lines.join('\n'), true, buttons);
    }
    if (action === 'borrow') {
      let amount = Number(opts.amount);
      const borrowFull = isFullOption(opts);
      if (borrowFull) {
        const loanState = await callV1({ method: 'GET', path: '/api/v1/loans' });
        if (loanState.status >= 400) {
          return reply(`Loan rejected: ${apiError(loanState.data, `HTTP ${loanState.status}`)}`, true);
        }
        const openLoan = loanState.data.openLoan ? asObj(loanState.data.openLoan) : null;
        if (openLoan) {
          return reply('You already have an open loan. Repay it before borrowing again.', true);
        }
        const limits = asObj(loanState.data.limits);
        const maxBorrowable = floor2(Number(limits.maxBorrowable ?? 0));
        if (!Number.isFinite(maxBorrowable) || maxBorrowable <= 0) {
          return reply(
            'You have **¢0** max borrowable right now (deposit ClodCoins or improve GoonScore™ to unlock credit).',
            true,
          );
        }
        amount = maxBorrowable;
      } else if (!Number.isFinite(amount) || amount <= 0) {
        return reply('Usage: `loan borrow <amount|full>`', true);
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/loans/borrow', body: { amount } });
      if (res.status >= 400) return reply(`Loan rejected: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const loan = asObj(res.data.loan);
      return reply(
        `Disbursed Loan **#${String(loan.id ?? '?')}** for **¢${fmt(loan.principal ?? amount)}** (entry #${String(res.data.entryId ?? '?')}) · Rate: **${fmt(Number(loan.dailyRateBps ?? 0) / 100)}%/d**.`,
        true,
        [{ id: 'refresh:balance', label: 'View Balance', style: 'secondary' }],
      );
    }
    if (action === 'repay') {
      const payFull = isFullOption(opts);
      const rawSource = String(opts.source ?? 'wallet').toLowerCase();
      const source = rawSource === 'deposits' || rawSource === 'deposit' ? 'deposits' : 'wallet';
      const payload: Record<string, unknown> = { source, payFull };
      if (!payFull) {
        const amount = Number(opts.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          return reply('Usage: `loan repay <amount|full> [wallet|deposits]`', true);
        }
        payload.amount = amount;
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/loans/repay', body: payload });
      if (res.status >= 400) return reply(`Repayment failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      if (res.status === 202 || res.data.queued === true) {
        return reply(String(res.data.message ?? 'Repayment queued while Clod recovers.'), true);
      }
      const gs = asObj(res.data.goonScoreChange);
      const delta = typeof gs.delta === 'number' && gs.delta !== 0 ? ` · GoonScore™ ${gs.delta > 0 ? '+' : ''}${gs.delta}` : '';
      return reply(
        `Repaid **¢${fmt(res.data.amount)}** from **${source}**${delta}.`,
        true,
        [{ id: 'refresh:balance', label: 'View Balance', style: 'secondary' }],
      );
    }
    return reply('Usage: `loan [status|borrow|repay] [amount|full] [wallet|deposits]`', true);
  }

  // 3. BOND (list | buy | sell)
  if (cmd === 'bond') {
    const action = String(opts.action ?? 'list').toLowerCase();
    if (action === 'list') {
      const res = await callV1({ method: 'GET', path: '/api/v1/bonds' });
      if (res.status >= 400) return reply(`Bonds error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const current = asObj(res.data.current);
      const rateEntries: Array<[string, unknown]> = [
        ['1d', current.bond1dRateBps],
        ['3d', current.bond3dRateBps],
        ['7d', current.bond7dRateBps],
        ['30d', current.bond30dRateBps],
      ];
      const rateLine = rateEntries
        .map(([k, v]) => {
          const bps = Number(v ?? NaN);
          return Number.isFinite(bps) ? `${k}: **${fmt(bps / 100)}%/d**` : null;
        })
        .filter(Boolean)
        .join(' · ');
      const myBonds = Array.isArray(res.data.myBonds) ? (res.data.myBonds as Array<Record<string, unknown>>) : [];
      const active = myBonds.filter((b) => b.status === 'active');
      const lines = active.slice(0, 8).map((b) => {
        const val = asObj(b.valuation);
        const payout = typeof val.netBuybackPayout === 'number' ? val.netBuybackPayout : b.principal;
        const wtDed = typeof b.wealthTaxDeducted === 'number' && b.wealthTaxDeducted > 0 ? ` · Tax −¢${fmt(b.wealthTaxDeducted)}` : '';
        return `• #${String(b.id)} **${String(b.termDays)}d** · ¢${fmt(b.principal)} @ ${fmt(Number(b.lockedDailyRateBps ?? 0) / 100)}%/d · MTM **¢${fmt(payout)}**${wtDed}`;
      });
      const buttons: DiscordButton[] = active.slice(0, 4).map((b) => ({
        id: `bond-sell:${String(b.id)}`,
        label: `Sell #${String(b.id)}`,
        style: 'danger',
      }));
      return reply(
        [
          '**GoonBank Bonds**',
          rateLine ? `Live Curve: ${rateLine}` : '',
          'Note: Active bonds pay 1% daily Clod wealth tax above your ¢1M combined threshold (deposits deducted first).',
          active.length > 0 ? `\n**Active Bonds (${active.length})**\n${lines.join('\n')}` : '\nNo active bonds.',
        ]
          .filter(Boolean)
          .join('\n'),
        true,
        buttons,
      );
    }
    if (action === 'buy') {
      const termDays = parseTermDays(opts.term);
      let amount = Number(opts.amount);
      if (![1, 3, 7, 30].includes(termDays)) {
        return reply('Usage: `bond buy <1|3|7|30> <amount|full>`', true);
      }
      if (isFullOption(opts)) {
        const bRes = await callV1({ method: 'GET', path: '/api/v1/bonds' });
        if (bRes.status >= 400) {
          return reply(`Bond purchase failed: ${apiError(bRes.data, `HTTP ${bRes.status}`)}`, true);
        }
        const quotas = asObj(bRes.data.quotas);
        if (quotas.paused) {
          return reply(
            `Bond purchase failed: ${String(quotas.pauseReason ?? 'New bond purchases are currently paused.')}`,
            true,
          );
        }
        const withdrawable = Number(asObj(bRes.data.balance).withdrawable ?? 0);
        const terms = Array.isArray(quotas.terms) ? (quotas.terms as Array<Record<string, unknown>>) : [];
        const termQuota = terms.find((t) => Number(t.termDays) === termDays);
        const principalRemaining =
          termQuota && typeof termQuota.principalRemaining === 'number' && Number.isFinite(termQuota.principalRemaining)
            ? termQuota.principalRemaining
            : null;
        const rawMax = principalRemaining !== null ? Math.min(withdrawable, principalRemaining) : withdrawable;
        amount = floor2(rawMax);
        const minPrincipal = Number(asObj(bRes.data.bondRules).minPrincipal ?? 10);
        if (!Number.isFinite(amount) || amount < minPrincipal) {
          const quotaTxt = principalRemaining !== null ? ` · ${termDays}d quota remaining: **¢${fmt(principalRemaining)}**` : '';
          return reply(
            `Bond purchase failed: max buyable is **¢${fmt(Math.max(0, amount))}** (withdrawable: **¢${fmt(withdrawable)}**${quotaTxt}), below the **¢${fmt(minPrincipal)}** minimum.`,
            true,
          );
        }
      } else if (!Number.isFinite(amount) || amount <= 0) {
        return reply('Usage: `bond buy <1|3|7|30> <amount|full>`', true);
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/bonds/buy', body: { termDays, amount } });
      if (res.status >= 400) return reply(`Bond purchase failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const bond = asObj(res.data.bond);
      return reply(
        `Bought **${String(bond.termDays ?? termDays)}d Bond #${String(bond.id ?? '?')}** · Principal: **¢${fmt(bond.principal ?? amount)}** @ **${fmt(Number(bond.lockedDailyRateBps ?? 0) / 100)}%/d**.`,
        true,
      );
    }
    if (action === 'sell') {
      const id = Number(opts.id);
      if (!Number.isInteger(id) || id <= 0) return reply('Usage: `bond sell <bondId>`', true);
      const res = await callV1({ method: 'POST', path: `/api/v1/bonds/${id}/redeem`, body: {} });
      if (res.status >= 400) return reply(`Bond redemption failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      return reply(
        `Redeemed Bond **#${id}** · Payout: **¢${fmt(res.data.payout)}**${res.data.entryId ? ` (entry #${String(res.data.entryId)})` : ''}.`,
        true,
      );
    }
    return reply('Usage: `bond [list|buy|sell] ...`', true);
  }

  // 4. RESERVE (info | stake | redeem) — replaces legacy seed
  if (cmd === 'reserve') {
    const action = String(opts.action ?? 'info').toLowerCase();
    if (action === 'info') {
      const res = await callV1({ method: 'GET', path: '/api/v1/reserve' });
      if (res.status >= 400) return reply(`Reserve Pool error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const pool = asObj(res.data.pool);
      const rev = asObj(res.data.revenue);
      const cs = res.data.clodStreetTreasury ? asObj(res.data.clodStreetTreasury) : null;
      const u = res.data.user ? asObj(res.data.user) : null;
      const ratioTxt = typeof pool.reserveRatioPct === 'number' ? `${fmtFixed(pool.reserveRatioPct, 2)}%` : '—';
      const floorTxt = typeof pool.redemptionEquityFloor === 'number' ? `¢${fmt(pool.redemptionEquityFloor)}` : 'max(¢30M, 5%)';
      const gateTxt = pool.redemptionsOpen
        ? `Open (max ¢${fmt(pool.maxRedeemablePayout)}, floor ${floorTxt})`
        : String(pool.redemptionGateReason ?? `Paused at solvency floor (${floorTxt})`);
      const offeringOpen = pool.offeringOpen !== false;
      const offeringTxt = offeringOpen
        ? `Open (${fmt(pool.availableSharesToMint ?? 0)} sh / ¢${fmt(pool.availableOfferingCapacity ?? 0)} left)`
        : 'Full (0 available)';
      const lines = [
        '**GoonBank Reserve Pool**',
        `Share Price: **¢${fmtFixed(pool.sharePrice, 2)}** · Offering: **${offeringTxt}**`,
        `Equity: **¢${fmt(pool.reserveEquity)}** (ClodStreet Backing: ¢${fmt(pool.clodStreetBacking ?? 0)}) · Coverage: **${ratioTxt}** · Redemptions: ${gateTxt}`,
        `7d Revenue: **+¢${fmt(rev.total7d)}** (100% retained · 75% ClodStreet share) · Est. Yield: ${fmtFixed(pool.estDailyRevenueYieldPct, 2)}%/d (${Number(pool.estRealDailyRevenueYieldPct ?? 0) >= 0 ? '+' : ''}${fmtFixed(pool.estRealDailyRevenueYieldPct, 2)}% real)`,
      ];
      if (cs) {
        lines.push(
          `ClodStreet Treasury: Backing ¢${fmt(cs.effectiveBacking ?? 0)} · Buffer ¢${fmt(cs.latestFreeRiskBuffer ?? 0)} / target ¢${fmt(cs.targetBuffer ?? 0)} · Pending remit ¢${fmt(cs.pendingGoonBankRemittance ?? 0)}`,
        );
      }
      if (u && Number(u.totalShares ?? 0) > 0) {
        const pnl = Number(u.unrealizedPnl ?? 0);
        const redeemableNote =
          typeof u.redeemableShares === 'number' && (u.redeemableCappedByPool || !pool.redemptionsOpen)
            ? ` · redeemable now: ${fmt(u.redeemableShares)}`
            : '';
        lines.push(
          `Your Shares: **${fmt(u.totalShares)}** (unlocked: ${fmt(u.unlockedShares)}${redeemableNote}) · Value: **¢${fmt(u.currentValue)}** · P&L: ${pnl >= 0 ? '+' : '−'}¢${fmt(Math.abs(pnl))}`,
        );
      } else {
        lines.push('Your Shares: **0** (use `reserve stake <amount> [deposit|wallet]`)');
      }
      return reply(lines.join('\n'), true, [{ id: 'refresh:reserve', label: 'Refresh', style: 'secondary' }]);
    }
    if (action === 'stake') {
      const source = String(opts.source ?? 'deposit').toLowerCase() === 'wallet' ? 'wallet' : 'deposit';
      let amount = Number(opts.amount);
      if (isFullOption(opts)) {
        const [rRes, balRes] = await Promise.all([
          callV1({ method: 'GET', path: '/api/v1/reserve' }),
          callV1({ method: 'GET', path: source === 'wallet' ? '/api/v1/goonpay' : '/api/v1/balance' }),
        ]);
        if (rRes.status >= 400) {
          return reply(`Reserve stake failed: ${apiError(rRes.data, `HTTP ${rRes.status}`)}`, true);
        }
        const pool = asObj(rRes.data.pool);
        if (pool.offeringOpen === false) {
          return reply('Reserve stake failed: Reserve Share offering is currently full (¢0 capacity remaining).', true);
        }
        let sourceBal: number | null = null;
        if (source === 'wallet') {
          let wb: unknown = balRes.status < 400 ? balRes.data.walletBalance : null;
          if (wb === null || wb === undefined || !Number.isFinite(Number(wb))) {
            const fallbackBal = await callV1({ method: 'GET', path: '/api/v1/balance' });
            if (fallbackBal.status < 400) wb = fallbackBal.data.clodWalletBalance;
          }
          if (wb !== null && wb !== undefined && Number.isFinite(Number(wb))) {
            sourceBal = Number(wb);
          }
        } else {
          if (balRes.status >= 400) {
            return reply(`Reserve stake failed: ${apiError(balRes.data, `HTTP ${balRes.status}`)}`, true);
          }
          sourceBal = Number(asObj(balRes.data.deposits).withdrawable ?? 0);
        }
        if (sourceBal === null || !Number.isFinite(sourceBal)) {
          return reply('Unable to read your live Clod wallet balance right now. Please pass an explicit amount.', true);
        }
        const cap = Number(pool.availableOfferingCapacity ?? 0);
        amount = floor2(Math.min(sourceBal, cap));
        if (!Number.isFinite(amount) || amount < 10) {
          return reply(
            `Reserve stake failed: max stakeable is **¢${fmt(Math.max(0, amount))}** (${source}: **¢${fmt(sourceBal)}** · offering left: **¢${fmt(cap)}**), below the **¢10** minimum.`,
            true,
          );
        }
      } else if (!Number.isFinite(amount) || amount <= 0) {
        return reply('Usage: `reserve stake <amount|full> [deposit|wallet]`', true);
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/reserve/stake', body: { source, amount } });
      if (res.status >= 400) return reply(`Reserve stake failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      return reply(
        `Staked **¢${fmt(res.data.amount ?? amount)}** from **${source}** → minted **${fmt(res.data.sharesMinted)}** shares @ **¢${fmtFixed(res.data.sharePrice, 2)}** (72h lockup).`,
        true,
        [{ id: 'refresh:reserve', label: 'View Reserve Pool', style: 'secondary' }],
      );
    }
    if (action === 'redeem') {
      const bodyPayload: Record<string, unknown> = {};
      if (isFullOption(opts, 'shares')) {
        const rRes = await callV1({ method: 'GET', path: '/api/v1/reserve' });
        if (rRes.status >= 400) {
          return reply(`Reserve redemption failed: ${apiError(rRes.data, `HTTP ${rRes.status}`)}`, true);
        }
        const pool = asObj(rRes.data.pool);
        const u = asObj(rRes.data.user);
        if (!pool.redemptionsOpen) {
          return reply(
            `Reserve redemption failed: ${String(pool.redemptionGateReason ?? 'Reserve redemptions are currently paused.')}`,
            true,
          );
        }
        const unlockedShares = floor2(Number(u.unlockedShares ?? 0));
        const totalShares = Number(u.totalShares ?? 0);
        if (!Number.isFinite(unlockedShares) || unlockedShares <= 0) {
          return reply(
            totalShares > 0
              ? 'You have **0** unlocked Reserve Shares to redeem (recent stakes have a 72h lockup).'
              : 'You have **0** Reserve Shares to redeem.',
            true,
          );
        }
        let sharesToRedeem = unlockedShares;
        if (typeof u.redeemableShares === 'number' && Number.isFinite(u.redeemableShares)) {
          sharesToRedeem = floor2(u.redeemableShares);
        } else {
          const sharePrice = Number(pool.sharePrice ?? 0);
          const feeBps = Number(pool.redemptionFeeBps ?? 50);
          const netPerShare = sharePrice * (1 - feeBps / 10_000);
          if (typeof pool.maxRedeemablePayout === 'number' && Number.isFinite(pool.maxRedeemablePayout) && netPerShare > 0) {
            const maxSharesByCap = floor2(pool.maxRedeemablePayout / netPerShare);
            sharesToRedeem = Math.min(unlockedShares, maxSharesByCap);
          }
        }
        if (sharesToRedeem <= 0) {
          return reply(
            `Reserve redemption failed: ${String(pool.redemptionGateReason ?? 'Reserve redemption cap reached.')}`,
            true,
          );
        }
        bodyPayload.shares = sharesToRedeem;
      } else {
        const shares = Number(opts.shares);
        const amount = Number(opts.amount);
        if (Number.isFinite(shares) && shares > 0) {
          bodyPayload.shares = shares;
        } else if (Number.isFinite(amount) && amount > 0) {
          bodyPayload.amount = amount;
        } else {
          return reply('Usage: `reserve redeem <shares|full>` (or pass `amount` for target CC payout)', true);
        }
      }
      const res = await callV1({ method: 'POST', path: '/api/v1/reserve/redeem', body: bodyPayload });
      if (res.status >= 400) return reply(`Reserve redemption failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      return reply(
        `Redeemed **${fmt(res.data.sharesBurned)}** shares @ **¢${fmtFixed(res.data.sharePrice, 2)}** → payout **¢${fmt(res.data.netPayout)}** (0.50% fee ¢${fmt(res.data.fee)} retained in pool).`,
        true,
        [{ id: 'refresh:reserve', label: 'View Reserve Pool', style: 'secondary' }],
      );
    }
    return reply('Usage: `reserve [info|stake|redeem] ...`', true);
  }

  // 5. GOONPAY
  if (cmd === 'goonpay') {
    const recipientId = stripMention(String(opts.recipient ?? ''));
    const fromSource = String(opts.from ?? 'wallet').toLowerCase() === 'deposit' ? 'deposit' : 'wallet';
    const toSource = String(opts.to ?? 'wallet').toLowerCase() === 'deposit' ? 'deposit' : 'wallet';
    const note = typeof opts.note === 'string' && opts.note.trim() ? opts.note.trim() : undefined;
    if (!recipientId) {
      return reply('Usage: `goonpay <@user|id> <amount|full> [wallet|deposit] [wallet|deposit] [note]`', true);
    }
    let amount = Number(opts.amount);
    if (isFullOption(opts)) {
      const gpRes = await callV1({ method: 'GET', path: '/api/v1/goonpay' });
      if (gpRes.status >= 400) {
        return reply(`GoonPay™ failed: ${apiError(gpRes.data, `HTTP ${gpRes.status}`)}`, true);
      }
      const flatFee = Number(gpRes.data.flatFee ?? 100_000);
      const feeWaivedThreshold = Boolean(gpRes.data.feeWaived);
      const fee =
        fromSource === 'deposit' && toSource === 'deposit'
          ? 0
          : toSource === 'wallet'
            ? flatFee
            : feeWaivedThreshold
              ? 0
              : flatFee;
      const rawSourceBal =
        fromSource === 'deposit' ? gpRes.data.withdrawableDeposits : gpRes.data.walletBalance;
      if (rawSourceBal === null || rawSourceBal === undefined || !Number.isFinite(Number(rawSourceBal))) {
        return reply('Unable to read your live Clod wallet balance right now. Please pass an explicit amount.', true);
      }
      const sourceBal = Number(rawSourceBal);
      amount = floor2(sourceBal - fee);
      if (!Number.isFinite(amount) || amount <= 0) {
        return reply(
          fee > 0
            ? `GoonPay™ failed: insufficient ${fromSource} balance (**¢${fmt(sourceBal)}**) to cover the **¢${fmt(fee)}** fee.`
            : `GoonPay™ failed: you have **¢0** available in your ${fromSource} to send.`,
          true,
        );
      }
    } else if (!Number.isFinite(amount) || amount <= 0) {
      return reply('Usage: `goonpay <@user|id> <amount|full> [wallet|deposit] [wallet|deposit] [note]`', true);
    }
    const res = await callV1({
      method: 'POST',
      path: '/api/v1/goonpay/send',
      body: { recipientId, amount, fromSource, toSource, note },
    });
    if (res.status >= 400) return reply(`GoonPay™ failed: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
    const feeTxt = res.data.feeWaived ? 'fee waived' : `fee ¢${fmt(res.data.fee)}`;
    return reply(
      `Sent **¢${fmt(res.data.amount)}** to **${String(res.data.recipientName ?? recipientId)}** (${fromSource} → ${toSource}, ${feeTxt}).`,
      true,
    );
  }

  // 6. XC (status | on | off)
  if (cmd === 'xc') {
    const mode = String(opts.mode ?? 'status').toLowerCase();
    if (mode === 'status') {
      const res = await callV1({ method: 'GET', path: '/api/v1/cross-collateral' });
      if (res.status >= 400) return reply(`Cross-Collateral error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const enabled = Boolean(res.data.enabled ?? res.data.optedIn);
      const ltv = res.data.ltvPct ?? res.data.xcLtvPct ?? 80;
      return reply(
        [
          `**ClodStreet Cross-Collateral** — ${enabled ? '**Enabled**' : 'Disabled'}`,
          `Live Regime LTV: **${fmt(ltv, 0)}%** · Pledged: **¢${fmt(res.data.pledgedAmount ?? res.data.pledged)}** · Max Pledgeable: **¢${fmt(res.data.maxPledgeable)}**`,
          'Note: Deposits earn 0% yield, so pledged funds forfeit no interest. 75% of all ClodStreet fee revenue flows to GoonBank’s Reserve Pool.',
        ].join('\n'),
        true,
      );
    }
    if (mode !== 'on' && mode !== 'off' && mode !== 'enable' && mode !== 'disable') {
      return reply('Usage: `xc [status|on|off]`', true);
    }
    const enabled = mode === 'on' || mode === 'enable';
    const res = await callV1({ method: 'POST', path: '/api/v1/cross-collateral', body: { enabled } });
    if (res.status >= 400) return reply(`Cross-Collateral error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
    return reply(
      enabled
        ? 'ClodStreet Cross-Collateral **enabled** (regime LTV 60%–85%). Deposits earn 0% yield, so pledged funds forfeit no interest.'
        : 'ClodStreet Cross-Collateral **disabled**.',
      true,
    );
  }

  // 7. INFO (rates | networth | activity | health | help)
  if (cmd === 'info') {
    const view = String(opts.view ?? 'rates').toLowerCase();
    if (view === 'help') {
      return reply(renderGoonBankHelp(publicOrigin, Boolean(opts.verbose)), true);
    }
    if (view === 'leaderboard' || view === 'lb' || view === 'top') {
      return renderLeaderboard(opts.limit);
    }
    if (view === 'rates') {
      const res = await callV1({ method: 'GET', path: '/api/v1/rates' });
      if (res.status >= 400) return reply(`Rates error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const fed = asObj(res.data.fed);
      const curveEntries: Array<[string, unknown]> = [
        ['1d', fed.bond1dRateBps],
        ['3d', fed.bond3dRateBps],
        ['7d', fed.bond7dRateBps],
        ['30d', fed.bond30dRateBps],
      ];
      const curve = curveEntries
        .map(([k, v]) => {
          const bps = Number(v ?? NaN);
          return Number.isFinite(bps) ? `${k} ${fmt(bps / 100)}%/d` : null;
        })
        .filter(Boolean)
        .join(' · ');
      const tiers = Array.isArray(res.data.loanTiers) ? (res.data.loanTiers as Array<Record<string, unknown>>) : [];
      const tierLine = tiers
        .map((t) => `${String(t.name)} ${fmt(Number(t.dailyRateBps ?? 0) / 100)}%/d`)
        .join(' · ');
      return reply(
        [
          '**GoonBank Live Rates**',
          `Policy Rate (margin, loans & bonds): **${fmt(Number(fed.policyDailyRateBps ?? fed.baseDailyRateBps ?? 100) / 100)}%/d** · XC LTV: **${fmt(fed.xcLtvPct ?? 80, 0)}%**`,
          'Deposit Yield: **0.00%/d** (1% vs 2% wealth tax advantage · 100% revenue + 75% ClodStreet fees to Reserve Pool)',
          curve ? `Bond Curve: ${curve}` : '',
          tierLine ? `Loan Tiers: ${tierLine}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        false,
      );
    }
    if (view === 'networth') {
      const rawRange = String(opts.range ?? '7d').toLowerCase();
      const range = ['1d', '7d', '30d', 'all'].includes(rawRange) ? rawRange : '7d';
      const res = await callV1({ method: 'GET', path: `/api/v1/goonworth?range=${encodeURIComponent(range)}` });
      if (res.status >= 400) return reply(`GoonWorth™ error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const chg = Number(res.data.changeAmount ?? 0);
      const chgSign = chg >= 0 ? '+' : '−';
      const pct = Number(res.data.changePct ?? 0);
      return reply(
        [
          `**GoonWorth™ (${range}) — ${String(res.data.displayName ?? user.username)}**`,
          `Net Worth: **¢${fmt(res.data.netWorth)}** (${chgSign}¢${fmt(Math.abs(chg))} / ${pct >= 0 ? '+' : ''}${fmt(pct)}%)`,
          `Wallet: ¢${fmt(res.data.wallet)} · Deposits: ¢${fmt(res.data.deposits)} · Bonds: ¢${fmt(res.data.bonds)}`,
          `ClodStreet: ¢${fmt(res.data.clodStreet)} · Loans: −¢${fmt(res.data.loans)}`,
        ].join('\n'),
        true,
      );
    }
    if (view === 'activity') {
      const type = encodeURIComponent(String(opts.type ?? 'all').trim() || 'all');
      const pageNum = Number(opts.page ?? 1);
      const page = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;
      const res = await callV1({ method: 'GET', path: `/api/v1/activity?type=${type}&page=${page}&perPage=10` });
      if (res.status >= 400) return reply(`Activity error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const items = Array.isArray(res.data.items) ? (res.data.items as Array<Record<string, unknown>>) : [];
      if (items.length === 0) return reply('No matching activity found.', true);
      const lines = items.slice(0, 10).map((it) => {
        const lbl = String(it.type ?? it.kind ?? 'entry').replace(/_/g, ' ');
        return `• **${lbl}** · ¢${fmt(it.amount)}${it.detail ? ` — ${String(it.detail)}` : ''}`;
      });
      return reply(`**Recent Activity (Page ${String(res.data.page ?? page)}/${String(res.data.totalPages ?? 1)})**\n${lines.join('\n')}`, true);
    }
    if (view === 'health') {
      const res = await callV1({ method: 'GET', path: '/api/v1/admin/health' });
      if (res.status === 403) return reply('Admin access required.', true);
      if (res.status >= 400) return reply(`Health error: ${apiError(res.data, `HTTP ${res.status}`)}`, true);
      const clod = asObj(res.data.clod);
      const health = asObj(res.data.health);
      const runway = health.runwayDaysToZero;
      const nextTopUp = typeof health.nextSeedDateIso === 'string' ? health.nextSeedDateIso.slice(0, 10) : '—';
      return reply(
        [
          `**GoonBank Health (${String(health.status ?? 'unknown').toUpperCase()})**`,
          `Vault: **¢${fmt(clod.vaultBalance)}** · Reserve Ratio: **${fmt(health.reserveRatioPct)}%**`,
          `Net Daily Burn: **¢${fmt(health.netDailyBurn)}** · Runway: **${runway !== null && runway !== undefined ? `${fmt(runway, 1)} days` : '∞'}**`,
          `Reserve Floor Date: **${nextTopUp}**`,
        ].join('\n'),
        true,
      );
    }
    return reply('Usage: `info [rates|networth|activity|health|help]`', true);
  }

  return reply(
    cmd === 'seed'
      ? 'Unknown subcommand `seed` — seeding has been replaced by `reserve` (`reserve stake <amount>`). Try `info help`.'
      : `Unknown subcommand \`${cmd}\`. Try \`info help\`.`,
    true,
  );
}
