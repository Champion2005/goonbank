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
            <span>Reserve ratio: <strong id="kpiReserve">—</strong></span>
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
        <span class="mono gold" style="font-size:12px;">Credit Facility</span>
      </div>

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

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Loans</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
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
              <tr><td colspan="7" class="empty">No loans issued yet.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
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
      <div class="grid-2">
        <section class="card doc-card">
          <h3>Deposit (1% Daily Yield)</h3>
          <p>Send Clod to <span class="mono" id="docVault">goonbank@Champion</span>. Deposits lock for 24h, then earn 1% compounding daily at 12:00 AM ET.</p>
          <div class="code" id="docDeposit">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":100}</div>
        </section>

        <section class="card doc-card">
          <h3>Withdraw</h3>
          <p>Submit a payment request against <span class="mono" id="docVault2">goonbank@Champion</span>. Auto-paid if unlocked balance covers it; otherwise cancelled.</p>
          <div class="code" id="docWithdraw">POST /request {"from":{"name":"goonbank","owner":"673358575506292746"},"to":{"name":"wallet","owner":"&lt;user_id&gt;"},"amount":100}</div>
        </section>

        <section class="card doc-card">
          <h3>Borrow &amp; Repay</h3>
          <ul>
            <li><strong>Terms:</strong> 12%/day compounding for 7 days, then <strong>100%/day</strong> if unpaid.</li>
            <li><strong>Caps:</strong> Up to 50,000 uncollateralized, or 10× GoonBank deposits (collateral locked). Global cap: 75% of loan pool.</li>
            <li><strong>Default (&gt;7d):</strong> Collateral deposits seized automatically; 100% of new deposits garnished until paid off.</li>
          </ul>
          <div class="code" id="docLoan">POST /request {"from":{"name":"goonbank","owner":"673358575506292746"},"to":{"name":"wallet","owner":"&lt;user_id&gt;"},"amount":10000,"memo":"LOAN"}</div>
          <div class="code" id="docRepay">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":11200,"memo":"REPAY"}</div>
        </section>

        <section class="card doc-card">
          <h3>Reserve Seeding &amp; Read-Only API</h3>
          <p>Transfers with memo starting with <span class="mono">SEED</span> (or from configured treasury owners) fund the vault without counting as customer deposits.</p>
          <div class="code" id="docSeed">POST /send {"to":{"name":"goonbank","owner":"673358575506292746"},"amount":2000000,"memo":"SEED"}</div>
          <div class="code">GET /api/overview · GET /api/loans · GET /api/accounts/&lt;owner_id&gt;</div>
        </section>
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

    function renderLoans() {
      const tbody = document.getElementById('loansBody');
      const loans = state.data?.loans ?? [];
      if (loans.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty">No loans issued yet.</td></tr>';
        return;
      }
      tbody.innerHTML = loans.map((l) => \`
        <tr>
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

      let reserveText = '—';
      if (d.clod.vaultBalance !== null) {
        reserveText = d.liabilities.total === 0
          ? (d.clod.vaultBalance > 0 ? '∞' : '100%')
          : ((d.clod.vaultBalance / d.liabilities.total) * 100).toFixed(1) + '%';
      }
      document.getElementById('kpiReserve').textContent = reserveText;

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

    setRoute(window.location.pathname, false);
    void load();
    setInterval(load, 10_000);
    setInterval(updateCountdown, 1_000);
  </script>
</body>
</html>`;
}
