export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GoonBank</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg-0: #07090b;
      --bg-1: #0e1217;
      --bg-2: #151b23;
      --border: rgba(255, 255, 255, 0.08);
      --border-gold: rgba(212, 168, 67, 0.28);
      --text-0: #f3efe6;
      --text-1: #a4acb8;
      --text-2: #666f7d;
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
      --radius: 10px;
      --font-serif: 'Instrument Serif', Georgia, serif;
      --font-sans: 'DM Sans', system-ui, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, monospace;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      background: var(--bg-0);
      color: var(--text-0);
      font-family: var(--font-sans);
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
      line-height: 1.5;
    }

    .shell {
      max-width: 1120px;
      margin: 0 auto;
      padding: 24px 20px 56px;
    }

    /* Top Bar */
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 28px;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: var(--text-0);
    }

    .brand-name {
      font-family: var(--font-serif);
      font-size: 1.9rem;
      font-weight: 400;
      line-height: 1;
      letter-spacing: -0.01em;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--text-2);
      flex-shrink: 0;
    }
    .dot.live { background: var(--emerald); box-shadow: 0 0 8px rgba(34, 197, 94, 0.6); }
    .dot.warn { background: var(--amber); }
    .dot.err { background: var(--crimson); }

    .nav {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .nav a {
      text-decoration: none;
      color: var(--text-1);
      font-size: 13.5px;
      font-weight: 500;
      padding: 7px 13px;
      border-radius: 8px;
      transition: color 0.15s, background 0.15s;
    }
    .nav a:hover {
      color: var(--text-0);
      background: var(--bg-1);
    }
    .nav a.active {
      color: var(--gold);
      background: var(--gold-soft);
    }

    .countdown-box {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text-1);
    }
    .countdown-box strong {
      color: var(--text-0);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    /* Alert Banner (only shown when action needed) */
    .alert {
      display: none;
      padding: 12px 16px;
      border-radius: var(--radius);
      margin-bottom: 20px;
      font-size: 13px;
      border: 1px solid rgba(245, 158, 11, 0.35);
      background: rgba(245, 158, 11, 0.09);
      color: #fde68a;
    }
    .alert.show { display: block; }
    .alert.danger {
      border-color: rgba(239, 68, 68, 0.4);
      background: rgba(239, 68, 68, 0.1);
      color: #fecaca;
    }

    /* Pages */
    .page { display: none; }
    .page.active { display: block; }

    /* Cards & Grids */
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .grid-4 {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    @media (max-width: 860px) {
      .grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-3 { grid-template-columns: 1fr; }
    }
    @media (max-width: 640px) {
      .grid-2, .grid-4 { grid-template-columns: 1fr; }
    }

    .card {
      background: var(--bg-1);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px;
    }
    .card.highlight {
      border-color: var(--border-gold);
    }
    .card.danger {
      border-color: rgba(239, 68, 68, 0.3);
    }

    .metric-label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-1);
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .metric-val {
      font-family: var(--font-mono);
      font-size: clamp(1.7rem, 2.6vw, 2.3rem);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.02em;
      color: var(--text-0);
      line-height: 1.15;
    }
    .metric-val.sm {
      font-size: 1.35rem;
    }
    .metric-val.gold { color: var(--gold); }
    .metric-val.pos { color: var(--emerald); }
    .metric-val.neg { color: var(--crimson); }

    .metric-foot {
      margin-top: 10px;
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text-2);
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }
    .metric-foot span strong {
      color: var(--text-1);
      font-weight: 500;
    }

    .section-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }

    .section-title {
      font-size: 15px;
      font-weight: 600;
      color: var(--text-0);
    }

    .search {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 6px 11px;
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 12px;
      width: 200px;
      outline: none;
    }
    .search:focus { border-color: var(--gold); }

    /* Tables */
    .table-wrap { overflow-x: auto; }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    th {
      text-align: left;
      padding: 9px 10px;
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 500;
      color: var(--text-2);
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }

    td {
      padding: 11px 10px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.04);
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    tbody tr:last-child td { border-bottom: none; }
    tbody tr:hover { background: rgba(255, 255, 255, 0.02); }

    .num { text-align: right; font-family: var(--font-mono); }
    .mono { font-family: var(--font-mono); }
    .muted { color: var(--text-2); }
    .pos { color: var(--emerald); }
    .neg { color: var(--crimson); }
    .gold { color: var(--gold); }

    /* Minimal Status Tag */
    .tag {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      font-family: var(--font-mono);
      font-size: 11px;
      text-transform: lowercase;
    }
    .tag.active, .tag.loan { background: var(--amber-soft); color: var(--amber); }
    .tag.defaulted, .tag.rejected, .tag.collateral_seizure { background: var(--crimson-soft); color: var(--crimson); }
    .tag.repaid, .tag.completed, .tag.credited, .tag.deposit, .tag.loan_repayment { background: var(--emerald-soft); color: var(--emerald); }
    .tag.interest { background: var(--gold-soft); color: var(--gold); }
    .tag.withdrawal { background: var(--sky-soft); color: var(--sky); }
    .tag.seed, .tag.seeded { background: rgba(168, 85, 247, 0.14); color: #c084fc; }
    .tag.pending { background: var(--amber-soft); color: var(--amber); }

    /* Tabs */
    .tabs {
      display: inline-flex;
      gap: 4px;
      background: var(--bg-0);
      padding: 3px;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .tab {
      cursor: pointer;
      border: none;
      background: transparent;
      color: var(--text-1);
      padding: 5px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
    }
    .tab.active {
      background: var(--bg-2);
      color: var(--text-0);
    }

    /* Docs */
    .doc-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .doc-card h3 {
      font-size: 15px;
      font-weight: 600;
      color: var(--text-0);
    }
    .doc-card p, .doc-card li {
      font-size: 13px;
      color: var(--text-1);
    }
    .doc-card ul {
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .code {
      font-family: var(--font-mono);
      font-size: 11.5px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      color: var(--text-0);
      padding: 9px 11px;
      border-radius: 7px;
      overflow-x: auto;
      white-space: nowrap;
    }

    .empty {
      text-align: center;
      padding: 28px 12px;
      color: var(--text-2);
      font-size: 13px;
    }

    .loan-masthead {
      margin-bottom: 22px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border-gold);
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
    }

    .loan-masthead-title {
      font-family: var(--font-serif);
      font-size: clamp(2rem, 3.6vw, 2.8rem);
      font-weight: 400;
      line-height: 1;
      letter-spacing: -0.01em;
      color: var(--text-0);
    }

    .loan-masthead-title em {
      font-style: italic;
      color: var(--gold);
    }

    #page-loans .card {
      position: relative;
      overflow: hidden;
    }

    #page-loans .card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), transparent);
      opacity: 0.55;
    }

    #page-loans .card.danger::before {
      background: linear-gradient(90deg, transparent, var(--crimson), transparent);
      opacity: 0.7;
    }

    #page-loans .section-title {
      font-family: var(--font-serif);
      font-size: 1.55rem;
      font-weight: 400;
      color: var(--text-0);
    }

    /* Calculator & Loan Detail Inspector */
    .inline-form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .btn {
      cursor: pointer;
      border: 1px solid var(--border-gold);
      background: var(--gold-soft);
      color: var(--gold);
      padding: 6px 12px;
      border-radius: 7px;
      font-family: var(--font-mono);
      font-size: 12px;
      transition: background 0.15s, border-color 0.15s;
    }
    .btn:hover {
      background: rgba(212, 168, 67, 0.2);
    }
    .btn.ghost {
      border-color: var(--border);
      background: var(--bg-0);
      color: var(--text-1);
    }
    .btn.ghost:hover {
      color: var(--text-0);
      border-color: rgba(255, 255, 255, 0.2);
    }

    .calc-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 820px) {
      .calc-grid { grid-template-columns: 1fr; }
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 14px;
    }
    .field label {
      font-size: 12px;
      color: var(--text-1);
      display: flex;
      justify-content: space-between;
    }
    .field input[type="number"],
    .field input[type="text"] {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 8px 11px;
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 13px;
      outline: none;
      width: 100%;
    }
    .field input:focus { border-color: var(--gold); }
    .field input[type="range"] {
      width: 100%;
      accent-color: var(--gold);
      cursor: pointer;
    }

    .presets {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 2px;
    }

    .calc-summary {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    @media (max-width: 560px) {
      .calc-summary { grid-template-columns: 1fr; }
    }
    .mini-stat {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
    }
    .mini-stat .k {
      font-size: 11px;
      color: var(--text-2);
      margin-bottom: 4px;
    }
    .mini-stat .v {
      font-family: var(--font-mono);
      font-size: 1rem;
      font-weight: 600;
      color: var(--text-0);
    }

    tr.clickable { cursor: pointer; }
    tr.selected-row { background: rgba(212, 168, 67, 0.08); }
    tr.default-row td { color: #fca5a5; }

    .detail-box {
      display: none;
      margin-bottom: 20px;
    }
    .detail-box.show { display: block; }

    .copy-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 10px;
    }
    .copy-row .code { flex: 1; }

    .stack {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <a href="/" class="brand" data-route="/">
        <span id="statusDot" class="dot" title="Connection status"></span>
        <span class="brand-name">GoonBank</span>
      </a>
      <nav class="nav" id="mainNav">
        <a href="/" data-route="/">Overview</a>
        <a href="/loans" data-route="/loans">Loans</a>
        <a href="/activity" data-route="/activity">Activity</a>
        <a href="/docs" data-route="/docs">Guide</a>
      </nav>
      <div class="countdown-box">
        <span>Next interest</span>
        <strong id="countdown">--:--:--</strong>
      </div>
    </header>

    <div id="alertBox" class="alert"></div>

    <!-- PAGE 1: OVERVIEW -->
    <main id="page-overview" class="page">
      <div class="grid-2">
        <section class="card highlight">
          <div class="metric-label">
            <span>Vault Balance</span>
            <span class="mono muted" id="vaultName">goonbank@Champion</span>
          </div>
          <div class="metric-val gold" id="kpiVault">—</div>
          <div class="metric-foot">
            <span>Net reserve: <strong id="kpiReserve">—</strong></span>
            <span>Seeded: <strong id="kpiSeeded">0</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label">
            <span>Total Deposits</span>
            <span class="mono muted" id="kpiDepositorCount">0 accounts</span>
          </div>
          <div class="metric-val" id="kpiDeposits">0</div>
          <div class="metric-foot">
            <span>Eligible (≥24h): <strong class="pos" id="kpiEligible">0</strong></span>
            <span>Locked (&lt;24h): <strong id="kpiLocked">0</strong></span>
          </div>
        </section>
      </div>

      <div class="grid-2" style="margin-bottom:24px;">
        <section class="card">
          <div class="metric-label">
            <span>Next Interest Payment (1% / day)</span>
            <span class="mono muted">12:00 AM ET</span>
          </div>
          <div class="metric-val sm gold" id="kpiNextPayout">+0</div>
          <div class="metric-foot">
            <span>Paid to date: <strong id="kpiTotalInterest">0</strong></span>
            <span>Last run: <strong id="kpiLastRun">none</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label">
            <span>Loans</span>
            <a href="/loans" data-route="/loans" style="color:var(--gold);text-decoration:none;font-size:12px;">View terms →</a>
          </div>
          <div class="metric-val sm" id="kpiLoansOut">0</div>
          <div class="metric-foot">
            <span>Available to lend: <strong class="gold" id="kpiLoansAvail">0</strong></span>
            <span>Active: <strong id="kpiLoansActive">0</strong></span>
            <span>Defaulted: <strong id="kpiLoansDefault">0</strong></span>
          </div>
        </section>
      </div>

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Depositors</h2>
          <input type="search" id="accountSearch" class="search" placeholder="Search account..." autocomplete="off" />
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th class="num">Total</th>
                <th class="num">Eligible (≥24h)</th>
                <th class="num">Locked (&lt;24h)</th>
                <th class="num">Collateral</th>
                <th class="num">Loan Owed</th>
              </tr>
            </thead>
            <tbody id="accountsBody">
              <tr><td colspan="6" class="empty">No deposits yet.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>

    <!-- PAGE 2: LOANS -->
    <main id="page-loans" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">GoonBank <em>Reserve</em></h1>
        <form id="loanLookupForm" class="inline-form">
          <input type="search" id="loanLookupInput" class="search" placeholder="Look up your username or ID..." autocomplete="off" />
          <button type="submit" class="btn">Inspect</button>
        </form>
      </div>

      <!-- Detailed Loan / Borrower Inspector (opens on lookup or clicking a loan row) -->
      <section id="loanDetailBox" class="card highlight detail-box">
        <div class="section-head">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h2 class="section-title" id="detailHeading">Loan Details</h2>
            <span id="detailStatusTag" class="tag"></span>
          </div>
          <button type="button" id="closeDetailBtn" class="btn ghost">Close</button>
        </div>
        <div id="detailContent"></div>
      </section>

      <div class="grid-3">
        <section class="card highlight">
          <div class="metric-label"><span>Available to Lend</span></div>
          <div class="metric-val sm gold" id="loanAvail">0</div>
          <div class="metric-foot"><span>75% cap: <strong id="loanCap">0</strong></span></div>
        </section>
        <section class="card">
          <div class="metric-label"><span>Outstanding (Principal + Interest)</span></div>
          <div class="metric-val sm" id="loanOut">0</div>
          <div class="metric-foot"><span>Pool utilization: <strong id="loanUtil">0%</strong></span></div>
        </section>
        <section class="card">
          <div class="metric-label"><span>Total Loan Pool</span></div>
          <div class="metric-val sm" id="loanPool">0</div>
          <div class="metric-foot">
            <span>Active: <strong id="loanActiveCnt">0</strong></span>
            <span>Defaulted: <strong class="neg" id="loanDefaultCnt">0</strong></span>
          </div>
        </section>
      </div>

      <div class="grid-4">
        <div class="card">
          <div class="metric-label"><span>Loan Interest</span></div>
          <div class="metric-val sm gold" id="termDaily">12% / day</div>
          <div class="metric-foot"><span id="termWindow">Compounds daily · 7d term</span></div>
        </div>
        <div class="card danger">
          <div class="metric-label"><span>After 7 Days Unpaid</span></div>
          <div class="metric-val sm neg" id="termDefault">100% / day</div>
          <div class="metric-foot"><span>Collateral seized · deposits garnished</span></div>
        </div>
        <div class="card">
          <div class="metric-label"><span>Personal Limit</span></div>
          <div class="metric-val sm" id="termPersonal">50,000 / 10×</div>
          <div class="metric-foot"><span>50k uncollateralized · 10× deposits</span></div>
        </div>
        <div class="card">
          <div class="metric-label"><span>Global Pool Cap</span></div>
          <div class="metric-val sm" id="termGlobal">75% max</div>
          <div class="metric-foot"><span>1 open loan per user</span></div>
        </div>
      </div>

      <div class="stack">
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Loans</h2>
            <span class="muted" style="font-size:12px;">Click any loan for full breakdown &amp; repay payload</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Borrower</th>
                  <th class="num">Principal</th>
                  <th class="num">Interest</th>
                  <th class="num">Total Owed</th>
                  <th class="num">Collateral</th>
                  <th>Status</th>
                  <th class="num">Due (UTC)</th>
                </tr>
              </thead>
              <tbody id="loansBody">
                <tr><td colspan="8" class="empty">No loans issued yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Interactive Loan Payoff & Eligibility Calculator -->
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Loan Calculator</h2>
            <span id="calcEligibility" class="tag credited">Eligible</span>
          </div>
          <div class="calc-grid">
            <div>
              <div class="field">
                <label for="calcAmount">
                  <span>Borrow Amount</span>
                  <span class="mono muted" id="calcMaxHint">Max: 50,000</span>
                </label>
                <input type="number" id="calcAmount" min="1" step="100" value="10000" />
                <div class="presets">
                  <button type="button" class="btn ghost calc-preset" data-amt="10000">10k</button>
                  <button type="button" class="btn ghost calc-preset" data-amt="50000">50k</button>
                  <button type="button" class="btn ghost calc-preset" data-amt="100000">100k</button>
                  <button type="button" class="btn ghost calc-preset" data-amt="500000">500k</button>
                </div>
              </div>
              <div class="field">
                <label for="calcDeposits">
                  <span>Your GoonBank Deposits (for 10× collateral tier)</span>
                </label>
                <input type="number" id="calcDeposits" min="0" step="100" value="0" />
              </div>
              <div class="field">
                <label for="calcDays">
                  <span>Repay on Day <strong class="mono gold" id="calcDaysLabel">7</strong></span>
                  <span class="muted" id="calcRateLabel">12% / day</span>
                </label>
                <input type="range" id="calcDays" min="1" max="10" value="7" />
              </div>
              <div class="calc-summary">
                <div class="mini-stat">
                  <div class="k">Total Payoff</div>
                  <div class="v gold" id="calcTotal">22,106.81</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Total Interest</div>
                  <div class="v" id="calcInterest">12,106.81</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Collateral Locked</div>
                  <div class="v" id="calcCollateral">0</div>
                </div>
              </div>
              <div class="copy-row">
                <div class="code" id="calcRequestCmd">POST /request ...</div>
                <button type="button" class="btn ghost" id="copyCalcCmd">Copy</button>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Rate</th>
                    <th class="num">Daily Interest</th>
                    <th class="num">Total Owed</th>
                  </tr>
                </thead>
                <tbody id="calcScheduleBody"></tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </main>

    <!-- PAGE 3: ACTIVITY -->
    <main id="page-activity" class="page">
      <div class="stack">
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Transactions</h2>
            <div class="tabs" id="activityTabs">
              <button class="tab active" data-filter="all" type="button">All</button>
              <button class="tab" data-filter="deposit" type="button">Deposits</button>
              <button class="tab" data-filter="withdrawal" type="button">Withdrawals</button>
              <button class="tab" data-filter="loan" type="button">Loans</button>
              <button class="tab" data-filter="interest" type="button">Interest</button>
              <button class="tab" data-filter="seed" type="button">Seeds</button>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Account</th>
                  <th class="num">Amount</th>
                  <th>Status</th>
                  <th class="num">Time (UTC)</th>
                </tr>
              </thead>
              <tbody id="activityBody">
                <tr><td colspan="5" class="empty">No transactions yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Interest Runs</h2>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date (ET)</th>
                  <th class="num">Total Paid</th>
                  <th class="num">Executed (UTC)</th>
                </tr>
              </thead>
              <tbody id="interestRunsBody">
                <tr><td colspan="3" class="empty">No interest runs yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>

    <!-- PAGE 4: GUIDE -->
    <main id="page-docs" class="page">
      <div class="stack">
        <div class="grid-2" style="margin-bottom:0;">
          <section class="card doc-card">
            <h3>1. Borrow a Loan</h3>
            <p>Submit a Clod payment request against <span class="mono" id="docVault">goonbank@Champion</span> with memo starting with <span class="mono">LOAN</span>.</p>
            <div class="code" id="docLoan">POST /request {"from":{"name":"goonbank","owner":"673358575506292746"},"to":{"name":"wallet","owner":"&lt;user_id&gt;"},"amount":10000,"memo":"LOAN"}</div>
            <ul>
              <li><strong>Limits:</strong> Up to <strong>50,000</strong> uncollateralized, or up to <strong>10×</strong> your GoonBank deposits (collateral locked while open). Max 1 open loan per user; global cap <strong>75%</strong> of loan pool.</li>
              <li><strong>Approval:</strong> GoonBank polls every 10s. Valid requests are auto-paid via <span class="mono">/request/pay</span>; requests violating caps are auto-cancelled via <span class="mono">/request/cancel</span>.</li>
              <li><strong>Interest:</strong> Compounds <strong>12%/day</strong> at 12:00 AM ET for 7 days.</li>
            </ul>
          </section>

          <section class="card doc-card">
            <h3>2. Repay &amp; Default Rules</h3>
            <p>Send Clod to <span class="mono" id="docVault2">goonbank@Champion</span> with memo starting with <span class="mono">REPAY</span> (partial or full repayment allowed anytime).</p>
            <div class="code" id="docRepay">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":11200,"memo":"REPAY"}</div>
            <ul>
              <li><strong>Waterfall:</strong> Payments reduce accrued interest first, then principal. Any overpayment above total owed is credited to your savings balance.</li>
              <li><strong>7-Day Default:</strong> Unpaid loans flip to <span class="mono">defaulted</span> past 7 days — GoonBank collateral is seized automatically, rate jumps to <strong>100%/day</strong> compounding, and <strong>100% of any new deposits</strong> are auto-garnished until fully paid.</li>
            </ul>
          </section>

          <section class="card doc-card">
            <h3>3. Bot Tracking &amp; Read-Only API</h3>
            <p>The existing Discord bot can query live vault, account, and loan details via <span class="mono">GET</span> endpoints (accepts owner ID <em>or</em> display name like <span class="mono">Champion</span>):</p>
            <div class="code">GET /api/accounts/&lt;username_or_id&gt;</div>
            <div class="code">GET /api/loans · GET /api/loans/&lt;loan_id&gt;</div>
            <div class="code">GET /api/overview · GET /health</div>
            <ul>
              <li><span class="mono">/api/accounts/:user</span> returns <span class="mono">total</span>, <span class="mono">eligible</span>, <span class="mono">locked</span>, <span class="mono">collateralLocked</span>, <span class="mono">withdrawable</span>, <span class="mono">maxBorrowable</span>, full <span class="mono">openLoan</span> detail, and <span class="mono">history</span>.</li>
              <li><span class="mono">/api/loans/:id</span> returns principal, accrued interest, <span class="mono">nextMidnightInterest</span>, <span class="mono">interestHistory</span>, and <span class="mono">repayments</span>.</li>
            </ul>
          </section>

          <section class="card doc-card">
            <h3>4. Deposits, Withdrawals &amp; Dashboard</h3>
            <p>Regular savings earn <strong>1%/day</strong> compounding at 12:00 AM ET after a 24h lockup. Seed reserves with memo <span class="mono">SEED</span>.</p>
            <div class="code" id="docDeposit">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":100}</div>
            <div class="code" id="docWithdraw">POST /request {"from":{"name":"goonbank","owner":"673358575506292746"},"to":{"name":"wallet","owner":"&lt;user_id&gt;"},"amount":100}</div>
            <div class="code" id="docSeed">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":2000000,"memo":"SEED"}</div>
            <ul>
              <li><strong>Deep Links:</strong> Link users directly to <span class="mono">/loans?account=&lt;username&gt;</span> or <span class="mono">/loans?loan=&lt;id&gt;</span> to inspect their payoff breakdown and repayment log.</li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  </div>

  <script>
    const state = {
      data: null,
      route: '/',
      filter: 'all',
      search: '',
      nextInterestIso: null,
      selectedLoanId: null,
    };

    const ROUTES = {
      '/': 'page-overview',
      '/loans': 'page-loans',
      '/activity': 'page-activity',
      '/docs': 'page-docs',
    };

    const esc = (s) => String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const fmtNum = (n) => {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      const hasFrac = Math.round(n * 100) % 100 !== 0;
      return n.toLocaleString('en-US', {
        minimumFractionDigits: hasFrac ? 2 : 0,
        maximumFractionDigits: 2,
      });
    };

    const fmtUtc = (iso) => {
      if (!iso) return '—';
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? esc(iso) : d.toISOString().replace('T', ' ').slice(0, 16) + 'Z';
    };

    function setRoute(path, push = false) {
      const normalized = ROUTES[path] ? path : '/';
      state.route = normalized;
      if (push && window.location.pathname !== normalized) {
        window.history.pushState({}, '', normalized);
      }
      Object.entries(ROUTES).forEach(([r, id]) => {
        document.getElementById(id).classList.toggle('active', r === normalized);
      });
      document.querySelectorAll('#mainNav a').forEach((a) => {
        a.classList.toggle('active', a.dataset.route === normalized);
      });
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
      const rows = (state.data?.accounts ?? []).filter((a) => {
        if (!state.search) return true;
        const q = state.search.toLowerCase();
        return a.clodOwner.toLowerCase().includes(q) || (a.displayName && a.displayName.toLowerCase().includes(q));
      });
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty">No deposits yet.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map((a) => \`
        <tr>
          <td class="mono" title="\${esc(a.clodOwner)}">\${esc(a.displayName || a.clodOwner)}</td>
          <td class="num"><strong>\${fmtNum(a.total)}</strong></td>
          <td class="num pos">\${fmtNum(a.eligible)}</td>
          <td class="num muted">\${fmtNum(a.locked)}</td>
          <td class="num muted">\${a.collateralLocked > 0 ? fmtNum(a.collateralLocked) : '—'}</td>
          <td class="num \${a.activeLoanStatus === 'defaulted' ? 'neg' : a.activeLoanOwed > 0 ? 'gold' : 'muted'}">\${a.activeLoanOwed > 0 ? fmtNum(a.activeLoanOwed) : '—'}</td>
        </tr>
      \`).join('');
    }

    function fmtDuration(ms) {
      const abs = Math.abs(ms);
      const d = Math.floor(abs / 86400000);
      const h = Math.floor((abs % 86400000) / 3600000);
      const m = Math.floor((abs % 3600000) / 60000);
      if (d > 0) return d + 'd ' + h + 'h';
      if (h > 0) return h + 'h ' + m + 'm';
      return m + 'm';
    }

    function renderLoans() {
      const tbody = document.getElementById('loansBody');
      const loans = state.data?.loans ?? [];
      if (loans.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty">No loans issued yet.</td></tr>';
        return;
      }
      tbody.innerHTML = loans.map((l) => \`
        <tr class="clickable \${state.selectedLoanId === l.id ? 'selected-row' : ''}" data-loan-id="\${l.id}">
          <td class="mono muted">#\${l.id}</td>
          <td class="mono" title="\${esc(l.clodOwner)}">\${esc(l.displayName || l.clodOwner)}</td>
          <td class="num">\${fmtNum(l.principal)}</td>
          <td class="num \${l.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(l.accruedInterest)}</td>
          <td class="num"><strong>\${fmtNum(l.totalOwed)}</strong></td>
          <td class="num muted">\${l.collateralRequired > 0 ? fmtNum(l.collateralRequired) : '—'}</td>
          <td><span class="tag \${esc(l.status)}" title="\${esc(l.rejectionReason || '')}">\${esc(l.status)}</span>\${l.rejectionReason ? ' <span class="muted" style="font-size:11px">' + esc(l.rejectionReason) + '</span>' : ''}</td>
          <td class="num muted">\${l.status === 'repaid' ? fmtUtc(l.closedAt) : l.status === 'rejected' ? '—' : fmtUtc(l.dueAt)}</td>
        </tr>
      \`).join('');
    }

    function renderLoanDetailCard(loan, borrowerBal, pastLoans) {
      const box = document.getElementById('loanDetailBox');
      const heading = document.getElementById('detailHeading');
      const tag = document.getElementById('detailStatusTag');
      const content = document.getElementById('detailContent');
      const bankRef = state.data
        ? JSON.stringify({ name: state.data.config.bankWalletName, owner: state.data.config.bankClodOwner })
        : '{"name":"goonbank","owner":"673358575506292746"}';

      box.classList.add('show');

      if (!loan) {
        state.selectedLoanId = null;
        heading.textContent = (borrowerBal.displayName || borrowerBal.clodOwner) + ' — No Active Loan';
        tag.className = 'tag credited';
        tag.textContent = 'clear';
        const pastHtml = (pastLoans && pastLoans.length > 0)
          ? '<div class="table-wrap" style="margin-top:14px;"><table><thead><tr><th>ID</th><th class="num">Principal</th><th>Status</th><th class="num">Created</th></tr></thead><tbody>' +
            pastLoans.map((l) => \`<tr class="clickable" data-loan-id="\${l.id}"><td class="mono muted">#\${l.id}</td><td class="num">\${fmtNum(l.principal)}</td><td><span class="tag \${esc(l.status)}">\${esc(l.status)}</span></td><td class="num muted">\${fmtUtc(l.createdAt)}</td></tr>\`).join('') +
            '</tbody></table></div>'
          : '';
        content.innerHTML = \`
          <div class="grid-3" style="margin-bottom:0;">
            <div class="mini-stat"><div class="k">GoonBank Deposits</div><div class="v">\${fmtNum(borrowerBal.total)}</div></div>
            <div class="mini-stat"><div class="k">Personal Loan Limit</div><div class="v gold">\${fmtNum(borrowerBal.personalLoanCap ?? Math.max(50000, borrowerBal.total * 10))}</div></div>
            <div class="mini-stat"><div class="k">Max Borrowable Now</div><div class="v pos">\${fmtNum(borrowerBal.maxBorrowable ?? 0)}</div></div>
          </div>
          \${pastHtml}
        \`;
        document.getElementById('calcDeposits').value = String(borrowerBal.total || 0);
        updateCalculator();
        return;
      }

      state.selectedLoanId = loan.id;
      heading.textContent = (loan.displayName || loan.clodOwner) + ' · Loan #' + loan.id;
      tag.className = 'tag ' + loan.status;
      tag.textContent = loan.status;

      const msLeft = new Date(loan.dueAt).getTime() - Date.now();
      const dueSummary = loan.status === 'repaid'
        ? 'Repaid ' + fmtUtc(loan.closedAt)
        : loan.status === 'rejected'
          ? (loan.rejectionReason || 'Rejected')
          : msLeft >= 0
            ? 'Due in ' + fmtDuration(msLeft) + ' (' + fmtUtc(loan.dueAt) + ')'
            : 'Overdue by ' + fmtDuration(msLeft);

      const repayPayload = 'POST /send {"to":' + bankRef + ',"amount":' + loan.totalOwed + ',"memo":"REPAY"}';
      const intRows = (loan.interestHistory ?? []).length > 0
        ? loan.interestHistory.map((r) => \`<tr><td class="mono">\${esc(r.runDate)}</td><td class="mono muted">\${Math.round(r.rateBps / 100)}%/day</td><td class="num gold">+\${fmtNum(r.interestAdded)}</td></tr>\`).join('')
        : '<tr><td colspan="3" class="empty">No midnight interest accrued yet.</td></tr>';
      const repRows = (loan.repayments ?? []).length > 0
        ? loan.repayments.map((r) => \`<tr><td><span class="tag \${esc(r.source === 'collateral_seizure' ? 'collateral_seizure' : 'loan_repayment')}">\${esc(r.source.replace(/_/g, ' '))}</span></td><td class="num pos">\${fmtNum(r.amount)}</td><td class="num muted">\${fmtNum(r.appliedInterest)}</td><td class="num muted">\${fmtNum(r.appliedPrincipal)}</td><td class="num muted">\${fmtUtc(r.createdAt)}</td></tr>\`).join('')
        : '<tr><td colspan="5" class="empty">No repayments recorded yet.</td></tr>';

      content.innerHTML = \`
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="mini-stat"><div class="k">Original Principal</div><div class="v">\${fmtNum(loan.principal)}</div></div>
          <div class="mini-stat"><div class="k">Remaining Principal</div><div class="v">\${fmtNum(loan.remainingPrincipal)}</div></div>
          <div class="mini-stat"><div class="k">Accrued Interest</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(loan.accruedInterest)}</div></div>
          <div class="mini-stat"><div class="k">Total Payoff Today</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(loan.totalOwed)}</div></div>
        </div>
        <div class="metric-foot" style="margin-top:0;margin-bottom:12px;">
          <span>Deadline: <strong class="\${msLeft < 0 && loan.status !== 'repaid' ? 'neg' : ''}">\${esc(dueSummary)}</strong></span>
          <span>Collateral locked: <strong>\${fmtNum(loan.collateralRequired)}</strong></span>
          <span>Total repaid: <strong class="pos">\${fmtNum(loan.totalRepaid ?? 0)}</strong></span>
          <span>Next midnight interest: <strong class="\${loan.status === 'defaulted' ? 'neg' : 'gold'}">+\${fmtNum(loan.nextMidnightInterest ?? 0)}</strong></span>
        </div>
        \${(loan.status === 'active' || loan.status === 'defaulted') ? \`
          <div class="copy-row" style="margin-bottom:16px;">
            <div class="code" id="detailRepayCode">\${esc(repayPayload)}</div>
            <button type="button" class="btn" id="copyRepayBtn">Copy Repay</button>
          </div>
        \` : ''}
        <div class="grid-2" style="margin-bottom:0;">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Interest Date (ET)</th><th>Rate</th><th class="num">Added</th></tr></thead>
              <tbody>\${intRows}</tbody>
            </table>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Payment</th><th class="num">Amount</th><th class="num">Interest</th><th class="num">Principal</th><th class="num">Time</th></tr></thead>
              <tbody>\${repRows}</tbody>
            </table>
          </div>
        </div>
      \`;

      const copyBtn = document.getElementById('copyRepayBtn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(repayPayload);
          copyBtn.textContent = 'Copied';
          setTimeout(() => { copyBtn.textContent = 'Copy Repay'; }, 1500);
        });
      }
      renderLoans();
    }

    async function inspectLoanById(loanId) {
      try {
        const res = await fetch('/api/loans/' + encodeURIComponent(loanId), { cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json();
        renderLoanDetailCard(payload.loan, payload.borrowerBalance, []);
      } catch {}
    }

    async function inspectAccount(query) {
      const trimmed = query.trim();
      if (!trimmed) return;
      try {
        const res = await fetch('/api/accounts/' + encodeURIComponent(trimmed), { cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json();
        renderLoanDetailCard(payload.openLoan, payload.account, payload.loans);
      } catch {}
    }

    function updateCalculator() {
      const lt = state.data?.config?.loans ?? {
        dailyRateBps: 1200,
        defaultDailyRateBps: 10000,
        termDays: 7,
        uncollateralizedCap: 50000,
        collateralMultiplier: 10,
        poolUtilizationCap: 0.75,
      };
      const availPool = state.data?.loanPool?.availableLoanPool ?? 1500000;
      const amt = Math.max(0, Number(document.getElementById('calcAmount').value) || 0);
      const dep = Math.max(0, Number(document.getElementById('calcDeposits').value) || 0);
      const days = Math.min(10, Math.max(1, Number(document.getElementById('calcDays').value) || 7));

      const personalCap = Math.max(lt.uncollateralizedCap, dep * lt.collateralMultiplier);
      const effectiveMax = Math.min(personalCap, availPool);
      const collateralReq = amt <= lt.uncollateralizedCap ? 0 : Math.ceil((amt / lt.collateralMultiplier) * 100) / 100;

      document.getElementById('calcDaysLabel').textContent = String(days);
      document.getElementById('calcRateLabel').textContent =
        days > lt.termDays ? (lt.defaultDailyRateBps / 100) + '% / day (default penalty)' : (lt.dailyRateBps / 100) + '% / day';
      document.getElementById('calcMaxHint').textContent = 'Max: ' + fmtNum(effectiveMax);

      const elig = document.getElementById('calcEligibility');
      if (amt <= 0) {
        elig.className = 'tag rejected';
        elig.textContent = 'Enter amount';
      } else if (amt > personalCap) {
        elig.className = 'tag rejected';
        elig.textContent = 'Exceeds personal cap (' + fmtNum(personalCap) + ')';
      } else if (amt > availPool) {
        elig.className = 'tag rejected';
        elig.textContent = 'Exceeds 75% pool cap (' + fmtNum(availPool) + ')';
      } else if (collateralReq > 0) {
        elig.className = 'tag active';
        elig.textContent = 'Collateralized (' + fmtNum(collateralReq) + ' locked)';
      } else {
        elig.className = 'tag credited';
        elig.textContent = 'Eligible (uncollateralized)';
      }

      let owedUnits = Math.round(amt * 100);
      const rows = [];
      let chosenTotal = owedUnits;
      for (let d = 1; d <= 10; d++) {
        const isDef = d > lt.termDays;
        const rateBps = isDef ? lt.defaultDailyRateBps : lt.dailyRateBps;
        const addUnits = owedUnits > 0 ? Math.max(1, Math.round((owedUnits * rateBps) / 10000)) : 0;
        owedUnits += addUnits;
        if (d === days) chosenTotal = owedUnits;
        rows.push(\`
          <tr class="\${d === days ? 'selected-row' : ''} \${isDef ? 'default-row' : ''}">
            <td class="mono">Day \${d}\${d === lt.termDays ? ' (due)' : isDef ? ' (default)' : ''}</td>
            <td class="mono muted">\${rateBps / 100}%</td>
            <td class="num \${isDef ? 'neg' : 'gold'}">+\${fmtNum(addUnits / 100)}</td>
            <td class="num"><strong>\${fmtNum(owedUnits / 100)}</strong></td>
          </tr>
        \`);
      }

      const totalClod = chosenTotal / 100;
      const interestClod = Math.max(0, totalClod - amt);
      document.getElementById('calcTotal').textContent = fmtNum(totalClod);
      document.getElementById('calcInterest').textContent = fmtNum(interestClod);
      document.getElementById('calcCollateral').textContent = fmtNum(collateralReq);
      document.getElementById('calcScheduleBody').innerHTML = rows.join('');

      const bankRef = state.data
        ? JSON.stringify({ name: state.data.config.bankWalletName, owner: state.data.config.bankClodOwner })
        : '{"name":"goonbank","owner":"673358575506292746"}';
      document.getElementById('calcRequestCmd').textContent =
        'POST /request {"from":' + bankRef + ',"to":{"name":"wallet","owner":"<user_id>"},"amount":' + amt + ',"memo":"LOAN"}';
    }

    function renderActivity() {
      const tbody = document.getElementById('activityBody');
      const items = (state.data?.recentActivity ?? []).filter((item) => {
        if (state.filter === 'all') return true;
        if (state.filter === 'loan') {
          return item.type === 'loan' || item.type === 'loan_repayment' || item.type === 'collateral_seizure';
        }
        return item.type === state.filter;
      });
      if (items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty">No transactions yet.</td></tr>';
        return;
      }
      tbody.innerHTML = items.map((item) => {
        const sign = item.type === 'withdrawal' || item.type === 'loan' ? '−' : '+';
        const cls = item.type === 'withdrawal' || item.type === 'collateral_seizure'
          ? 'neg'
          : item.type === 'interest' || item.type === 'loan'
            ? 'gold'
            : item.type === 'seed'
              ? ''
              : 'pos';
        return \`
          <tr>
            <td><span class="tag \${esc(item.type)}">\${esc(item.type.replace(/_/g, ' '))}</span></td>
            <td class="mono" title="\${esc(item.clodOwner)}">\${esc(item.displayName || item.clodOwner)}</td>
            <td class="num \${cls}">\${sign}\${fmtNum(item.amount)}</td>
            <td><span class="tag \${esc(item.status)}" title="\${esc(item.detail || '')}">\${esc(item.status)}</span></td>
            <td class="num muted">\${fmtUtc(item.createdAt)}</td>
          </tr>
        \`;
      }).join('');
    }

    function render(d) {
      state.data = d;
      state.nextInterestIso = d.nextInterestRunIso;

      const walletName = d.clod.walletDisplay || (d.config.bankWalletName + '@' + d.config.bankClodOwner);
      const dot = document.getElementById('statusDot');
      const alertBox = document.getElementById('alertBox');
      alertBox.className = 'alert';

      if (!d.clod.configured) {
        dot.className = 'dot warn';
        alertBox.textContent = 'CLOD_API_TOKEN is not configured.';
        alertBox.classList.add('show');
      } else if (!d.clod.connected) {
        dot.className = 'dot err';
        alertBox.textContent = 'Unable to reach Clod Ledger API.';
        alertBox.classList.add('show', 'danger');
      } else if (!d.clod.walletFound) {
        dot.className = 'dot warn';
        alertBox.textContent = 'Connected to Clod — waiting for ' + walletName + ' to receive its first transfer.';
        alertBox.classList.add('show');
      } else if (d.clod.vaultBalance !== null && d.clod.vaultBalance < d.liabilities.total) {
        dot.className = 'dot err';
        alertBox.textContent = 'Reserve warning: vault balance is below total user deposits.';
        alertBox.classList.add('show', 'danger');
      } else {
        dot.className = 'dot live';
      }

      // Overview
      document.getElementById('vaultName').textContent = walletName;
      document.getElementById('kpiVault').textContent = d.clod.vaultBalance !== null ? fmtNum(d.clod.vaultBalance) : '—';
      document.getElementById('kpiSeeded').textContent = fmtNum(d.counters.treasurySeededTotal);

      const reserveEl = document.getElementById('kpiReserve');
      if (d.clod.vaultBalance !== null) {
        const net = d.clod.vaultBalance - d.liabilities.total;
        reserveEl.textContent = (net < 0 ? '−' : '') + fmtNum(Math.abs(net));
        reserveEl.className = net < 0 ? 'neg' : '';
      } else {
        reserveEl.textContent = '—';
        reserveEl.className = '';
      }

      document.getElementById('kpiDeposits').textContent = fmtNum(d.liabilities.total);
      document.getElementById('kpiDepositorCount').textContent =
        d.liabilities.activeAccounts + (d.liabilities.activeAccounts === 1 ? ' account' : ' accounts');
      document.getElementById('kpiEligible').textContent = fmtNum(d.liabilities.eligible);
      document.getElementById('kpiLocked').textContent = fmtNum(d.liabilities.locked);

      const estNext = (d.accounts ?? []).reduce((s, a) => s + a.estimatedDailyInterest, 0);
      document.getElementById('kpiNextPayout').textContent = '+' + fmtNum(estNext);
      document.getElementById('kpiTotalInterest').textContent = fmtNum(d.counters.cumulativeInterestPaid);
      document.getElementById('kpiLastRun').textContent = d.interestRuns[0] ? d.interestRuns[0].run_date : 'none';

      // Loans summary (overview + loans page)
      const lp = d.loanPool;
      const lt = d.config.loans;
      document.getElementById('kpiLoansOut').textContent = fmtNum(lp.totalOutstanding);
      document.getElementById('kpiLoansAvail').textContent = fmtNum(lp.availableLoanPool);
      document.getElementById('kpiLoansActive').textContent = String(lp.activeLoansCount);
      document.getElementById('kpiLoansDefault').textContent = String(lp.defaultedLoansCount);

      document.getElementById('loanAvail').textContent = fmtNum(lp.availableLoanPool);
      document.getElementById('loanCap').textContent = fmtNum(lp.globalLoanCap);
      document.getElementById('loanOut').textContent = fmtNum(lp.totalOutstanding);
      document.getElementById('loanUtil').textContent = lp.utilizationPct + '%';
      document.getElementById('loanPool').textContent = fmtNum(lp.totalLoanPool);
      document.getElementById('loanActiveCnt').textContent = String(lp.activeLoansCount);
      document.getElementById('loanDefaultCnt').textContent = String(lp.defaultedLoansCount);

      document.getElementById('termDaily').textContent = (lt.dailyRateBps / 100) + '% / day';
      document.getElementById('termWindow').textContent = 'Compounds daily · ' + lt.termDays + 'd term';
      document.getElementById('termDefault').textContent = (lt.defaultDailyRateBps / 100) + '% / day';
      document.getElementById('termPersonal').textContent = fmtNum(lt.uncollateralizedCap) + ' / ' + lt.collateralMultiplier + '×';
      document.getElementById('termGlobal').textContent = Math.round(lt.poolUtilizationCap * 100) + '% max';

      // Interest runs table
      const runsBody = document.getElementById('interestRunsBody');
      if (!d.interestRuns || d.interestRuns.length === 0) {
        runsBody.innerHTML = '<tr><td colspan="3" class="empty">No interest runs yet.</td></tr>';
      } else {
        runsBody.innerHTML = d.interestRuns.map((r) => \`
          <tr>
            <td class="mono">\${esc(r.run_date)}</td>
            <td class="num gold">+\${fmtNum(r.total_paid)}</td>
            <td class="num muted">\${fmtUtc(r.executed_at)}</td>
          </tr>
        \`).join('');
      }

      // Guide payloads
      const bankRef = JSON.stringify({ name: d.config.bankWalletName, owner: d.config.bankClodOwner });
      document.getElementById('docVault').textContent = walletName;
      document.getElementById('docVault2').textContent = walletName;
      document.getElementById('docDeposit').textContent = 'POST /send {"to":' + bankRef + ',"amount":100}';
      document.getElementById('docWithdraw').textContent = 'POST /request {"from":' + bankRef + ',"to":{"name":"wallet","owner":"<user_id>"},"amount":100}';
      document.getElementById('docLoan').textContent = 'POST /request {"from":' + bankRef + ',"to":{"name":"wallet","owner":"<user_id>"},"amount":10000,"memo":"LOAN"}';
      document.getElementById('docRepay').textContent = 'POST /send {"to":' + bankRef + ',"amount":11200,"memo":"REPAY"}';
      document.getElementById('docSeed').textContent = 'POST /send {"to":' + bankRef + ',"amount":2000000,"memo":"SEED"}';

      renderAccounts();
      renderLoans();
      renderActivity();
      updateCalculator();
      updateCountdown();
    }

    async function load() {
      try {
        const res = await fetch('/api/overview', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        render(await res.json());
      } catch {
        document.getElementById('statusDot').className = 'dot err';
      }
    }

    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[data-route]');
      if (!link) return;
      e.preventDefault();
      setRoute(link.dataset.route, true);
    });

    window.addEventListener('popstate', () => setRoute(window.location.pathname, false));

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

    document.getElementById('loanLookupForm').addEventListener('submit', (e) => {
      e.preventDefault();
      void inspectAccount(document.getElementById('loanLookupInput').value);
    });

    document.getElementById('closeDetailBtn').addEventListener('click', () => {
      state.selectedLoanId = null;
      document.getElementById('loanDetailBox').classList.remove('show');
      renderLoans();
    });

    document.getElementById('page-loans').addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-loan-id]');
      if (!row) return;
      void inspectLoanById(row.dataset.loanId);
    });

    ['calcAmount', 'calcDeposits', 'calcDays'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateCalculator);
    });

    document.querySelectorAll('.calc-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('calcAmount').value = btn.dataset.amt;
        updateCalculator();
      });
    });

    document.getElementById('copyCalcCmd').addEventListener('click', () => {
      const txt = document.getElementById('calcRequestCmd').textContent;
      navigator.clipboard?.writeText(txt);
      const b = document.getElementById('copyCalcCmd');
      b.textContent = 'Copied';
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });

    setRoute(window.location.pathname, false);
    updateCalculator();
    void load().then(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('loan')) {
        setRoute('/loans', false);
        void inspectLoanById(params.get('loan'));
      } else if (params.get('account')) {
        setRoute('/loans', false);
        document.getElementById('loanLookupInput').value = params.get('account');
        void inspectAccount(params.get('account'));
      }
    });
    setInterval(load, 10_000);
    setInterval(updateCountdown, 1_000);
  </script>
</body>
</html>`;
}
