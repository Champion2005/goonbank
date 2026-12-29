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
    .runner-grid-2 > *,
    .runner-grid-3 > *,
    .doc-cols > *,
    .doc-tri > *,
    .doc-steps > *,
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

    /* ClodStreet Promo Banner (Overview top only) */
    .cs-promo {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px 24px;
      padding: 18px 22px;
      margin-bottom: 18px;
      border-radius: var(--radius);
      border: 1px solid rgba(212, 168, 67, 0.46);
      background:
        radial-gradient(circle at 12% 15%, rgba(212, 168, 67, 0.16), transparent 52%),
        linear-gradient(135deg, rgba(212, 168, 67, 0.09) 0%, #0e1217 58%, rgba(212, 168, 67, 0.05) 100%);
      overflow: hidden;
    }
    .cs-promo::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), rgba(243, 239, 230, 0.8), var(--gold), transparent);
      opacity: 0.85;
    }
    .cs-promo-copy {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
      flex: 1 1 320px;
    }
    .cs-promo-title {
      font-family: var(--font-serif);
      font-size: clamp(1.65rem, 2.7vw, 2.15rem);
      font-weight: 400;
      line-height: 1.05;
      letter-spacing: -0.01em;
      color: var(--text-0);
    }
    .cs-promo-title em {
      font-style: italic;
      color: var(--gold);
    }
    .cs-promo-sub {
      font-family: var(--font-serif);
      font-style: normal;
      color: var(--text-0);
      font-size: 0.78em;
    }
    .cs-promo-desc {
      font-size: 13px;
      color: var(--text-1);
      max-width: 620px;
    }
    .cs-promo-cta {
      border-color: rgba(212, 168, 67, 0.68);
      background: linear-gradient(180deg, rgba(212, 168, 67, 0.24), rgba(212, 168, 67, 0.14));
      color: #f7dfb0;
      padding: 10px 18px;
      font-weight: 600;
      font-size: 12.5px;
      flex-shrink: 0;
    }
    .cs-promo-cta:hover {
      background: linear-gradient(180deg, rgba(212, 168, 67, 0.34), rgba(212, 168, 67, 0.2));
      border-color: var(--gold);
    }
    .gate-actions {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      width: 100%;
      max-width: 240px;
      margin: 0 auto;
    }
    .gate-actions .btn {
      width: 100%;
    }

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

    #page-account .card,
    #page-fed .card,
    #page-guide .card { position: relative; overflow: hidden; }
    #page-account .card::before,
    #page-fed .card::before,
    #page-guide .card::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), transparent);
      opacity: 0.55;
    }

    /* My Account Subpage Nav & Visibility */
    .subnav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 10px;
    }
    .subnav-group {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
    }
    .subnav-group-label {
      font-family: var(--font-mono);
      font-size: 10px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-2);
      margin-right: 4px;
      user-select: none;
    }
    .subnav-sep {
      width: 1px;
      height: 18px;
      background: var(--border);
      margin: 0 2px;
      flex-shrink: 0;
    }
    .subnav-admin {
      margin-left: auto;
    }
    .subnav a {
      text-decoration: none;
      color: var(--text-1);
      font-size: 13px;
      font-weight: 500;
      padding: 6px 11px;
      border-radius: 7px;
      transition: color 0.15s, background 0.15s;
    }
    .subnav a:hover { color: var(--text-0); background: var(--bg-1); }
    .subnav a.active { color: var(--gold); background: var(--gold-soft); }

    @media (max-width: 780px) {
      .subnav-sep { display: none; }
      .subnav-admin { margin-left: 0; }
    }

    /* Reserve Pool Hero Position & Previews */
    .res-hero-top {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px 14px;
      margin-bottom: 16px;
    }
    .res-hero-shares {
      font-family: var(--font-mono);
      font-size: clamp(1.9rem, 3.8vw, 2.75rem);
      font-weight: 600;
      letter-spacing: -0.025em;
      line-height: 1.08;
      font-variant-numeric: tabular-nums;
      color: var(--gold);
    }
    .res-hero-unit {
      font-family: var(--font-mono);
      font-size: 0.95rem;
      font-weight: 400;
      color: var(--text-2);
      margin-left: 6px;
    }
    .res-hero-slice {
      font-family: var(--font-mono);
      font-size: 13px;
      color: var(--text-1);
    }
    .res-preview-line {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--gold);
      margin-top: 7px;
      min-height: 16px;
    }
    .res-preview-line.muted { color: var(--text-2); }

    /* Collapsible My Account Drawers */
    .acct-drawer {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
    }
    .acct-drawer[open] {
      border-color: var(--border-gold);
    }
    .acct-drawer-summary {
      list-style: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 13px 16px;
      font-size: 13.5px;
      font-weight: 500;
      color: var(--text-0);
      user-select: none;
      transition: background 0.15s;
    }
    .acct-drawer-summary:hover {
      background: rgba(255, 255, 255, 0.025);
    }
    .acct-drawer-summary::-webkit-details-marker { display: none; }
    .acct-drawer-chevron {
      font-family: var(--font-mono);
      color: var(--text-2);
      transition: transform 0.15s ease, color 0.15s ease;
    }
    .acct-drawer[open] > .acct-drawer-summary .acct-drawer-chevron {
      transform: rotate(90deg);
      color: var(--gold);
    }
    .acct-drawer-body {
      border-top: 1px solid var(--border);
      padding: 16px;
    }

    .account-subpage { display: none !important; }
    .account-subpage.active { display: flex !important; flex-direction: column; gap: 20px; }

    /* GoonScore & Credit Tiers */

    .score-brand {
      font-family: var(--font-serif);
      font-size: 1.55rem;
      font-weight: 400;
      line-height: 1;
      letter-spacing: -0.01em;
      color: var(--text-0);
    }
    .score-brand em {
      font-style: italic;
      color: var(--gold);
    }
    .score-brand .tm {
      font-family: var(--font-sans);
      font-size: 0.48em;
      font-style: normal;
      color: var(--text-2);
      vertical-align: super;
      margin-left: 2px;
      letter-spacing: 0;
    }

    .tier-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .tier-table th {
      padding: 6px 8px;
      font-size: 10.5px;
      color: var(--text-2);
      border-bottom: 1px solid var(--border);
    }
    .tier-table td {
      padding: 7px 8px;
      font-size: 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    }
    .tier-table tbody tr:last-child td {
      border-bottom: none;
    }
    .tier-table tbody tr.is-current {
      background: rgba(212, 168, 67, 0.11);
    }
    .tier-table tbody tr.is-current td {
      color: var(--text-0);
      font-weight: 500;
    }
    .tier-table tbody tr.is-current td:first-child {
      box-shadow: inset 2px 0 0 var(--gold);
    }

    .terms-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
    }
    .terms-card .metric-label {
      margin-bottom: 0;
    }
    .terms-card .metric-foot {
      margin-top: 0;
      padding-top: 12px;
      border-top: 1px solid var(--border);
    }

    .score-bar-track {
      position: relative;
      width: 100%;
      height: 7px;
      border-radius: 999px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      overflow: hidden;
      margin: 10px 0 8px;
    }
    .score-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, var(--amber), var(--gold));
      transition: width 0.35s ease;
    }
    .score-bar-fill.restricted { background: linear-gradient(90deg, #b91c1c, var(--crimson)); }
    .score-bar-fill.prime { background: linear-gradient(90deg, #16a34a, var(--emerald)); }
    .score-bar-fill.apex { background: linear-gradient(90deg, var(--gold), #fde68a); }

    .tier-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 10px;
    }
    .tier-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 10px;
      border-radius: 7px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      font-size: 12px;
      color: var(--text-1);
      min-width: 0;
      transition: border-color 0.15s, background 0.15s;
    }
    .tier-row.is-current {
      border-color: var(--border-gold);
      background: rgba(212, 168, 67, 0.08);
      color: var(--text-0);
    }
    .tier-row-main {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .tier-row-name {
      font-weight: 500;
      color: var(--text-0);
    }
    .tier-row-range {
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
    }
    .tier-row-bar {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.05);
      overflow: hidden;
      min-width: 40px;
      max-width: 140px;
    }
    .tier-row-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--gold);
      transition: width 0.35s ease;
    }
    .tier-row-fill.restricted { background: var(--crimson); }
    .tier-row-fill.standard { background: var(--amber); }
    .tier-row-fill.prime { background: var(--emerald); }
    .tier-row-fill.apex { background: var(--gold); }
    .tier-row-val {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--text-1);
      white-space: nowrap;
      text-align: right;
    }

    /* Research Macro Gauge & 7-Day Flow Chart */
    .macro-gauge {
      margin: 4px 0 18px;
    }
    .gauge-track {
      position: relative;
      height: 14px;
      border-radius: 999px;
      background: linear-gradient(
        90deg,
        rgba(239, 68, 68, 0.82) 0%,
        rgba(245, 158, 11, 0.56) 28%,
        rgba(164, 172, 184, 0.22) 50%,
        rgba(34, 197, 94, 0.62) 74%,
        rgba(212, 168, 67, 0.94) 100%
      );
      border: 1px solid rgba(255, 255, 255, 0.1);
      box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.55);
    }
    .gauge-center {
      position: absolute;
      top: -4px;
      bottom: -4px;
      left: 50%;
      width: 2px;
      transform: translateX(-50%);
      background: rgba(255, 255, 255, 0.34);
      border-radius: 1px;
      pointer-events: none;
    }
    .gauge-needle {
      position: absolute;
      top: 50%;
      left: 50%;
      width: 14px;
      height: 22px;
      transform: translate(-50%, -50%);
      border-radius: 4px;
      background: var(--text-0);
      border: 2px solid var(--bg-0);
      box-shadow: 0 0 0 1.5px var(--gold), 0 0 14px rgba(212, 168, 67, 0.55);
      transition: left 0.45s cubic-bezier(0.22, 1, 0.36, 1);
      z-index: 2;
    }
    .gauge-labels {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-top: 9px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
    }

    .flow-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
      font-size: 12px;
      color: var(--text-1);
    }
    .flow-legend {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
    }
    .flow-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .flow-swatch {
      width: 9px;
      height: 9px;
      border-radius: 2px;
      display: inline-block;
    }
    .flow-swatch.out { background: var(--gold); }
    .flow-swatch.in { background: var(--sky); }

    .flow-bars {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 10px;
      align-items: end;
      padding: 14px 12px 10px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      min-height: 152px;
    }
    .flow-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      min-width: 0;
      height: 100%;
      cursor: default;
    }
    .flow-bar-pair {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 4px;
      width: 100%;
      height: 96px;
    }
    .flow-bar-out,
    .flow-bar-in {
      width: 14px;
      max-width: 44%;
      min-height: 3px;
      border-radius: 3px 3px 1px 1px;
      transition: height 0.3s ease, filter 0.15s ease;
    }
    .flow-bar-out {
      background: linear-gradient(180deg, #e7c061, var(--gold));
    }
    .flow-bar-in {
      background: linear-gradient(180deg, #7dd3fc, var(--sky));
    }
    .flow-bar-out.is-zero,
    .flow-bar-in.is-zero {
      opacity: 0.22;
    }
    .flow-col:hover .flow-bar-out,
    .flow-col:hover .flow-bar-in {
      filter: brightness(1.16);
    }
    .flow-date {
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
      white-space: nowrap;
    }

    .research-stat-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .research-stat-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 11px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 7px;
      font-size: 12.5px;
      color: var(--text-1);
    }
    .research-stat-row strong {
      font-family: var(--font-mono);
      font-weight: 600;
      color: var(--text-0);
      font-variant-numeric: tabular-nums;
    }
    .research-footnote {
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      font-size: 12px;
      line-height: 1.5;
      color: var(--text-2);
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
    .field input[type="number"],
    .field input[data-comma-num] {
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
    .mini-stat .v.sm-inline { font-size: 0.9rem; }

    /* Clean Loan Borrow / Repay Action Layout */
    .loan-borrow-shell {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .loan-borrow-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .loan-source-select {
      min-width: 148px;
      height: 44px;
    }
    .loan-amount-wrap {
      position: relative;
      flex: 1 1 220px;
      min-width: 180px;
      display: flex;
      align-items: center;
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 0 12px 0 14px;
      height: 44px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .loan-amount-wrap:focus-within {
      border-color: var(--gold);
      box-shadow: 0 0 0 3px rgba(212, 168, 67, 0.14);
    }
    .loan-amount-input {
      width: 100%;
      background: transparent;
      border: none;
      outline: none;
      color: var(--text-0);
      font-family: var(--font-mono);
      font-size: 16px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      padding: 0;
    }
    .loan-amount-input::placeholder {
      color: var(--text-2);
      font-weight: 400;
      font-size: 13.5px;
    }
    .loan-amount-unit {
      margin-left: 8px;
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 600;
      color: var(--text-2);
      user-select: none;
      flex-shrink: 0;
    }
    .loan-borrow-cta {
      height: 44px;
      padding: 0 20px;
      font-weight: 600;
      white-space: nowrap;
    }
    .loan-preview-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0;
      background: rgba(7, 9, 11, 0.55);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
    }
    .loan-preview-item {
      padding: 11px 14px;
      min-width: 0;
    }
    .loan-preview-item + .loan-preview-item {
      border-left: 1px solid var(--border);
    }
    .loan-preview-item .k {
      font-size: 11px;
      color: var(--text-2);
      margin-bottom: 3px;
    }
    .loan-preview-item .v {
      font-family: var(--font-mono);
      font-size: 0.98rem;
      font-weight: 600;
      color: var(--text-0);
      font-variant-numeric: tabular-nums;
    }
    .loan-preview-item .s {
      font-size: 11px;
      color: var(--text-2);
      margin-top: 2px;
      line-height: 1.3;
    }
    .loan-terms-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0;
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
    }
    .loan-term-cell {
      padding: 12px 14px;
      min-width: 0;
    }
    .loan-term-cell + .loan-term-cell {
      border-left: 1px solid var(--border);
    }
    .loan-term-cell .k {
      font-size: 11px;
      color: var(--text-2);
      margin-bottom: 4px;
    }
    .loan-term-cell .v {
      font-family: var(--font-mono);
      font-size: 1.02rem;
      font-weight: 600;
      color: var(--text-0);
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 720px) {
      .loan-preview-strip {
        grid-template-columns: 1fr;
      }
      .loan-preview-item + .loan-preview-item {
        border-left: none;
        border-top: 1px solid var(--border);
      }
      .loan-terms-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .loan-term-cell:nth-child(3) {
        border-left: none;
        border-top: 1px solid var(--border);
      }
      .loan-term-cell:nth-child(4) {
        border-top: 1px solid var(--border);
      }
      .loan-borrow-cta {
        width: 100%;
      }
    }

    .detail-box { display: none; margin-bottom: 20px; }
    .detail-box.show { display: block; }
    .copy-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
    .copy-row .code { flex: 1; }

    /* Modal Dialog */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(4, 6, 9, 0.78);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .modal-backdrop.show,
    .modal-backdrop.open {
      display: flex;
    }
    .modal-dialog {
      position: relative;
      width: 100%;
      max-width: 780px;
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      background: var(--bg-1);
      border: 1px solid var(--border-gold);
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
    }
    .modal-dialog::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), transparent);
      opacity: 0.65;
      pointer-events: none;
    }
    .modal-dialog .section-title {
      font-family: var(--font-serif);
      font-size: 1.55rem;
      font-weight: 400;
      color: var(--text-0);
    }

    /* Overview Account Command Runner */
    .runner-box {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 14px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 9px;
    }
    .runner-tabs {
      width: 100%;
    }
    .runner-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .runner-fields-row {
      display: flex;
      align-items: flex-end;
      gap: 10px;
    }
    .runner-fields {
      flex: 1;
      min-width: 0;
    }
    .runner-submit {
      min-height: 38px;
      padding: 8px 18px;
      flex-shrink: 0;
    }
    .runner-grid-2 {
      display: grid;
      grid-template-columns: minmax(180px, 240px) minmax(0, 1fr);
      gap: 12px;
      align-items: end;
    }
    .runner-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      align-items: end;
    }
    .runner-quick-group {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .runner-qf {
      padding: 2px 7px;
      font-size: 10.5px;
      border-radius: 5px;
    }
    .runner-prereq {
      font-size: 12px;
      color: #fde68a;
      background: rgba(245, 158, 11, 0.08);
      border: 1px solid rgba(245, 158, 11, 0.28);
      border-radius: 7px;
      padding: 8px 11px;
    }
    .runner-log-wrap {
      padding-top: 10px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .runner-log-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .runner-log-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .runner-log-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 10px;
      padding: 6px 9px;
      background: var(--bg-1);
      border: 1px solid var(--border);
      border-radius: 7px;
      font-size: 12px;
    }
    .runner-log-msg {
      color: var(--text-1);
      flex: 1 1 200px;
      min-width: 0;
    }

    /* Clean Documentation Structure */
    .doc-nav-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 14px;
      padding-top: 4px;
    }
    .doc-nav-right {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .doc-details-toggle {
      padding: 5px 11px;
      font-size: 11.5px;
      border-radius: 7px;
    }
    .doc-details-toggle.is-open {
      border-color: var(--border-gold);
      background: var(--gold-soft);
      color: var(--gold);
    }
    .doc-nav-heading {
      font-family: var(--font-serif);
      font-size: 1.55rem;
      font-weight: 400;
      color: var(--text-0);
      line-height: 1.1;
    }
    .doc-section {
      display: flex;
      flex-direction: column;
    }
    .doc-stat-strip {
      margin-bottom: 16px;
    }
    .doc-steps {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }
    .doc-step {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .doc-step-num {
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 600;
      color: var(--gold);
      letter-spacing: 0.08em;
    }
    .doc-step h3 {
      font-size: 14px;
      font-weight: 600;
      color: var(--text-0);
    }
    .doc-step p {
      font-size: 12.5px;
      color: var(--text-1);
      line-height: 1.55;
    }
    .doc-cols {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      align-items: stretch;
    }
    .doc-tri {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
      align-items: stretch;
    }
    .doc-pane {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .doc-pane h4 {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--text-0);
    }
    .doc-pane p,
    .doc-pane li {
      font-size: 12.5px;
      color: var(--text-1);
      line-height: 1.55;
    }
    .doc-pane ul {
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .doc-rule-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .doc-rule-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 10px;
      border-radius: 7px;
      background: var(--bg-1);
      border: 1px solid var(--border);
      font-size: 12.5px;
      color: var(--text-1);
    }
    .doc-details {
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--bg-0);
      border: 1px dashed var(--border);
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .doc-details-head {
      font-family: var(--font-mono);
      font-size: 10.5px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--gold);
    }
    .doc-details ul {
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .doc-details li {
      font-size: 12px;
      color: var(--text-1);
      line-height: 1.5;
    }
    .doc-details li strong {
      color: var(--text-0);
      font-weight: 500;
    }
    .repay-score-impact {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 12px;
      padding: 9px 12px;
      border-radius: 7px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      font-size: 12px;
      color: var(--text-1);
    }
    .repay-score-impact.is-gain {
      border-color: rgba(34, 197, 94, 0.34);
      background: rgba(34, 197, 94, 0.07);
      color: var(--text-0);
    }
    .repay-score-main {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .repay-score-meta {
      font-size: 11.5px;
    }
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
        padding: 8px 4px;
        font-size: 12px;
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
      .runner-fields-row {
        flex-direction: column;
        align-items: stretch;
      }
      .runner-submit { width: 100%; }
      .runner-grid-2,
      .runner-grid-3,
      .doc-steps,
      .doc-cols,
      .doc-tri { grid-template-columns: 1fr; }
    }

    @media (max-width: 680px) {
      .action-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 640px) {
      .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
      .input,
      .search,
      .select,
      .field input[type="number"],
      .field input[data-comma-num] {
        font-size: 16px;
        min-height: 42px;
      }
      .btn {
        min-height: 40px;
        padding: 8px 12px;
      }
      .btn.runner-qf {
        min-height: 26px;
        padding: 3px 8px;
        font-size: 11px;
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
      .flow-bars {
        gap: 6px;
        padding: 12px 8px 8px;
        min-height: 136px;
      }
      .flow-bar-pair {
        height: 82px;
        gap: 3px;
      }
      .flow-bar-out,
      .flow-bar-in {
        width: 10px;
      }
      .flow-date,
      .gauge-labels {
        font-size: 10px;
      }
      .tier-row {
        flex-wrap: wrap;
        gap: 4px 8px;
        padding: 8px 10px;
      }
      .tier-row-bar {
        display: none;
      }
      .modal-backdrop {
        padding: 10px;
      }
      .modal-dialog {
        padding: 15px;
        max-height: calc(100dvh - 20px);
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

    /* GoonBank Federal Reserve & GoonBank Bonds */
    .flow-swatch.proj {
      background: var(--sky);
    }
    .fed-curve-wrap {
      padding: 12px 14px 8px;
      border-radius: 9px;
      background: var(--bg-0);
      border: 1px solid var(--border);
    }
    .fed-curve-svg {
      width: 100%;
      height: auto;
      display: block;
    }
    .fed-hist-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      font-size: 11px;
      color: var(--text-2);
    }
    .bond-tenor-card {
      text-align: left;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px;
      border-radius: 9px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      color: var(--text-0);
      transition: border-color 0.15s, background 0.15s, transform 0.12s;
    }
    .bond-tenor-card:hover {
      border-color: var(--border-gold);
      background: rgba(212, 168, 67, 0.05);
      transform: translateY(-1px);
    }
    .bond-tenor-card.is-selected {
      border-color: var(--gold);
      background: rgba(212, 168, 67, 0.1);
      box-shadow: 0 0 0 1px rgba(212, 168, 67, 0.25);
    }
    .bond-tenor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .bond-tenor-name {
      font-family: var(--font-sans);
      font-size: 0.95rem;
      font-weight: 600;
      line-height: 1.2;
      color: var(--text-0);
    }
    .bond-tenor-rate {
      font-family: var(--font-mono);
      font-size: 1.35rem;
      font-weight: 600;
      color: var(--gold);
      font-variant-numeric: tabular-nums;
    }
    .bond-tenor-rate span {
      font-size: 0.72rem;
      font-weight: 400;
      color: var(--text-2);
      margin-left: 3px;
    }
    .bond-tenor-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-family: var(--font-mono);
      font-size: 11px;
    }
    .bond-ticket {
      padding: 16px;
      border-radius: 9px;
      background: var(--bg-0);
      border: 1px solid var(--border-gold);
    }
    .bond-ticket-row {
      display: grid;
      grid-template-columns: minmax(150px, 210px) minmax(180px, 1fr) auto;
      gap: 12px;
      align-items: end;
    }
    .bond-label {
      display: block;
      font-size: 11.5px;
      color: var(--text-1);
      margin-bottom: 5px;
    }
    @media (max-width: 760px) {
      .bond-ticket-row {
        grid-template-columns: 1fr;
      }
    }

    /* Overview Landing Page */
    .landing-hero {
      position: relative;
      padding: 36px 32px 32px;
      margin-bottom: 18px;
      border-radius: var(--radius);
      border: 1px solid var(--border-gold);
      background:
        radial-gradient(circle at 15% 10%, rgba(212, 168, 67, 0.14), transparent 55%),
        radial-gradient(circle at 88% 85%, rgba(56, 189, 248, 0.06), transparent 45%),
        var(--bg-1);
      overflow: hidden;
    }
    .landing-hero::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), rgba(243, 239, 230, 0.75), var(--gold), transparent);
      opacity: 0.8;
    }
    .landing-title {
      font-family: var(--font-serif);
      font-size: clamp(2.15rem, 4.4vw, 3.25rem);
      font-weight: 400;
      line-height: 1.06;
      letter-spacing: -0.015em;
      color: var(--text-0);
      margin-bottom: 12px;
      max-width: 760px;
    }
    .landing-title em {
      font-style: italic;
      color: var(--gold);
    }
    .landing-desc {
      font-size: 14.5px;
      color: var(--text-1);
      max-width: 640px;
      line-height: 1.6;
      margin-bottom: 22px;
    }
    .landing-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .feature-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
      background: var(--bg-1);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px;
      transition: border-color 0.18s ease, transform 0.18s ease;
    }
    .feature-card:hover {
      border-color: var(--border-gold);
      transform: translateY(-1px);
    }
    .feature-card-title {
      font-family: var(--font-sans);
      font-size: 15px;
      font-weight: 600;
      color: var(--text-0);
      margin-bottom: 6px;
    }
    .feature-card-desc {
      font-size: 13px;
      color: var(--text-1);
      line-height: 1.55;
    }
    .feature-card-link {
      align-self: flex-start;
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--gold);
      text-decoration: none;
    }
    .feature-card-link:hover {
      text-decoration: underline;
    }
    .admin-workers-foot {
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      gap: 8px 18px;
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--text-2);
    }

    /* API Docs */
    .api-rl-strip {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 14px;
    }
    .api-rl-cell {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 9px 11px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .api-rl-k {
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-2);
    }
    .api-rl-v {
      font-family: var(--font-mono);
      font-size: 13.5px;
      font-weight: 600;
      color: var(--text-0);
    }
    .api-rl-v.gold { color: var(--gold); }
    .api-rl-v.warn { color: var(--amber); }
    .api-rl-sub {
      font-family: var(--font-mono);
      font-size: 10.5px;
      color: var(--text-2);
    }
    .api-toolbar {
      display: flex;
      flex-direction: column;
      gap: 10px;
      background: var(--bg-1);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 13px 15px;
    }
    .api-toolbar-top {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .api-search-input {
      flex: 1 1 240px;
      min-width: 0;
    }
    .api-count-meta {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--text-2);
      white-space: nowrap;
    }
    .api-group-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }
    .api-acc-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .api-acc {
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      transition: border-color 0.16s ease, background 0.16s ease;
      overflow: hidden;
    }
    .api-acc:hover {
      border-color: rgba(255, 255, 255, 0.16);
    }
    .api-acc[open] {
      border-color: var(--border-gold);
      background: rgba(14, 18, 23, 0.72);
    }
    .api-acc-summary {
      list-style: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 13px;
      user-select: none;
    }
    .api-acc-summary::-webkit-details-marker { display: none; }
    .api-method {
      display: inline-block;
      font-family: var(--font-mono);
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.05em;
      padding: 2px 0;
      min-width: 54px;
      text-align: center;
      border-radius: 5px;
      text-transform: uppercase;
      border: 1px solid var(--border);
      flex-shrink: 0;
    }
    .api-method.get { color: var(--emerald); background: var(--emerald-soft); border-color: rgba(34, 197, 94, 0.35); }
    .api-method.post { color: var(--gold); background: var(--gold-soft); border-color: var(--border-gold); }
    .api-method.del { color: #fca5a5; background: var(--crimson-soft); border-color: rgba(239, 68, 68, 0.35); }
    .api-path {
      font-family: var(--font-mono);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text-0);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .api-summary-desc {
      font-size: 12.5px;
      color: var(--text-1);
      flex: 1 1 160px;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .api-auth-badge {
      font-family: var(--font-mono);
      font-size: 10.5px;
      padding: 2px 7px;
      border-radius: 99px;
      border: 1px solid var(--border);
      color: var(--text-2);
      background: var(--bg-1);
      flex-shrink: 0;
    }
    .api-auth-badge.public {
      color: var(--emerald);
      border-color: rgba(34, 197, 94, 0.28);
      background: rgba(34, 197, 94, 0.08);
    }
    .api-auth-badge.bearer {
      color: var(--gold);
      border-color: var(--border-gold);
      background: rgba(212, 168, 67, 0.08);
    }
    .api-chevron {
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-2);
      transition: transform 0.16s ease, color 0.16s ease;
      flex-shrink: 0;
      width: 14px;
      text-align: center;
    }
    .api-acc[open] > .api-acc-summary .api-chevron,
    .api-schema-drawer[open] > .api-schema-summary .api-chevron {
      transform: rotate(90deg);
      color: var(--gold);
    }
    .api-acc-body {
      border-top: 1px solid var(--border);
      padding: 13px 14px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .api-acc-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 14px;
    }
    .api-acc-notes {
      font-size: 12.5px;
      color: var(--text-1);
      line-height: 1.5;
    }
    .api-status-list {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .api-status-pill {
      font-family: var(--font-mono);
      font-size: 10.5px;
      padding: 1px 6px;
      border-radius: 4px;
      border: 1px solid var(--border);
      color: var(--text-2);
      background: var(--bg-1);
    }
    .api-status-pill.ok {
      color: var(--emerald);
      border-color: rgba(34, 197, 94, 0.3);
      background: rgba(34, 197, 94, 0.08);
    }
    .api-status-pill.warn {
      color: var(--amber);
      border-color: rgba(245, 158, 11, 0.3);
      background: rgba(245, 158, 11, 0.08);
    }
    .api-status-pill.err {
      color: #fca5a5;
      border-color: rgba(239, 68, 68, 0.3);
      background: rgba(239, 68, 68, 0.08);
    }
    .api-subhead {
      font-family: var(--font-mono);
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--text-2);
      margin-bottom: 5px;
    }
    .api-param-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      background: var(--bg-1);
      border: 1px solid var(--border);
      border-radius: 7px;
      overflow: hidden;
    }
    .api-param-table th {
      padding: 6px 9px;
      font-size: 10.5px;
      color: var(--text-2);
      background: rgba(255, 255, 255, 0.02);
    }
    .api-param-table td {
      padding: 7px 9px;
      white-space: normal;
      vertical-align: top;
      font-size: 12px;
      color: var(--text-1);
    }
    .api-req {
      font-family: var(--font-mono);
      font-size: 10.5px;
      color: var(--gold);
    }
    .api-opt {
      font-family: var(--font-mono);
      font-size: 10.5px;
      color: var(--text-2);
    }
    .api-code-panel {
      background: #06080a;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
    }
    .api-code-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 8px 6px 10px;
      border-bottom: 1px solid var(--border);
      background: rgba(255, 255, 255, 0.02);
    }
    .api-code-tabs {
      display: inline-flex;
      gap: 4px;
    }
    .api-code-tab {
      cursor: pointer;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-2);
      font-family: var(--font-mono);
      font-size: 11px;
      padding: 3px 9px;
      border-radius: 5px;
      transition: color 0.15s, background 0.15s, border-color 0.15s;
    }
    .api-code-tab:hover { color: var(--text-0); }
    .api-code-tab.active {
      color: var(--gold);
      background: var(--gold-soft);
      border-color: var(--border-gold);
    }
    .api-code-copy {
      padding: 3px 9px;
      font-size: 11px;
    }
    .api-code-pre {
      font-family: var(--font-mono);
      font-size: 11.5px;
      line-height: 1.5;
      color: var(--text-1);
      padding: 11px 13px;
      margin: 0;
      overflow: auto;
      max-height: 240px;
      white-space: pre;
    }
    .api-schema-drawer {
      margin-top: 14px;
      background: var(--bg-0);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
    }
    .api-schema-drawer[open] {
      border-color: var(--border-gold);
    }
    .api-schema-summary {
      list-style: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 13px;
      font-size: 12.5px;
      color: var(--text-1);
      user-select: none;
    }
    .api-schema-summary::-webkit-details-marker { display: none; }
    .api-schema-inner {
      border-top: 1px solid var(--border);
      padding: 10px 13px 13px;
    }
    .api-pre {
      margin-top: 0;
      padding: 11px 13px;
      border-radius: 8px;
      background: #06080a;
      border: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 11.5px;
      line-height: 1.5;
      color: var(--text-1);
      overflow: auto;
      max-height: 260px;
      white-space: pre;
    }
    .api-empty-state {
      text-align: center;
      padding: 28px 14px;
      color: var(--text-2);
      font-size: 13px;
      background: var(--bg-1);
      border: 1px dashed var(--border);
      border-radius: var(--radius);
    }
    @media (max-width: 860px) {
      .api-rl-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 820px) {
      .landing-hero {
        padding: 26px 20px 22px;
      }
    }
    @media (max-width: 720px) {
      .api-acc-summary { flex-wrap: wrap; gap: 6px 8px; }
      .api-summary-desc { order: 10; flex-basis: 100%; white-space: normal; }
      .api-auth-badge { margin-left: auto; }
    }
    @media (max-width: 640px) {
      .api-rl-strip { grid-template-columns: 1fr; }
      .btn.api-code-copy { min-height: 28px; padding: 3px 9px; }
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
      .nav a {
        font-size: 11px;
        padding: 8px 2px;
      }
    }
`;
