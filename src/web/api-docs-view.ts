import { GOONBANK_DISCORD_COMMAND_SCHEMA } from '../discord-app.js';

function escapeApiHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface ParamRow {
  field: string;
  type: string;
  required: boolean;
  description: string;
}

interface EndpointSpec {
  id: string;
  cat: 'account' | 'loans' | 'bonds' | 'goonpay' | 'reserve' | 'public';
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  summary: string;
  auth: 'Public' | 'Bearer';
  notes?: string;
  statuses: number[];
  params?: ParamRow[];
  curl: string;
  request?: string;
  response: string;
}

const GB_ORIGIN = 'https://goonbank.apatel.xyz';

const GB_ENDPOINTS: EndpointSpec[] = [
  // Account & Wallet
  {
    id: 'gb-me',
    cat: 'account',
    method: 'GET',
    path: '/api/v1/me',
    summary: 'Full personal account snapshot, limits, open loan, XC state & queued actions',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/me`,
    response: `{
  "generatedAt": "2026-12-21T05:00:00.000Z",
  "user": { "discordId": "1234567890", "username": "Alice" },
  "account": { "total": 500000, "withdrawable": 400000, "goonScore": { "score": 612, "tier": { "name": "Prime" } } },
  "openLoan": null,
  "queuedActions": []
}`,
  },
  {
    id: 'gb-balance',
    cat: 'account',
    method: 'GET',
    path: '/api/v1/balance',
    summary: 'Compact wallet, deposit, active loan, bond & GoonScore™ summary',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/balance`,
    response: `{
  "displayName": "Alice",
  "clodWalletBalance": 250000,
  "deposits": { "total": 500000, "withdrawable": 500000, "collateralLocked": 0 },
  "activeLoan": { "owed": 0, "status": null },
  "activeBonds": { "count": 1, "principal": 50000 },
  "goonScore": { "score": 612, "tier": "Prime" }
}`,
  },
  {
    id: 'gb-deposit',
    cat: 'account',
    method: 'POST',
    path: '/api/v1/deposit',
    summary: 'Deposit ClodCoins from your personal Clod wallet into GoonBank',
    auth: 'Bearer',
    notes: 'Returns 202 if safely queued during a temporary Clod Ledger outage.',
    statuses: [200, 202, 400, 401, 403, 422, 429],
    params: [
      { field: 'amount', type: 'body · number', required: true, description: 'Amount of ClodCoins to deposit.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"amount":25000}' \\
  ${GB_ORIGIN}/api/v1/deposit`,
    request: `{ "amount": 25000 }`,
    response: `{
  "ok": true,
  "queued": false,
  "entryId": "8401",
  "amount": 25000,
  "balance": { "total": 525000, "withdrawable": 525000 }
}`,
  },
  {
    id: 'gb-withdraw',
    cat: 'account',
    method: 'POST',
    path: '/api/v1/withdraw',
    summary: 'LIFO withdrawal of unlocked deposits directly to your Clod wallet',
    auth: 'Bearer',
    notes: 'Returns 202 if queued during a temporary Clod Ledger outage, or 422 if withdrawable balance is insufficient.',
    statuses: [200, 202, 400, 401, 403, 422, 429],
    params: [
      { field: 'amount', type: 'body · number', required: true, description: 'Unlocked deposit amount to withdraw.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"amount":10000}' \\
  ${GB_ORIGIN}/api/v1/withdraw`,
    request: `{ "amount": 10000 }`,
    response: `{
  "ok": true,
  "queued": false,
  "entryId": "8402",
  "amount": 10000,
  "balance": { "total": 515000, "withdrawable": 515000 }
}`,
  },
  {
    id: 'gb-queue-list',
    cat: 'account',
    method: 'GET',
    path: '/api/v1/queue',
    summary: 'List your pending queued outage actions (up to 25)',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/queue`,
    response: `{
  "items": [{ "id": "act-102", "actionType": "withdraw", "amount": 10000, "status": "queued" }]
}`,
  },
  {
    id: 'gb-queue-del',
    cat: 'account',
    method: 'DELETE',
    path: '/api/v1/queue/:id',
    summary: 'Cancel a pending queued action before execution',
    auth: 'Bearer',
    statuses: [200, 401, 403, 404, 429],
    params: [
      { field: 'id', type: 'path · string', required: true, description: 'Queued action ID from GET /api/v1/queue.' },
    ],
    curl: `curl -X DELETE -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/queue/act-102`,
    response: `{ "ok": true, "id": "act-102", "status": "cancelled" }`,
  },

  // Loans
  {
    id: 'gb-loans-list',
    cat: 'loans',
    method: 'GET',
    path: '/api/v1/loans',
    summary: 'GoonScore™, borrowing limits, active loan, history & live tier pricing',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/loans`,
    response: `{
  "goonScore": { "score": 612, "tier": { "name": "Prime" } },
  "limits": { "earnedUncollateralizedCap": 25000, "maxBorrowable": 500000 },
  "openLoan": null,
  "loans": []
}`,
  },
  {
    id: 'gb-loans-get',
    cat: 'loans',
    method: 'GET',
    path: '/api/v1/loans/:id',
    summary: 'Detailed breakdown, interest schedule & repayment history for one loan',
    auth: 'Bearer',
    statuses: [200, 401, 403, 404, 429],
    params: [
      { field: 'id', type: 'path · integer', required: true, description: 'Loan ID owned by the caller.' },
    ],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/loans/146`,
    response: `{
  "loan": { "id": 146, "principal": 50000, "remainingPrincipal": 50000, "dailyRateBps": 1000, "status": "active" }
}`,
  },
  {
    id: 'gb-loans-borrow',
    cat: 'loans',
    method: 'POST',
    path: '/api/v1/loans/borrow',
    summary: 'Originate a 7-day fixed-rate loan directly to your Clod wallet',
    auth: 'Bearer',
    notes: 'Rate locks at origination as Federal Reserve base + tier spread + utilization surcharge (>50% pool).',
    statuses: [200, 400, 401, 403, 422, 429],
    params: [
      { field: 'amount', type: 'body · number', required: true, description: 'Loan principal in ClodCoins (within your borrowable limit).' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"amount":50000}' \\
  ${GB_ORIGIN}/api/v1/loans/borrow`,
    request: `{ "amount": 50000 }`,
    response: `{
  "ok": true,
  "entryId": "8403",
  "loan": { "id": 146, "principal": 50000, "dailyRateBps": 1000, "status": "active" },
  "balance": { "total": 515000, "collateralLocked": 5000 }
}`,
  },
  {
    id: 'gb-loans-repay',
    cat: 'loans',
    method: 'POST',
    path: '/api/v1/loans/repay',
    summary: 'Repay your open loan partially or in full from wallet or deposits',
    auth: 'Bearer',
    statuses: [200, 202, 400, 401, 403, 422, 429],
    params: [
      { field: 'source', type: 'body · string', required: true, description: '"wallet" or "deposits".' },
      { field: 'payFull', type: 'body · boolean', required: false, description: 'Set true to close total owed to 0.00 in one call.' },
      { field: 'amount', type: 'body · number', required: false, description: 'Partial repayment amount (required if payFull is not true).' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"source":"wallet","payFull":true}' \\
  ${GB_ORIGIN}/api/v1/loans/repay`,
    request: `{ "source": "wallet", "payFull": true }`,
    response: `{
  "ok": true,
  "source": "wallet",
  "entryId": "8404",
  "amount": 50120.5,
  "goonScoreChange": { "before": 612, "after": 662, "delta": 50 }
}`,
  },

  // Bonds
  {
    id: 'gb-bonds-list',
    cat: 'bonds',
    method: 'GET',
    path: '/api/v1/bonds',
    summary: 'Today’s policy-anchored bond curve, active bonds & early-exit rules',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/bonds`,
    response: `{
  "current": {
    "policyDailyRateBps": 100,
    "curve": [{ "termDays": 7, "dailyRateBps": 60, "totalReturnPct": 4.28 }]
  },
  "myBonds": [{ "id": 8, "termDays": 7, "principal": 25000, "status": "active" }]
}`,
  },
  {
    id: 'gb-bonds-buy',
    cat: 'bonds',
    method: 'POST',
    path: '/api/v1/bonds/buy',
    summary: 'Lock unlocked deposits into a 1d, 3d, 7d, or 30d fixed-rate bond',
    auth: 'Bearer',
    notes: 'Maturity pays Face Value directly to your Clod wallet. Active bonds carry the 1% daily wealth tax above ¢1M combined.',
    statuses: [200, 400, 401, 403, 422, 429],
    params: [
      { field: 'termDays', type: 'body · integer', required: true, description: 'Bond tenor: 1, 3, 7, or 30.' },
      { field: 'amount', type: 'body · number', required: true, description: 'Principal in ClodCoins (min 10 CC).' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"termDays":7,"amount":25000}' \\
  ${GB_ORIGIN}/api/v1/bonds/buy`,
    request: `{ "termDays": 7, "amount": 25000 }`,
    response: `{
  "ok": true,
  "bond": { "id": 8, "termDays": 7, "principal": 25000, "lockedDailyRateBps": 60, "faceValue": 26069.18, "status": "active" },
  "balance": { "withdrawable": 490000 }
}`,
  },
  {
    id: 'gb-bonds-redeem',
    cat: 'bonds',
    method: 'POST',
    path: '/api/v1/bonds/:id/redeem',
    summary: 'Sell an active bond early at live mark-to-market or settle a matured bond',
    auth: 'Bearer',
    notes: 'Early exits apply term spread (0.50% 1d/3d · 1.00% 7d · 1.50% 30d) and pay directly on-ledger to your Clod wallet.',
    statuses: [200, 400, 401, 403, 404, 422, 429],
    params: [
      { field: 'id', type: 'path · integer', required: true, description: 'Bond ID from GET /api/v1/bonds.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/bonds/8/redeem`,
    response: `{
  "ok": true,
  "bond": { "id": 8, "status": "redeemed_early" },
  "payout": 24875,
  "walletPayout": 24875,
  "entryId": "8405"
}`,
  },

  // GoonPay & Worth
  {
    id: 'gb-goonpay-get',
    cat: 'goonpay',
    method: 'GET',
    path: '/api/v1/goonpay',
    summary: 'Balances, fee waiver status, favourites, recipient directory & recent transfers',
    auth: 'Bearer',
    notes: 'Flat 100,000 CC fee; ¢0 on GoonBank-to-GoonBank transfers or wallet-to-deposit transfers with >10,000,000 CC deposits.',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/goonpay`,
    response: `{
  "feeAmount": 100000,
  "walletToDepositFeeWaived": false,
  "favorites": [],
  "recentTransfers": []
}`,
  },
  {
    id: 'gb-goonpay-send',
    cat: 'goonpay',
    method: 'POST',
    path: '/api/v1/goonpay/send',
    summary: 'Send ClodCoins between wallets and GoonBank deposits',
    auth: 'Bearer',
    statuses: [200, 400, 401, 403, 422, 429],
    params: [
      { field: 'recipientId', type: 'body · string', required: true, description: 'Recipient Discord ID or username.' },
      { field: 'amount', type: 'body · number', required: true, description: 'Amount of ClodCoins to send.' },
      { field: 'fromSource', type: 'body · string', required: true, description: '"wallet" or "deposit".' },
      { field: 'toSource', type: 'body · string', required: true, description: '"wallet" or "deposit".' },
      { field: 'note', type: 'body · string', required: false, description: 'Optional transfer memo.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"recipientId":"347190138901626881","amount":5000,"fromSource":"deposit","toSource":"deposit","note":"lunch"}' \\
  ${GB_ORIGIN}/api/v1/goonpay/send`,
    request: `{
  "recipientId": "347190138901626881",
  "amount": 5000,
  "fromSource": "deposit",
  "toSource": "deposit",
  "note": "lunch"
}`,
    response: `{
  "ok": true,
  "amount": 5000,
  "fee": 0,
  "feeWaived": true,
  "totalDebited": 5000,
  "transferEntryId": "8406"
}`,
  },
  {
    id: 'gb-goonpay-fav',
    cat: 'goonpay',
    method: 'POST',
    path: '/api/v1/goonpay/favorites',
    summary: 'Star or unstar a GoonPay™ recipient',
    auth: 'Bearer',
    statuses: [200, 400, 401, 403, 429],
    params: [
      { field: 'recipientId', type: 'body · string', required: true, description: 'Recipient Discord ID.' },
      { field: 'favorite', type: 'body · boolean', required: true, description: 'true to star, false to remove.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"recipientId":"347190138901626881","favorite":true}' \\
  ${GB_ORIGIN}/api/v1/goonpay/favorites`,
    request: `{ "recipientId": "347190138901626881", "favorite": true }`,
    response: `{ "ok": true, "recipientId": "347190138901626881", "favorite": true }`,
  },
  {
    id: 'gb-goonworth',
    cat: 'goonpay',
    method: 'GET',
    path: '/api/v1/goonworth',
    summary: 'Live net worth across wallet, deposits, bonds (MTM), Reserve Pool, ClodStreet & loans',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    params: [
      { field: 'range', type: 'query · string', required: false, description: '1d, 7d (default), 30d, or all.' },
    ],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" "${GB_ORIGIN}/api/v1/goonworth?range=7d"`,
    response: `{
  "netWorth": 825400,
  "breakdown": { "wallet": 250000, "deposits": 500000, "bondsMtm": 25400, "clodStreet": 50000, "loans": 0 },
  "series": []
}`,
  },

  // Reserve Pool, XC & Activity
  {
    id: 'gb-reserve-get',
    cat: 'reserve',
    method: 'GET',
    path: '/api/v1/reserve',
    summary: 'Live Reserve Pool share price, offering status, pool summary & your share lots',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/reserve`,
    response: `{
  "pool": {
    "sharePrice": 100.04,
    "offeringOpen": true,
    "offeringStatus": "open",
    "redemptionsOpen": true,
    "maxRedeemablePayout": 35000000
  },
  "user": { "totalShares": 1000, "currentValue": 100040, "lots": [] }
}`,
  },
  {
    id: 'gb-reserve-stake',
    cat: 'reserve',
    method: 'POST',
    path: '/api/v1/reserve/stake',
    summary: 'Stake unlocked deposits or wallet coins to mint Reserve Pool shares (72h lockup)',
    auth: 'Bearer',
    statuses: [200, 400, 401, 403, 422, 429],
    params: [
      { field: 'source', type: 'body · string', required: true, description: '"deposit" or "wallet".' },
      { field: 'amount', type: 'body · number', required: true, description: 'Amount to stake in ClodCoins (min 10 CC).' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"source":"deposit","amount":100000}' \\
  ${GB_ORIGIN}/api/v1/reserve/stake`,
    request: `{ "source": "deposit", "amount": 100000 }`,
    response: `{
  "ok": true,
  "source": "deposit",
  "amount": 100000,
  "sharesMinted": 1000,
  "sharePrice": 100.0
}`,
  },
  {
    id: 'gb-reserve-redeem',
    cat: 'reserve',
    method: 'POST',
    path: '/api/v1/reserve/redeem',
    summary: 'Redeem unlocked Reserve Pool shares directly to your Clod wallet (0.50% exit fee)',
    auth: 'Bearer',
    notes: 'Specify either shares or target amount in ClodCoins. The 0.50% exit fee stays inside the Reserve Pool.',
    statuses: [200, 400, 401, 403, 422, 429],
    params: [
      { field: 'shares', type: 'body · number', required: false, description: 'Number of unlocked shares to burn.' },
      { field: 'amount', type: 'body · number', required: false, description: 'Alternative target payout in ClodCoins.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"shares":100}' \\
  ${GB_ORIGIN}/api/v1/reserve/redeem`,
    request: `{ "shares": 100 }`,
    response: `{
  "ok": true,
  "sharesBurned": 100,
  "netPayout": 9950,
  "fee": 50,
  "sharePrice": 100.0,
  "entryId": "8407"
}`,
  },
  {
    id: 'gb-xc-get',
    cat: 'reserve',
    method: 'GET',
    path: '/api/v1/cross-collateral',
    summary: 'Check ClodStreet Cross-Collateral opt-in status, LTV limit & pledged deposits',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" ${GB_ORIGIN}/api/v1/cross-collateral`,
    response: `{
  "enabled": true,
  "ltvPct": 80,
  "pledged": 0,
  "maxPledgeable": 400000
}`,
  },
  {
    id: 'gb-xc-post',
    cat: 'reserve',
    method: 'POST',
    path: '/api/v1/cross-collateral',
    summary: 'Enable or disable ClodStreet Deposit Cross-Collateral',
    auth: 'Bearer',
    notes: 'Disabling requires 0 pledged deposits (close open XC positions on ClodStreet first).',
    statuses: [200, 400, 401, 403, 422, 429],
    params: [
      { field: 'enabled', type: 'body · boolean', required: true, description: 'true to opt in; false to opt out.' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"enabled":true}' \\
  ${GB_ORIGIN}/api/v1/cross-collateral`,
    request: `{ "enabled": true }`,
    response: `{ "ok": true, "enabled": true, "ltvPct": 80 }`,
  },
  {
    id: 'gb-activity',
    cat: 'reserve',
    method: 'GET',
    path: '/api/v1/activity',
    summary: 'Paginated personal transaction history filtered by type',
    auth: 'Bearer',
    statuses: [200, 401, 403, 429],
    params: [
      { field: 'type', type: 'query · string', required: false, description: 'all (default), deposit, withdrawal, borrow, repayment, bond_buy, bond_mature, bond_redeem, wealth_tax, interest.' },
      { field: 'page', type: 'query · integer', required: false, description: '1-indexed page number (default 1).' },
      { field: 'perPage', type: 'query · integer', required: false, description: '10 (default), 25, 50, or 100.' },
    ],
    curl: `curl -H "Authorization: Bearer $CLOD_API_KEY" "${GB_ORIGIN}/api/v1/activity?type=all&page=1&perPage=10"`,
    response: `{
  "page": 1,
  "perPage": 10,
  "total": 12,
  "items": [{ "type": "deposit", "amount": 25000, "createdAt": "2026-12-21T04:10:00.000Z" }]
}`,
  },

  // Public & Discord
  {
    id: 'gb-rates',
    cat: 'public',
    method: 'GET',
    path: '/api/v1/rates',
    summary: 'Live Federal Reserve policy rate, bond curve, loan tiers & GoonPay™ rules',
    auth: 'Public',
    statuses: [200, 429],
    curl: `curl ${GB_ORIGIN}/api/v1/rates`,
    response: `{
  "policyDailyRateBps": 100,
  "bondCurve": [{ "termDays": 7, "dailyRateBps": 60 }],
  "loanTiers": [{ "id": "standard", "dailyRateBps": 1200 }]
}`,
  },
  {
    id: 'gb-discord',
    cat: 'public',
    method: 'POST',
    path: '/api/v1/discord',
    summary: 'Discord /apps webhook for /goonbank (/gb) & /goonpay commands and buttons',
    auth: 'Bearer',
    notes: 'Handles structured slash subcommands (options._sub), free-text options.args, and button callbacks (type: "button"). Returns Discord-safe replies (<=1900 chars, max 5 buttons).',
    statuses: [200, 400, 401, 403, 429],
    params: [
      { field: 'type', type: 'body · string', required: true, description: '"command" or "button".' },
      { field: 'options', type: 'body · object', required: false, description: 'Subcommand options (e.g. { "_sub": "wallet", "action": "deposit", "amount": 20000 }).' },
      { field: 'buttonId', type: 'body · string', required: false, description: 'Callback button ID when type is "button".' },
    ],
    curl: `curl -X POST -H "Authorization: Bearer $CLOD_API_KEY" -H "Content-Type: application/json" \\
  -d '{"type":"command","options":{"_sub":"wallet","action":"deposit","amount":20000}}' \\
  ${GB_ORIGIN}/api/v1/discord`,
    request: `{
  "type": "command",
  "options": {
    "_sub": "wallet",
    "action": "deposit",
    "amount": 20000
  }
}`,
    response: `{
  "content": "Deposited **¢20,000** (entry #8412). Total deposits: **¢20,000**.",
  "ephemeral": true,
  "buttons": [{ "id": "refresh:balance", "label": "View Balance", "style": "secondary" }]
}`,
  },
];

const GB_CATEGORIES: Array<{ id: EndpointSpec['cat']; title: string; subtitle: string }> = [
  { id: 'account', title: 'Account & Wallet', subtitle: 'Authorization: Bearer <clod_api_key>' },
  { id: 'loans', title: 'Loans', subtitle: 'Authorization: Bearer <clod_api_key>' },
  { id: 'bonds', title: 'Bonds', subtitle: 'Authorization: Bearer <clod_api_key>' },
  { id: 'goonpay', title: 'GoonPay™ & GoonWorth™', subtitle: 'Authorization: Bearer <clod_api_key>' },
  { id: 'reserve', title: 'Reserve Pool, XC & Activity', subtitle: 'Authorization: Bearer <clod_api_key>' },
  { id: 'public', title: 'Public Rates & Discord /apps', subtitle: 'Public rates · Bearer for /v1/discord' },
];

function methodClass(method: EndpointSpec['method']): string {
  if (method === 'GET') return 'get';
  if (method === 'POST') return 'post';
  return 'del';
}

function statusClass(code: number): string {
  if (code >= 200 && code < 300) return 'ok';
  if (code === 429 || code === 422 || code === 409) return 'warn';
  return 'err';
}

function renderGbEndpointAccordion(ep: EndpointSpec): string {
  const searchBlob = escapeApiHtml(`${ep.method} ${ep.path} ${ep.summary} ${ep.notes ?? ''}`.toLowerCase());
  const paramsHtml = ep.params && ep.params.length > 0
    ? `<div>
        <div class="api-subhead">Parameters</div>
        <div class="table-wrap">
          <table class="api-param-table">
            <thead>
              <tr><th>Field</th><th>Type</th><th>Required</th><th>Description</th></tr>
            </thead>
            <tbody>
              ${ep.params.map((p) => `<tr>
                <td class="mono" style="color:var(--text-0);">${escapeApiHtml(p.field)}</td>
                <td class="mono muted">${escapeApiHtml(p.type)}</td>
                <td><span class="${p.required ? 'api-req' : 'api-opt'}">${p.required ? 'Required' : 'Optional'}</span></td>
                <td>${escapeApiHtml(p.description)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`
    : `<div class="muted" style="font-size:12px;">No query or body parameters required.</div>`;

  const hasReq = Boolean(ep.request);
  const statusesHtml = ep.statuses
    .map((s) => `<span class="api-status-pill ${statusClass(s)}">${s}</span>`)
    .join('');

  return `<details class="api-acc" data-api-ep="${escapeApiHtml(ep.id)}" data-api-cat="${ep.cat}" data-api-search="${searchBlob}">
    <summary class="api-acc-summary">
      <span class="api-method ${methodClass(ep.method)}">${ep.method}</span>
      <span class="api-path">${escapeApiHtml(ep.path)}</span>
      <span class="api-summary-desc">${escapeApiHtml(ep.summary)}</span>
      <span class="api-auth-badge ${ep.auth === 'Public' ? 'public' : 'bearer'}">${ep.auth}</span>
      <span class="api-chevron" aria-hidden="true">▸</span>
    </summary>
    <div class="api-acc-body">
      <div class="api-acc-meta">
        <div class="api-acc-notes">${escapeApiHtml(ep.notes ?? ep.summary)}</div>
        <div class="api-status-list" aria-label="HTTP status codes">${statusesHtml}</div>
      </div>
      ${paramsHtml}
      <div class="api-code-panel">
        <div class="api-code-head">
          <div class="api-code-tabs" role="tablist">
            <button type="button" class="api-code-tab active" data-code-tab="curl">cURL</button>
            ${hasReq ? '<button type="button" class="api-code-tab" data-code-tab="request">Request</button>' : ''}
            <button type="button" class="api-code-tab" data-code-tab="response">Response</button>
          </div>
          <button type="button" class="btn ghost api-code-copy" data-code-copy="1">Copy</button>
        </div>
        <pre class="api-code-pre" data-code-pane="curl">${escapeApiHtml(ep.curl)}</pre>
        ${hasReq ? `<pre class="api-code-pre hidden" data-code-pane="request">${escapeApiHtml(ep.request!)}</pre>` : ''}
        <pre class="api-code-pre hidden" data-code-pane="response">${escapeApiHtml(ep.response)}</pre>
      </div>
    </div>
  </details>`;
}

const GB_DISCORD_SCHEMA_JSON = escapeApiHtml(JSON.stringify(GOONBANK_DISCORD_COMMAND_SCHEMA, null, 2));

const GB_GROUPS_HTML = GB_CATEGORIES.map((cat) => {
  const items = GB_ENDPOINTS.filter((e) => e.cat === cat.id);
  return `<section class="card api-doc-group" data-api-cat="${cat.id}">
          <div class="api-group-head">
            <div>
              <h2 class="section-title">${escapeApiHtml(cat.title)}</h2>
              <span class="mono muted" style="font-size:11.5px;">${escapeApiHtml(cat.subtitle)}</span>
            </div>
            <span class="mono muted gb-api-group-count" style="font-size:11.5px;">${items.length} endpoint${items.length === 1 ? '' : 's'}</span>
          </div>
          <div class="api-acc-list">
            ${items.map(renderGbEndpointAccordion).join('\n            ')}
          </div>
        </section>`;
}).join('\n\n        ');

export const API_DOCS_PAGE_HTML = `    <!-- PAGE 6: GOONBANK API DOCUMENTATION (/api-docs) -->
    <main id="page-api-docs" class="page">
      <div class="loan-masthead">
        <div>
          <h1 class="loan-masthead-title">GoonBank <em>API</em></h1>
          <p class="muted" style="font-size:13px;margin-top:4px;">Dedicated REST &amp; Discord <span class="mono">/apps</span> API for banking, loans, bonds, GoonPay™ &amp; Reserve Pool · Separate from ClodStreet.</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="mono muted" id="apiDocsBaseUrl" style="font-size:12px;">${GB_ORIGIN}</span>
          <a href="https://clodstreet.apatel.xyz/api-docs" target="_blank" rel="noopener noreferrer" class="btn ghost">ClodStreet API Docs ↗</a>
          <a href="/guide" data-route="/guide" class="btn ghost">← Back to Guide</a>
        </div>
      </div>

      <div class="stack">
        <!-- Top Quickstart, Auth & Rate Limits Strip -->
        <section class="card highlight">
          <div class="section-head" style="margin-bottom:12px;">
            <h2 class="section-title">Quickstart, Auth &amp; Rate Limits</h2>
            <span class="mono muted" style="font-size:12px;">Bearer API Key · JSON</span>
          </div>
          <div class="doc-cols" style="margin-bottom:14px;">
            <div class="doc-pane">
              <h4>Bearer API Key</h4>
              <ul>
                <li>Get your Clod API key from <a class="doc-link" href="https://clod.boratto.ca/profile" target="_blank" rel="noopener noreferrer">clod.boratto.ca/profile</a> or connect once via <a class="doc-link" href="https://clod.boratto.ca/connect" target="_blank" rel="noopener noreferrer">Clod Connect</a>.</li>
                <li>Send <span class="mono">Authorization: Bearer &lt;clod_api_key&gt;</span> on authenticated <span class="mono">/api/v1/*</span> endpoints.</li>
                <li>Caller identity comes strictly from the verified key owner; any <span class="mono">discordId</span> or <span class="mono">owner</span> field in bodies or queries is ignored.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Headers &amp; Discord /apps</h4>
              <ul>
                <li>Optional <span class="mono">X-Discord-User-Id: &lt;id&gt;</span> adds mismatch protection (returns <span class="mono">403</span> if it differs from the key owner).</li>
                <li>Discord <span class="mono">/apps</span> calls <span class="mono">POST /api/v1/discord</span> and receives <span class="mono">{ content, ephemeral, buttons }</span>.</li>
                <li>Public read routes (<span class="mono">/api/guide</span>, <span class="mono">/api/v1/rates</span>) support cross-origin browser requests.</li>
              </ul>
            </div>
          </div>

          <div class="api-rl-strip" aria-label="Rate limits">
            <div class="api-rl-cell">
              <span class="api-rl-k">Public Reads</span>
              <span class="api-rl-v">60 / min</span>
              <span class="api-rl-sub">rates, guide</span>
            </div>
            <div class="api-rl-cell">
              <span class="api-rl-k">Auth Reads</span>
              <span class="api-rl-v">120 / min</span>
              <span class="api-rl-sub">balance, loans, bonds</span>
            </div>
            <div class="api-rl-cell">
              <span class="api-rl-k">Heavy Reads</span>
              <span class="api-rl-v">40 / min</span>
              <span class="api-rl-sub">me, goonworth, activity</span>
            </div>
            <div class="api-rl-cell">
              <span class="api-rl-k">Writes</span>
              <span class="api-rl-v gold">20 / min</span>
              <span class="api-rl-sub">5 / 5s burst cap</span>
            </div>
            <div class="api-rl-cell">
              <span class="api-rl-k">Exceeded</span>
              <span class="api-rl-v warn">HTTP 429</span>
              <span class="api-rl-sub">Retry-After header</span>
            </div>
          </div>

          <div class="code-row">
            <div class="code" id="apiQuickstartCurl">curl -H "Authorization: Bearer $CLOD_API_KEY" -H "X-Discord-User-Id: $DISCORD_ID" ${GB_ORIGIN}/api/v1/balance</div>
            <button type="button" class="btn ghost" data-copy-target="apiQuickstartCurl">Copy</button>
          </div>
        </section>

        <!-- Search + Category Filter + Expand/Collapse Toolbar -->
        <div class="api-toolbar">
          <div class="api-toolbar-top">
            <input type="search" id="gbApiSearchInput" class="input api-search-input" placeholder="Filter endpoints by path or description (e.g. /bonds, repay, reserve)..." autocomplete="off" />
            <span class="api-count-meta" id="gbApiVisibleCount">${GB_ENDPOINTS.length} endpoints</span>
            <button type="button" class="btn ghost" id="gbApiExpandAllBtn" data-expanded="false">Expand all</button>
          </div>
          <div class="tabs" id="apiDocsCategoryTabs" role="tablist" aria-label="API endpoint categories">
            <button type="button" class="tab active" data-api-cat="all">All</button>
            <button type="button" class="tab" data-api-cat="account">Account &amp; Wallet</button>
            <button type="button" class="tab" data-api-cat="loans">Loans</button>
            <button type="button" class="tab" data-api-cat="bonds">Bonds</button>
            <button type="button" class="tab" data-api-cat="goonpay">GoonPay™ &amp; Worth</button>
            <button type="button" class="tab" data-api-cat="reserve">Reserve Pool &amp; XC</button>
            <button type="button" class="tab" data-api-cat="public">Public &amp; Discord</button>
          </div>
        </div>

        <div id="gbApiEmptyState" class="api-empty-state hidden">No endpoints match your filter.</div>

        <!-- Endpoint Accordions (all collapsed by default) -->
        ${GB_GROUPS_HTML}

        <!-- Discord /apps Slash Command Map & Collapsible Schema -->
        <section class="card">
          <div class="section-head" style="margin-bottom:10px;">
            <h2 class="section-title">Discord <span class="mono" style="font-size:15px;">/apps</span> Slash Commands</h2>
            <span class="mono muted" style="font-size:12px;">/goonbank (shorthand /gb, 9 subcommands) + standalone /goonpay</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Command</th>
                  <th>Actions / Options</th>
                  <th>REST Endpoint(s)</th>
                  <th>Auth</th>
                </tr>
              </thead>
              <tbody>
                <tr><td class="mono gold">/gb help</td><td class="muted">verbose?: boolean (usage + web UI links)</td><td class="mono">POST /api/v1/discord</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb wallet</td><td class="muted">action: balance | deposit | withdraw · amount, full</td><td class="mono">/api/v1/balance, /deposit, /withdraw</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb loan</td><td class="muted">action: status | borrow | repay · amount, source, full</td><td class="mono">/api/v1/loans, /loans/borrow, /loans/repay</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb bond</td><td class="muted">action: list | buy | sell · term, amount, full, id</td><td class="mono">/api/v1/bonds, /bonds/buy, /bonds/:id/redeem</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb reserve</td><td class="muted">action: info | stake | redeem · amount, shares, full, source</td><td class="mono">/api/v1/reserve, /reserve/stake, /reserve/redeem</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/goonpay</td><td class="muted">standalone (also /gb goonpay) · recipient, amount, full, from, to, note</td><td class="mono">POST /api/v1/goonpay/send</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb xc</td><td class="muted">mode: status | on | off</td><td class="mono">GET/POST /api/v1/cross-collateral</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb leaderboard</td><td class="muted">limit?: integer (1–20, Discord only)</td><td class="mono">POST /api/v1/discord</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb info</td><td class="muted">view: rates | networth | leaderboard | activity | help</td><td class="mono">/rates, /goonworth, /activity</td><td class="muted">Mixed</td></tr>
              </tbody>
            </table>
          </div>

          <details class="api-schema-drawer">
            <summary class="api-schema-summary">
              <span><strong>Clod <span class="mono">/apps</span> Registration Schema</strong> · <span class="mono muted">POST https://clod.boratto.ca/api/apps</span></span>
              <span class="api-chevron" aria-hidden="true">▸</span>
            </summary>
            <div class="api-schema-inner">
              <div style="display:flex;justify-content:flex-end;margin-bottom:8px;">
                <button type="button" class="btn ghost api-code-copy" data-copy-target="gbDiscordSchemaPre">Copy JSON</button>
              </div>
              <pre class="api-pre" id="gbDiscordSchemaPre">${GB_DISCORD_SCHEMA_JSON}</pre>
            </div>
          </details>
        </section>
      </div>
    </main>`;

export const API_DOCS_CLIENT_SCRIPT = `    (function bindApiDocs() {
      const page = document.getElementById('page-api-docs');
      if (!page) return;
      const origin = window.location.origin;
      const baseEl = document.getElementById('apiDocsBaseUrl');
      const quickEl = document.getElementById('apiQuickstartCurl');
      if (baseEl && origin) baseEl.textContent = origin;
      if (quickEl && origin) {
        quickEl.textContent = 'curl -H "Authorization: Bearer $CLOD_API_KEY" -H "X-Discord-User-Id: $DISCORD_ID" ' + origin + '/api/v1/balance';
      }
      if (origin) {
        page.querySelectorAll('pre[data-code-pane="curl"]').forEach((pre) => {
          if (pre.textContent && pre.textContent.includes('https://goonbank.apatel.xyz')) {
            pre.textContent = pre.textContent.replaceAll('https://goonbank.apatel.xyz', origin);
          }
        });
      }

      let activeCat = 'all';

      function applyFilter() {
        const q = (document.getElementById('gbApiSearchInput')?.value || '').trim().toLowerCase();
        let totalVisible = 0;

        page.querySelectorAll('.api-doc-group').forEach((sec) => {
          const secCat = sec.dataset.apiCat || '';
          const catMatch = activeCat === 'all' || secCat === activeCat;
          let secVisible = 0;

          sec.querySelectorAll('details.api-acc').forEach((det) => {
            const hay = det.dataset.apiSearch || '';
            const show = catMatch && (!q || hay.includes(q));
            det.classList.toggle('hidden', !show);
            if (show) secVisible++;
          });

          sec.classList.toggle('hidden', secVisible === 0);
          const countEl = sec.querySelector('.gb-api-group-count');
          if (countEl) countEl.textContent = secVisible + ' endpoint' + (secVisible === 1 ? '' : 's');
          totalVisible += secVisible;
        });

        const totalEl = document.getElementById('gbApiVisibleCount');
        if (totalEl) totalEl.textContent = totalVisible + ' endpoint' + (totalVisible === 1 ? '' : 's');
        const emptyEl = document.getElementById('gbApiEmptyState');
        if (emptyEl) emptyEl.classList.toggle('hidden', totalVisible > 0);
      }

      document.getElementById('apiDocsCategoryTabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-api-cat]');
        if (!btn) return;
        activeCat = btn.dataset.apiCat || 'all';
        document.querySelectorAll('#apiDocsCategoryTabs .tab').forEach((t) => {
          t.classList.toggle('active', t.dataset.apiCat === activeCat);
        });
        applyFilter();
      });

      document.getElementById('gbApiSearchInput')?.addEventListener('input', applyFilter);

      document.getElementById('gbApiExpandAllBtn')?.addEventListener('click', (e) => {
        const btn = e.currentTarget;
        const nextOpen = btn.dataset.expanded !== 'true';
        page.querySelectorAll('details.api-acc:not(.hidden)').forEach((det) => {
          det.open = nextOpen;
        });
        btn.dataset.expanded = nextOpen ? 'true' : 'false';
        btn.textContent = nextOpen ? 'Collapse all' : 'Expand all';
      });

      page.addEventListener('click', async (e) => {
        const tabBtn = e.target.closest('button[data-code-tab]');
        if (tabBtn) {
          const panel = tabBtn.closest('.api-code-panel');
          if (!panel) return;
          const targetTab = tabBtn.dataset.codeTab;
          panel.querySelectorAll('button[data-code-tab]').forEach((b) => {
            b.classList.toggle('active', b.dataset.codeTab === targetTab);
          });
          panel.querySelectorAll('pre[data-code-pane]').forEach((pre) => {
            pre.classList.toggle('hidden', pre.dataset.codePane !== targetTab);
          });
          return;
        }

        const copyCodeBtn = e.target.closest('button[data-code-copy]');
        if (copyCodeBtn) {
          const panel = copyCodeBtn.closest('.api-code-panel');
          const activePre = panel?.querySelector('pre[data-code-pane]:not(.hidden)');
          if (!activePre) return;
          try {
            await navigator.clipboard.writeText(activePre.textContent || '');
            const prev = copyCodeBtn.textContent;
            copyCodeBtn.textContent = 'Copied';
            setTimeout(() => { copyCodeBtn.textContent = prev || 'Copy'; }, 1500);
          } catch {}
        }
      });
    })();`;
