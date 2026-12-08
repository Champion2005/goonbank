export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GoonBank</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2307090b'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='Georgia,serif' font-size='18' fill='%23d4a843'%3EG%3C/text%3E%3C/svg%3E" />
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
      --discord: #5865f2;
      --radius: 10px;
      --font-serif: 'Instrument Serif', Georgia, serif;
      --font-sans: 'DM Sans', system-ui, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, monospace;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      scrollbar-width: thin;
      scrollbar-color: rgba(212, 168, 67, 0.32) #0a0d11;
    }

    *::-webkit-scrollbar {
      width: 7px;
      height: 7px;
    }
    *::-webkit-scrollbar-track {
      background: #0a0d11;
      border-radius: 99px;
    }
    *::-webkit-scrollbar-thumb {
      background: rgba(212, 168, 67, 0.28);
      border-radius: 99px;
      border: 1px solid #0a0d11;
    }
    *::-webkit-scrollbar-thumb:hover {
      background: rgba(212, 168, 67, 0.52);
    }
    *::-webkit-scrollbar-corner {
      background: #0a0d11;
    }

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
      gap: 14px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 26px;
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
    .nav a:hover { color: var(--text-0); background: var(--bg-1); }
    .nav a.active { color: var(--gold); background: var(--gold-soft); }

    .topbar-right {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }

    .countdown-box {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text-1);
    }
    .countdown-box strong {
      color: var(--text-0);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    .user-chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--text-0);
    }
    .avatar {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      object-fit: cover;
      border: 1px solid var(--border);
    }

    /* Buttons */
    .btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      border: 1px solid var(--border-gold);
      background: var(--gold-soft);
      color: var(--gold);
      padding: 7px 13px;
      border-radius: 7px;
      font-family: var(--font-mono);
      font-size: 12px;
      text-decoration: none;
      transition: background 0.15s, border-color 0.15s;
    }
    .btn:hover { background: rgba(212, 168, 67, 0.2); }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn.discord {
      border-color: rgba(88, 101, 242, 0.55);
      background: rgba(88, 101, 242, 0.16);
      color: #c7ceff;
      font-family: var(--font-sans);
      font-weight: 500;
      font-size: 13px;
    }
    .btn.discord:hover { background: rgba(88, 101, 242, 0.28); }
    .btn.ghost {
      border-color: var(--border);
      background: var(--bg-0);
      color: var(--text-1);
    }
    .btn.ghost:hover { color: var(--text-0); border-color: rgba(255, 255, 255, 0.2); }
    .btn.danger {
      border-color: rgba(239, 68, 68, 0.4);
      background: var(--crimson-soft);
      color: #fca5a5;
    }

    /* Alerts & Toasts */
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
    .alert.success {
      border-color: rgba(34, 197, 94, 0.4);
      background: rgba(34, 197, 94, 0.1);
      color: #bbf7d0;
    }

    .page { display: none; }
    .page.active { display: block; }
    .hidden { display: none !important; }

    /* Layout Grids */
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
    .card.highlight { border-color: var(--border-gold); }
    .card.danger { border-color: rgba(239, 68, 68, 0.3); }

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
    .metric-val.sm { font-size: 1.35rem; }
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
    .metric-foot span strong { color: var(--text-1); font-weight: 500; }

    .section-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }
    .section-title { font-size: 15px; font-weight: 600; color: var(--text-0); }

    .input, .search {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 7px 11px;
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 12.5px;
      outline: none;
    }
    .input:focus, .search:focus { border-color: var(--gold); }
    .search { width: 210px; }

    /* Tables */
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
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
    tr.clickable { cursor: pointer; }
    tr.selected-row { background: rgba(212, 168, 67, 0.08); }
    tr.default-row td { color: #fca5a5; }

    .num { text-align: right; font-family: var(--font-mono); }
    .mono { font-family: var(--font-mono); }
    .muted { color: var(--text-2); }
    .pos { color: var(--emerald); }
    .neg { color: var(--crimson); }
    .gold { color: var(--gold); }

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
    .tab.active { background: var(--bg-2); color: var(--text-0); }

    /* Action Boxes */
    .action-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      margin-top: 14px;
    }
    @media (max-width: 680px) {
      .action-grid { grid-template-columns: 1fr; }
    }
    .action-box {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .action-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .action-row input { flex: 1; min-width: 0; }

    .inline-status {
      display: none;
      font-size: 12px;
      line-height: 1.45;
      padding: 8px 10px;
      border-radius: 7px;
      border: 1px solid transparent;
    }
    .inline-status.show { display: block; }
    .inline-status.ok {
      border-color: rgba(34, 197, 94, 0.35);
      background: rgba(34, 197, 94, 0.1);
      color: #bbf7d0;
    }
    .inline-status.err {
      border-color: rgba(239, 68, 68, 0.38);
      background: rgba(239, 68, 68, 0.1);
      color: #fecaca;
    }

    .token-bar {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12.5px;
      color: var(--text-1);
    }

    .gate-card {
      text-align: center;
      padding: 32px 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .gate-card p { font-size: 13.5px; color: var(--text-1); max-width: 440px; }

    /* Loans Page Golden Reserve Theme */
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
    .loan-masthead-title em { font-style: italic; color: var(--gold); }

    #page-loans .card { position: relative; overflow: hidden; }
    #page-loans .card::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0;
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

    /* Calculator & Inspector */
    .inline-form { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .calc-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 820px) { .calc-grid { grid-template-columns: 1fr; } }
    .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
    .field label { font-size: 12px; color: var(--text-1); display: flex; justify-content: space-between; }
    .field input[type="number"] {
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
    .field input[type="range"] { width: 100%; accent-color: var(--gold); cursor: pointer; }
    .presets { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
    .calc-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
    @media (max-width: 560px) { .calc-summary { grid-template-columns: 1fr; } }

    .mini-stat {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
    }
    .mini-stat .k { font-size: 11px; color: var(--text-2); margin-bottom: 4px; }
    .mini-stat .v { font-family: var(--font-mono); font-size: 1rem; font-weight: 600; color: var(--text-0); }

    .detail-box { display: none; margin-bottom: 20px; }
    .detail-box.show { display: block; }
    .copy-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
    .copy-row .code { flex: 1; }

    /* Docs */
    .doc-card { display: flex; flex-direction: column; gap: 10px; }
    .doc-card h3 { font-size: 15px; font-weight: 600; color: var(--text-0); }
    .doc-card p, .doc-card li { font-size: 13px; color: var(--text-1); }
    .doc-card ul { padding-left: 16px; display: flex; flex-direction: column; gap: 4px; }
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

    .code-row {
      display: flex;
      align-items: stretch;
      gap: 8px;
    }
    .code-row .code {
      flex: 1;
      min-width: 0;
    }
    .builder-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }
    @media (max-width: 720px) {
      .builder-grid { grid-template-columns: 1fr; }
    }
    .token-reveal-box {
      margin-top: 10px;
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
    }
    .token-reveal-box .code { flex: 1; min-width: 0; }

    .empty { text-align: center; padding: 28px 12px; color: var(--text-2); font-size: 13px; }
    .stack { display: flex; flex-direction: column; gap: 20px; }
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
      <div class="topbar-right">
        <div class="countdown-box">
          <span>Next interest</span>
          <strong id="countdown">--:--:--</strong>
        </div>
        <div id="authArea">
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </div>
      </div>
    </header>

    <div id="alertBox" class="alert"></div>
    <div id="actionToast" class="alert"></div>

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
            <a href="/loans" data-route="/loans" style="color:var(--gold);text-decoration:none;font-size:12px;">Open loans →</a>
          </div>
          <div class="metric-val sm" id="kpiLoansOut">0</div>
          <div class="metric-foot">
            <span>Available to lend: <strong class="gold" id="kpiLoansAvail">0</strong></span>
            <span>Active: <strong id="kpiLoansActive">0</strong></span>
            <span>Defaulted: <strong id="kpiLoansDefault">0</strong></span>
          </div>
        </section>
      </div>

      <!-- Signed-out Gate -->
      <section id="overviewAuthGate" class="card gate-card hidden">
        <h2 class="section-title">Account Access Restricted</h2>
        <p>Individual balances, deposits, and loans are private. Sign in with Discord and verify server membership to manage your account.</p>
        <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
      </section>

      <!-- Authenticated Member: My Account + 1-Click Deposit/Withdraw -->
      <section id="myAccountCard" class="card highlight hidden" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title" id="myAccountTitle">My Account</h2>
          <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;" class="mono muted">
            <span id="myClodWalletHeader">wallet@user: —</span>
            <span id="myWithdrawableLabel">Withdrawable: 0</span>
          </div>
        </div>
        <div class="grid-4" style="margin-bottom:0;">
          <div class="mini-stat"><div class="k">GoonBank Balance</div><div class="v" id="meTotal">0</div></div>
          <div class="mini-stat"><div class="k" id="meClodWalletLabel">wallet@user</div><div class="v gold" id="meClodWallet">—</div></div>
          <div class="mini-stat"><div class="k">Eligible / Locked</div><div class="v" style="font-size:0.95rem;"><span class="pos" id="meEligible">0</span> <span class="muted">/</span> <span class="muted" id="meLocked">0</span></div></div>
          <div class="mini-stat"><div class="k">Active Loan Owed</div><div class="v gold" id="meLoanOwed">0</div></div>
        </div>

        <div class="action-grid">
          <form id="depositForm" class="action-box">
            <div class="metric-label" style="margin-bottom:0;">
              <span>Deposit to GoonBank</span>
              <span class="muted" id="depositTokenHint">Requires Clod token</span>
            </div>
            <div class="action-row">
              <input type="number" id="depositAmount" class="input" min="0.01" step="any" placeholder="Amount" required />
              <button type="submit" class="btn" id="depositBtn">Deposit</button>
            </div>
            <div id="depositFeedback" class="inline-status"></div>
          </form>

          <form id="withdrawForm" class="action-box">
            <div class="metric-label" style="margin-bottom:0;">
              <span>Withdraw to Wallet</span>
              <span class="muted">Instant 1-click</span>
            </div>
            <div class="action-row">
              <input type="number" id="withdrawAmount" class="input" min="0.01" step="any" placeholder="Amount" required />
              <button type="submit" class="btn" id="withdrawBtn">Withdraw</button>
            </div>
            <div id="withdrawFeedback" class="inline-status"></div>
          </form>
        </div>

        <div class="token-bar">
          <div id="tokenStatusText">Personal Clod token enables 1-click deposits &amp; loan repayments (AES-256-GCM encrypted).</div>
          <form id="saveTokenForm" class="inline-form">
            <input type="password" id="clodTokenInput" class="input" style="width:230px;" placeholder="Paste your Clod API token..." autocomplete="off" />
            <button type="submit" class="btn ghost" id="saveTokenBtn">Save Token</button>
          </form>
          <div id="savedTokenActions" class="inline-form hidden">
            <button type="button" class="btn ghost" id="viewTokenBtn">View Token</button>
            <button type="button" class="btn danger" id="removeTokenBtn">Remove</button>
          </div>
          <div id="tokenRevealBox" class="token-reveal-box hidden">
            <div class="code" id="revealedTokenCode"></div>
            <button type="button" class="btn ghost" id="copyRevealedTokenBtn">Copy</button>
          </div>
          <div id="tokenFeedback" class="inline-status" style="width:100%;"></div>
        </div>

        <div id="queuedActionsBox" class="hidden" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
          <div class="section-head" style="margin-bottom:8px;">
            <span class="section-title" style="font-size:13px;">Queued Actions (Auto-retry on Clod recovery)</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th class="num">Amount</th>
                  <th>Status</th>
                  <th class="num">Created</th>
                  <th class="num"></th>
                </tr>
              </thead>
              <tbody id="queuedActionsBody"></tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Admin-only: All Depositors Table -->
      <section id="adminDepositorsCard" class="card hidden">
        <div class="section-head">
          <h2 class="section-title">All Depositors</h2>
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
        <form id="loanLookupForm" class="inline-form hidden">
          <input type="search" id="loanLookupInput" class="search" placeholder="Admin lookup: username or ID..." autocomplete="off" />
          <button type="submit" class="btn">Inspect</button>
        </form>
      </div>

      <!-- Detailed Loan / Borrower Inspector -->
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
          <div class="metric-foot"><span id="termWindow">Compounds continuously · 7d term</span></div>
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
        <!-- Logged-out Loans Gate -->
        <section id="loansAuthGate" class="card gate-card hidden">
          <h2 class="section-title">Sign in to Borrow or View Your Loan</h2>
          <p>Loan balances and borrowing actions require Discord server verification.</p>
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </section>

        <!-- Authenticated Member: 1-Click Borrow or Repay Panel -->
        <section id="myLoanActionCard" class="card highlight hidden">
          <div class="section-head">
            <h2 class="section-title" id="myLoanActionTitle">Borrow from Reserve</h2>
            <span class="mono gold" id="myLoanLimitLabel">Max borrowable: 0</span>
          </div>
          <div id="myLoanActionBody"></div>
        </section>

        <!-- Scoped Loans Table (Own loans for member, All loans for admin) -->
        <section id="loansTableCard" class="card hidden">
          <div class="section-head">
            <h2 class="section-title" id="loansTableTitle">My Loans</h2>
            <span class="muted" style="font-size:12px;">Click any loan for full breakdown &amp; history</span>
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
                <tr><td colspan="8" class="empty">No loans yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Interactive Loan Payoff & Eligibility Calculator (Always available) -->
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
        <section id="activityAuthGate" class="card gate-card hidden">
          <h2 class="section-title">Transaction History is Private</h2>
          <p>Sign in with Discord to view your deposits, withdrawals, and loan repayments.</p>
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </section>

        <section id="activityTableCard" class="card hidden">
          <div class="section-head">
            <h2 class="section-title" id="activityTitle">Transactions</h2>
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
        <!-- Interactive Command Builder -->
        <section class="card highlight">
          <div class="section-head">
            <h2 class="section-title">Command Builder</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <div class="tabs" id="builderActionTabs">
                <button class="tab active" data-bact="deposit" type="button">Deposit</button>
                <button class="tab" data-bact="withdraw" type="button">Withdraw</button>
                <button class="tab" data-bact="loan" type="button">Borrow</button>
                <button class="tab" data-bact="repay" type="button">Repay</button>
                <button class="tab" data-bact="seed" type="button">Seed</button>
              </div>
              <div class="tabs" id="builderFormatTabs">
                <button class="tab active" data-bfmt="json" type="button">API</button>
                <button class="tab" data-bfmt="curl" type="button">cURL</button>
              </div>
            </div>
          </div>

          <div class="builder-grid">
            <div class="field" style="margin-bottom:0;">
              <label for="builderAmount">
                <span>Amount</span>
                <button type="button" id="builderQuickFill" class="btn ghost hidden" style="padding:1px 7px;font-size:10.5px;">Auto-fill</button>
              </label>
              <input type="number" id="builderAmount" min="0.01" step="any" value="100" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="builderOwner">
                <span>Your Clod User ID</span>
                <span class="muted" id="builderOwnerHint">Auto-filled when signed in</span>
              </label>
              <input type="text" id="builderOwner" class="input" placeholder="e.g. 673358575506292746" autocomplete="off" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="builderMemo"><span>Memo (optional note)</span></label>
              <input type="text" id="builderMemo" class="input" placeholder="Auto-prefixed for LOAN / REPAY / SEED" autocomplete="off" />
            </div>
          </div>

          <div class="code-row">
            <div class="code" id="builderOutput">POST /send ...</div>
            <button type="button" class="btn" data-copy-target="builderOutput">Copy</button>
          </div>
          <p class="muted" id="builderNote" style="font-size:12px;margin-top:8px;"></p>
        </section>

        <!-- Clean Reference Cards -->
        <div class="grid-2" style="margin-bottom:0;">
          <section class="card doc-card">
            <h3>Deposit &amp; Withdraw</h3>
            <ul>
              <li><strong>Deposit:</strong> Send to <span class="mono" id="docVault">goonbank@Champion</span>. 24h lockup, then <strong>1%/day</strong> compounding at 12:00 AM ET.</li>
              <li><strong>Withdraw:</strong> Request from <span class="mono" id="docVault2">goonbank@Champion</span> (or use 1-click Withdraw on Overview).</li>
            </ul>
            <div class="code-row">
              <div class="code" id="docDeposit">POST /send ...</div>
              <button type="button" class="btn ghost" data-copy-target="docDeposit">Copy</button>
            </div>
            <div class="code-row">
              <div class="code" id="docWithdraw">POST /request ...</div>
              <button type="button" class="btn ghost" data-copy-target="docWithdraw">Copy</button>
            </div>
          </section>

          <section class="card doc-card">
            <h3>Borrow &amp; Repay</h3>
            <ul>
              <li><strong>Borrow:</strong> Request with memo <span class="mono">LOAN</span>. Up to <strong>50,000</strong> uncollateralized or <strong>10×</strong> deposits (75% global pool cap). <strong>12%/day</strong> continuous compounding for 7d.</li>
              <li><strong>Repay:</strong> Send with memo <span class="mono">REPAY</span>. Unpaid &gt;7d: collateral seized, <strong>100%/day</strong> penalty, 100% new deposits garnished.</li>
            </ul>
            <div class="code-row">
              <div class="code" id="docLoan">POST /request ...</div>
              <button type="button" class="btn ghost" data-copy-target="docLoan">Copy</button>
            </div>
            <div class="code-row">
              <div class="code" id="docRepay">POST /send ...</div>
              <button type="button" class="btn ghost" data-copy-target="docRepay">Copy</button>
            </div>
          </section>

          <section class="card doc-card">
            <h3>Reserve Seeding</h3>
            <p>Transfers with memo starting with <span class="mono">SEED</span> (or from treasury owners) fund vault reserves &amp; loan capacity without creating customer liabilities.</p>
            <div class="code-row">
              <div class="code" id="docSeed">POST /send ...</div>
              <button type="button" class="btn ghost" data-copy-target="docSeed">Copy</button>
            </div>
          </section>

          <section class="card doc-card">
            <h3>Dashboard &amp; Account Privacy</h3>
            <ul>
              <li>Sign in with Discord (server-verified) to unlock your private balances, loan breakdown, and 1-click Withdraw &amp; Borrow.</li>
              <li>Save your personal Clod token on Overview (AES-256-GCM encrypted, verified against your Discord ID) for 1-click Deposit &amp; Repay.</li>
            </ul>
            <div class="code-row">
              <div class="code" id="docApiEndpoints">GET /api/overview · GET /api/loans · GET /api/accounts/&lt;id&gt;</div>
              <button type="button" class="btn ghost" data-copy-target="docApiEndpoints">Copy</button>
            </div>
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
      calcSyncedOnce: false,
      builderSyncedOnce: false,
      builderAction: 'deposit',
      builderFormat: 'json',
      tokenRevealed: false,
    };

    const ROUTES = {
      '/': 'page-overview',
      '/loans': 'page-loans',
      '/activity': 'page-activity',
      '/docs': 'page-docs',
    };

    const AUTH_ERRORS = {
      not_in_server: 'Access denied: your Discord account must be a member of the authorized server.',
      cancelled: 'Discord sign-in was cancelled.',
      invalid_state: 'Sign-in session expired. Please try again.',
      token_exchange_failed: 'Discord OAuth token exchange failed. Check redirect URI configuration.',
      user_fetch_failed: 'Unable to verify Discord profile or server membership.',
      oauth_not_configured: 'Discord OAuth is not configured on this server.',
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

    function fmtDuration(ms) {
      const abs = Math.abs(ms);
      const d = Math.floor(abs / 86400000);
      const h = Math.floor((abs % 86400000) / 3600000);
      const m = Math.floor((abs % 3600000) / 60000);
      if (d > 0) return d + 'd ' + h + 'h';
      if (h > 0) return h + 'h ' + m + 'm';
      return m + 'm';
    }

    function showInlineStatus(elOrId, message, type = 'ok') {
      const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
      if (!el) return;
      el.textContent = message;
      el.className = 'inline-status show ' + (type === 'error' ? 'err' : 'ok');
      clearTimeout(el._t);
      el._t = setTimeout(() => { el.className = 'inline-status'; }, 8000);
    }

    function showToast(message, type = 'success') {
      const el = document.getElementById('actionToast');
      el.textContent = message;
      el.className = 'alert show ' + (type === 'error' ? 'danger' : 'success');
      clearTimeout(el._t);
      el._t = setTimeout(() => { el.className = 'alert'; }, 6000);
    }

    async function apiMutate(method, path, body) {
      const res = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'goonbank',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || ('Request failed (HTTP ' + res.status + ')'));
      }
      return data;
    }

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
        tbody.innerHTML = '<tr><td colspan="8" class="empty">No loans yet.</td></tr>';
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
        : '<tr><td colspan="3" class="empty">No interest accrued yet.</td></tr>';
      const repRows = (loan.repayments ?? []).length > 0
        ? loan.repayments.map((r) => \`<tr><td><span class="tag \${esc(r.source === 'collateral_seizure' ? 'collateral_seizure' : 'loan_repayment')}">\${esc(r.source.replace(/_/g, ' '))}</span></td><td class="num pos">\${fmtNum(r.amount)}</td><td class="num muted">\${fmtNum(r.appliedInterest)}</td><td class="num muted">\${fmtNum(r.appliedPrincipal)}</td><td class="num muted">\${fmtUtc(r.createdAt)}</td></tr>\`).join('')
        : '<tr><td colspan="5" class="empty">No repayments recorded yet.</td></tr>';

      content.innerHTML = \`
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="mini-stat"><div class="k">Original Principal</div><div class="v">\${fmtNum(loan.principal)}</div></div>
          <div class="mini-stat"><div class="k">Remaining Principal</div><div class="v">\${fmtNum(loan.remainingPrincipal)}</div></div>
          <div class="mini-stat"><div class="k">Accrued Interest</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(loan.accruedInterest)}</div></div>
          <div class="mini-stat"><div class="k">Current Payoff</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(loan.totalOwed)}</div></div>
        </div>
        <div class="metric-foot" style="margin-top:0;margin-bottom:12px;">
          <span>Deadline: <strong class="\${msLeft < 0 && loan.status !== 'repaid' ? 'neg' : ''}">\${esc(dueSummary)}</strong></span>
          <span>Collateral locked: <strong>\${fmtNum(loan.collateralRequired)}</strong></span>
          <span>Total repaid: <strong class="pos">\${fmtNum(loan.totalRepaid ?? 0)}</strong></span>
          <span>Est. 1h / 24h interest: <strong class="\${loan.status === 'defaulted' ? 'neg' : 'gold'}">+\${fmtNum(loan.nextHourInterest ?? 0)} / +\${fmtNum(loan.next24hInterest ?? loan.nextMidnightInterest ?? 0)}</strong></span>
        </div>
        \${(loan.status === 'active' || loan.status === 'defaulted') ? \`
          <div class="copy-row" style="margin-bottom:16px;">
            <div class="code">\${esc(repayPayload)}</div>
            <button type="button" class="btn ghost" id="copyRepayBtn">Copy Repay</button>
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

    function renderMyLoanActionPanel(d) {
      const card = document.getElementById('myLoanActionCard');
      const title = document.getElementById('myLoanActionTitle');
      const limitLabel = document.getElementById('myLoanLimitLabel');
      const body = document.getElementById('myLoanActionBody');
      if (!d.me) {
        card.classList.add('hidden');
        return;
      }
      card.classList.remove('hidden');

      const openLoan = d.me.openLoan;
      if (openLoan) {
        title.textContent = 'My Active Loan (#' + openLoan.id + ')';
        limitLabel.textContent = 'Current payoff: ' + fmtNum(openLoan.totalOwed);
        const msLeft = new Date(openLoan.dueAt).getTime() - Date.now();
        const dueStr = msLeft >= 0 ? 'Due in ' + fmtDuration(msLeft) : 'Overdue by ' + fmtDuration(msLeft);
        body.innerHTML = \`
          <div class="grid-4" style="margin-bottom:14px;">
            <div class="mini-stat"><div class="k">Remaining Principal</div><div class="v">\${fmtNum(openLoan.remainingPrincipal)}</div></div>
            <div class="mini-stat"><div class="k">Accrued Interest</div><div class="v \${openLoan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(openLoan.accruedInterest)}</div></div>
            <div class="mini-stat"><div class="k">Est. 1h / 24h</div><div class="v \${openLoan.status === 'defaulted' ? 'neg' : 'gold'}" style="font-size:0.9rem;">+\${fmtNum(openLoan.nextHourInterest ?? 0)} / +\${fmtNum(openLoan.next24hInterest ?? openLoan.nextMidnightInterest)}</div></div>
            <div class="mini-stat"><div class="k">Deadline</div><div class="v \${msLeft < 0 ? 'neg' : ''}" style="font-size:0.9rem;">\${esc(dueStr)}</div></div>
          </div>
          <form id="repayLoanForm" class="action-row" style="flex-wrap:wrap;">
            <input type="number" id="repayLoanAmount" class="input" min="0.01" step="any" value="\${openLoan.totalOwed}" placeholder="Repayment amount" required />
            <button type="submit" class="btn" id="repayLoanBtn" \${d.me.hasClodToken ? '' : 'disabled'}>Repay</button>
            <button type="button" class="btn" id="payFullLoanBtn" \${d.me.hasClodToken ? '' : 'disabled'}>Pay Full</button>
            <button type="button" class="btn ghost" id="inspectMyLoanBtn">Full History</button>
          </form>
          <div id="loanActionFeedback" class="inline-status" style="margin-top:10px;"></div>
          \${d.me.hasClodToken ? '<p class="muted" style="font-size:12px;margin-top:8px;">Interest ticks continuously. Use Pay Full to close your loan to 0.00 in one click.</p>' : '<p class="muted" style="font-size:12px;margin-top:8px;">Save your personal Clod API token on Overview to enable 1-click repayment.</p>'}
        \`;

        document.getElementById('inspectMyLoanBtn').addEventListener('click', () => {
          renderLoanDetailCard(openLoan, d.me.account, []);
        });

        document.getElementById('payFullLoanBtn').addEventListener('click', async () => {
          const btn = document.getElementById('payFullLoanBtn');
          const repayBtn = document.getElementById('repayLoanBtn');
          btn.disabled = true;
          repayBtn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/repay', { payFull: true });
            showInlineStatus('loanActionFeedback', res.queued ? res.message : ('Paid off full loan balance of ' + fmtNum(res.amount) + ' (entry #' + res.entryId + ').'), 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            const hasTok = Boolean(state.data?.me?.hasClodToken);
            btn.disabled = !hasTok;
            repayBtn.disabled = !hasTok;
          }
        });

        document.getElementById('repayLoanForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('repayLoanBtn');
          const fullBtn = document.getElementById('payFullLoanBtn');
          const amt = Number(document.getElementById('repayLoanAmount').value);
          btn.disabled = true;
          fullBtn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/repay', { amount: amt });
            showInlineStatus('loanActionFeedback', res.queued ? res.message : ('Repayment of ' + fmtNum(amt) + ' submitted (entry #' + res.entryId + ').'), 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            const hasTok = Boolean(state.data?.me?.hasClodToken);
            btn.disabled = !hasTok;
            fullBtn.disabled = !hasTok;
          }
        });
      } else {
        const clodOffline = d.clod.circuitState && d.clod.circuitState !== 'closed';
        title.textContent = 'Borrow from Reserve';
        limitLabel.textContent = clodOffline
          ? 'Paused during Clod outage'
          : 'Max borrowable: ' + fmtNum(d.me.account.maxBorrowable);
        body.innerHTML = \`
          <form id="borrowLoanForm" class="action-row" style="flex-wrap:wrap;">
            <input type="number" id="borrowLoanAmount" class="input" min="1" step="any" max="\${d.me.account.maxBorrowable}" placeholder="\${clodOffline ? 'Clod API offline — new loans paused' : 'Loan amount (max ' + fmtNum(d.me.account.maxBorrowable) + ')'}" \${clodOffline ? 'disabled' : 'required'} />
            <button type="submit" class="btn" id="borrowLoanBtn" \${!clodOffline && d.me.account.maxBorrowable > 0 ? '' : 'disabled'}>Borrow Now</button>
          </form>
          <div id="loanActionFeedback" class="inline-status" style="margin-top:10px;"></div>
          <p class="muted" style="font-size:12px;margin-top:8px;">\${clodOffline ? 'New loans automatically resume once Clod API recovers. Withdrawals, deposits, and repayments still auto-queue.' : 'Instant disbursement to your Clod wallet · 12%/day continuous compounding (7d term), then 100%/day if unpaid.'}</p>
        \`;

        document.getElementById('borrowLoanForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('borrowLoanBtn');
          const amt = Number(document.getElementById('borrowLoanAmount').value);
          btn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/borrow', { amount: amt });
            showInlineStatus('loanActionFeedback', 'Loan #' + res.loan.id + ' for ' + fmtNum(amt) + ' disbursed to your Clod wallet.', 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            btn.disabled = false;
          }
        });
      }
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
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Account lookup failed', 'error');
          return;
        }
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
        days > lt.termDays ? (lt.defaultDailyRateBps / 100) + '% / day (default penalty · continuous)' : (lt.dailyRateBps / 100) + '% / day (continuous)';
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

    function renderAuthState(d) {
      const authArea = document.getElementById('authArea');
      const auth = d.auth;
      const isAuthed = auth.authenticated && auth.user;
      const isAdmin = Boolean(auth.user?.isAdmin);
      const gated = auth.enabled && !isAuthed;

      if (isAuthed) {
        const avatarHtml = auth.user.avatar
          ? '<img class="avatar" src="' + esc(auth.user.avatar) + '" alt="" />'
          : '';
        const adminBadge = isAdmin ? '<span class="tag interest">admin</span>' : '';
        authArea.innerHTML = \`
          <div class="user-chip">
            \${avatarHtml}
            <span>\${esc(auth.user.username)}</span>
            \${adminBadge}
            <a href="/auth/logout" class="btn ghost" style="padding:4px 9px;font-size:11px;">Log out</a>
          </div>
        \`;
      } else if (auth.enabled) {
        authArea.innerHTML = '<a href="/auth/discord" class="btn discord">Sign in with Discord</a>';
      } else {
        authArea.innerHTML = '';
      }

      // Toggle privacy gates vs member/admin views
      document.getElementById('overviewAuthGate').classList.toggle('hidden', !gated);
      document.getElementById('myAccountCard').classList.toggle('hidden', !isAuthed);
      document.getElementById('adminDepositorsCard').classList.toggle('hidden', !(isAdmin || !auth.enabled));

      document.getElementById('loansAuthGate').classList.toggle('hidden', !gated);
      document.getElementById('loansTableCard').classList.toggle('hidden', gated);
      document.getElementById('loanLookupForm').classList.toggle('hidden', !(isAdmin || !auth.enabled));
      document.getElementById('loansTableTitle').textContent = isAdmin || !auth.enabled ? 'All Loans' : 'My Loans';

      document.getElementById('activityAuthGate').classList.toggle('hidden', !gated);
      document.getElementById('activityTableCard').classList.toggle('hidden', gated);
      document.getElementById('activityTitle').textContent = isAdmin || !auth.enabled ? 'All Transactions' : 'My Transactions';

      if (isAuthed && d.me) {
        const displayUser = d.me.account.displayName || auth.user.username;
        const walletTag = 'wallet@' + displayUser;
        const walletBalText = d.me.account.clodWalletBalance !== null && d.me.account.clodWalletBalance !== undefined
          ? fmtNum(d.me.account.clodWalletBalance)
          : '—';

        document.getElementById('myAccountTitle').textContent = 'My Account · ' + displayUser;
        document.getElementById('myClodWalletHeader').textContent = walletTag + ': ' + walletBalText;
        document.getElementById('myWithdrawableLabel').textContent = 'Withdrawable: ' + fmtNum(d.me.account.withdrawable);
        document.getElementById('meTotal').textContent = fmtNum(d.me.account.total);
        document.getElementById('meClodWalletLabel').textContent = walletTag;
        document.getElementById('meClodWallet').textContent = walletBalText;
        document.getElementById('meEligible').textContent = fmtNum(d.me.account.eligible);
        document.getElementById('meLocked').textContent = fmtNum(d.me.account.locked);
        document.getElementById('meLoanOwed').textContent = fmtNum(d.me.account.activeLoanOwed);

        const hasToken = d.me.hasClodToken;
        document.getElementById('depositBtn').disabled = !hasToken;
        document.getElementById('depositTokenHint').textContent = hasToken
          ? walletTag + ': ' + walletBalText
          : 'Save Clod token below';
        document.getElementById('tokenStatusText').textContent = hasToken
          ? 'Personal Clod token saved (' + (d.me.clodUsername || auth.user.username) + ', AES-256-GCM encrypted).'
          : 'Save your personal Clod API token (AES-256-GCM encrypted) for 1-click deposits & repayments.';
        document.getElementById('saveTokenForm').classList.toggle('hidden', hasToken);
        document.getElementById('savedTokenActions').classList.toggle('hidden', !hasToken);
        if (!hasToken) {
          state.tokenRevealed = false;
          document.getElementById('tokenRevealBox').classList.add('hidden');
          document.getElementById('revealedTokenCode').textContent = '';
          document.getElementById('viewTokenBtn').textContent = 'View Token';
        }

        if (!state.calcSyncedOnce) {
          document.getElementById('calcDeposits').value = String(d.me.account.total || 0);
          state.calcSyncedOnce = true;
        }
        if (!state.builderSyncedOnce) {
          document.getElementById('builderOwner').value = auth.user.discordId;
          document.getElementById('builderOwnerHint').textContent = 'Filled from Discord (' + auth.user.username + ')';
          state.builderSyncedOnce = true;
        }
      }

      renderMyLoanActionPanel(d);
    }

    function updateCommandBuilder() {
      const bank = state.data
        ? { name: state.data.config.bankWalletName, owner: state.data.config.bankClodOwner }
        : { name: 'goonbank', owner: '673358575506292746' };
      const baseUrl = state.data?.config?.clodApiBaseUrl || 'https://clod.boratto.ca';
      const userId = document.getElementById('builderOwner').value.trim() || state.data?.auth?.user?.discordId || '<user_id>';
      const rawAmt = Number(document.getElementById('builderAmount').value);
      const amount = Number.isFinite(rawAmt) && rawAmt > 0 ? Math.round(rawAmt * 100) / 100 : 100;
      const extraMemo = document.getElementById('builderMemo').value.trim();

      const me = state.data?.me;
      const quickBtn = document.getElementById('builderQuickFill');
      let quickVal = null;
      let quickLabel = '';
      if (me) {
        if (state.builderAction === 'withdraw' && me.account.withdrawable > 0) {
          quickVal = me.account.withdrawable;
          quickLabel = 'Max withdraw (' + fmtNum(quickVal) + ')';
        } else if (state.builderAction === 'loan' && me.account.maxBorrowable > 0) {
          quickVal = me.account.maxBorrowable;
          quickLabel = 'Max borrow (' + fmtNum(quickVal) + ')';
        } else if (state.builderAction === 'repay' && me.openLoan?.totalOwed > 0) {
          quickVal = me.openLoan.totalOwed;
          quickLabel = 'Exact payoff (' + fmtNum(quickVal) + ')';
        }
      }
      if (quickVal !== null) {
        quickBtn.textContent = quickLabel;
        quickBtn.dataset.fillAmt = String(quickVal);
        quickBtn.classList.remove('hidden');
      } else {
        quickBtn.classList.add('hidden');
      }

      let endpoint = '/send';
      let payload;
      let note = '';

      if (state.builderAction === 'deposit') {
        endpoint = '/send';
        payload = { from: { name: 'wallet', owner: userId }, to: bank, amount, memo: extraMemo || 'deposit' };
        note = 'Sends from your Clod wallet into GoonBank. Earns 1%/day compounding after 24h lockup.';
      } else if (state.builderAction === 'withdraw') {
        endpoint = '/request';
        payload = { from: bank, to: { name: 'wallet', owner: userId }, amount };
        if (extraMemo) payload.memo = extraMemo;
        note = 'Requests withdrawal from GoonBank to your Clod wallet. Auto-paid within 10s if unlocked balance covers it.';
      } else if (state.builderAction === 'loan') {
        endpoint = '/request';
        payload = { from: bank, to: { name: 'wallet', owner: userId }, amount, memo: extraMemo ? ('LOAN ' + extraMemo) : 'LOAN' };
        note = 'Requests a 7-day loan (12%/day continuous compounding, 100%/day if unpaid after 7d). Auto-approved within personal & 75% pool caps.';
      } else if (state.builderAction === 'repay') {
        endpoint = '/send';
        payload = { from: { name: 'wallet', owner: userId }, to: bank, amount, memo: extraMemo ? ('REPAY ' + extraMemo) : 'REPAY' };
        note = 'Applies toward accrued loan interest first, then principal. Overpayment credits to your savings balance.';
      } else {
        endpoint = '/send';
        payload = { from: { name: 'wallet', owner: userId }, to: bank, amount, memo: extraMemo ? ('SEED ' + extraMemo) : 'SEED' };
        note = 'Funds bank reserves & loan pool without creating a customer deposit liability.';
      }

      const jsonStr = JSON.stringify(payload);
      const output = state.builderFormat === 'curl'
        ? "curl -X POST '" + baseUrl + endpoint + "' -H 'Authorization: Bearer <YOUR_CLOD_TOKEN>' -H 'Content-Type: application/json' -d '" + jsonStr + "'"
        : 'POST ' + endpoint + ' ' + jsonStr;

      document.getElementById('builderOutput').textContent = output;
      document.getElementById('builderNote').textContent = note;
    }

    function render(d) {
      state.data = d;
      state.nextInterestIso = d.nextInterestRunIso;

      const walletName = d.clod.walletDisplay || (d.config.bankWalletName + '@' + d.config.bankClodOwner);
      const dot = document.getElementById('statusDot');
      const alertBox = document.getElementById('alertBox');
      const urlErr = new URLSearchParams(window.location.search).get('auth_error');

      alertBox.className = 'alert';
      if (urlErr && AUTH_ERRORS[urlErr]) {
        alertBox.textContent = AUTH_ERRORS[urlErr];
        alertBox.classList.add('show', 'danger');
      } else if (!d.clod.configured) {
        dot.className = 'dot warn';
        alertBox.textContent = 'CLOD_API_TOKEN is not configured.';
        alertBox.classList.add('show');
      } else if (d.clod.circuitState && d.clod.circuitState !== 'closed') {
        dot.className = 'dot warn';
        const synced = d.clod.lastFetchedAt ? ' · showing cached snapshot from ' + fmtUtc(d.clod.lastFetchedAt) : '';
        alertBox.textContent = 'Clod API is currently offline (auto-retrying)' + synced + '. Withdrawals, deposits, and repayments auto-queue; loan defaults are paused.';
        alertBox.classList.add('show');
      } else if (!d.clod.connected && !d.clod.lastFetchedAt) {
        dot.className = 'dot warn';
        alertBox.textContent = 'Connecting to Clod Ledger API...';
        alertBox.classList.add('show');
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

      if (d.clod.connected && d.clod.walletFound && !(d.clod.vaultBalance < d.liabilities.total)) {
        dot.className = 'dot live';
      }

      // Queued actions list inside My Account (only shown when actively queued actions exist)
      const qBox = document.getElementById('queuedActionsBox');
      const qBody = document.getElementById('queuedActionsBody');
      const visibleQueue = (d.queuedActions ?? []).filter((q) => q.status === 'queued');
      if (d.me && visibleQueue.length > 0) {
        qBox.classList.remove('hidden');
        qBody.innerHTML = visibleQueue.map((q) => \`
          <tr>
            <td><span class="tag \${esc(q.actionType === 'withdraw' ? 'withdrawal' : q.actionType === 'repay' ? 'loan_repayment' : 'deposit')}">\${esc(q.actionType)}</span></td>
            <td class="num">\${fmtNum(q.amount)}</td>
            <td><span class="tag pending" title="\${esc(q.lastError || '')}">queued</span></td>
            <td class="num muted">\${fmtUtc(q.createdAt)}</td>
            <td class="num"><button type="button" class="btn ghost cancel-queue-btn" data-qid="\${esc(q.id)}" style="padding:3px 8px;font-size:11px;">Cancel</button></td>
          </tr>
        \`).join('');
      } else {
        qBox.classList.add('hidden');
      }

      // Aggregate Bank KPIs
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

      document.getElementById('kpiNextPayout').textContent = '+' + fmtNum(d.estNextTotalInterest ?? 0);
      document.getElementById('kpiTotalInterest').textContent = fmtNum(d.counters.cumulativeInterestPaid);
      document.getElementById('kpiLastRun').textContent = d.interestRuns[0] ? d.interestRuns[0].run_date : 'none';

      // Loan Pool Metrics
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
      document.getElementById('termWindow').textContent = 'Compounds continuously · ' + lt.termDays + 'd term';
      document.getElementById('termDefault').textContent = (lt.defaultDailyRateBps / 100) + '% / day';
      document.getElementById('termPersonal').textContent = fmtNum(lt.uncollateralizedCap) + ' / ' + lt.collateralMultiplier + '×';
      document.getElementById('termGlobal').textContent = Math.round(lt.poolUtilizationCap * 100) + '% max';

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

      const bankRef = JSON.stringify({ name: d.config.bankWalletName, owner: d.config.bankClodOwner });
      const uid = d.auth?.user?.discordId || '<user_id>';
      const repayAmt = d.me?.openLoan?.totalOwed || 11200;
      document.getElementById('docVault').textContent = walletName;
      document.getElementById('docVault2').textContent = walletName;
      document.getElementById('docDeposit').textContent = 'POST /send {"from":{"name":"wallet","owner":"' + uid + '"},"to":' + bankRef + ',"amount":100,"memo":"deposit"}';
      document.getElementById('docWithdraw').textContent = 'POST /request {"from":' + bankRef + ',"to":{"name":"wallet","owner":"' + uid + '"},"amount":100}';
      document.getElementById('docLoan').textContent = 'POST /request {"from":' + bankRef + ',"to":{"name":"wallet","owner":"' + uid + '"},"amount":10000,"memo":"LOAN"}';
      document.getElementById('docRepay').textContent = 'POST /send {"from":{"name":"wallet","owner":"' + uid + '"},"to":' + bankRef + ',"amount":' + repayAmt + ',"memo":"REPAY"}';
      document.getElementById('docSeed').textContent = 'POST /send {"to":' + bankRef + ',"amount":2000000,"memo":"SEED"}';
      document.getElementById('docApiEndpoints').textContent = 'GET /api/overview · GET /api/loans · GET /api/accounts/' + uid;

      renderAuthState(d);
      renderAccounts();
      renderLoans();
      renderActivity();
      updateCalculator();
      updateCommandBuilder();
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

    // Event bindings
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

    document.getElementById('saveTokenForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('clodTokenInput');
      const btn = document.getElementById('saveTokenBtn');
      const token = input.value.trim();
      if (!token) return;
      btn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/me/clod-token', { token });
        input.value = '';
        showInlineStatus('tokenFeedback', 'Clod API token verified & encrypted for ' + res.clodUsername + '.', 'ok');
        await load();
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('viewTokenBtn').addEventListener('click', async () => {
      const box = document.getElementById('tokenRevealBox');
      const code = document.getElementById('revealedTokenCode');
      const btn = document.getElementById('viewTokenBtn');
      if (state.tokenRevealed) {
        state.tokenRevealed = false;
        box.classList.add('hidden');
        code.textContent = '';
        btn.textContent = 'View Token';
        return;
      }
      btn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/me/clod-token/reveal');
        state.tokenRevealed = true;
        code.textContent = res.token;
        box.classList.remove('hidden');
        btn.textContent = 'Hide Token';
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('copyRevealedTokenBtn').addEventListener('click', () => {
      const txt = document.getElementById('revealedTokenCode').textContent;
      if (!txt) return;
      navigator.clipboard?.writeText(txt);
      const b = document.getElementById('copyRevealedTokenBtn');
      b.textContent = 'Copied';
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });

    document.getElementById('removeTokenBtn').addEventListener('click', async () => {
      try {
        await apiMutate('DELETE', '/api/me/clod-token');
        state.tokenRevealed = false;
        document.getElementById('tokenRevealBox').classList.add('hidden');
        document.getElementById('revealedTokenCode').textContent = '';
        showInlineStatus('tokenFeedback', 'Personal Clod token removed.', 'ok');
        await load();
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      }
    });

    // Global data-copy-target handler for Guide & Builder copy buttons
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-copy-target]');
      if (!btn) return;
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      navigator.clipboard?.writeText(target.textContent || '');
      const prev = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = prev; }, 1500);
    });

    document.getElementById('builderActionTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      state.builderAction = btn.dataset.bact;
      document.querySelectorAll('#builderActionTabs .tab').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      if (state.builderAction === 'repay' && state.data?.me?.openLoan?.totalOwed) {
        document.getElementById('builderAmount').value = String(state.data.me.openLoan.totalOwed);
      }
      updateCommandBuilder();
    });

    document.getElementById('builderFormatTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      state.builderFormat = btn.dataset.bfmt;
      document.querySelectorAll('#builderFormatTabs .tab').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      updateCommandBuilder();
    });

    ['builderAmount', 'builderOwner', 'builderMemo'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateCommandBuilder);
    });

    document.getElementById('builderQuickFill').addEventListener('click', (e) => {
      const amt = e.currentTarget.dataset.fillAmt;
      if (amt) {
        document.getElementById('builderAmount').value = amt;
        updateCommandBuilder();
      }
    });

    document.getElementById('depositForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('depositBtn');
      const input = document.getElementById('depositAmount');
      const amount = Number(input.value);
      btn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/actions/deposit', { amount });
        input.value = '';
        showInlineStatus(
          'depositFeedback',
          res.queued ? res.message : ('Deposited ' + fmtNum(amount) + ' to GoonBank (entry #' + res.entryId + ').'),
          'ok',
        );
        await load();
      } catch (err) {
        showInlineStatus('depositFeedback', err.message, 'error');
      } finally {
        btn.disabled = !state.data?.me?.hasClodToken;
      }
    });

    document.getElementById('withdrawForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('withdrawBtn');
      const input = document.getElementById('withdrawAmount');
      const amount = Number(input.value);
      btn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/actions/withdraw', { amount });
        input.value = '';
        showInlineStatus(
          'withdrawFeedback',
          res.queued ? res.message : ('Withdrew ' + fmtNum(amount) + ' to your Clod wallet (entry #' + res.entryId + ').'),
          'ok',
        );
        await load();
      } catch (err) {
        showInlineStatus('withdrawFeedback', err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('queuedActionsBox').addEventListener('click', async (e) => {
      const btn = e.target.closest('.cancel-queue-btn');
      if (!btn) return;
      btn.disabled = true;
      try {
        await apiMutate('DELETE', '/api/actions/queue/' + encodeURIComponent(btn.dataset.qid));
        showToast('Queued action cancelled.');
        await load();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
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
    updateCommandBuilder();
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
