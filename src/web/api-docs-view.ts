import { GOONBANK_DISCORD_COMMAND_SCHEMA } from '../discord-app.js';

function escapeApiHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const GB_DISCORD_SCHEMA_JSON = escapeApiHtml(JSON.stringify(GOONBANK_DISCORD_COMMAND_SCHEMA, null, 2));

export const API_DOCS_PAGE_HTML = `    <!-- PAGE 6: GOONBANK API DOCUMENTATION (/api-docs) -->
    <main id="page-api-docs" class="page">
      <div class="loan-masthead">
        <div>
          <h1 class="loan-masthead-title">GoonBank <em>API</em></h1>
          <p class="muted" style="font-size:13px;margin-top:4px;">Dedicated REST API for Discord slash commands &amp; user integrations · Separate from the ClodStreet API.</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="mono muted" id="apiDocsBaseUrl" style="font-size:12px;">https://goonbank.apatel.xyz</span>
          <a href="/guide" data-route="/guide" class="btn ghost">← Back to Guide</a>
        </div>
      </div>

      <div class="stack">
        <!-- Auth & Security -->
        <section class="card highlight">
          <div class="section-head" style="margin-bottom:12px;">
            <h2 class="section-title">Authentication &amp; Security</h2>
            <a href="https://clodstreet.apatel.xyz/api-docs" target="_blank" rel="noopener noreferrer" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">ClodStreet API Docs ↗</a>
          </div>
          <div class="doc-cols" style="margin-bottom:14px;">
            <div class="doc-pane">
              <h4>Clod Connect &amp; Programmatic API Keys</h4>
              <ul>
                <li>Web &amp; Discord use one-click <strong>Clod Connect</strong> (OAuth-style auth). Programmatic <span class="mono">/api/v1/*</span> requests use <span class="mono">Authorization: Bearer &lt;clod_api_key&gt;</span> (issued via <a class="doc-link" href="https://clod.boratto.ca/connect" target="_blank" rel="noopener noreferrer">Clod Connect</a> or <a class="doc-link" href="https://clod.boratto.ca/profile" target="_blank" rel="noopener noreferrer">clod.boratto.ca/profile</a>).</li>
                <li>GoonBank verifies callers against Clod <span class="mono">GET /api/ledger/accounts</span> (checking <span class="mono">you.id</span>; 60s SHA-256 hash cache; raw credentials are never logged).</li>
                <li><strong>Zero impersonation:</strong> all actions derive the caller strictly from the verified API key owner. Any <span class="mono">discordId</span> or <span class="mono">owner</span> field in bodies/queries is ignored.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Discord /apps Bridge</h4>
              <ul>
                <li>The Clod bot&rsquo;s <span class="mono">/apps</span> bridge invokes <span class="mono">POST /api/v1/discord</span> with the caller&rsquo;s per-site <span class="mono">Authorization: Bearer</span> token (returns <span class="mono">401</span> if unconnected so Clod prompts them with a Connect link) and receives <span class="mono">{ content, ephemeral, buttons }</span>.</li>
                <li>Optional defense-in-depth header: send <span class="mono">X-Discord-User-Id: &lt;interaction.user.id&gt;</span>. If it does not match the token owner, GoonBank returns <span class="mono">403</span>.</li>
                <li>CORS is enabled on <span class="mono">/api/v1/*</span>; <span class="mono">POST</span>/<span class="mono">DELETE</span> routes do not require browser cookies or CSRF headers. Direct Bearer calls work identically against every REST endpoint below.</li>
              </ul>
            </div>
          </div>
          <div class="code-row">
            <div class="code" id="apiQuickstartCurl">curl -H "Authorization: Bearer $CLOD_API_KEY" -H "X-Discord-User-Id: $DISCORD_ID" https://goonbank.apatel.xyz/api/v1/balance</div>
            <button type="button" class="btn ghost" data-copy-target="apiQuickstartCurl">Copy</button>
          </div>
        </section>

        <!-- Discord Slash Command Map -->
        <section class="card">
          <div class="section-head" style="margin-bottom:10px;">
            <h2 class="section-title">Discord Slash Command Map</h2>
            <span class="mono muted" style="font-size:12px;">/goonbank (shorthand /gb, 8 subcommands) + standalone /goonpay</span>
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
                <tr><td class="mono gold">/gb wallet</td><td class="muted">action: balance | deposit | withdraw · amount</td><td class="mono">/api/v1/balance, /deposit, /withdraw</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb loan</td><td class="muted">action: status | borrow | repay · amount, source, full</td><td class="mono">/api/v1/loans, /loans/borrow, /loans/repay</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb bond</td><td class="muted">action: list | buy | sell · term, amount, id</td><td class="mono">/api/v1/bonds, /bonds/buy, /bonds/:id/redeem</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb reserve</td><td class="muted">action: info | stake | redeem · amount, shares, source</td><td class="mono">/api/v1/reserve, /reserve/stake, /reserve/redeem</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/goonpay</td><td class="muted">standalone (also /gb goonpay) · recipient, amount, from, to, note</td><td class="mono">POST /api/v1/goonpay/send</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb xc</td><td class="muted">mode: status | on | off</td><td class="mono">GET/POST /api/v1/cross-collateral</td><td class="muted">Bearer</td></tr>
                <tr><td class="mono gold">/gb info</td><td class="muted">view: rates | networth | activity | health | help</td><td class="mono">/rates, /goonworth, /activity, /admin/health</td><td class="muted">Mixed</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Clod /apps Registration Schema -->
        <section class="card">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">Clod <span class="mono" style="font-size:16px;">/apps</span> Registration Schema</h2>
              <p class="muted" style="font-size:12.5px;margin-top:2px;">Register structured slash subcommands with <span class="mono">POST https://clod.boratto.ca/api/apps</span>.</p>
            </div>
            <button type="button" class="btn ghost" data-copy-target="gbDiscordSchemaPre">Copy JSON</button>
          </div>
          <pre class="api-pre" id="gbDiscordSchemaPre">${GB_DISCORD_SCHEMA_JSON}</pre>
        </section>

        <!-- Category Filter Bar -->
        <div class="doc-nav-bar" style="padding-top:0;">
          <div class="tabs" id="apiDocsCategoryTabs" role="tablist" aria-label="API endpoint categories">
            <button type="button" class="tab active" data-api-cat="all">All</button>
            <button type="button" class="tab" data-api-cat="discord">Discord</button>
            <button type="button" class="tab" data-api-cat="account">Account &amp; Wallet</button>
            <button type="button" class="tab" data-api-cat="loans">Loans</button>
            <button type="button" class="tab" data-api-cat="bonds">Bonds</button>
            <button type="button" class="tab" data-api-cat="goonpay">GoonPay™ &amp; Worth</button>
            <button type="button" class="tab" data-api-cat="other">Reserve Pool, XC &amp; Activity</button>
            <button type="button" class="tab" data-api-cat="public">Public &amp; Admin</button>
          </div>
          <span class="mono muted" style="font-size:11.5px;">Errors: 400 · 401 · 403 · 404 · 409 · 422 · 502 · 503</span>
        </div>

        <!-- DISCORD /APPS WEBHOOK -->
        <section class="card api-doc-card" data-api-cat="discord">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/discord</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Handles structured slash subcommands (<span class="mono">options._sub</span>), free-text <span class="mono">options.args</span>, and button callbacks (<span class="mono">type: &quot;button&quot;</span>). Returns Discord-safe replies (<span class="mono">&le;1900</span> chars, mentions neutralized, max 5 buttons). Internally delegates to the matching <span class="mono">/api/v1/*</span> endpoint using the verified Bearer owner.</p>
          <pre class="api-pre">// Request (identity derived strictly from Authorization: Bearer token)
{
  "type": "command",
  "options": { "_sub": "wallet", "action": "deposit", "amount": 20000 }
}

// 200 Response
{
  "content": "Deposited **¢20,000** (entry #8412). Total deposits: **¢20,000**.",
  "ephemeral": true,
  "buttons": [{ "id": "refresh:balance", "label": "View Balance", "style": "secondary" }]
}</pre>
        </section>

        <!-- ACCOUNT & WALLET -->
        <section class="card api-doc-card" data-api-cat="account">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/me</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Full personal account snapshot: balance breakdown, GoonScore™, loan limits, open loan, loan history, cross-collateral state, queued actions, Federal Reserve decision, and next interest timestamp.</p>
          <pre class="api-pre">{ "generatedAt": "...", "user": { "discordId": "...", "username": "...", "isAdmin": false }, "account": { "total": 500000, "withdrawable": 400000, "goonScore": { "score": 612, "tier": { "name": "Prime" } } }, "openLoan": null, "queuedActions": [] }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="account">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/balance</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Compact balance summary built for Discord <span class="mono">/balance</span> embeds.</p>
          <pre class="api-pre">{
  "discordId": "1234567890",
  "displayName": "Alice",
  "clodWalletBalance": 250000,
  "deposits": { "total": 500000, "eligible": 450000, "locked": 50000, "collateralLocked": 0, "crossCollateralLocked": 0, "withdrawable": 500000, "estimatedDailyInterest": 4500 },
  "activeLoan": { "owed": 0, "status": null },
  "activeBonds": { "count": 1, "principal": 50000 },
  "goonScore": { "score": 612, "tier": "Prime" }
}</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="account">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/deposit</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Moves ClodCoins from the caller&rsquo;s personal <span class="mono">wallet</span> into GoonBank using the Bearer token directly. Returns <span class="mono">202</span> if queued during a Clod outage (requires a saved token in GoonBank Wallet), or <span class="mono">503</span> otherwise.</p>
          <pre class="api-pre">// Request
{ "amount": 25000 }

// 200 Response
{ "ok": true, "queued": false, "entryId": "8401", "amount": 25000, "outcome": { "action": "deposited", "amount": 25000 }, "balance": { "total": 525000, "withdrawable": 525000 } }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="account">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/withdraw</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">LIFO withdrawal of unlocked deposits directly to the caller&rsquo;s Clod <span class="mono">wallet</span>. Returns <span class="mono">202</span> if safely queued during a Clod API outage, or <span class="mono">422</span> if insufficient withdrawable balance.</p>
          <pre class="api-pre">// Request
{ "amount": 10000 }

// 200 Response
{ "ok": true, "queued": false, "entryId": "8402", "amount": 10000, "balance": { "total": 515000, "withdrawable": 515000 } }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="account">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/queue</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Lists the caller&rsquo;s queued outage actions (up to 25). Cancel a pending action with <span class="mono">DELETE /api/v1/queue/:id</span>.</p>
          <pre class="api-pre">{ "generatedAt": "...", "items": [{ "id": "act-...", "actionType": "withdraw", "amount": 10000, "status": "queued" }] }</pre>
        </section>

        <!-- LOANS -->
        <section class="card api-doc-card" data-api-cat="loans">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/loans</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Returns caller&rsquo;s GoonScore™, borrowing limits, active/defaulted open loan (with GoonScore™ payoff preview), loan history, tiers, and live pricing. Fetch a single loan via <span class="mono">GET /api/v1/loans/:id</span> (403 if not owner/admin).</p>
          <pre class="api-pre">{ "goonScore": { "score": 612, "tier": { "name": "Prime" } }, "limits": { "earnedUncollateralizedCap": 25000, "personalLoanCap": 500000, "maxBorrowable": 500000 }, "openLoan": null, "loans": [] }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="loans">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/loans/borrow</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Underwrites and disburses a 7-day fixed-rate loan directly to the caller&rsquo;s Clod <span class="mono">wallet</span>. Rate locks as Federal Reserve base + tier credit spread + utilization surcharge (&gt;50% pool).</p>
          <pre class="api-pre">// Request
{ "amount": 50000 }

// 200 Response
{ "ok": true, "entryId": "8403", "loan": { "id": 146, "principal": 50000, "dailyRateBps": 1000, "status": "active" }, "balance": { "total": 515000, "collateralLocked": 5000 } }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="loans">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/loans/repay</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Repays the caller&rsquo;s open loan from <span class="mono">"wallet"</span> (uses Bearer token directly) or <span class="mono">"deposits"</span>. Set <span class="mono">payFull: true</span> to close to 0.00 in one call.</p>
          <pre class="api-pre">// Request
{ "source": "wallet", "payFull": true }
// or: { "source": "deposits", "amount": 25000 }

// 200 Response
{ "ok": true, "queued": false, "source": "wallet", "entryId": "8404", "amount": 50120.5, "goonScoreChange": { "before": 612, "after": 662, "delta": 50 }, "balance": { "total": 515000 } }</pre>
        </section>

        <!-- BONDS -->
        <section class="card api-doc-card" data-api-cat="bonds">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/bonds</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Returns today&rsquo;s locked policy-anchored bond curve (neutral 1d 0.25% · 3d 0.40% · 7d 0.60% · 30d 0.85%/d), live projection, early-exit spread rules, caller&rsquo;s bonds (including <span class="mono">wealthTaxDeducted</span> for active 1% daily wealth tax pass-through above ¢1M combined), and balance breakdown.</p>
          <pre class="api-pre">{ "current": { "runDate": "2026-12-18", "policyDailyRateBps": 100, "curve": [{ "termDays": 7, "dailyRateBps": 60, "totalReturnPct": 4.28 }] }, "myBonds": [{ "id": 8, "principal": 25000, "wealthTaxDeducted": 0 }], "balance": { "withdrawable": 515000 } }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="bonds">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/bonds/buy</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Locks unlocked GoonBank deposits into a fixed-rate bond (<span class="mono">termDays</span>: <span class="mono">1</span>, <span class="mono">3</span>, <span class="mono">7</span>, or <span class="mono">30</span>; min principal <span class="mono">10 CC</span>). Maturity pays Face Value directly to <span class="mono">wallet</span>. Active bonds pay the 1% daily Clod wealth tax above ¢1M combined (deposits-first, tracked in <span class="mono">wealthTaxDeducted</span>).</p>
          <pre class="api-pre">// Request
{ "termDays": 7, "amount": 25000 }

// 200 Response
{ "ok": true, "bond": { "id": 8, "termDays": 7, "principal": 25000, "lockedDailyRateBps": 60, "faceValue": 26069.18, "wealthTaxDeducted": 0, "status": "active" }, "balance": { "withdrawable": 490000 } }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="bonds">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/bonds/:id/redeem</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Sells an active bond early at live Mark-to-Market PV minus term spread (0.50% 1d/3d · 1.00% 7d · 1.50% 30d), or settles a matured bond. Pays directly on-ledger to <span class="mono">wallet</span> (defaulted loans garnished first).</p>
          <pre class="api-pre">// 200 Response
{ "ok": true, "bond": { "id": 8, "status": "redeemed_early" }, "payout": 24875, "walletPayout": 24875, "garnishedAmount": 0, "entryId": "8405" }</pre>
        </section>

        <!-- GOONPAY & GOONWORTH -->
        <section class="card api-doc-card" data-api-cat="goonpay">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/goonpay</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Returns caller&rsquo;s wallet/deposit balances, fee waiver status (flat 100,000 CC fee; ¢0 on GoonBank-to-GoonBank transfers or wallet-to-deposit transfers with &gt;10,000,000 CC deposits; always charged on deliveries to a Clod wallet), favourites, recipient directory, and recent GoonPay™ transfers.</p>
        </section>

        <section class="card api-doc-card" data-api-cat="goonpay">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/goonpay/send</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Sends ClodCoins between <span class="mono">"wallet"</span> or <span class="mono">"deposit"</span> sources and destinations. Uses the Bearer token directly when <span class="mono">fromSource</span> is <span class="mono">"wallet"</span>.</p>
          <pre class="api-pre">// Request
{ "recipientId": "347190138901626881", "amount": 5000, "fromSource": "wallet", "toSource": "deposit", "note": "lunch" }

// 200 Response
{ "ok": true, "amount": 5000, "fee": 0, "feeWaived": true, "totalDebited": 5000, "transferEntryId": "8406" }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="goonpay">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/goonpay/favorites</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Stars or unstars a GoonPay™ recipient.</p>
          <pre class="api-pre">// Request
{ "recipientId": "347190138901626881", "favorite": true }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="goonpay">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/goonworth?range=7d</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Live net worth combining Clod wallet + GoonBank deposits + active bonds (MTM) + ClodStreet equity (excluding XC margin) − active loans. <span class="mono">range</span> accepts <span class="mono">1d</span>, <span class="mono">7d</span>, <span class="mono">30d</span>, or <span class="mono">all</span>.</p>
        </section>

        <!-- RESERVE POOL, XC & ACTIVITY -->
        <section class="card api-doc-card" data-api-cat="other">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/reserve</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Returns live Reserve Pool share price (2 decimal places, 100.00 CC base), managed share supply &amp; offering status (<span class="mono">open | full</span>), NAV breakdown including <span class="mono">clodStreetBacking</span>, solvency redemption floor (<span class="mono">max(¢30M, 5% committed liabilities)</span> + full cash backing), 7d/lifetime revenue (<span class="mono">clodstreet_revenue_share</span> 75%, <span class="mono">depositorSharePct: 0</span>), <span class="mono">clodStreetTreasury</span> health, and caller&rsquo;s share lots.</p>
          <pre class="api-pre">{
  "pool": {
    "vaultBalance": 120000000,
    "performingLoansPrincipal": 5000000,
    "clodStreetBacking": 30000000,
    "totalDeposits": 80000000,
    "activeBondsBookValue": 10000000,
    "totalCommittedLiabilities": 90000000,
    "reserveEquity": 65000000,
    "targetReserveEquity": 60000000,
    "redemptionEquityFloor": 30000000,
    "availableOfferingCapacity": 0,
    "availableSharesToMint": 0,
    "authorizedShares": 650000,
    "offeringOpen": false,
    "offeringStatus": "full",
    "extraOfferingCapacity": 0,
    "sharePrice": 100.04,
    "redemptionsOpen": true,
    "maxRedeemablePayout": 35000000
  },
  "revenue": { "total7d": 2361726.13, "depositorSharePct": 0, "bySource7d": { "clodstreet_revenue_share": 1800000 } },
  "clodStreetTreasury": { "effectiveBacking": 30000000, "latestFreeRiskBuffer": 32000000, "targetBuffer": 30000000, "pendingGoonBankRemittance": 250000, "lifetimeGoonBankRemitted": 5400000 }
}</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="other">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/reserve/stake</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Stakes ClodCoins into GoonBank&rsquo;s Reserve Pool from unlocked <span class="mono">"deposit"</span> balance or directly from the caller&rsquo;s Clod <span class="mono">"wallet"</span> (uses Bearer token). Mints redeemable shares at live NAV price (72h lockup per lot).</p>
          <pre class="api-pre">// Request
{ "source": "deposit", "amount": 100000 }

// 200 Response
{ "ok": true, "source": "deposit", "amount": 100000, "sharesMinted": 1000, "sharePrice": 100 }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="other">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/reserve/redeem</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Burns unlocked Reserve Pool shares (specify <span class="mono">shares</span> or target <span class="mono">amount</span> in CC) and pays directly on-ledger to the caller&rsquo;s Clod wallet. A <span class="mono">0.50%</span> exit fee stays inside the pool; requires reserve equity above <span class="mono">max(¢30M, 5% of committed liabilities)</span> plus full liquid cash coverage of deposits &amp; active bonds face value.</p>
          <pre class="api-pre">// Request
{ "shares": 100 }

// 200 Response
{ "ok": true, "sharesBurned": 100, "netPayout": 9950, "fee": 50, "sharePrice": 100, "entryId": "8407" }</pre>
        </section>

        <section class="card api-doc-card" data-api-cat="other">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-method post">POST</span>
            <span class="api-path">/api/v1/cross-collateral</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;"><span class="mono">GET</span> returns opt-in status, max pledgeable, regime-adjusted LTV limit, pledged amount, and total seized. <span class="mono">POST</span> toggles opt-in via <span class="mono">{ "enabled": true | false }</span> (disabling requires 0 pledged). Deposits earn 0% yield, so pledged funds forfeit no interest. 75% of all ClodStreet fee revenue flows to GoonBank&rsquo;s Reserve Pool.</p>
        </section>

        <section class="card api-doc-card" data-api-cat="other">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/activity?type=all&amp;page=1&amp;perPage=25</span>
            <span class="api-auth-label">Bearer API Key</span>
          </div>
          <p class="muted" style="font-size:13px;">Paginated transaction history strictly scoped to the caller. <span class="mono">type</span> supports <span class="mono">all</span>, <span class="mono">deposit</span>, <span class="mono">withdrawal</span>, <span class="mono">borrow</span>, <span class="mono">repayment</span>, <span class="mono">collateral_seizure</span>, <span class="mono">bond_buy</span>, <span class="mono">bond_mature</span>, <span class="mono">bond_redeem</span>, <span class="mono">cross_collateral_seizure</span>, <span class="mono">wealth_tax</span>, <span class="mono">interest</span>, <span class="mono">seed</span>. <span class="mono">perPage</span> accepts <span class="mono">10</span>, <span class="mono">25</span>, or <span class="mono">100</span>.</p>
        </section>

        <!-- PUBLIC & ADMIN -->
        <section class="card api-doc-card" data-api-cat="public">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/rates</span>
            <span class="api-auth-label">Public (No Auth)</span>
          </div>
          <p class="muted" style="font-size:13px;">Returns live Federal Reserve decision &amp; bond curve, projected next decision, bond rules, loan tiers &amp; pricing, GoonPay™ fee rules, and next midnight ET interest timestamp.</p>
        </section>

        <section class="card api-doc-card" data-api-cat="public">
          <div class="api-endpoint-head">
            <span class="api-method get">GET</span>
            <span class="api-path">/api/v1/admin/health</span>
            <span class="api-auth-label">Admin Bearer Only</span>
          </div>
          <p class="muted" style="font-size:13px;">Strictly restricted to Discord IDs in <span class="mono">DISCORD_ADMIN_IDS</span> (<span class="mono">403</span> for non-admins). Returns live vault solvency, daily burn breakdown, runway days, next seed forecast, wealth tax runs, interest runs, and worker health.</p>
        </section>

        <section class="card api-doc-card" data-api-cat="public">
          <div class="api-endpoint-head">
            <span class="api-method post">POST</span>
            <span class="api-path">/api/admin/reserve/offering</span>
            <span class="api-auth-label">Admin Only</span>
          </div>
          <p class="muted" style="font-size:13px;">Adjusts optional extra Reserve Pool offering capacity (<span class="mono">extraOfferingCapacity</span> in CC, or <span class="mono">null</span> to clear) added on top of <span class="mono">max(¢60M, 25% committed liabilities, 8% macro circulating supply)</span>.</p>
          <pre class="api-pre">// Request
{ "extraOfferingCapacity": 25000000 }

// 200 Response
{ "ok": true, "extraOfferingCapacity": 25000000, "targetReserveEquity": 85000000, "availableOfferingCapacity": 20000000, "availableSharesToMint": 200000, "authorizedShares": 850000, "offeringOpen": true, "offeringStatus": "open" }</pre>
        </section>
      </div>
    </main>`;

export const API_DOCS_CLIENT_SCRIPT = `    (function bindApiDocs() {
      const baseEl = document.getElementById('apiDocsBaseUrl');
      const quickEl = document.getElementById('apiQuickstartCurl');
      if (baseEl && window.location.origin) {
        baseEl.textContent = window.location.origin;
      }
      if (quickEl && window.location.origin) {
        quickEl.textContent = 'curl -H "Authorization: Bearer $CLOD_API_KEY" -H "X-Discord-User-Id: $DISCORD_ID" ' + window.location.origin + '/api/v1/balance';
      }
      document.getElementById('apiDocsCategoryTabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-api-cat]');
        if (!btn) return;
        const cat = btn.dataset.apiCat || 'all';
        document.querySelectorAll('#apiDocsCategoryTabs .tab').forEach((t) => {
          t.classList.toggle('active', t.dataset.apiCat === cat);
        });
        document.querySelectorAll('#page-api-docs .api-doc-card').forEach((card) => {
          const show = cat === 'all' || card.dataset.apiCat === cat;
          card.classList.toggle('hidden', !show);
        });
      });
    })();`;
