export const DASHBOARD_STYLES = `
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
      overflow-x: clip;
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
      white-space: nowrap;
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

    .card,
    .grid-2 > *,
    .grid-3 > *,
    .grid-4 > *,
    .calc-grid > *,
    .action-grid > *,
    .builder-grid > *,
    .code-row .code,
    .copy-row .code {
      min-width: 0;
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
      flex-wrap: wrap;
      gap: 4px 10px;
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

    /* Merged Loan Interest & Default Rate Split */
    .rate-split {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      align-items: baseline;
    }
    .rate-split > * {
      min-width: 0;
    }
    .rate-split > :nth-child(2) {
      padding-left: 14px;
      border-left: 1px solid var(--border);
    }
    .rate-sub {
      font-size: 11px;
      color: var(--text-2);
      margin-top: 3px;
      font-family: var(--font-mono);
    }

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
    .search { width: 210px; max-width: 100%; }
    .token-input { width: 240px; max-width: 100%; }

    .select {
      background-color: var(--bg-0);
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%23a4acb8' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 10px center;
      background-size: 12px 12px;
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 7px 30px 7px 11px;
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 12.5px;
      outline: none;
      appearance: none;
      -webkit-appearance: none;
      cursor: pointer;
      transition: border-color 0.15s;
      max-width: 100%;
    }
    .select:hover { border-color: rgba(255, 255, 255, 0.18); }
    .select:focus { border-color: var(--gold); }
    .select option { background: var(--bg-1); color: var(--text-0); }

    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .pagination-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text-1);
    }

    .pagination-controls {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    /* Tables */
    .table-wrap {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      max-width: 100%;
    }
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
    .tag.active, .tag.loan, .tag.borrow { background: var(--amber-soft); color: var(--amber); }
    .tag.defaulted, .tag.rejected, .tag.collateral_seizure { background: var(--crimson-soft); color: var(--crimson); }
    .tag.repaid, .tag.repayment, .tag.completed, .tag.credited, .tag.deposit, .tag.loan_repayment { background: var(--emerald-soft); color: var(--emerald); }
    .tag.interest { background: var(--gold-soft); color: var(--gold); }
    .tag.withdrawal { background: var(--sky-soft); color: var(--sky); }
    .tag.seed, .tag.seeded { background: rgba(168, 85, 247, 0.14); color: #c084fc; }
    .tag.pending { background: var(--amber-soft); color: var(--amber); }

    .tabs {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      background: var(--bg-0);
      padding: 3px;
      border: 1px solid var(--border);
      border-radius: 8px;
      max-width: 100%;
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
      white-space: nowrap;
    }
    .tab.active { background: var(--bg-2); color: var(--text-0); }

    /* Action Boxes */
    .action-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      margin-top: 14px;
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
    .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
    .field label { font-size: 12px; color: var(--text-1); display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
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

    .mini-stat {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      min-width: 0;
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
    .doc-link {
      color: var(--gold);
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .doc-link:hover { opacity: 0.85; }
    .code {
      font-family: var(--font-mono);
      font-size: 11.5px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      color: var(--text-0);
      padding: 9px 11px;
      border-radius: 7px;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      white-space: nowrap;
      max-width: 100%;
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

    /* Responsive Breakpoints */
    @media (max-width: 860px) {
      .grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-3 { grid-template-columns: 1fr; }
    }

    @media (max-width: 820px) {
      .calc-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 720px) {
      .shell { padding: 16px 14px 44px; }
      .topbar {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
        padding-bottom: 14px;
        margin-bottom: 18px;
      }
      .topbar-right {
        justify-content: space-between;
        width: 100%;
      }
      .nav {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 4px;
        background: var(--bg-1);
        padding: 4px;
        border: 1px solid var(--border);
        border-radius: 9px;
      }
      .nav a {
        text-align: center;
        padding: 9px 6px;
        font-size: 13px;
        min-height: 38px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .user-chip {
        flex-wrap: wrap;
        gap: 6px;
      }
      .card { padding: 15px; }
      .search { width: 100%; }
      .section-head { align-items: stretch; }
      .loan-masthead {
        flex-direction: column;
        align-items: stretch;
      }
      .loan-masthead .inline-form { width: 100%; }
      .loan-masthead .search { flex: 1; min-width: 0; }
      .builder-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 680px) {
      .action-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 640px) {
      .grid-2, .grid-4 { grid-template-columns: 1fr; }
      .input,
      .search,
      .select,
      .field input[type="number"] {
        font-size: 16px;
        min-height: 42px;
      }
      .btn {
        min-height: 40px;
        padding: 8px 12px;
      }
      .action-row { flex-wrap: wrap; }
      .action-row input { flex: 1 1 160px; }
      .copy-row,
      .code-row,
      .token-reveal-box {
        flex-direction: column;
        align-items: stretch;
      }
      .token-bar {
        flex-direction: column;
        align-items: stretch;
      }
      .token-bar .inline-form { width: 100%; }
      .token-bar .inline-form .input,
      .token-input {
        width: 100%;
        flex: 1;
      }
      .filter-bar {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        width: 100%;
      }
      .filter-bar .select {
        width: 100%;
        min-width: 0;
      }
      th, td {
        padding: 9px 8px;
        font-size: 12px;
      }
    }

    @media (max-width: 560px) {
      .calc-summary { grid-template-columns: 1fr; }
      .pagination-bar {
        flex-direction: column;
        align-items: center;
        text-align: center;
      }
      .pagination-controls {
        justify-content: center;
        width: 100%;
      }
    }

    @media (max-width: 480px) {
      .rate-split {
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .rate-split > :nth-child(2) {
        padding-left: 0;
        border-left: none;
        padding-top: 12px;
        border-top: 1px solid var(--border);
      }
    }
`;
