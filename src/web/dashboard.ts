export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GoonBank — Sovereign Reserve Ledger</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg-0: #06080a;
      --bg-1: #0c1015;
      --bg-2: #121820;
      --bg-3: #18202a;
      --border: rgba(212, 168, 67, 0.14);
      --border-strong: rgba(212, 168, 67, 0.32);
      --border-subtle: rgba(255, 255, 255, 0.06);
      --text-0: #f3efe6;
      --text-1: #b4b9c2;
      --text-2: #6f7785;
      --gold: #d4a843;
      --gold-soft: rgba(212, 168, 67, 0.12);
      --emerald: #22c55e;
      --emerald-soft: rgba(34, 197, 94, 0.12);
      --amber: #f59e0b;
      --amber-soft: rgba(245, 158, 11, 0.12);
      --crimson: #ef4444;
      --crimson-soft: rgba(239, 68, 68, 0.12);
      --sky: #38bdf8;
      --sky-soft: rgba(56, 189, 248, 0.12);
      --radius: 12px;
      --font-serif: 'Instrument Serif', Georgia, serif;
      --font-sans: 'DM Sans', system-ui, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, monospace;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      background-color: var(--bg-0);
      color: var(--text-0);
      font-family: var(--font-sans);
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
      line-height: 1.5;
    }

    body {
      background-image:
        radial-gradient(ellipse 80% 45% at 50% -12%, rgba(212, 168, 67, 0.14), transparent 70%),
        linear-gradient(rgba(255, 255, 255, 0.022) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.022) 1px, transparent 1px);
      background-size: 100% 100%, 48px 48px, 48px 48px;
      background-attachment: fixed;
    }

    .shell {
      max-width: 1320px;
      margin: 0 auto;
      padding: 28px 20px 64px;
    }

    /* Top Masthead */
    .masthead {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 24px;
      animation: fadeUp 0.4s ease both;
    }

    .brand-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-mono);
      font-size: 11px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--gold);
      margin-bottom: 6px;
    }

    .brand-title {
      font-family: var(--font-serif);
      font-size: clamp(2.2rem, 4vw, 3.2rem);
      font-weight: 400;
      line-height: 1;
      letter-spacing: -0.01em;
      color: var(--text-0);
    }

    .brand-title em {
      font-style: italic;
      color: var(--gold);
    }

    .brand-sub {
      margin-top: 6px;
      font-size: 13px;
      color: var(--text-1);
    }

    .meta-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 12px;
      border-radius: 999px;
      background: var(--bg-1);
      border: 1px solid var(--border-subtle);
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text-1);
    }

    .pill strong {
      color: var(--text-0);
      font-weight: 500;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--text-2);
    }
    .dot.live {
      background: var(--emerald);
      box-shadow: 0 0 10px rgba(34, 197, 94, 0.7);
      animation: pulse 2s infinite;
    }
    .dot.warn {
      background: var(--amber);
      box-shadow: 0 0 10px rgba(245, 158, 11, 0.6);
    }
    .dot.err {
      background: var(--crimson);
      box-shadow: 0 0 10px rgba(239, 68, 68, 0.6);
    }

    .btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 13px;
      border-radius: 999px;
      background: var(--bg-2);
      border: 1px solid var(--border);
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 12px;
      transition: border-color 0.2s, background 0.2s, transform 0.15s;
    }
    .btn:hover {
      border-color: var(--border-strong);
      background: var(--bg-3);
      transform: translateY(-1px);
    }

    /* Alert Banner */
    .banner {
      display: none;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 18px;
      border-radius: var(--radius);
      margin-bottom: 22px;
      font-size: 13px;
      border: 1px solid rgba(245, 158, 11, 0.35);
      background: linear-gradient(90deg, rgba(245, 158, 11, 0.12), rgba(245, 158, 11, 0.04));
      color: #fde68a;
    }
    .banner.show { display: flex; }
    .banner.danger {
      border-color: rgba(239, 68, 68, 0.4);
      background: linear-gradient(90deg, rgba(239, 68, 68, 0.14), rgba(239, 68, 68, 0.04));
      color: #fecaca;
    }
    .banner code {
      font-family: var(--font-mono);
      background: rgba(0, 0, 0, 0.35);
      padding: 2px 6px;
      border-radius: 5px;
      font-size: 12px;
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }

    @media (max-width: 1024px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 600px) {
      .kpi-grid { grid-template-columns: 1fr; }
    }

    .card {
      background: linear-gradient(180deg, rgba(18, 24, 32, 0.9), rgba(12, 16, 21, 0.94));
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius);
      padding: 20px;
      position: relative;
      overflow: hidden;
      transition: border-color 0.2s;
    }
    .card:hover {
      border-color: var(--border);
    }

    .kpi-card {
      animation: fadeUp 0.45s ease both;
    }
    .kpi-card:nth-child(2) { animation-delay: 0.05s; }
    .kpi-card:nth-child(3) { animation-delay: 0.1s; }
    .kpi-card:nth-child(4) { animation-delay: 0.15s; }

    .kpi-card::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), transparent);
      opacity: 0.55;
    }

    .kpi-label {
      font-family: var(--font-mono);
      font-size: 11px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--text-2);
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }

    .kpi-value {
      font-family: var(--font-mono);
      font-size: clamp(1.55rem, 2.3vw, 2.05rem);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.02em;
      color: var(--text-0);
    }

    .kpi-value.gold { color: var(--gold); }
    .kpi-value.good { color: var(--emerald); }
    .kpi-value.bad { color: var(--crimson); }

    .kpi-sub {
      margin-top: 10px;
      font-size: 12px;
      color: var(--text-1);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-family: var(--font-mono);
    }

    /* Progress bar for eligible/locked */
    .split-bar {
      margin-top: 10px;
      height: 5px;
      border-radius: 99px;
      background: rgba(255, 255, 255, 0.07);
      overflow: hidden;
    }
    .split-bar-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, var(--gold), var(--emerald));
      border-radius: 99px;
      transition: width 0.5s ease;
    }

    /* Main Split Layout */
    .main-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr);
      gap: 18px;
      margin-bottom: 24px;
    }
    @media (max-width: 980px) {
      .main-grid { grid-template-columns: 1fr; }
    }

    .panel-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }

    .panel-title {
      font-family: var(--font-serif);
      font-size: 1.55rem;
      font-weight: 400;
      color: var(--text-0);
      letter-spacing: 0.01em;
    }

    .panel-meta {
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }

    .search-input {
      background: var(--bg-0);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 7px 12px;
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 12px;
      width: 210px;
      outline: none;
      transition: border-color 0.2s;
    }
    .search-input:focus {
      border-color: var(--gold);
    }

    /* Tables */
    .table-wrap {
      overflow-x: auto;
      margin: 0 -4px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    th {
      text-align: left;
      padding: 10px 12px;
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-2);
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }

    td {
      padding: 11px 12px;
      border-bottom: 1px solid var(--border-subtle);
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    tbody tr {
      transition: background 0.15s;
    }
    tbody tr:hover {
      background: rgba(212, 168, 67, 0.045);
    }
    tbody tr:last-child td {
      border-bottom: none;
    }

    .num {
      text-align: right;
      font-family: var(--font-mono);
    }

    .owner-cell {
      font-family: var(--font-mono);
      font-weight: 500;
      color: var(--text-0);
    }

    .muted { color: var(--text-2); }
    .pos { color: var(--emerald); }
    .neg { color: var(--crimson); }
    .gold-txt { color: var(--gold); }

    /* Badges */
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .badge.deposit { background: var(--emerald-soft); color: var(--emerald); }
    .badge.interest { background: var(--gold-soft); color: var(--gold); }
    .badge.withdrawal { background: var(--sky-soft); color: var(--sky); }
    .badge.seed, .badge.seeded { background: rgba(168, 85, 247, 0.14); color: #c084fc; }
    .badge.completed, .badge.credited { background: var(--emerald-soft); color: var(--emerald); }
    .badge.pending { background: var(--amber-soft); color: var(--amber); }
    .badge.rejected { background: var(--crimson-soft); color: var(--crimson); }

    /* How-To & Bot Integration Guide */
    .guide-section {
      margin-top: 24px;
    }

    .guide-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      margin-top: 14px;
    }
    @media (max-width: 820px) {
      .guide-grid { grid-template-columns: 1fr; }
    }

    .guide-card {
      background: rgba(6, 8, 10, 0.65);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .guide-step {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--gold);
    }

    .guide-card h3 {
      font-family: var(--font-serif);
      font-size: 1.3rem;
      font-weight: 400;
      color: var(--text-0);
    }

    .guide-card p, .guide-card li {
      font-size: 13px;
      color: var(--text-1);
      line-height: 1.55;
    }

    .guide-card ul {
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .code-line {
      font-family: var(--font-mono);
      font-size: 11.5px;
      background: var(--bg-1);
      border: 1px solid var(--border-subtle);
      color: var(--text-0);
      padding: 8px 10px;
      border-radius: 7px;
      overflow-x: auto;
      white-space: nowrap;
    }

    .inline-code {
      font-family: var(--font-mono);
      font-size: 12px;
      background: rgba(255, 255, 255, 0.06);
      padding: 1px 6px;
      border-radius: 4px;
      color: var(--text-0);
    }

    /* Tabs */
    .tabs {
      display: inline-flex;
      gap: 4px;
      padding: 3px;
      background: var(--bg-0);
      border: 1px solid var(--border-subtle);
      border-radius: 9px;
    }
    .tab {
      cursor: pointer;
      border: none;
      background: transparent;
      color: var(--text-1);
      padding: 5px 11px;
      border-radius: 6px;
      font-family: var(--font-mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      transition: background 0.15s, color 0.15s;
    }
    .tab.active {
      background: var(--gold-soft);
      color: var(--gold);
    }

    /* Worker Diagnostics Footer */
    .worker-bar {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin-top: 22px;
    }
    @media (max-width: 820px) {
      .worker-bar { grid-template-columns: 1fr; }
    }

    .worker-chip {
      background: var(--bg-1);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 13px 15px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-family: var(--font-mono);
      font-size: 12px;
    }
    .worker-chip-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: var(--text-0);
      font-weight: 500;
    }
    .worker-chip-sub {
      color: var(--text-2);
      font-size: 11px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .empty {
      text-align: center;
      padding: 36px 16px;
      color: var(--text-2);
      font-family: var(--font-mono);
      font-size: 12px;
    }

    .footer-note {
      margin-top: 26px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
      border-top: 1px solid var(--border-subtle);
      padding-top: 16px;
    }

    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.45; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="masthead">
      <div>
        <div class="brand-eyebrow">
          <span>CLOD LEDGER VAULT</span>
          <span>//</span>
          <span id="bankIdentity">GOONBANK</span>
        </div>
        <h1 class="brand-title">GoonBank <em>Reserve</em></h1>
        <p class="brand-sub">Read-only solvency &amp; compounding ledger — 1% daily yield at 12:00 AM ET with 24h lockup.</p>
      </div>
      <div class="meta-strip">
        <div class="pill" title="Clod Ledger Connection">
          <span id="statusDot" class="dot"></span>
          <span id="statusText">Connecting...</span>
        </div>
        <div class="pill" title="Next 1% compounding interest cycle">
          <span>NEXT INTEREST</span>
          <strong id="countdown">--:--:--</strong>
        </div>
        <div class="pill">
          <span>ORDER</span>
          <strong id="withdrawalOrder">LIFO</strong>
        </div>
        <button class="btn" id="refreshBtn" type="button">↻ Refresh</button>
      </div>
    </header>

    <div id="tokenBanner" class="banner">
      <div>
        <strong>Clod API token not configured yet.</strong>
        Add <code>CLOD_API_TOKEN</code> in your Coolify environment variables and restart the container to activate live deposit ingestion, automated withdrawals, and live vault balance syncing.
      </div>
    </div>

    <div id="walletPendingBanner" class="banner">
      <div>
        <strong>Clod API connected — waiting for bank wallet to be created &amp; seeded.</strong>
        Once <code id="pendingWalletName">goonbank@Champion</code> is created on Clod Ledger, live vault balance tracking, deposit ingestion, and automated withdrawals will activate automatically on the next 10s poll.
      </div>
    </div>

    <div id="reserveBanner" class="banner danger">
      <div>
        <strong>Reserve Warning:</strong>
        Total user liabilities currently exceed the live Clod vault balance. Inspect vault liquidity immediately.
      </div>
    </div>

    <section class="kpi-grid">
      <article class="card kpi-card">
        <div class="kpi-label">
          <span>Live Clod Vault</span>
          <span id="vaultWalletTag" class="gold-txt">wallet</span>
        </div>
        <div class="kpi-value gold" id="kpiVault">—</div>
        <div class="kpi-sub">
          <span id="kpiClodUser">Account: —</span>
          <span id="kpiVaultSynced">—</span>
        </div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-label">
          <span>User Liabilities</span>
          <span id="kpiAccountsCount">0 accounts</span>
        </div>
        <div class="kpi-value" id="kpiLiabilities">0</div>
        <div class="split-bar"><div class="split-bar-fill" id="eligibleBar"></div></div>
        <div class="kpi-sub">
          <span class="pos" id="kpiEligible">Eligible: 0</span>
          <span class="muted" id="kpiLocked">Locked: 0</span>
        </div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-label">
          <span>Reserve Ratio</span>
          <span id="solvencyLabel">AUDITING</span>
        </div>
        <div class="kpi-value" id="kpiReserve">—</div>
        <div class="kpi-sub">
          <span id="kpiSurplus">Surplus: —</span>
          <span>1% / day</span>
        </div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-label">
          <span>Cumulative Interest</span>
          <span id="kpiRunsCount">0 runs</span>
        </div>
        <div class="kpi-value gold" id="kpiInterestPaid">0</div>
        <div class="kpi-sub">
          <span id="kpiLastRun">Last run: none</span>
          <span id="kpiNextEst">Est. next: +0</span>
        </div>
      </article>
    </section>

    <section class="main-grid">
      <div class="card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Depositor Balances</h2>
            <div class="panel-meta">Live breakdown of ≥24h interest-eligible &amp; locked balances</div>
          </div>
          <input
            type="search"
            id="accountSearch"
            class="search-input"
            placeholder="Filter Clod owner..."
            autocomplete="off"
          />
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Clod Owner</th>
                <th class="num">Total</th>
                <th class="num">Eligible (≥24h)</th>
                <th class="num">Locked (&lt;24h)</th>
                <th class="num">Est. 1% Yield</th>
              </tr>
            </thead>
            <tbody id="accountsBody">
              <tr><td colspan="5" class="empty">Loading depositor balances...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Interest Runs</h2>
            <div class="panel-meta">Daily 00:00 America/New_York</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Run Date (ET)</th>
                <th class="num">Total Paid</th>
                <th class="num">Executed</th>
              </tr>
            </thead>
            <tbody id="interestRunsBody">
              <tr><td colspan="3" class="empty">No interest runs recorded yet.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">Recent Ledger Activity</h2>
          <div class="panel-meta" id="activitySummary">Deposits, compounding interest, and withdrawals</div>
        </div>
        <div class="tabs" id="activityTabs">
          <button class="tab active" data-filter="all" type="button">All</button>
          <button class="tab" data-filter="deposit" type="button">Deposits</button>
          <button class="tab" data-filter="interest" type="button">Interest</button>
          <button class="tab" data-filter="withdrawal" type="button">Withdrawals</button>
          <button class="tab" data-filter="seed" type="button">Seeds</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Clod Owner</th>
              <th class="num">Amount</th>
              <th>Status</th>
              <th>Reference</th>
              <th class="num">Timestamp (UTC)</th>
            </tr>
          </thead>
          <tbody id="activityBody">
            <tr><td colspan="6" class="empty">Loading recent activity...</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card guide-section" id="how-to">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">How GoonBank Works &amp; Bot Integration Guide</h2>
          <div class="panel-meta">Deposit flow, automated withdrawals, treasury seeding, and read-only endpoints for the existing bot</div>
        </div>
      </div>

      <div class="guide-grid">
        <div class="guide-card">
          <div class="guide-step">01 // DEPOSITS</div>
          <h3>Depositing via Clod Ledger</h3>
          <p>
            Users deposit by sending Clod directly to <span class="inline-code" id="guideVaultTarget">goonbank@Champion</span>
            (created implicitly on first transaction).
          </p>
          <div class="code-line" id="guideDepositJson">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":100}</div>
          <ul>
            <li>Polled from <span class="inline-code">GET /entries</span> every <span id="guidePollSec">10</span>s and credited to <span class="inline-code">entry.from.owner</span> automatically.</li>
            <li>Deposits enter a <strong>24-hour lockup</strong> before earning <span class="inline-code">floor(eligible × 0.01)</span> daily at <strong>12:00 AM ET</strong>.</li>
          </ul>
        </div>

        <div class="guide-card">
          <div class="guide-step">02 // WITHDRAWALS</div>
          <h3>Requesting a Withdrawal</h3>
          <p>
            Users withdraw by submitting a Clod <strong>payment request</strong> from <span class="inline-code" id="guideBankOwner">goonbank@Champion</span>
            to their wallet.
          </p>
          <div class="code-line" id="guideWithdrawJson">POST /request {"from":{"name":"goonbank","owner":"673358575506292746"},"to":{"name":"wallet","owner":"&lt;user_id&gt;"},"amount":100}</div>
          <ul>
            <li>Polled from <span class="inline-code">GET /requests</span> every <span id="guidePollSec2">10</span>s; strictly scoped to the bank wallet.</li>
            <li><strong>Sufficient balance:</strong> Deducted <span class="inline-code" id="guideOrder">LIFO</span> (newest first, protecting matured 24h deposits) and auto-paid via <span class="inline-code">POST /request/pay</span>.</li>
            <li><strong>Insufficient balance:</strong> Rejected and auto-cancelled via <span class="inline-code">POST /request/cancel</span>.</li>
          </ul>
        </div>

        <div class="guide-card">
          <div class="guide-step">03 // TREASURY SEEDING</div>
          <h3>Seeding Vault Reserves</h3>
          <p>
            To seed <span class="inline-code" id="guideSeedTarget">GoonBank/wallet</span> with initial reserve liquidity
            <strong>without</strong> creating a user deposit liability or paying 1% daily interest on the seed:
          </p>
          <div class="code-line" id="guideSeedCmd">Send to goonbank@champion with memo: SEED initial reserve</div>
          <ul>
            <li>Any incoming transfer whose memo starts with <span class="inline-code">SEED</span> (case-insensitive) is recorded as a <strong>Treasury Seed</strong>, never a user liability.</li>
            <li>Alternatively, add treasury sender usernames to <span class="inline-code">TREASURY_OWNERS</span> (comma-separated) in Coolify env vars.</li>
          </ul>
        </div>

        <div class="guide-card">
          <div class="guide-step">04 // READ-ONLY API</div>
          <h3>Querying GoonBank from Your Bot</h3>
          <p>
            The existing Discord bot can fetch live read-only stats and per-user balances over HTTPS (all endpoints are strictly <span class="inline-code">GET</span>-only):
          </p>
          <div class="code-line">GET /api/overview</div>
          <div class="code-line">GET /api/accounts/&lt;clod_username&gt;</div>
          <div class="code-line">GET /health</div>
          <p class="muted" style="font-size:12px;">
            <span class="inline-code">/api/accounts/:owner</span> returns <span class="inline-code">total</span>, <span class="inline-code">eligible</span> (≥24h), <span class="inline-code">locked</span> (&lt;24h), <span class="inline-code">estimatedDailyInterest</span>, and the last 25 ledger entries.
          </p>
        </div>
      </div>
    </section>

    <section class="worker-bar">
      <div class="worker-chip">
        <div class="worker-chip-head">
          <span>Deposit Poller</span>
          <span id="wDepositState" class="muted">—</span>
        </div>
        <div class="worker-chip-sub" id="wDepositSub">Waiting...</div>
      </div>
      <div class="worker-chip">
        <div class="worker-chip-head">
          <span>Withdrawal Poller</span>
          <span id="wWithdrawalState" class="muted">—</span>
        </div>
        <div class="worker-chip-sub" id="wWithdrawalSub">Waiting...</div>
      </div>
      <div class="worker-chip">
        <div class="worker-chip-head">
          <span>Daily Interest Cron</span>
          <span id="wInterestState" class="pos">ARMED</span>
        </div>
        <div class="worker-chip-sub" id="wInterestSub">00:00 America/New_York</div>
      </div>
    </section>

    <footer class="footer-note">
      <span>GoonBank Read-Only Monitor · SQLite WAL Ledger</span>
      <span id="lastUpdated">Last refreshed: —</span>
    </footer>
  </div>

  <script>
    const state = {
      data: null,
      filter: 'all',
      search: '',
      nextInterestIso: null,
    };

    const fmtNum = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('en-US') : '—');
    const esc = (s) => String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    function fmtUtc(iso) {
      if (!iso) return '—';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return esc(iso);
      return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
    }

    function fmtRelative(iso) {
      if (!iso) return 'never';
      const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
      if (diffSec < 60) return diffSec + 's ago';
      if (diffSec < 3600) return Math.floor(diffSec / 60) + 'm ago';
      if (diffSec < 86400) return Math.floor(diffSec / 3600) + 'h ago';
      return Math.floor(diffSec / 86400) + 'd ago';
    }

    function updateCountdown() {
      const el = document.getElementById('countdown');
      if (!state.nextInterestIso) {
        el.textContent = '--:--:--';
        return;
      }
      const diff = Math.max(0, new Date(state.nextInterestIso).getTime() - Date.now());
      const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
      el.textContent = h + ':' + m + ':' + s;
    }

    function renderAccounts() {
      const tbody = document.getElementById('accountsBody');
      const accounts = (state.data?.accounts ?? []).filter((a) => {
        if (!state.search) return true;
        const q = state.search.toLowerCase();
        return (
          a.clodOwner.toLowerCase().includes(q) ||
          (a.displayName && a.displayName.toLowerCase().includes(q))
        );
      });

      if (accounts.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty">No active depositor balances yet.</td></tr>';
        return;
      }

      tbody.innerHTML = accounts.map((a) => \`
        <tr>
          <td class="owner-cell" title="\${esc(a.clodOwner)}">\${esc(a.displayName || a.clodOwner)}</td>
          <td class="num"><strong>\${fmtNum(a.total)}</strong></td>
          <td class="num pos">\${fmtNum(a.eligible)}</td>
          <td class="num muted">\${fmtNum(a.locked)}</td>
          <td class="num gold-txt">+\${fmtNum(a.estimatedDailyInterest)}</td>
        </tr>
      \`).join('');
    }

    function renderActivity() {
      const tbody = document.getElementById('activityBody');
      const items = (state.data?.recentActivity ?? []).filter((item) =>
        state.filter === 'all' || item.type === state.filter
      );

      if (items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty">No matching ledger transactions yet.</td></tr>';
        return;
      }

      tbody.innerHTML = items.map((item) => {
        const sign = item.type === 'withdrawal' ? '−' : '+';
        const amtClass =
          item.type === 'withdrawal'
            ? 'neg'
            : item.type === 'interest'
              ? 'gold-txt'
              : item.type === 'seed'
                ? ''
                : 'pos';
        return \`
          <tr>
            <td><span class="badge \${esc(item.type)}">\${esc(item.type)}</span></td>
            <td class="owner-cell" title="\${esc(item.clodOwner)}">\${esc(item.displayName || item.clodOwner)}</td>
            <td class="num \${amtClass}">\${sign}\${fmtNum(item.amount)}</td>
            <td><span class="badge \${esc(item.status)}">\${esc(item.status)}</span></td>
            <td class="muted" style="font-family:var(--font-mono);font-size:12px">\${esc(item.id)}</td>
            <td class="num muted" title="\${esc(item.createdAt)}">\${fmtUtc(item.createdAt)}</td>
          </tr>
        \`;
      }).join('');
    }

    function renderOverview(d) {
      state.data = d;
      state.nextInterestIso = d.nextInterestRunIso;

      const walletDisplay =
        d.clod.walletDisplay ||
        (d.config.bankWalletName + '@' + (d.clod.accountUsername || d.config.bankClodOwner));
      document.getElementById('bankIdentity').textContent = walletDisplay.toUpperCase();
      document.getElementById('vaultWalletTag').textContent = walletDisplay;
      document.getElementById('withdrawalOrder').textContent = d.config.withdrawalOrder;

      const pollSec = Math.round((d.config.pollIntervalMs || 10000) / 1000);
      const bankRefJson = JSON.stringify({ name: d.config.bankWalletName, owner: d.config.bankClodOwner });
      document.getElementById('guideVaultTarget').textContent = walletDisplay;
      document.getElementById('guideSeedTarget').textContent = walletDisplay;
      document.getElementById('guideBankOwner').textContent = walletDisplay;
      document.getElementById('guideDepositJson').textContent =
        'POST /send {"to":' + bankRefJson + ',"amount":100}';
      document.getElementById('guideWithdrawJson').textContent =
        'POST /request {"from":' + bankRefJson + ',"to":{"name":"wallet","owner":"<user_id>"},"amount":100}';
      document.getElementById('guideSeedCmd').textContent =
        'POST /send {"to":' + bankRefJson + ',"amount":1000,"memo":"SEED initial reserve"}';
      document.getElementById('pendingWalletName').textContent = walletDisplay;
      document.getElementById('guideOrder').textContent = d.config.withdrawalOrder;
      document.getElementById('guidePollSec').textContent = String(pollSec);
      document.getElementById('guidePollSec2').textContent = String(pollSec);

      const dot = document.getElementById('statusDot');
      const statusText = document.getElementById('statusText');
      const tokenBanner = document.getElementById('tokenBanner');
      const walletPendingBanner = document.getElementById('walletPendingBanner');
      const reserveBanner = document.getElementById('reserveBanner');

      if (!d.clod.configured) {
        dot.className = 'dot warn';
        statusText.textContent = 'Awaiting API Token';
        tokenBanner.classList.add('show');
        walletPendingBanner.classList.remove('show');
      } else if (d.clod.connected && d.clod.walletFound) {
        dot.className = 'dot live';
        statusText.textContent = 'Clod Live';
        tokenBanner.classList.remove('show');
        walletPendingBanner.classList.remove('show');
      } else if (d.clod.connected && !d.clod.walletFound) {
        dot.className = 'dot warn';
        statusText.textContent = 'Clod Live · Wallet Pending';
        tokenBanner.classList.remove('show');
        walletPendingBanner.classList.add('show');
      } else {
        dot.className = 'dot err';
        statusText.textContent = 'Clod Sync Error';
        tokenBanner.classList.remove('show');
        walletPendingBanner.classList.remove('show');
      }

      const vaultVal = d.clod.vaultBalance;
      const totalLiab = d.liabilities.total;

      document.getElementById('kpiVault').textContent = vaultVal !== null ? fmtNum(vaultVal) : '—';
      document.getElementById('kpiClodUser').textContent =
        d.clod.accountUsername ? 'Clod: ' + d.clod.accountUsername : (d.clod.configured ? 'Clod: connecting' : 'Clod: unconfigured');
      document.getElementById('kpiVaultSynced').textContent =
        d.clod.lastFetchedAt ? fmtRelative(d.clod.lastFetchedAt) : '—';

      document.getElementById('kpiLiabilities').textContent = fmtNum(totalLiab);
      document.getElementById('kpiAccountsCount').textContent =
        d.liabilities.activeAccounts + (d.liabilities.activeAccounts === 1 ? ' account' : ' accounts');
      document.getElementById('kpiEligible').textContent = 'Eligible: ' + fmtNum(d.liabilities.eligible);
      document.getElementById('kpiLocked').textContent = 'Locked: ' + fmtNum(d.liabilities.locked);
      const eligiblePct = totalLiab > 0 ? Math.round((d.liabilities.eligible / totalLiab) * 100) : 0;
      document.getElementById('eligibleBar').style.width = eligiblePct + '%';

      const kpiReserve = document.getElementById('kpiReserve');
      const solvencyLabel = document.getElementById('solvencyLabel');
      const kpiSurplus = document.getElementById('kpiSurplus');

      if (vaultVal === null) {
        kpiReserve.textContent = '—';
        kpiReserve.className = 'kpi-value';
        solvencyLabel.textContent = d.clod.configured ? 'OFFLINE' : 'PENDING TOKEN';
        kpiSurplus.textContent = 'Surplus: —';
        reserveBanner.classList.remove('show');
      } else {
        const surplus = vaultVal - totalLiab;
        kpiSurplus.textContent = (surplus >= 0 ? 'Surplus: +' : 'Deficit: ') + fmtNum(surplus);
        if (totalLiab === 0) {
          kpiReserve.textContent = vaultVal > 0 ? '∞' : '100.0%';
          kpiReserve.className = 'kpi-value good';
          solvencyLabel.textContent = 'SOLVENT';
          reserveBanner.classList.remove('show');
        } else {
          const ratio = (vaultVal / totalLiab) * 100;
          kpiReserve.textContent = ratio.toFixed(1) + '%';
          if (ratio >= 100) {
            kpiReserve.className = 'kpi-value good';
            solvencyLabel.textContent = 'SOLVENT';
            reserveBanner.classList.remove('show');
          } else {
            kpiReserve.className = 'kpi-value bad';
            solvencyLabel.textContent = 'UNDERFUNDED';
            reserveBanner.classList.add('show');
          }
        }
      }

      document.getElementById('kpiInterestPaid').textContent = fmtNum(d.counters.cumulativeInterestPaid);
      document.getElementById('kpiRunsCount').textContent =
        d.interestRuns.length + (d.interestRuns.length === 1 ? ' run' : ' runs');
      document.getElementById('kpiLastRun').textContent =
        d.interestRuns[0] ? 'Last: ' + d.interestRuns[0].run_date : 'Last run: none';
      const estNext = (d.accounts ?? []).reduce((sum, a) => sum + a.estimatedDailyInterest, 0);
      document.getElementById('kpiNextEst').textContent = 'Est. next: +' + fmtNum(estNext);

      const runsBody = document.getElementById('interestRunsBody');
      if (!d.interestRuns || d.interestRuns.length === 0) {
        runsBody.innerHTML = '<tr><td colspan="3" class="empty">No midnight interest runs executed yet.</td></tr>';
      } else {
        runsBody.innerHTML = d.interestRuns.map((r) => \`
          <tr>
            <td class="owner-cell">\${esc(r.run_date)}</td>
            <td class="num gold-txt">+\${fmtNum(r.total_paid)}</td>
            <td class="num muted">\${fmtRelative(r.executed_at)}</td>
          </tr>
        \`).join('');
      }

      document.getElementById('activitySummary').textContent =
        fmtNum(d.counters.totalDepositsCount) + ' deposits · ' +
        fmtNum(d.counters.totalWithdrawalsCompleted) + ' paid · ' +
        fmtNum(d.counters.totalWithdrawalsPending) + ' pending · ' +
        fmtNum(d.counters.totalWithdrawalsRejected) + ' rejected' +
        (d.counters.treasurySeededTotal > 0 ? ' · ' + fmtNum(d.counters.treasurySeededTotal) + ' seeded' : '');

      // Worker cards
      const depW = d.workers.deposits;
      document.getElementById('wDepositState').textContent = depW.running ? (depW.lastError ? 'ERROR' : 'RUNNING') : 'PAUSED';
      document.getElementById('wDepositState').className = depW.running ? (depW.lastError ? 'neg' : 'pos') : 'muted';
      document.getElementById('wDepositSub').textContent = depW.lastError
        ? depW.lastError
        : (depW.lastSuccessAt ? 'Last ok ' + fmtRelative(depW.lastSuccessAt) + ' · ' + fmtNum(depW.processedTotal) + ' ingested' : 'Waiting for Clod API token');

      const wdrW = d.workers.withdrawals;
      document.getElementById('wWithdrawalState').textContent = wdrW.running ? (wdrW.lastError ? 'ERROR' : 'RUNNING') : 'PAUSED';
      document.getElementById('wWithdrawalState').className = wdrW.running ? (wdrW.lastError ? 'neg' : 'pos') : 'muted';
      document.getElementById('wWithdrawalSub').textContent = wdrW.lastError
        ? wdrW.lastError
        : (wdrW.lastSuccessAt ? 'Last ok ' + fmtRelative(wdrW.lastSuccessAt) + ' · ' + fmtNum(wdrW.processedTotal) + ' settled' : 'Waiting for Clod API token');

      document.getElementById('wInterestSub').textContent =
        d.nextInterestRunIso ? 'Next: ' + fmtUtc(d.nextInterestRunIso) : '00:00 America/New_York';

      document.getElementById('lastUpdated').textContent =
        'Last refreshed: ' + fmtUtc(d.generatedAt) + ' · Auto-refresh 10s';

      renderAccounts();
      renderActivity();
      updateCountdown();
    }

    async function fetchOverview() {
      try {
        const res = await fetch('/api/overview', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        renderOverview(data);
      } catch (err) {
        document.getElementById('statusDot').className = 'dot err';
        document.getElementById('statusText').textContent = 'Dashboard Offline';
      }
    }

    document.getElementById('accountSearch').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderAccounts();
    });

    document.getElementById('activityTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      document.querySelectorAll('#activityTabs .tab').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      renderActivity();
    });

    document.getElementById('refreshBtn').addEventListener('click', () => {
      void fetchOverview();
    });

    void fetchOverview();
    setInterval(fetchOverview, 10_000);
    setInterval(updateCountdown, 1_000);
  </script>
</body>
</html>`;
}
