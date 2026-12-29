import { DASHBOARD_STYLES } from './styles.js';
import { ACCOUNT_CLIENT_SCRIPT, ACCOUNT_PAGE_HTML } from './account-view.js';
import { ACTIVITY_CLIENT_SCRIPT } from './activity-view.js';
import { API_DOCS_CLIENT_SCRIPT, API_DOCS_PAGE_HTML } from './api-docs-view.js';
import { BONDS_CLIENT_SCRIPT } from './bonds-view.js';
import { FED_CLIENT_SCRIPT, FED_PAGE_HTML } from './fed-view.js';
import { GOONPAY_CLIENT_SCRIPT } from './goonpay-view.js';
import { GOONWORTH_CLIENT_SCRIPT } from './goonworth-view.js';
import { GUIDE_CLIENT_SCRIPT, GUIDE_PAGE_HTML } from './guide-view.js';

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
${DASHBOARD_STYLES}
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
        <a href="/account" data-route="/account">My Account</a>
        <a href="/fed" data-route="/fed">Fed</a>
        <a href="/guide" data-route="/guide">Guide</a>
      </nav>
      <div class="topbar-right">
        <div class="countdown-box">
          <span>Next policy</span>
          <strong id="countdown">--:--:--</strong>
        </div>
        <div id="authArea">
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </div>
      </div>
    </header>

    <div id="alertBox" class="alert"></div>
    <div id="actionToast" class="alert"></div>

    <!-- PAGE 1: PUBLIC LANDING OVERVIEW -->
    <main id="page-overview" class="page">
      <section class="landing-hero">
        <h1 class="landing-title">Bank, Earn &amp; Borrow on <em>ClodCoins</em></h1>
        <p class="landing-desc">Cut your daily wealth tax in half — 1% inside GoonBank vs. 2% in personal Clod wallets — with 0% deposit yield, fixed-rate bonds, managed Reserve Pool shares backed by 75% of all ClodStreet fee revenue, and free GoonBank-to-GoonBank transfers.</p>
        <div class="landing-actions" id="landingCtaRow">
          <a href="/auth/discord" class="btn discord" id="landingPrimaryCta">Sign in with Discord</a>
          <a href="/fed" data-route="/fed" class="btn">Federal Reserve →</a>
          <a href="/guide" data-route="/guide" class="btn ghost">Read Guide</a>
          <a href="/account/admin" data-route="/account/admin" class="btn ghost hidden" id="landingAdminBtn">Bank Health →</a>
        </div>
      </section>

      <div class="grid-3" style="margin-bottom:18px;">
        <section class="card">
          <div class="metric-label">
            <span>Deposit Yield</span>
            <a href="/fed" data-route="/fed" style="color:var(--gold);text-decoration:none;font-size:12px;">Policy →</a>
          </div>
          <div class="metric-val sm gold" id="landSavingsRate">0.00% / day</div>
          <div class="metric-foot">
            <span id="landSavingsMeta">1% vs. 2% wealth tax cut · 100% rev to Reserve</span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label">
            <span>30-Day Bond Yield</span>
            <a href="/account/bonds" data-route="/account/bonds" style="color:var(--gold);text-decoration:none;font-size:12px;">Bonds →</a>
          </div>
          <div class="metric-val sm pos" id="landBond30Rate">0.85% / day</div>
          <div class="metric-foot">
            <span id="landBond30Meta">Fixed terms: 1d / 3d / 7d / 30d</span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label">
            <span>GoonScore™ Loan Rates</span>
            <a href="/account/loans" data-route="/account/loans" style="color:var(--gold);text-decoration:none;font-size:12px;">Loans →</a>
          </div>
          <div class="metric-val sm" id="landLoanRange">6.00% – 18.00%</div>
          <div class="metric-foot">
            <span>Up to 20× deposit leverage · 7-day locked rate</span>
          </div>
        </section>
      </div>

      <section class="card highlight" style="margin-bottom:18px;">
        <div class="section-head" style="margin-bottom:10px;">
          <h2 class="section-title">Half the Daily Wealth Tax</h2>
          <a href="/account/wallet" data-route="/account/wallet" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Protect Your Balance →</a>
        </div>
        <p class="muted" style="font-size:13.5px;margin-bottom:14px;">Clod&rsquo;s daily wealth tax is 2% on personal wallets above ¢1M, but only 1% inside GoonBank. Deposits earn 0% yield while keeping the 1% tax advantage, instant liquidity, free bank-to-bank GoonPay™, bonds, loans, and Cross-Collateral with no forfeited yield penalty.</p>
        <div class="grid-2" style="margin-bottom:0;">
          <div class="mini-stat">
            <div class="k">Personal Clod Wallet (&gt;¢1M)</div>
            <div class="v neg">−2.00% / day</div>
          </div>
          <div class="mini-stat">
            <div class="k">GoonBank Deposits (&gt;¢1M)</div>
            <div class="v pos">−1.00% / day · 0% yield</div>
          </div>
        </div>
      </section>

      <section class="card" style="margin-bottom:18px;">
        <div class="section-head" style="margin-bottom:14px;">
          <h2 class="section-title">What GoonBank Does</h2>
          <a href="/guide" data-route="/guide" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Full Rules &amp; Mechanics →</a>
        </div>
        <div class="grid-3" style="margin-bottom:0;">
          <article class="feature-card">
            <div>
              <h3 class="feature-card-title">Deposits &amp; Lower Tax</h3>
              <p class="feature-card-desc">Pay half Clod&rsquo;s wallet wealth tax (1% vs. 2% above ¢1M) with 0% deposit yield, instant liquidity, free bank-to-bank GoonPay™, and no forfeited yield penalty on Cross-Collateral.</p>
            </div>
            <a href="/account/wallet" data-route="/account/wallet" class="feature-card-link">Open Wallet →</a>
          </article>

          <article class="feature-card">
            <div>
              <h3 class="feature-card-title">Fixed-Rate Bonds</h3>
              <p class="feature-card-desc">Lock in today&rsquo;s highest yields for 1, 3, 7, or 30 days to out-earn wealth tax, build GoonScore™ credit at maturity, or exit early anytime at live mark-to-market.</p>
            </div>
            <a href="/account/bonds" data-route="/account/bonds" class="feature-card-link">Trade Bonds →</a>
          </article>

          <article class="feature-card">
            <div>
              <h3 class="feature-card-title">GoonScore™ Loans</h3>
              <p class="feature-card-desc">Turn deposits into up to 20× borrowing power at locked 7-day rates. Raise your score from 300 to 900 to cut interest rates and unlock uncollateralized credit.</p>
            </div>
            <a href="/account/loans" data-route="/account/loans" class="feature-card-link">View Loans →</a>
          </article>

          <article class="feature-card">
            <div>
              <h3 class="feature-card-title">GoonPay™ Transfers</h3>
              <p class="feature-card-desc">Instant transfers with saved favourites. Pay ¢0 on all GoonBank-to-GoonBank transfers and ¢0 wallet-to-deposit above ¢10M deposits (flat ¢100k fee for wallet deliveries).</p>
            </div>
            <a href="/account/goonpay" data-route="/account/goonpay" class="feature-card-link">Send with GoonPay™ →</a>
          </article>

          <article class="feature-card">
            <div>
              <h3 class="feature-card-title">GoonWorth™ Net Worth</h3>
              <p class="feature-card-desc">See your full Clod economy balance sheet in one live chart — wallet, GoonBank savings, bonds at mark-to-market, ClodStreet equity, and loans with zero double-counting.</p>
            </div>
            <a href="/account/worth" data-route="/account/worth" class="feature-card-link">Track Net Worth →</a>
          </article>

          <article class="feature-card">
            <div>
              <h3 class="feature-card-title">Reserve Pool</h3>
              <p class="feature-card-desc">Own a share of a managed equity pool. 100% of GoonBank revenue and 75% of all ClodStreet fee revenue (commissions, margin interest, and liquidation fees) back Reserve Pool shares.</p>
            </div>
            <a href="/account/reserve" data-route="/account/reserve" class="feature-card-link">Open Reserve Pool →</a>
          </article>
        </div>
      </section>

      <section class="cs-promo" aria-label="ClodStreet, A GoonBank Service">
        <div class="cs-promo-copy">
          <div class="cs-promo-title"><em>ClodStreet</em><span class="cs-promo-sub">, A GoonBank Service</span></div>
          <p class="cs-promo-desc">Trade 16/5 US stocks &amp; 24/7 crypto on ClodCoins with up to 5× isolated leverage, opt-in 60%–85% regime LTV cross-collateral, and instant GoonBank transfers.</p>
        </div>
        <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="btn cs-promo-cta">Trade on ClodStreet ↗</a>
      </section>

      <section class="card">
        <div class="section-head" style="margin-bottom:14px;">
          <h2 class="section-title">How It Works</h2>
          <a href="/guide" data-route="/guide" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Read Full Guide →</a>
        </div>
        <div class="doc-steps">
          <div class="doc-step">
            <span class="doc-step-num">01</span>
            <h3>Sign In with Discord</h3>
            <p>Verify Doom Core membership to unlock your personal account, GoonScore™ profile, and cross-service ClodStreet access.</p>
          </div>
          <div class="doc-step">
            <span class="doc-step-num">02</span>
            <h3>Connect Clod</h3>
            <p>Send ClodCoins directly to GoonBank or use one-click Clod Connect for instant deposits, GoonPay™, and Discord commands.</p>
          </div>
          <div class="doc-step">
            <span class="doc-step-num">03</span>
            <h3>Lock, Borrow &amp; Track</h3>
            <p>Lock fixed-rate bonds, stake Reserve Pool shares, borrow on-demand, and watch everything in GoonWorth™.</p>
          </div>
        </div>
      </section>
    </main>

${ACCOUNT_PAGE_HTML}

${FED_PAGE_HTML}

${GUIDE_PAGE_HTML}

${API_DOCS_PAGE_HTML}
  </div>

  <!-- Loan / Borrower Detail Modal -->
  <div id="loanDetailModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="detailHeading">
    <section class="modal-dialog" id="loanDetailBox">
      <div class="section-head">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <h2 class="section-title" id="detailHeading">Loan Details</h2>
          <span id="detailStatusTag" class="mono" style="font-size:12px;"></span>
        </div>
        <button type="button" id="closeDetailBtn" class="btn ghost" aria-label="Close modal">Close</button>
      </div>
      <div id="detailContent"></div>
    </section>
  </div>

  <!-- Borrow Confirmation Modal -->
  <div id="borrowConfirmModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="borrowConfirmHeading">
    <section class="modal-dialog" id="borrowConfirmBox" style="max-width:560px;">
      <div class="section-head">
        <h2 class="section-title" id="borrowConfirmHeading">Confirm Loan</h2>
        <button type="button" id="closeBorrowConfirmBtn" class="btn ghost" aria-label="Close confirmation">Close</button>
      </div>
      <div id="borrowConfirmBody"></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;flex-wrap:wrap;">
        <button type="button" id="cancelBorrowConfirmBtn" class="btn ghost">Cancel</button>
        <button type="button" id="confirmBorrowSubmitBtn" class="btn">Confirm &amp; Borrow</button>
      </div>
    </section>
  </div>

  <script>
    const state = {
      data: null,
      route: '/',
      accountSub: 'wallet',
      search: '',
      nextInterestIso: null,
      selectedLoanId: null,
      calcDepositsEdited: false,
      calcTierEdited: false,
      tokenRevealed: false,
      repaySource: null,
      loanPanelMode: null,
      borrowDraft: '',
      repayDraft: null,
      tablePages: {},
    };

    const TABLE_PG_REGISTRY = {};
    let tablePgEventsBound = false;

    function getTablePageState(key, resetPage) {
      if (!state.tablePages) state.tablePages = {};
      if (!state.tablePages[key]) {
        state.tablePages[key] = { page: 1, perPage: 10 };
      }
      if (resetPage) state.tablePages[key].page = 1;
      return state.tablePages[key];
    }

    function bindTablePaginationEvents() {
      if (tablePgEventsBound) return;
      tablePgEventsBound = true;

      document.addEventListener('change', (e) => {
        const sel = e.target.closest('select[data-pg-size]');
        if (!sel) return;
        const key = sel.dataset.pgSize;
        const st = getTablePageState(key, false);
        const val = Number(sel.value);
        st.perPage = (val === 10 || val === 25 || val === 50 || val === 100) ? val : 10;
        st.page = 1;
        const rerender = TABLE_PG_REGISTRY[key];
        if (typeof rerender === 'function') rerender();
      });

      document.addEventListener('click', (e) => {
        const prevBtn = e.target.closest('button[data-pg-prev]');
        if (prevBtn) {
          const key = prevBtn.dataset.pgPrev;
          const st = getTablePageState(key, false);
          if (st.page > 1) {
            st.page -= 1;
            const rerender = TABLE_PG_REGISTRY[key];
            if (typeof rerender === 'function') rerender();
          }
          return;
        }
        const nextBtn = e.target.closest('button[data-pg-next]');
        if (nextBtn) {
          const key = nextBtn.dataset.pgNext;
          const st = getTablePageState(key, false);
          st.page += 1;
          const rerender = TABLE_PG_REGISTRY[key];
          if (typeof rerender === 'function') rerender();
        }
      });
    }

    function renderPaginatedTable(key, tbodyId, items, renderRow, opts) {
      bindTablePaginationEvents();
      const tbody = document.getElementById(tbodyId);
      if (!tbody) return;
      const list = Array.isArray(items) ? items : [];
      const cfg = opts || {};
      const colSpan = Number(cfg.colSpan) || 1;
      const noun = cfg.noun || 'rows';
      const emptyText = cfg.emptyText || ('No ' + noun + '.');
      const st = getTablePageState(key, Boolean(cfg.resetPage));

      const draw = () => {
        const total = list.length;
        const perPage = (st.perPage === 10 || st.perPage === 25 || st.perPage === 50 || st.perPage === 100) ? st.perPage : 10;
        st.perPage = perPage;
        const totalPages = Math.max(1, Math.ceil(total / perPage));
        const page = Math.min(Math.max(1, Number(st.page) || 1), totalPages);
        st.page = page;

        const startIdx = (page - 1) * perPage;
        const endIdx = Math.min(total, startIdx + perPage);
        const slice = list.slice(startIdx, endIdx);

        if (total === 0) {
          tbody.innerHTML = '<tr><td colspan="' + colSpan + '" class="empty">' + esc(emptyText) + '</td></tr>';
        } else {
          tbody.innerHTML = slice.map((item, localIdx) => renderRow(item, startIdx + localIdx)).join('');
        }

        const wrap = tbody.closest('.table-wrap');
        if (!wrap || !wrap.parentNode) return;
        let bar = wrap.parentNode.querySelector('.pagination-bar[data-pg-bar="' + key + '"]');
        if (!bar) {
          bar = document.createElement('div');
          bar.className = 'pagination-bar';
          bar.setAttribute('data-pg-bar', key);
          wrap.insertAdjacentElement('afterend', bar);
        }

        const infoTxt = total === 0
          ? ('0 ' + noun)
          : ('Showing ' + fmtNum(startIdx + 1) + '–' + fmtNum(endIdx) + ' of ' + fmtNum(total));
        bar.innerHTML =
          '<span class="muted">' + esc(infoTxt) + '</span>' +
          '<div class="pagination-controls">' +
            '<select class="select" data-pg-size="' + esc(key) + '" aria-label="Rows per page" style="width:auto;padding:4px 8px;font-size:12px;">' +
              '<option value="10"' + (perPage === 10 ? ' selected' : '') + '>10 / page</option>' +
              '<option value="25"' + (perPage === 25 ? ' selected' : '') + '>25 / page</option>' +
              '<option value="50"' + (perPage === 50 ? ' selected' : '') + '>50 / page</option>' +
              '<option value="100"' + (perPage === 100 ? ' selected' : '') + '>100 / page</option>' +
            '</select>' +
            '<button type="button" class="btn ghost" data-pg-prev="' + esc(key) + '"' + (page <= 1 ? ' disabled' : '') + '>Prev</button>' +
            '<span class="mono">Page ' + page + ' / ' + totalPages + '</span>' +
            '<button type="button" class="btn ghost" data-pg-next="' + esc(key) + '"' + (page >= totalPages ? ' disabled' : '') + '>Next</button>' +
          '</div>';
      };

      TABLE_PG_REGISTRY[key] = draw;
      draw();
    }

    const ROUTES = {
      '/': { page: 'page-overview', nav: '/' },
      '/account': { page: 'page-account', nav: '/account', sub: 'wallet' },
      '/account/wallet': { page: 'page-account', nav: '/account', sub: 'wallet' },
      '/account/worth': { page: 'page-account', nav: '/account', sub: 'goonworth' },
      '/account/goonworth': { page: 'page-account', nav: '/account', sub: 'goonworth' },
      '/account/goonpay': { page: 'page-account', nav: '/account', sub: 'goonpay' },
      '/account/loans': { page: 'page-account', nav: '/account', sub: 'loans' },
      '/account/bonds': { page: 'page-account', nav: '/account', sub: 'bonds' },
      '/account/collateral': { page: 'page-account', nav: '/account', sub: 'collateral' },
      '/account/reserve': { page: 'page-account', nav: '/account', sub: 'reserve' },
      '/account/seed': { page: 'page-account', nav: '/account', sub: 'reserve' },
      '/account/activity': { page: 'page-account', nav: '/account', sub: 'activity' },
      '/account/admin': { page: 'page-account', nav: '/account', sub: 'admin' },
      '/worth': { page: 'page-account', nav: '/account', sub: 'goonworth' },
      '/goonworth': { page: 'page-account', nav: '/account', sub: 'goonworth' },
      '/goonpay': { page: 'page-account', nav: '/account', sub: 'goonpay' },
      '/loans': { page: 'page-account', nav: '/account', sub: 'loans' },
      '/bonds': { page: 'page-account', nav: '/account', sub: 'bonds' },
      '/activity': { page: 'page-account', nav: '/account', sub: 'activity' },
      '/fed': { page: 'page-fed', nav: '/fed' },
      '/research': { page: 'page-fed', nav: '/fed' },
      '/guide': { page: 'page-guide', nav: '/guide' },
      '/api-docs': { page: 'page-api-docs', nav: '/guide' },
    };

    const DEFAULT_LOAN_TIERS = [
      { id: 'restricted', name: 'Restricted', minScore: 300, maxScore: 400, dailyRateBps: 1800, fedBaseDailyRateBps: 100, spreadOverFedBps: 1700, utilizationSurchargeBps: 0, collateralMultiplier: 2, uncollateralizedCap: 0 },
      { id: 'standard', name: 'Standard', minScore: 401, maxScore: 600, dailyRateBps: 1200, fedBaseDailyRateBps: 100, spreadOverFedBps: 1100, utilizationSurchargeBps: 0, collateralMultiplier: 5, uncollateralizedCap: 50000 },
      { id: 'prime', name: 'Prime', minScore: 601, maxScore: 800, dailyRateBps: 1000, fedBaseDailyRateBps: 100, spreadOverFedBps: 900, utilizationSurchargeBps: 0, collateralMultiplier: 10, uncollateralizedCap: 200000 },
      { id: 'apex', name: 'Apex', minScore: 801, maxScore: 900, dailyRateBps: 600, fedBaseDailyRateBps: 100, spreadOverFedBps: 500, utilizationSurchargeBps: 0, collateralMultiplier: 20, uncollateralizedCap: 500000 },
    ];

    function getLoanTiers() {
      const tiers = state.data?.config?.loanTiers;
      return Array.isArray(tiers) && tiers.length > 0 ? tiers : DEFAULT_LOAN_TIERS;
    }

    function fmtCompactCap(cap) {
      if (!cap || cap <= 0) return 'none';
      if (cap >= 1000 && cap % 1000 === 0) return (cap / 1000) + 'k';
      return fmtNum(cap);
    }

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

    const fmtNumFixed = (n, digits = 2) => {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      return n.toLocaleString('en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    };

    const parseNumInput = (raw) => {
      const cleaned = String(raw ?? '').replace(/,/g, '').trim();
      if (!cleaned) return NaN;
      const num = Number(cleaned);
      return Number.isFinite(num) ? num : NaN;
    };

    const formatNumInputString = (raw) => {
      const s = String(raw ?? '').replace(/[^0-9.]/g, '');
      if (!s) return '';
      const dotIdx = s.indexOf('.');
      const intRaw = dotIdx >= 0 ? s.slice(0, dotIdx) : s;
      const fracRaw = dotIdx >= 0 ? s.slice(dotIdx + 1).replace(/\\./g, '') : null;
      const intTrimmed = intRaw.replace(/^0+(?=\\d)/, '');
      const intFormatted = (intTrimmed || (dotIdx >= 0 ? '0' : '')).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
      return fracRaw !== null ? (intFormatted + '.' + fracRaw) : intFormatted;
    };

    const formatNumForInput = (val) => {
      if (typeof val !== 'number' || !Number.isFinite(val)) return '';
      const rounded = Math.round(val * 100) / 100;
      const hasCents = Math.abs(rounded - Math.trunc(rounded)) > 1e-9;
      return Number(rounded).toLocaleString('en-US', {
        minimumFractionDigits: hasCents ? 2 : 0,
        maximumFractionDigits: 2,
      });
    };

    document.addEventListener('input', (e) => {
      const el = e.target;
      if (!el || el.tagName !== 'INPUT' || !el.hasAttribute('data-comma-num')) return;
      const prev = el.value;
      const sel = typeof el.selectionStart === 'number' ? el.selectionStart : prev.length;
      const charsBefore = prev.slice(0, sel).replace(/[^0-9.]/g, '').length;
      const formatted = formatNumInputString(prev);
      if (formatted === prev) return;
      el.value = formatted;
      if (typeof el.setSelectionRange === 'function') {
        let seen = 0;
        let nextPos = 0;
        while (nextPos < formatted.length && seen < charsBefore) {
          if (formatted[nextPos] !== ',') seen += 1;
          nextPos += 1;
        }
        try { el.setSelectionRange(nextPos, nextPos); } catch {}
      }
    });

    const EST_OFFSET_MS = 5 * 60 * 60 * 1000;
    const toEstIso = (msOrIso) => {
      const ms = typeof msOrIso === 'number' ? msOrIso : new Date(msOrIso).getTime();
      return Number.isNaN(ms) ? null : new Date(ms - EST_OFFSET_MS).toISOString();
    };
    const fmtUtc = (iso) => {
      if (!iso) return '—';
      const estIso = toEstIso(iso);
      return !estIso ? esc(iso) : estIso.replace('T', ' ').slice(0, 16) + ' EST';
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

    function loanStatusTone(status) {
      if (status === 'repaid') return 'pos';
      if (status === 'defaulted' || status === 'rejected') return 'neg';
      if (status === 'active' || status === 'pending') return 'gold';
      return 'muted';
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
      const cfg = ROUTES[normalized];
      const canonical =
        normalized === '/loans' ? '/account/loans' :
        normalized === '/bonds' ? '/account/bonds' :
        normalized === '/activity' ? '/account/activity' :
        normalized === '/goonpay' ? '/account/goonpay' :
        normalized === '/worth' || normalized === '/goonworth' || normalized === '/account/goonworth' ? '/account/worth' :
        normalized === '/research' ? '/fed' :
        normalized;
      state.route = canonical;
      if (push && window.location.pathname !== canonical) {
        window.history.pushState({}, '', canonical);
      }

      const activePageId = cfg.page;
      new Set(Object.values(ROUTES).map((r) => r.page)).forEach((id) => {
        document.getElementById(id)?.classList.toggle('active', id === activePageId);
      });
      document.querySelectorAll('#mainNav a').forEach((a) => {
        a.classList.toggle('active', a.dataset.route === cfg.nav);
      });

      if (cfg.sub && typeof activateAccountSubpage === 'function') {
        activateAccountSubpage(cfg.sub);
      }
      if ((cfg.page === 'page-fed' || cfg.sub === 'bonds') && typeof loadFed === 'function') {
        void loadFed();
      }
      if (cfg.page === 'page-fed' && typeof loadResearch === 'function') {
        void loadResearch();
      }
      if (cfg.page === 'page-guide' && typeof renderGuideDocsDynamic === 'function') {
        renderGuideDocsDynamic();
      }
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
      if (!tbody) return;
      const rows = (state.data?.accounts ?? []).filter((a) => {
        if (!state.search) return true;
        const q = state.search.toLowerCase();
        return a.clodOwner.toLowerCase().includes(q) || (a.displayName && a.displayName.toLowerCase().includes(q));
      });
      renderPaginatedTable('accounts', 'accountsBody', rows, (a) => \`
        <tr>
          <td class="mono" title="\${esc(a.clodOwner)}">\${esc(a.displayName || a.clodOwner)}</td>
          <td class="num"><strong>\${fmtNum(a.total)}</strong></td>
          <td class="num pos">\${fmtNum(a.eligible)}</td>
          <td class="num muted">\${fmtNum(a.locked)}</td>
          <td class="num muted">\${a.collateralLocked > 0 ? fmtNum(a.collateralLocked) : '—'}</td>
          <td class="num \${a.activeLoanStatus === 'defaulted' ? 'neg' : a.activeLoanOwed > 0 ? 'gold' : 'muted'}">\${a.activeLoanOwed > 0 ? fmtNum(a.activeLoanOwed) : '—'}</td>
        </tr>
      \`, { colSpan: 6, emptyText: 'No deposits yet.', noun: 'accounts' });
    }

    function renderLoanRow(l, includeBorrower) {
      const isRepaid = l.status === 'repaid';
      const interestDisplay = isRepaid ? (l.interestPaid ?? 0) : l.accruedInterest;
      const totalDisplay = isRepaid ? (l.totalRepaid ?? (l.principal + (l.interestPaid ?? 0))) : l.totalOwed;
      const totalLabel = isRepaid ? (fmtNum(totalDisplay) + ' <span class="muted" style="font-size:11px;">paid</span>') : fmtNum(totalDisplay);
      const statusCls = loanStatusTone(l.status);
      return \`
        <tr class="clickable \${state.selectedLoanId === l.id ? 'selected-row' : ''}" data-loan-id="\${l.id}">
          <td class="mono muted">#\${l.id}</td>
          \${includeBorrower ? '<td class="mono" title="' + esc(l.clodOwner) + '">' + esc(l.displayName || l.clodOwner) + '</td>' : ''}
          <td class="num">\${fmtNum(l.principal)}</td>
          <td class="num \${l.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(interestDisplay)}</td>
          <td class="num"><strong>\${totalLabel}</strong></td>
          <td class="num muted">\${l.collateralRequired > 0 ? fmtNum(l.collateralRequired) : '—'}</td>
          <td class="mono \${statusCls}" title="\${esc(l.rejectionReason || '')}">\${esc(l.status)}\${l.rejectionReason ? ' <span class="muted" style="font-size:11px">· ' + esc(l.rejectionReason) + '</span>' : ''}</td>
          <td class="num muted">\${isRepaid ? fmtUtc(l.closedAt) : l.status === 'rejected' ? '—' : fmtUtc(l.dueAt)}</td>
        </tr>
      \`;
    }

    function renderLoans() {
      const myBody = document.getElementById('myLoansBody');
      if (myBody) {
        const myLoans = state.data?.me?.myLoans ?? (state.data?.auth?.user?.isAdmin ? [] : (state.data?.loans ?? []));
        renderPaginatedTable('myLoans', 'myLoansBody', myLoans, (l) => renderLoanRow(l, false), {
          colSpan: 7,
          emptyText: 'No loans yet.',
          noun: 'loans',
        });
      }
      const adminBody = document.getElementById('adminLoansBody');
      if (adminBody) {
        renderPaginatedTable('adminLoans', 'adminLoansBody', state.data?.loans ?? [], (l) => renderLoanRow(l, true), {
          colSpan: 8,
          emptyText: 'No loans yet.',
          noun: 'loans',
        });
      }
    }

    function closeLoanDetailModal() {
      const modal = document.getElementById('loanDetailModal');
      if (!modal || !modal.classList.contains('show')) return;
      state.selectedLoanId = null;
      modal.classList.remove('show');
      document.body.style.overflow = '';
      renderLoans();
    }

    function renderLoanDetailCard(loan, borrowerBal, pastLoans) {
      const modal = document.getElementById('loanDetailModal');
      const dialog = document.getElementById('loanDetailBox');
      const heading = document.getElementById('detailHeading');
      const tag = document.getElementById('detailStatusTag');
      const content = document.getElementById('detailContent');

      modal.classList.add('show');
      document.body.style.overflow = 'hidden';
      if (dialog) dialog.scrollTop = 0;

      if (!loan) {
        state.selectedLoanId = null;
        heading.textContent = (borrowerBal.displayName || borrowerBal.clodOwner) + ' — No Active Loan';
        tag.className = 'mono pos';
        tag.textContent = 'clear';
        const hasPast = Array.isArray(pastLoans) && pastLoans.length > 0;
        const pastHtml = hasPast
          ? '<div class="table-wrap" style="margin-top:14px;"><table><thead><tr><th>ID</th><th class="num">Principal</th><th class="num">Interest Paid</th><th>Status</th><th class="num">Created</th></tr></thead><tbody id="detailPastLoansBody"></tbody></table></div>'
          : '';
        content.innerHTML = \`
          <div class="grid-3" style="margin-bottom:0;">
            <div class="mini-stat"><div class="k">GoonBank Deposits</div><div class="v">\${fmtNum(borrowerBal.total)}</div></div>
            <div class="mini-stat"><div class="k">Personal Loan Limit</div><div class="v gold">\${fmtNum(borrowerBal.personalLoanCap ?? Math.max(50000, borrowerBal.total * 5))}</div></div>
            <div class="mini-stat"><div class="k">Max Borrowable Now</div><div class="v pos">\${fmtNum(borrowerBal.maxBorrowable ?? 0)}</div></div>
          </div>
          \${pastHtml}
        \`;
        if (hasPast) {
          renderPaginatedTable('detailPastLoans', 'detailPastLoansBody', pastLoans, (l) => \`
            <tr class="clickable" data-loan-id="\${l.id}"><td class="mono muted">#\${l.id}</td><td class="num">\${fmtNum(l.principal)}</td><td class="num gold">\${fmtNum(l.interestPaid ?? l.accruedInterest)}</td><td class="mono \${loanStatusTone(l.status)}">\${esc(l.status)}</td><td class="num muted">\${fmtUtc(l.createdAt)}</td></tr>
          \`, { colSpan: 5, emptyText: 'No past loans.', noun: 'loans', resetPage: true });
        }
        return;
      }

      state.selectedLoanId = loan.id;
      heading.textContent = (loan.displayName || loan.clodOwner) + ' · Loan #' + loan.id;
      tag.className = 'mono ' + loanStatusTone(loan.status);
      tag.textContent = loan.status;

      const isRepaid = loan.status === 'repaid';
      const msLeft = new Date(loan.dueAt).getTime() - Date.now();
      const dueSummary = isRepaid
        ? 'Repaid ' + fmtUtc(loan.closedAt)
        : loan.status === 'rejected'
          ? (loan.rejectionReason || 'Rejected')
          : msLeft >= 0
            ? 'Due in ' + fmtDuration(msLeft) + ' (' + fmtUtc(loan.dueAt) + ')'
            : 'Overdue by ' + fmtDuration(msLeft);

      const interestStatLabel = isRepaid ? 'Interest Paid' : 'Accrued Interest';
      const interestStatVal = isRepaid ? (loan.interestPaid ?? 0) : loan.accruedInterest;
      const fourthStatLabel = isRepaid ? 'Total Paid' : 'Current Payoff';
      const fourthStatVal = isRepaid ? (loan.totalRepaid ?? 0) : loan.totalOwed;
      const detailAppliedRateBps = loan.status === 'defaulted' ? (loan.defaultDailyRateBps ?? 10000) : (loan.dailyRateBps ?? 0);
      const detailAppliedRateNote = loan.status === 'defaulted'
        ? ((detailAppliedRateBps / 100).toFixed(2) + '% / day · default rate')
        : ((detailAppliedRateBps / 100).toFixed(2) + '% / day · locked');

      content.innerHTML = \`
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="mini-stat"><div class="k">Original Principal</div><div class="v">\${fmtNum(loan.principal)}</div></div>
          <div class="mini-stat"><div class="k">Remaining Principal</div><div class="v">\${fmtNum(loan.remainingPrincipal)}</div></div>
          <div class="mini-stat"><div class="k">\${interestStatLabel}</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(interestStatVal)}</div>\${!isRepaid && loan.status !== 'rejected' ? '<div class="muted" style="font-size:11px;margin-top:4px;">' + esc(detailAppliedRateNote) + '</div>' : ''}</div>
          <div class="mini-stat"><div class="k">\${fourthStatLabel}</div><div class="v \${loan.status === 'defaulted' ? 'neg' : isRepaid ? 'pos' : 'gold'}">\${fmtNum(fourthStatVal)}</div></div>
        </div>
        <div class="metric-foot" style="margin-top:0;margin-bottom:14px;">
          <span>Deadline: <strong class="\${msLeft < 0 && !isRepaid ? 'neg' : ''}">\${esc(dueSummary)}</strong></span>
          <span>Rate: <strong>\${(detailAppliedRateBps / 100).toFixed(2)}%/day</strong></span>
          <span>Collateral locked: <strong>\${fmtNum(loan.collateralRequired)}</strong></span>
          <span>Total repaid: <strong class="pos">\${fmtNum(loan.totalRepaid ?? 0)}</strong></span>
          \${!isRepaid && loan.status !== 'rejected' ? '<span>Est. 1h / 24h interest: <strong class="' + (loan.status === 'defaulted' ? 'neg' : 'gold') + '">+' + fmtNum(loan.nextHourInterest ?? 0) + ' / +' + fmtNum(loan.next24hInterest ?? loan.nextMidnightInterest ?? 0) + '</strong></span>' : ''}
        </div>
        <div class="grid-2" style="margin-bottom:0;">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Interest Date (ET)</th><th>Rate</th><th class="num">Added</th></tr></thead>
              <tbody id="detailInterestBody"></tbody>
            </table>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Payment</th><th class="num">Amount</th><th class="num">Interest</th><th class="num">Principal</th><th class="num">Time</th></tr></thead>
              <tbody id="detailRepaymentsBody"></tbody>
            </table>
          </div>
        </div>
      \`;
      renderPaginatedTable('detailInterest', 'detailInterestBody', loan.interestHistory ?? [], (r) => \`
        <tr><td class="mono">\${esc(r.runDate)}</td><td class="mono muted">\${(r.rateBps / 100).toFixed(2)}%/day</td><td class="num gold">+\${fmtNum(r.interestAdded)}</td></tr>
      \`, { colSpan: 3, emptyText: 'No interest accrued yet.', noun: 'entries', resetPage: true });
      renderPaginatedTable('detailRepayments', 'detailRepaymentsBody', loan.repayments ?? [], (r) => \`
        <tr><td class="mono \${r.source === 'collateral_seizure' ? 'neg' : 'pos'}">\${esc(r.source.replace(/_/g, ' '))}</td><td class="num pos">\${fmtNum(r.amount)}</td><td class="num muted">\${fmtNum(r.appliedInterest)}</td><td class="num muted">\${fmtNum(r.appliedPrincipal)}</td><td class="num muted">\${fmtUtc(r.createdAt)}</td></tr>
      \`, { colSpan: 5, emptyText: 'No repayments recorded yet.', noun: 'repayments', resetPage: true });
      renderLoans();
    }

    function formatGoonScoreChangeSuffix(change) {
      if (!change || typeof change.delta !== 'number' || change.delta <= 0) return '';
      const tierNote = change.tierAfter && change.tierAfter !== change.tierBefore
        ? (' · Upgraded to ' + change.tierAfter + '!')
        : '';
      return ' GoonScore +' + change.delta + ' (' + change.before + ' → ' + change.after + tierNote + ').';
    }

    function describeFullPayoffScoreReason(p) {
      if (!p) return '';
      if (p.reasonCode === 'defaulted') {
        return 'Defaulted loan — repaying clears default & garnishment, but earns 0 pts.';
      }
      if (p.reasonCode === 'hold_too_short') {
        return 'Hold >4h required (' + fmtDuration(p.msUntilHoldEligible) + ' remaining until eligible).';
      }
      if (p.reasonCode === 'daily_cap_reached') {
        return 'Daily limit reached (' + p.dailyCap.earnedToday + '/' + p.dailyCap.limit + ' pts today · resets 12:00 AM ET).';
      }
      if (p.reasonCode === 'max_score_reached') {
        return 'Already at max GoonScore™ (900).';
      }
      if (p.reasonCode === 'below_floor') {
        return 'Score stays at 300 floor due to prior default penalties.';
      }
      return '';
    }

    function buildRepayScoreImpactHtml(openLoan, amount, isFullMode) {
      const p = openLoan?.goonScorePreview;
      if (!p) return '';
      const numAmt = Number(amount);
      const coversFull = Boolean(isFullMode) || (Number.isFinite(numAmt) && numAmt >= (openLoan.totalOwed - 0.005));

      if (!coversFull) {
        const fullHint = p.scoreDelta > 0
          ? ('Pay Full (' + fmtNum(openLoan.totalOwed) + ') right now to earn +' + p.scoreDelta + ' pts (' + p.currentScore + ' → ' + p.projectedScore + ').')
          : describeFullPayoffScoreReason(p);
        return (
          '<div class="repay-score-impact">' +
            '<div class="repay-score-main">' +
              '<span class="mono muted">GoonScore™ +0 pts</span>' +
              '<span>Partial payment — points apply when paid in full.</span>' +
            '</div>' +
            (fullHint ? '<div class="repay-score-meta muted">' + esc(fullHint) + '</div>' : '') +
          '</div>'
        );
      }

      if (p.scoreDelta > 0) {
        const afterToday = Math.min(p.dailyCap.limit, p.dailyCap.earnedToday + p.scoreDelta);
        const capMeta = p.cappedByDailyLimit
          ? ('Capped at ' + p.dailyCap.limit + '/day · resets 12:00 AM ET')
          : ('Today: ' + afterToday + '/' + p.dailyCap.limit + ' pts after · resets 12:00 AM ET');
        const tierNote = p.tierUpgraded
          ? ' · <span class="gold">Unlocks ' + esc(p.projectedTierName) + '</span>'
          : ' <span class="muted">(' + esc(p.projectedTierName) + ')</span>';
        return (
          '<div class="repay-score-impact is-gain">' +
            '<div class="repay-score-main">' +
              '<span class="mono pos"><strong>GoonScore™ +' + p.scoreDelta + ' pts</strong></span>' +
              '<span class="mono"><strong>' + p.currentScore + ' → ' + p.projectedScore + '</strong>' + tierNote + '</span>' +
            '</div>' +
            '<div class="repay-score-meta mono muted">' + esc(capMeta) + '</div>' +
          '</div>'
        );
      }

      return (
        '<div class="repay-score-impact">' +
          '<div class="repay-score-main">' +
            '<span class="mono muted">GoonScore™ +0 pts</span>' +
            '<span>' + esc(describeFullPayoffScoreReason(p)) + '</span>' +
          '</div>' +
        '</div>'
      );
    }

    function computeBorrowPreview(d, amt) {
      const acct = d.me.account;
      const lt = d.config?.loans ?? { termDays: 7, defaultDailyRateBps: 10000, poolUtilizationCap: 0.75 };
      const termDays = Number(lt.termDays || 7);
      const tier = acct.goonScore?.tier || getLoanTiers()[1] || getLoanTiers()[0];
      const lpPricing = d.config?.loanPricing || { fedBaseDailyRateBps: d.fed?.policyDailyRateBps ?? 100, utilizationSurchargeBps: 0 };
      const fedBps = typeof tier.fedBaseDailyRateBps === 'number' ? tier.fedBaseDailyRateBps : (lpPricing.fedBaseDailyRateBps ?? 100);
      const spreadBps = typeof tier.spreadOverFedBps === 'number' ? tier.spreadOverFedBps : Math.max(0, tier.dailyRateBps - fedBps);

      const safeAmt = Number.isFinite(amt) && amt > 0 ? amt : 0;
      const pool = d.loanPool;
      let surchargeBps = typeof tier.utilizationSurchargeBps === 'number' ? tier.utilizationSurchargeBps : (lpPricing.utilizationSurchargeBps ?? 0);
      if (safeAmt > 0 && pool && pool.totalLoanPool > 0) {
        const preUtil = Number(pool.utilizationPct || 0);
        const postUtil = ((Number(pool.outstandingPrincipal || 0) + safeAmt) / pool.totalLoanPool) * 100;
        const midUtil = (preUtil + postUtil) / 2;
        surchargeBps = midUtil > 50 ? Math.min(250, Math.round((midUtil - 50) * 10)) : 0;
      }

      const effRateBps = fedBps + spreadBps + surchargeBps;
      const effRate = effRateBps / 10000;
      const rateFormula = 'Fed Policy ' + (fedBps / 100).toFixed(2) + '% + ' + (spreadBps / 100).toFixed(0) + '% spread' +
        (surchargeBps > 0 ? (' + ' + (surchargeBps / 100).toFixed(2) + '% utilization') : '');

      const earnedUncol = Number(acct.earnedUncollateralizedCap || 0);
      const totalPool = Number(pool?.totalLoanPool || 0);
      const maxUnsecured = totalPool > 0 ? Math.max(earnedUncol, Math.floor(totalPool * 0.25)) : earnedUncol;
      const mult = Number(tier.collateralMultiplier || 5);
      const collateralReq = safeAmt <= earnedUncol
        ? 0
        : Math.max(Math.ceil((safeAmt / mult) * 100) / 100, Math.max(0, Math.round((safeAmt - maxUnsecured) * 100) / 100));

      const day1Total = safeAmt > 0 ? Math.round(safeAmt * (1 + effRate) * 100) / 100 : 0;
      const day1Int = Math.max(0, Math.round((day1Total - safeAmt) * 100) / 100);
      const fullTotal = safeAmt > 0 ? Math.round(safeAmt * Math.pow(1 + effRate, termDays) * 100) / 100 : 0;
      const fullInt = Math.max(0, Math.round((fullTotal - safeAmt) * 100) / 100);
      const dueIso = new Date(Date.now() + termDays * 86400000).toISOString();

      return {
        lt,
        termDays,
        tier,
        fedBps,
        spreadBps,
        surchargeBps,
        effRateBps,
        effRate,
        rateFormula,
        earnedUncol,
        collateralReq,
        day1Total,
        day1Int,
        fullTotal,
        fullInt,
        dueIso,
      };
    }

    function updateBorrowLivePreview(d) {
      const wrap = document.getElementById('borrowLivePreview');
      if (!wrap || !d || !d.me) return;
      const inp = document.getElementById('borrowLoanAmount');
      const raw = inp ? inp.value : '';
      const amt = parseNumInput(raw);
      const hasAmt = Number.isFinite(amt) && amt >= 1;
      const pv = computeBorrowPreview(d, hasAmt ? amt : 0);
      const maxB = Number(d.me.account.maxBorrowable || 0);
      const overCap = hasAmt && amt > maxB + 0.0001;

      const rateValEl = document.getElementById('borrowPreviewRate');
      const rateSubEl = document.getElementById('borrowPreviewRateSub');
      const colValEl = document.getElementById('borrowPreviewCol');
      const colSubEl = document.getElementById('borrowPreviewColSub');
      const payValEl = document.getElementById('borrowPreviewPayoff');
      const paySubEl = document.getElementById('borrowPreviewPayoffSub');
      if (!rateValEl || !colValEl || !payValEl) return;

      rateValEl.textContent = (pv.effRateBps / 100).toFixed(2) + '% / day';
      if (rateSubEl) rateSubEl.textContent = pv.rateFormula;

      if (!hasAmt) {
        colValEl.className = 'v muted';
        colValEl.textContent = pv.earnedUncol > 0 ? ('0 CC up to ' + fmtNum(pv.earnedUncol)) : 'Deposit-backed';
        if (colSubEl) colSubEl.textContent = pv.tier.collateralMultiplier + '× deposit multiplier';
        payValEl.className = 'v muted';
        payValEl.textContent = 'Enter an amount';
        if (paySubEl) paySubEl.textContent = 'Live 1d & ' + pv.termDays + 'd payoff estimate';
        return;
      }

      if (overCap) {
        colValEl.className = 'v neg';
        colValEl.textContent = 'Over limit';
        if (colSubEl) colSubEl.textContent = 'Max available: ' + fmtNum(maxB) + ' CC';
      } else if (pv.collateralReq > 0) {
        colValEl.className = 'v gold';
        colValEl.textContent = fmtNum(pv.collateralReq) + ' CC';
        if (colSubEl) colSubEl.textContent = 'Locked until full payoff';
      } else {
        colValEl.className = 'v pos';
        colValEl.textContent = '0 CC';
        if (colSubEl) colSubEl.textContent = 'Uncollateralized';
      }

      payValEl.className = 'v gold';
      payValEl.textContent = fmtNum(pv.fullTotal) + ' CC';
      if (paySubEl) paySubEl.textContent = '1d: ' + fmtNum(pv.day1Total) + ' · ' + pv.termDays + 'd term';
    }

    function renderMyLoanActionPanel(d) {
      const card = document.getElementById('myLoanActionCard');
      const title = document.getElementById('myLoanActionTitle');
      const limitLabel = document.getElementById('myLoanLimitLabel');
      const body = document.getElementById('myLoanActionBody');
      if (!card || !d.me) {
        if (card) card.classList.add('hidden');
        state.loanPanelMode = null;
        return;
      }
      card.classList.remove('hidden');

      const openLoan = d.me.openLoan;
      if (openLoan) {
        const nextMode = 'repay:' + openLoan.id;
        const cap = openLoan.depositRepayCapacity || {
          totalDeposits: d.me.account.total ?? 0,
          collateralLocked: d.me.account.collateralLocked ?? 0,
          unlockedDeposits: d.me.account.withdrawable ?? 0,
          totalOwed: openLoan.totalOwed,
          canPayFull: (d.me.account.total ?? 0) >= openLoan.totalOwed,
          maxAmount: Math.min(d.me.account.withdrawable ?? 0, openLoan.totalOwed),
        };
        if (!state.repaySource) {
          state.repaySource = !d.me.hasClodToken && cap.maxAmount > 0 ? 'deposits' : 'wallet';
        }
        const src = state.repaySource === 'deposits' ? 'deposits' : 'wallet';
        const msLeft = new Date(openLoan.dueAt).getTime() - Date.now();
        const dueStr = msLeft >= 0 ? 'Due in ' + fmtDuration(msLeft) : 'Overdue by ' + fmtDuration(msLeft);
        const canRepayNow = src === 'deposits' ? cap.maxAmount > 0 : Boolean(d.me.hasClodToken);
        const canPayFullNow = src === 'deposits' ? Boolean(cap.canPayFull) : Boolean(d.me.hasClodToken);
        const buildHint = (mode) => {
          if (mode === 'deposits') {
            if (cap.canPayFull) {
              return cap.collateralLocked > 0
                ? 'Pay from GoonBank deposits: ' + fmtNum(cap.totalDeposits) + ' available · includes ' + fmtNum(cap.collateralLocked) + ' collateral unlocked on full payoff.'
                : 'Pay from GoonBank deposits: ' + fmtNum(cap.totalDeposits) + ' available.';
            }
            if (cap.collateralLocked > 0) {
              return 'Max partial payment from deposits: ' + fmtNum(cap.maxAmount) + ' · ' + fmtNum(cap.collateralLocked) + ' locked until full payoff of ' + fmtNum(openLoan.totalOwed) + '.';
            }
            return 'Available from GoonBank deposits: ' + fmtNum(cap.maxAmount) + ' of ' + fmtNum(openLoan.totalOwed) + ' owed.';
          }
          if (!d.me.hasClodToken) {
            return 'Connect your Clod account in Wallet to repay from Wallet, or switch to GoonBank deposits.';
          }
          const wb = d.me.account.clodWalletBalance;
          return 'Repay from Clod wallet' + (typeof wb === 'number' ? ' · Balance ' + fmtNum(wb) + ' CC' : '') + '. Pay Full closes to 0.00 in one click.';
        };
        const appliedRateBps = openLoan.status === 'defaulted'
          ? (openLoan.defaultDailyRateBps ?? 10000)
          : (openLoan.dailyRateBps ?? 0);
        const appliedRateNote = openLoan.status === 'defaulted'
          ? ((appliedRateBps / 100).toFixed(2) + '% / day · default rate')
          : ((appliedRateBps / 100).toFixed(2) + '% / day · locked');

        title.textContent = 'Active Loan #' + openLoan.id;
        limitLabel.textContent = 'Current payoff · ' + fmtNum(openLoan.totalOwed) + ' CC';

        if (state.loanPanelMode === nextMode && document.getElementById('repayLoanForm')) {
          const setEl = (id, text, cls) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = text;
            if (cls) el.className = cls;
          };
          setEl('repayPrincipalVal', fmtNum(openLoan.remainingPrincipal));
          setEl('repayInterestVal', fmtNum(openLoan.accruedInterest), 'v ' + (openLoan.status === 'defaulted' ? 'neg' : 'gold'));
          setEl('repayInterestNote', appliedRateNote);
          setEl('repayCollateralVal', fmtNum(openLoan.collateralRequired), 'v ' + (openLoan.collateralRequired > 0 ? 'gold' : 'muted'));
          setEl('repayDueVal', dueStr, 'v ' + (msLeft < 0 ? 'neg' : ''));
          setEl('repaySourceHint', buildHint(src));
          const repayBtn = document.getElementById('repayLoanBtn');
          const fullBtn = document.getElementById('payFullLoanBtn');
          if (repayBtn) repayBtn.disabled = !canRepayNow;
          if (fullBtn) fullBtn.disabled = !canPayFullNow;
          const wrap = document.getElementById('repayScoreImpactWrap');
          const inp = document.getElementById('repayLoanAmount');
          if (wrap && inp) {
            wrap.innerHTML = buildRepayScoreImpactHtml(openLoan, parseNumInput(inp.value) || 0, false);
          }
          return;
        }

        state.loanPanelMode = nextMode;
        const defaultAmt = state.repayDraft !== null
          ? state.repayDraft
          : formatNumForInput(src === 'deposits' ? Math.min(openLoan.totalOwed, cap.maxAmount || openLoan.totalOwed) : openLoan.totalOwed);

        body.innerHTML = \`
          <div class="loan-terms-grid" style="margin-bottom:16px;">
            <div class="loan-term-cell"><div class="k">Remaining Principal</div><div class="v" id="repayPrincipalVal">\${fmtNum(openLoan.remainingPrincipal)}</div></div>
            <div class="loan-term-cell"><div class="k">Accrued Interest</div><div class="v \${openLoan.status === 'defaulted' ? 'neg' : 'gold'}" id="repayInterestVal">\${fmtNum(openLoan.accruedInterest)}</div><div class="muted" style="font-size:11px;margin-top:3px;" id="repayInterestNote">\${esc(appliedRateNote)}</div></div>
            <div class="loan-term-cell"><div class="k">Locked Collateral</div><div class="v \${openLoan.collateralRequired > 0 ? 'gold' : 'muted'}" id="repayCollateralVal">\${fmtNum(openLoan.collateralRequired)}</div></div>
            <div class="loan-term-cell"><div class="k">Deadline</div><div class="v \${msLeft < 0 ? 'neg' : ''}" id="repayDueVal" style="font-size:0.92rem;">\${esc(dueStr)}</div></div>
          </div>
          <form id="repayLoanForm" class="loan-borrow-row">
            <select id="repaySourceSelect" class="select loan-source-select" aria-label="Repayment source">
              <option value="wallet"\${src === 'wallet' ? ' selected' : ''}>From Wallet</option>
              <option value="deposits"\${src === 'deposits' ? ' selected' : ''}>From Deposits</option>
            </select>
            <div class="loan-amount-wrap">
              <input type="text" inputmode="decimal" data-comma-num="1" id="repayLoanAmount" class="loan-amount-input" value="\${esc(defaultAmt)}" placeholder="0" autocomplete="off" required />
              <span class="loan-amount-unit">CC</span>
            </div>
            <button type="submit" class="btn" id="repayLoanBtn" \${canRepayNow ? '' : 'disabled'}>Repay</button>
            <button type="button" class="btn" id="payFullLoanBtn" \${canPayFullNow ? '' : 'disabled'}>Pay Full</button>
            <button type="button" class="btn ghost" id="inspectMyLoanBtn">History</button>
          </form>
          <div id="repayScoreImpactWrap" style="margin-top:12px;">\${buildRepayScoreImpactHtml(openLoan, parseNumInput(defaultAmt), false)}</div>
          <div id="loanActionFeedback" class="inline-status" style="margin-top:10px;"></div>
          <p id="repaySourceHint" class="muted" style="font-size:12px;margin-top:10px;">\${esc(buildHint(src))}</p>
        \`;

        const refreshRepayImpact = () => {
          const latestLoan = state.data?.me?.openLoan || openLoan;
          const wrap = document.getElementById('repayScoreImpactWrap');
          const inp = document.getElementById('repayLoanAmount');
          if (inp) state.repayDraft = inp.value;
          if (wrap && inp) {
            wrap.innerHTML = buildRepayScoreImpactHtml(latestLoan, parseNumInput(inp.value) || 0, false);
          }
        };

        document.getElementById('repayLoanAmount')?.addEventListener('input', refreshRepayImpact);

        const srcSelect = document.getElementById('repaySourceSelect');
        srcSelect.addEventListener('change', () => {
          const latestLoan = state.data?.me?.openLoan || openLoan;
          const latestCap = latestLoan.depositRepayCapacity || cap;
          const hasTok = Boolean(state.data?.me?.hasClodToken);
          state.repaySource = srcSelect.value === 'deposits' ? 'deposits' : 'wallet';
          const isDep = state.repaySource === 'deposits';
          const repayBtn = document.getElementById('repayLoanBtn');
          const fullBtn = document.getElementById('payFullLoanBtn');
          const amtInput = document.getElementById('repayLoanAmount');
          repayBtn.disabled = isDep ? latestCap.maxAmount <= 0 : !hasTok;
          fullBtn.disabled = isDep ? !latestCap.canPayFull : !hasTok;
          amtInput.value = formatNumForInput(isDep ? Math.min(latestLoan.totalOwed, latestCap.maxAmount || latestLoan.totalOwed) : latestLoan.totalOwed);
          state.repayDraft = amtInput.value;
          document.getElementById('repaySourceHint').textContent = buildHint(state.repaySource);
          refreshRepayImpact();
        });

        document.getElementById('inspectMyLoanBtn').addEventListener('click', () => {
          const latestLoan = state.data?.me?.openLoan || openLoan;
          renderLoanDetailCard(latestLoan, state.data?.me?.account || d.me.account, []);
        });

        document.getElementById('payFullLoanBtn').addEventListener('click', async () => {
          const btn = document.getElementById('payFullLoanBtn');
          const repayBtn = document.getElementById('repayLoanBtn');
          const mode = document.getElementById('repaySourceSelect').value === 'deposits' ? 'deposits' : 'wallet';
          btn.disabled = true;
          repayBtn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/repay', { payFull: true, source: mode });
            state.repayDraft = null;
            const scoreSuffix = formatGoonScoreChangeSuffix(res.goonScoreChange);
            const msg = res.queued
              ? res.message
              : res.source === 'deposits'
                ? ('Paid off full loan balance of ' + fmtNum(res.amount) + ' CC from GoonBank deposits.' + scoreSuffix)
                : ('Paid off full loan balance of ' + fmtNum(res.amount) + ' CC from Wallet · entry #' + res.entryId + '.' + scoreSuffix);
            showInlineStatus('loanActionFeedback', msg, 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            const latestCap = state.data?.me?.openLoan?.depositRepayCapacity;
            const hasTok = Boolean(state.data?.me?.hasClodToken);
            if (mode === 'deposits') {
              btn.disabled = !latestCap?.canPayFull;
              repayBtn.disabled = !(latestCap && latestCap.maxAmount > 0);
            } else {
              btn.disabled = !hasTok;
              repayBtn.disabled = !hasTok;
            }
          }
        });

        document.getElementById('repayLoanForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('repayLoanBtn');
          const fullBtn = document.getElementById('payFullLoanBtn');
          const mode = document.getElementById('repaySourceSelect').value === 'deposits' ? 'deposits' : 'wallet';
          const amt = parseNumInput(document.getElementById('repayLoanAmount').value);
          if (!Number.isFinite(amt) || amt <= 0) {
            showInlineStatus('loanActionFeedback', 'Enter a valid repayment amount.', 'error');
            return;
          }
          btn.disabled = true;
          fullBtn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/repay', { amount: amt, source: mode });
            state.repayDraft = null;
            const scoreSuffix = formatGoonScoreChangeSuffix(res.goonScoreChange);
            const msg = res.queued
              ? res.message
              : res.source === 'deposits'
                ? ('Applied ' + fmtNum(res.amount) + ' CC from GoonBank deposits toward your loan.' + scoreSuffix)
                : ('Repayment of ' + fmtNum(res.amount) + ' CC submitted from Wallet · entry #' + res.entryId + '.' + scoreSuffix);
            showInlineStatus('loanActionFeedback', msg, 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            const latestCap = state.data?.me?.openLoan?.depositRepayCapacity;
            const hasTok = Boolean(state.data?.me?.hasClodToken);
            if (mode === 'deposits') {
              fullBtn.disabled = !latestCap?.canPayFull;
              btn.disabled = !(latestCap && latestCap.maxAmount > 0);
            } else {
              fullBtn.disabled = !hasTok;
              btn.disabled = !hasTok;
            }
          }
        });
      } else {
        const clodOffline = Boolean(d.clod.circuitState && d.clod.circuitState !== 'closed');
        const maxB = Number(d.me.account.maxBorrowable || 0);
        const termDays = Number(d.config?.loans?.termDays || 7);
        title.textContent = 'Borrow from Treasury';
        limitLabel.textContent = clodOffline
          ? 'Paused during Clod outage'
          : ('Max borrowable · ' + fmtNum(maxB) + ' CC');

        const footText = clodOffline
          ? 'New loans resume automatically once Clod API recovers.'
          : (d.me.account.earnedUncollateralizedCap > 0
            ? 'Disburses directly to your Clod wallet · Locked ' + termDays + 'd · Repay anytime · Earned uncollateralized ' + fmtNum(d.me.account.earnedUncollateralizedCap) + ' / ' + fmtNum(d.me.account.tierUncollateralizedCap ?? d.me.account.goonScore.tier.uncollateralizedCap) + ' CC.'
            : 'Disburses directly to your Clod wallet · Locked ' + termDays + 'd · Repay anytime from Wallet or GoonBank deposits.');

        if (state.loanPanelMode === 'borrow' && document.getElementById('borrowLoanForm')) {
          const inp = document.getElementById('borrowLoanAmount');
          const submitBtn = document.getElementById('borrowLoanBtn');
          const footEl = document.getElementById('borrowFootNote');
          if (inp) {
            inp.placeholder = clodOffline ? 'Paused while Clod is offline' : ('0 – ' + fmtNum(maxB));
            inp.disabled = clodOffline;
          }
          if (submitBtn) submitBtn.disabled = clodOffline || maxB <= 0;
          document.querySelectorAll('.borrow-qf').forEach((btn) => {
            btn.disabled = clodOffline || maxB <= 0;
          });
          if (footEl) footEl.textContent = footText;
          updateBorrowLivePreview(d);
          return;
        }

        state.loanPanelMode = 'borrow';
        body.innerHTML = \`
          <form id="borrowLoanForm" class="loan-borrow-shell">
            <div class="loan-borrow-row">
              <div class="loan-amount-wrap">
                <input type="text" inputmode="decimal" data-comma-num="1" id="borrowLoanAmount" class="loan-amount-input" value="\${esc(state.borrowDraft)}" placeholder="\${clodOffline ? 'Paused while Clod is offline' : ('0 – ' + fmtNum(maxB))}" autocomplete="off" \${clodOffline ? 'disabled' : 'required'} />
                <span class="loan-amount-unit">CC</span>
              </div>
              <div class="runner-quick-group">
                <button type="button" class="btn ghost runner-qf borrow-qf" data-bqf="0.25" \${!clodOffline && maxB > 0 ? '' : 'disabled'}>25%</button>
                <button type="button" class="btn ghost runner-qf borrow-qf" data-bqf="0.5" \${!clodOffline && maxB > 0 ? '' : 'disabled'}>50%</button>
                <button type="button" class="btn ghost runner-qf borrow-qf" data-bqf="1" \${!clodOffline && maxB > 0 ? '' : 'disabled'}>Max</button>
              </div>
              <button type="submit" class="btn loan-borrow-cta" id="borrowLoanBtn" \${!clodOffline && maxB > 0 ? '' : 'disabled'}>Borrow Now</button>
            </div>
            <div id="borrowLivePreview" class="loan-preview-strip">
              <div class="loan-preview-item">
                <div class="k">Locked Rate</div>
                <div class="v" id="borrowPreviewRate">—</div>
                <div class="s" id="borrowPreviewRateSub">—</div>
              </div>
              <div class="loan-preview-item">
                <div class="k">Collateral Needed</div>
                <div class="v" id="borrowPreviewCol">—</div>
                <div class="s" id="borrowPreviewColSub">—</div>
              </div>
              <div class="loan-preview-item">
                <div class="k">Est. Payoff</div>
                <div class="v" id="borrowPreviewPayoff">—</div>
                <div class="s" id="borrowPreviewPayoffSub">—</div>
              </div>
            </div>
          </form>
          <div id="loanActionFeedback" class="inline-status" style="margin-top:10px;"></div>
          <p class="muted" id="borrowFootNote" style="font-size:12px;margin-top:10px;">\${esc(footText)}</p>
        \`;

        updateBorrowLivePreview(d);

        document.getElementById('borrowLoanAmount')?.addEventListener('input', (e) => {
          state.borrowDraft = e.target.value;
          if (state.data) updateBorrowLivePreview(state.data);
        });

        document.querySelectorAll('.borrow-qf').forEach((btn) => {
          btn.addEventListener('click', () => {
            const latestMax = Number(state.data?.me?.account?.maxBorrowable || 0);
            const frac = Number(btn.dataset.bqf) || 1;
            const val = Math.floor(latestMax * frac * 100) / 100;
            const inp = document.getElementById('borrowLoanAmount');
            if (inp && val > 0) {
              inp.value = formatNumForInput(val);
              state.borrowDraft = inp.value;
              if (state.data) updateBorrowLivePreview(state.data);
            }
          });
        });

        document.getElementById('borrowLoanForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const latestMax = Number(state.data?.me?.account?.maxBorrowable || 0);
          const amt = parseNumInput(document.getElementById('borrowLoanAmount').value);
          if (!Number.isFinite(amt) || amt < 1) {
            showInlineStatus('loanActionFeedback', 'Enter a valid loan amount of at least 1 CC.', 'error');
            return;
          }
          if (amt > latestMax + 0.0001) {
            showInlineStatus('loanActionFeedback', 'Amount exceeds your max borrowable limit of ' + fmtNum(latestMax) + ' CC.', 'error');
            return;
          }
          openBorrowConfirmModal(amt);
        });
      }
    }

    let pendingBorrowAmount = null;

    function closeBorrowConfirmModal() {
      pendingBorrowAmount = null;
      document.getElementById('borrowConfirmModal')?.classList.remove('show');
    }

    function openBorrowConfirmModal(amt) {
      const d = state.data;
      if (!d || !d.me) return;
      const pv = computeBorrowPreview(d, amt);
      const { lt, termDays, effRateBps, rateFormula, collateralReq, day1Total, day1Int, fullTotal, fullInt, dueIso } = pv;

      pendingBorrowAmount = amt;
      const body = document.getElementById('borrowConfirmBody');
      const submitBtn = document.getElementById('confirmBorrowSubmitBtn');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Confirm & Borrow ' + fmtNum(amt) + ' CC';
      }
      if (body) {
        body.innerHTML =
          '<div class="grid-2" style="margin-bottom:14px;">' +
            '<div class="mini-stat">' +
              '<div class="k">Borrow Amount</div>' +
              '<div class="v gold">' + fmtNum(amt) + ' CC</div>' +
              '<div class="muted" style="font-size:11px;margin-top:4px;">Sent to your Clod wallet</div>' +
            '</div>' +
            '<div class="mini-stat">' +
              '<div class="k">Locked Daily Rate</div>' +
              '<div class="v">' + (effRateBps / 100).toFixed(2) + '% / day</div>' +
              '<div class="muted" style="font-size:11px;margin-top:4px;">' + esc(rateFormula) + '</div>' +
            '</div>' +
            '<div class="mini-stat">' +
              '<div class="k">Collateral Locked</div>' +
              '<div class="v ' + (collateralReq > 0 ? 'gold' : 'pos') + '">' + (collateralReq > 0 ? fmtNum(collateralReq) + ' CC' : '0 CC · Uncollateralized') + '</div>' +
              '<div class="muted" style="font-size:11px;margin-top:4px;">' + (collateralReq > 0 ? 'Frozen until paid in full' : 'Within earned uncollateralized cap') + '</div>' +
            '</div>' +
            '<div class="mini-stat">' +
              '<div class="k">Term &amp; Due Date</div>' +
              '<div class="v">' + termDays + ' days</div>' +
              '<div class="muted" style="font-size:11px;margin-top:4px;">' + esc(fmtUtc(dueIso)) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="grid-2" style="margin-bottom:14px;">' +
            '<div class="mini-stat">' +
              '<div class="k">Est. 1-Day Payoff</div>' +
              '<div class="v">' + fmtNum(day1Total) + ' CC</div>' +
              '<div class="muted" style="font-size:11px;margin-top:4px;">+' + fmtNum(day1Int) + ' CC interest</div>' +
            '</div>' +
            '<div class="mini-stat">' +
              '<div class="k">Est. ' + termDays + '-Day Full-Term Payoff</div>' +
              '<div class="v gold">' + fmtNum(fullTotal) + ' CC</div>' +
              '<div class="muted" style="font-size:11px;margin-top:4px;">+' + fmtNum(fullInt) + ' CC interest</div>' +
            '</div>' +
          '</div>' +
          '<ul class="muted" style="font-size:12px;line-height:1.6;padding-left:18px;margin:0;display:flex;flex-direction:column;gap:4px;">' +
            '<li>Interest compounds continuously from disbursement. You can repay early anytime from Wallet or GoonBank deposits.</li>' +
            '<li>Locked collateral stays frozen in GoonBank until the loan is paid in full.</li>' +
            '<li>If unpaid after ' + termDays + ' days, the loan defaults at ' + (lt.defaultDailyRateBps / 100) + '%/day, locked collateral is seized, and future deposits are garnished.</li>' +
          '</ul>';
      }
      document.getElementById('borrowConfirmModal')?.classList.add('show');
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
        collateralMultiplier: 5,
        poolUtilizationCap: 0.75,
      };
      const tiers = getLoanTiers();
      const selectedTierId = document.getElementById('calcTier').value || 'standard';
      const tier = tiers.find((t) => t.id === selectedTierId) || tiers.find((t) => t.id === 'standard') || tiers[0];

      const hasPoolInfo = Boolean(state.data?.loanPool);
      const availPool = hasPoolInfo ? state.data.loanPool.availableLoanPool : null;
      const amt = Math.max(0, parseNumInput(document.getElementById('calcAmount').value) || 0);
      const dep = Math.max(0, parseNumInput(document.getElementById('calcDeposits').value) || 0);
      const days = Math.min(10, Math.max(1, Number(document.getElementById('calcDays').value) || 7));

      const totalPool = state.data?.loanPool?.totalLoanPool ?? 0;
      const repaidInterest = state.data?.me?.account?.lifetimeRepaidLoanInterest ?? 0;
      const earnedCapForTier = tier.uncollateralizedCap <= 0
        ? 0
        : Math.max(0, Math.min(
            tier.uncollateralizedCap,
            Math.floor(repaidInterest * 0.5),
            totalPool > 0 ? Math.floor(totalPool * 0.15) : tier.uncollateralizedCap,
          ));
      const maxUnsecured = totalPool > 0
        ? Math.max(earnedCapForTier, Math.floor(totalPool * 0.25))
        : earnedCapForTier;
      const collateralBackedCap = Math.min(dep * tier.collateralMultiplier, dep + maxUnsecured);
      const personalCap = Math.max(earnedCapForTier, collateralBackedCap);
      const effectiveMax = availPool !== null ? Math.min(personalCap, availPool) : personalCap;
      const collateralReq = amt <= earnedCapForTier
        ? 0
        : Math.max(
            Math.ceil((amt / tier.collateralMultiplier) * 100) / 100,
            Math.max(0, Math.round((amt - maxUnsecured) * 100) / 100),
          );

      document.getElementById('calcTierMeta').textContent =
        tier.minScore + '–' + tier.maxScore + ' · ' + (tier.dailyRateBps / 100).toFixed(2) + '%/day · ' + tier.collateralMultiplier + '×';
      document.getElementById('calcDepositsLabel').textContent =
        'Unlocked GoonBank Deposits · ' + tier.collateralMultiplier + '× multiplier';
      document.getElementById('calcDaysLabel').textContent = String(days);
      const calcFedBps = typeof tier.fedBaseDailyRateBps === 'number' ? tier.fedBaseDailyRateBps : (state.data?.config?.loanPricing?.fedBaseDailyRateBps ?? 100);
      const calcSpreadBps = typeof tier.spreadOverFedBps === 'number' ? tier.spreadOverFedBps : Math.max(0, tier.dailyRateBps - calcFedBps);
      const calcUtilBps = typeof tier.utilizationSurchargeBps === 'number' ? tier.utilizationSurchargeBps : (state.data?.config?.loanPricing?.utilizationSurchargeBps ?? 0);
      const calcRateFormula = 'Fed ' + (calcFedBps / 100).toFixed(2) + '% + ' + (calcSpreadBps / 100).toFixed(0) + '%' + (calcUtilBps > 0 ? (' + ' + (calcUtilBps / 100).toFixed(2) + '% util') : '');
      document.getElementById('calcRateLabel').textContent =
        days > lt.termDays
          ? (lt.defaultDailyRateBps / 100) + '% / day · default penalty'
          : (tier.dailyRateBps / 100).toFixed(2) + '% / day · ' + calcRateFormula;
      document.getElementById('calcMaxHint').textContent = 'Max: ' + fmtNum(effectiveMax);

      const elig = document.getElementById('calcEligibility');
      if (amt <= 0) {
        elig.className = 'mono neg';
        elig.textContent = 'Enter amount';
      } else if (tier.uncollateralizedCap <= 0 && dep <= 0) {
        elig.className = 'mono neg';
        elig.textContent = 'Requires deposits · score ' + tier.minScore + '–' + tier.maxScore;
      } else if (amt > personalCap) {
        elig.className = 'mono neg';
        elig.textContent = 'Exceeds ' + tier.name + ' cap · ' + fmtNum(personalCap);
      } else if (availPool !== null && amt > availPool) {
        elig.className = 'mono neg';
        elig.textContent = 'Exceeds pool cap · ' + fmtNum(availPool);
      } else if (collateralReq > dep) {
        elig.className = 'mono neg';
        elig.textContent = 'Needs ' + fmtNum(collateralReq) + ' collateral';
      } else if (collateralReq > 0) {
        elig.className = 'mono gold';
        elig.textContent = 'Collateralized · ' + fmtNum(collateralReq) + ' locked';
      } else {
        elig.className = 'mono pos';
        elig.textContent = 'Eligible · uncollateralized';
      }

      let owedUnits = Math.round(amt * 100);
      const rows = [];
      let chosenTotal = owedUnits;
      for (let d = 1; d <= 10; d++) {
        const isDef = d > lt.termDays;
        const rateBps = isDef ? lt.defaultDailyRateBps : tier.dailyRateBps;
        const addUnits = owedUnits > 0 ? Math.max(1, Math.round((owedUnits * rateBps) / 10000)) : 0;
        owedUnits += addUnits;
        if (d === days) chosenTotal = owedUnits;
        rows.push(\`
          <tr class="\${d === days ? 'selected-row' : ''} \${isDef ? 'default-row' : ''}">
            <td class="mono">Day \${d}\${d === lt.termDays ? ' · due' : isDef ? ' · default' : ''}</td>
            <td class="mono muted">\${(rateBps / 100).toFixed(2)}%</td>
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
    }

${ACTIVITY_CLIENT_SCRIPT}

${FED_CLIENT_SCRIPT}

${BONDS_CLIENT_SCRIPT}

${ACCOUNT_CLIENT_SCRIPT}

${GOONPAY_CLIENT_SCRIPT}

${GOONWORTH_CLIENT_SCRIPT}

${GUIDE_CLIENT_SCRIPT}

${API_DOCS_CLIENT_SCRIPT}

    function renderAuthState(d) {
      const authArea = document.getElementById('authArea');
      const auth = d.auth;
      const isAuthed = auth.authenticated && auth.user;

      if (isAuthed) {
        const avatarHtml = auth.user.avatar
          ? '<img class="avatar" src="' + esc(auth.user.avatar) + '" alt="" />'
          : '';
        authArea.innerHTML = \`
          <div class="user-chip">
            \${avatarHtml}
            <span>\${esc(auth.user.username)}</span>
            <a href="/auth/logout" class="btn ghost" style="padding:4px 9px;font-size:11px;">Log out</a>
          </div>
        \`;
      } else if (auth.enabled) {
        authArea.innerHTML = '<a href="/auth/discord" class="btn discord">Sign in with Discord</a>';
      } else {
        authArea.innerHTML = '';
      }

      if (isAuthed && d.me) {
        const hasToken = Boolean(d.me.hasClodToken);
        const tokenStatusEl = document.getElementById('tokenStatusText');
        if (tokenStatusEl) {
          if (hasToken) {
            tokenStatusEl.textContent = 'Connected as @' + (d.me.clodUsername || auth.user.username) + ' · Enables /gb in Discord.';
          } else {
            tokenStatusEl.textContent = 'Connect Clod for one-click deposits, GoonPay™, and /gb Discord commands.';
          }
        }
        document.getElementById('connectClodBtn')?.classList.toggle('hidden', hasToken);
        document.getElementById('savedTokenActions')?.classList.toggle('hidden', !hasToken);

        const qParams = new URLSearchParams(window.location.search);
        const clodOk = qParams.get('clod_connected');
        const clodErr = qParams.get('clod_error');
        if (clodOk === '1') {
          showInlineStatus('tokenFeedback', 'Clod account connected. You can now use one-click deposits, GoonPay™, and /goonbank in Discord.', 'ok');
          qParams.delete('clod_connected');
          const nextQs = qParams.toString();
          history.replaceState({}, '', window.location.pathname + (nextQs ? '?' + nextQs : ''));
        } else if (clodErr) {
          const CLOD_ERR_MSGS = {
            cancelled: 'Clod Connect was cancelled.',
            invalid_state: 'Clod Connect session expired or was invalid. Please try again.',
            account_mismatch: 'That Clod account belongs to a different Discord user than the one signed in here.',
            exchange_failed: 'Could not finish connecting to Clod right now. Please try again.',
          };
          showInlineStatus('tokenFeedback', CLOD_ERR_MSGS[clodErr] || 'Clod Connect failed. Please try again.', 'error');
          qParams.delete('clod_error');
          const nextQs = qParams.toString();
          history.replaceState({}, '', window.location.pathname + (nextQs ? '?' + nextQs : ''));
        }
      }

      if (!state.calcDepositsEdited) {
        const calcDepEl = document.getElementById('calcDeposits');
        if (calcDepEl) {
          calcDepEl.value = (isAuthed && d.me)
            ? formatNumForInput(d.me.account.withdrawable || 0)
            : '0';
        }
      }

      renderAccountSubpages(d);
      renderMyLoanActionPanel(d);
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
      } else if (d.clod.vaultBalance !== null && d.liabilities && d.clod.vaultBalance < d.liabilities.total) {
        dot.className = 'dot err';
        alertBox.textContent = 'Reserve warning: vault balance is below total user deposits.';
        alertBox.classList.add('show', 'danger');
      } else {
        dot.className = 'dot live';
      }

      if (d.clod.connected && d.clod.walletFound && !(d.clod.vaultBalance !== null && d.liabilities && d.clod.vaultBalance < d.liabilities.total)) {
        dot.className = 'dot live';
      }

      // Queued actions list inside Wallet subpage
      const qBox = document.getElementById('queuedActionsBox');
      const qBody = document.getElementById('queuedActionsBody');
      const visibleQueue = (d.queuedActions ?? []).filter((q) => q.status === 'queued');
      if (d.me && visibleQueue.length > 0 && qBox && qBody) {
        qBox.classList.remove('hidden');
        renderPaginatedTable('queuedActions', 'queuedActionsBody', visibleQueue, (q) => \`
          <tr>
            <td class="mono \${q.actionType === 'withdraw' ? 'neg' : 'pos'}">\${esc(q.actionType)}</td>
            <td class="num">\${fmtNum(q.amount)}</td>
            <td class="mono gold" title="\${esc(q.lastError || '')}">queued</td>
            <td class="num muted">\${fmtUtc(q.createdAt)}</td>
            <td class="num"><button type="button" class="btn ghost cancel-queue-btn" data-qid="\${esc(q.id)}" style="padding:3px 8px;font-size:11px;">Cancel</button></td>
          </tr>
        \`, { colSpan: 5, emptyText: 'No queued actions.', noun: 'actions' });
      } else if (qBox) {
        qBox.classList.add('hidden');
      }

      // Public Landing Overview live rate highlights
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      const depShare = d.depositorShare || null;
      const fedRateBps = depShare?.estDailyRateBps ?? d.fed?.savingsDailyRateBps ?? 0;
      const landPrimaryCta = document.getElementById('landingPrimaryCta');
      const isAuthed = Boolean(d.auth?.authenticated && d.auth?.user);
      const canSeeAdmin = Boolean(d.auth?.user?.isAdmin || (d.auth && !d.auth.enabled));
      if (landPrimaryCta) {
        if (isAuthed || !d.auth?.enabled) {
          landPrimaryCta.href = '/account';
          landPrimaryCta.setAttribute('data-route', '/account');
          landPrimaryCta.className = 'btn';
          landPrimaryCta.textContent = 'Open My Account →';
        } else {
          landPrimaryCta.href = '/auth/discord';
          landPrimaryCta.removeAttribute('data-route');
          landPrimaryCta.className = 'btn discord';
          landPrimaryCta.textContent = 'Sign in with Discord';
        }
      }
      document.getElementById('landingAdminBtn')?.classList.toggle('hidden', !canSeeAdmin);

      setTxt('landSavingsRate', '0.00% / day');
      setTxt('landSavingsMeta', '1% vs. 2% wealth tax cut · 100% rev to Reserve');
      const bond30Point = Array.isArray(d.fed?.curve) ? d.fed.curve.find((c) => c.termDays === 30) : null;
      const bond30Bps = bond30Point?.dailyRateBps ?? d.fed?.bond30dRateBps ?? 85;
      setTxt('landBond30Rate', (bond30Bps / 100).toFixed(2) + '% / day');
      setTxt(
        'landBond30Meta',
        (bond30Point ? ('+' + fmtNum(bond30Point.totalReturnPct) + '% at maturity · ') : '') + '1d / 3d / 7d / 30d terms',
      );
      const pubTiers = getLoanTiers();
      if (pubTiers.length > 0) {
        const rates = pubTiers.map((t) => t.dailyRateBps).filter((r) => typeof r === 'number');
        const minR = Math.min.apply(null, rates);
        const maxR = Math.max.apply(null, rates);
        setTxt('landLoanRange', (minR / 100).toFixed(2) + '% – ' + (maxR / 100).toFixed(2) + '%');
      }

      // Admin-only Bank Health & Operations KPIs
      setTxt('vaultName', walletName);
      if (d.liabilities && d.counters && d.loanPool) {
        const vb = d.clod?.vaultBalance;
        setTxt('kpiVault', typeof vb === 'number' ? fmtNum(vb) : '—');
        setTxt('kpiSeeded', fmtNum(d.counters.treasurySeededTotal));

        const reserveEl = document.getElementById('kpiReserve');
        if (reserveEl) {
          if (typeof vb === 'number') {
            const net = vb - d.liabilities.total;
            reserveEl.textContent = (net < 0 ? '−' : '') + fmtNum(Math.abs(net));
            reserveEl.className = 'v ' + (net < 0 ? 'neg' : 'pos');
          } else {
            reserveEl.textContent = '—';
            reserveEl.className = 'v';
          }
        }

        setTxt('kpiDeposits', fmtNum(d.liabilities.total));
        setTxt(
          'kpiDepositorCount',
          d.liabilities.activeAccounts + (d.liabilities.activeAccounts === 1 ? ' account' : ' accounts'),
        );
        setTxt('kpiEligible', fmtNum(d.liabilities.eligible));
        setTxt('kpiLocked', fmtNum(d.liabilities.locked));
        const policyRateBps = d.fed?.policyDailyRateBps ?? 100;
        setTxt('kpiInterestHeading', '0% deposit yield · 100% rev to Reserve');
        setTxt('kpiNextPayout', '+' + fmtNum(d.estNextTotalInterest ?? 0));
        setTxt('kpiTotalInterest', fmtNum(d.counters.cumulativeInterestPaid));
        setTxt('kpiActiveBonds', fmtNum(d.bondMarket?.activePrincipal ?? 0));
        setTxt('kpiLastRun', d.interestRuns && d.interestRuns[0] ? d.interestRuns[0].run_date : 'none');

        const lp = d.loanPool;
        setTxt('kpiLoansOut', fmtNum(lp.totalOutstanding));
        setTxt('kpiLoansAvail', fmtNum(lp.availableLoanPool));
        setTxt('kpiLoansActive', String(lp.activeLoansCount));
        setTxt('kpiLoansDefault', String(lp.defaultedLoansCount));
        setTxt('kpiLoansUtil', lp.utilizationPct + '%');
      }

      const h = d.adminHealth;
      if (h) {
        setTxt('adminReserveRatio', h.reserveRatioPct !== null ? (fmtNum(h.reserveRatioPct) + '%') : '—');
        const freeEl = document.getElementById('adminFreeReserve');
        if (freeEl) {
          freeEl.textContent = h.freeReserveAfterBondYield !== null
            ? ((h.freeReserveAfterBondYield < 0 ? '−' : '') + fmtNum(Math.abs(h.freeReserveAfterBondYield)))
            : '—';
          freeEl.className = h.freeReserveAfterBondYield !== null && h.freeReserveAfterBondYield < 0 ? 'neg' : '';
        }

        const runwayEl = document.getElementById('adminRunwayDays');
        const depEl = document.getElementById('adminDepletionDate');
        if (runwayEl) {
          if (typeof h.runwayDaysToZero === 'number') {
            runwayEl.textContent = fmtNum(h.runwayDaysToZero) + ' days';
            runwayEl.className = 'v ' + (h.runwayDaysToZero < 3 ? 'neg' : h.runwayDaysToZero < 10 ? 'gold' : 'pos');
          } else if (h.freeReserveAfterBondYield !== null && h.netDailyBurn <= 0) {
            runwayEl.textContent = 'Self-sustaining';
            runwayEl.className = 'v pos';
          } else {
            runwayEl.textContent = '—';
            runwayEl.className = 'v muted';
          }
        }
        if (depEl) {
          depEl.textContent = h.estimatedDepletionDateIso
            ? ('Hits 100% floor ~' + h.estimatedDepletionDateIso.slice(0, 10))
            : (h.netDailyBurn <= 0 ? 'Revenue covers daily burn' : 'Waiting for vault balance');
        }

        const seedWhenEl = document.getElementById('adminNextSeedWhen');
        const seedSugEl = document.getElementById('adminSuggestedSeeds');
        if (seedWhenEl) {
          if (h.seedNowRecommended) {
            seedWhenEl.textContent = 'Seed now';
            seedWhenEl.className = 'v neg';
          } else if (typeof h.daysUntilNextSeed === 'number' && h.nextSeedDateIso) {
            seedWhenEl.textContent = 'In ' + fmtNum(h.daysUntilNextSeed) + 'd (' + h.nextSeedDateIso.slice(5, 10) + ')';
            seedWhenEl.className = 'v ' + (h.daysUntilNextSeed < 7 ? 'gold' : 'pos');
          } else {
            seedWhenEl.textContent = 'Not needed';
            seedWhenEl.className = 'v pos';
          }
        }
        if (seedSugEl) {
          seedSugEl.textContent = h.netDailyBurn > 0
            ? ('14d: +' + fmtNum(h.suggestedSeed14d) + ' · 30d: +' + fmtNum(h.suggestedSeed30d))
            : 'Buffer above burn rate';
        }

        setTxt('adminBurnSavings', '−' + fmtNum(h.dailySavingsInterestBurn) + '/d');
        setTxt('adminBurnTax', '−' + fmtNum(h.estDailyWealthTaxBurn) + '/d');
        setTxt(
          'adminBurnTaxSource',
          h.wealthTaxBurnSource === 'observed_3d_avg' ? '3-day observed avg' : 'Est. 1% of net reserve',
        );
        setTxt('adminBurnBonds', h.dailyBondYieldAccrual > 0 ? ('−' + fmtNum(h.dailyBondYieldAccrual) + '/d') : '0/d');
        setTxt('adminBondUnpaidYield', fmtNum(h.activeBondsUnpaidYield));
        const opProfitEl = document.getElementById('adminOperatingProfit');
        if (opProfitEl) {
          const op = Number(h.dailyOperatingProfit ?? 0);
          opProfitEl.textContent = (op >= 0 ? '+' : '−') + fmtNum(Math.abs(op)) + '/d';
          opProfitEl.className = 'v ' + (op >= 0 ? 'pos' : 'neg');
        }
        const netBurnEl = document.getElementById('adminNetDailyBurn');
        if (netBurnEl) {
          netBurnEl.textContent = (h.netDailyBurn > 0 ? '−' : '+') + fmtNum(Math.abs(h.netDailyBurn)) + '/d';
          netBurnEl.className = 'v ' + (h.netDailyBurn > 0 ? 'neg' : 'pos');
        }
        setTxt('adminLoanRevDaily', '+' + fmtNum(h.avgDailyBankRevenue7d ?? h.avgDailyLoanRevenue7d));
        const opAfterTaxEl = document.getElementById('adminAfterTaxNote');
        if (opAfterTaxEl) {
          const netAfter = Number(h.dailyNetAfterWealthTax ?? -h.netDailyBurn);
          opAfterTaxEl.textContent = 'After 1% tax: ' + (netAfter >= 0 ? '+' : '−') + fmtNum(Math.abs(netAfter)) + '/d · 7d rev: +' + fmtNum(h.avgDailyBankRevenue7d ?? h.avgDailyLoanRevenue7d) + '/d';
        }
        setTxt('adminBondsYieldPaid', fmtNum(h.lifetime?.bondYieldPaidTotal ?? 0));
        setTxt('adminLoanRevTotal', fmtNum(h.lifetime?.loanInterestEarnedTotal ?? 0));
        setTxt('adminTaxAbsorbedTotal', fmtNum(h.lifetime?.wealthTaxBankAbsorbedTotal ?? 0));
        const wtMetaEl = document.getElementById('adminWealthTaxRefundMeta');
        if (wtMetaEl) {
          wtMetaEl.textContent = '1 run/day cap · Refunds credited: ' + fmtNum(h.lifetime?.wealthTaxRefundedTotal ?? 0);
        }
      }

      const workersEl = document.getElementById('adminWorkersFoot');
      if (workersEl && d.workers) {
        const fmtWorker = (label, w) => {
          if (!w) return label + ': —';
          const ok = w.running && !w.lastError;
          return '<span>' + esc(label) + ': <strong class="' + (ok ? 'pos' : 'gold') + '">' + (w.running ? (w.lastError ? 'error' : 'ok') : 'paused') + '</strong>' + (w.lastSuccessAt ? (' (' + fmtUtc(w.lastSuccessAt) + ')') : '') + '</span>';
        };
        workersEl.innerHTML =
          fmtWorker('Deposits', d.workers.deposits) +
          fmtWorker('Withdrawals', d.workers.withdrawals) +
          fmtWorker('Loan/Bond Ticker', d.workers.loanInterest);
      }

      // Loan Pool Summary inside My Account -> Loans (safe when loanPool is null for non-admins)
      const lt = d.config.loans;
      const poolSummaryEl = document.getElementById('loanPoolSummaryLabel');
      if (poolSummaryEl) {
        if (d.loanPool) {
          poolSummaryEl.textContent = 'Pool avail ' + fmtNum(d.loanPool.availableLoanPool) + ' · ' + d.loanPool.utilizationPct + '% util';
        } else {
          const uPct = d.config?.loanPricing?.utilizationPct ?? 0;
          poolSummaryEl.textContent = 'Pool utilization ' + uPct + '%';
        }
      }

      // GoonScore & Credit Tiers + Loan Rules cards
      const tiers = getLoanTiers();
      const gs = d.me?.account?.goonScore || null;
      const activeTierId = gs?.tier?.id || 'standard';
      const activeTier = tiers.find((t) => t.id === activeTierId) || tiers.find((t) => t.id === 'standard') || tiers[0];
      const scoreVal = gs ? gs.score : 500;
      const minScore = gs ? gs.minScore : 300;
      const maxScore = gs ? gs.maxScore : 900;
      const scorePct = Math.max(0, Math.min(100, ((scoreVal - minScore) / Math.max(1, maxScore - minScore)) * 100));

      document.getElementById('myLoanScoreLabel').textContent = gs && gs.tier
        ? gs.score + ' · ' + gs.tier.name
        : '500 · Standard';
      const scoreBarFillEl = document.getElementById('scoreBarFill');
      scoreBarFillEl.style.width = scorePct.toFixed(1) + '%';
      scoreBarFillEl.className = 'score-bar-fill ' + activeTierId;
      const guideLink = '<a class="doc-link" href="/guide" data-route="/guide">Guide</a>';
      const capStr = gs?.dailyCap ? (' · Today ' + gs.dailyCap.earnedToday + '/' + gs.dailyCap.limit + ' pts · resets 12:00 AM ET') : ' · resets 12:00 AM ET';
      document.getElementById('myLoanScoreNote').innerHTML = gs
        ? (gs.nextTier
          ? esc(gs.score + ' / ' + gs.maxScore + ' · ' + gs.nextTier.pointsNeeded + ' pts to ' + gs.nextTier.name + capStr) + ' · See ' + guideLink
          : esc(gs.score + ' / ' + gs.maxScore + ' · Top tier unlocked' + capStr) + ' · See ' + guideLink)
        : 'Starts at 500 · resets 12:00 AM ET · See ' + guideLink;

      document.getElementById('loanTiersList').innerHTML = tiers.map((t) => {
        const isCur = t.id === activeTierId;
        const range = t.minScore + '–' + t.maxScore;
        const rateStr = (t.dailyRateBps / 100).toFixed(2) + '%';
        const multStr = t.collateralMultiplier + '×';
        const uncolStr = t.uncollateralizedCap > 0 ? fmtNum(t.uncollateralizedCap) : 'None';
        return (
          '<tr class="' + (isCur ? 'is-current' : '') + '">' +
            '<td class="mono muted">' + esc(range) + '</td>' +
            '<td>' + esc(t.name) + '</td>' +
            '<td class="num ' + (isCur ? 'gold' : '') + '">' + esc(rateStr) + '</td>' +
            '<td class="num">' + esc(multStr) + '</td>' +
            '<td class="num ' + (t.uncollateralizedCap > 0 ? '' : 'muted') + '">' + esc(uncolStr) + '</td>' +
          '</tr>'
        );
      }).join('');

      const lpPricing = d.config?.loanPricing || { fedBaseDailyRateBps: d.fed?.policyDailyRateBps ?? 100, utilizationSurchargeBps: 0 };
      const actFedBps = typeof activeTier.fedBaseDailyRateBps === 'number' ? activeTier.fedBaseDailyRateBps : lpPricing.fedBaseDailyRateBps;
      const actSpreadBps = typeof activeTier.spreadOverFedBps === 'number' ? activeTier.spreadOverFedBps : Math.max(0, activeTier.dailyRateBps - actFedBps);
      const actUtilBps = typeof activeTier.utilizationSurchargeBps === 'number' ? activeTier.utilizationSurchargeBps : lpPricing.utilizationSurchargeBps;
      const rateFormulaSub = 'Fed ' + (actFedBps / 100).toFixed(2) + '% + ' + (actSpreadBps / 100).toFixed(0) + '% spread' +
        (actUtilBps > 0 ? (' + ' + (actUtilBps / 100).toFixed(2) + '% util') : '') + ' · locked ' + lt.termDays + 'd';

      document.getElementById('termActiveRate').textContent = (activeTier.dailyRateBps / 100).toFixed(2) + '% / day';
      document.getElementById('termActiveRate').className = 'v ' + (activeTierId === 'restricted' ? 'neg' : activeTierId === 'apex' || activeTierId === 'prime' ? 'pos' : 'gold');
      document.getElementById('termWindow').textContent = rateFormulaSub;
      const acct = d.me?.account;
      const termMaxBorrowEl = document.getElementById('termMaxBorrow');
      if (termMaxBorrowEl) {
        const mb = acct ? Number(acct.maxBorrowable || 0) : 0;
        termMaxBorrowEl.textContent = fmtNum(mb) + ' CC';
        termMaxBorrowEl.className = 'v ' + (mb > 0 ? 'gold' : 'muted');
      }
      const termDefaultRuleEl = document.getElementById('termDefaultRule');
      if (termDefaultRuleEl) {
        termDefaultRuleEl.textContent = lt.termDays + '-day term · Overdue loans accrue ' + (lt.defaultDailyRateBps / 100) + '%/day and seize locked collateral · 1 open loan per user.';
      }
      document.getElementById('termMult').textContent = activeTier.collateralMultiplier + '× deposits';
      const uncolEl = document.getElementById('termUncol');
      const earnedUncol = acct?.earnedUncollateralizedCap ?? 0;
      const tierUncol = activeTier.uncollateralizedCap;
      if (uncolEl) {
        if (tierUncol <= 0) {
          uncolEl.textContent = 'None';
          uncolEl.className = 'v neg';
        } else if (acct) {
          uncolEl.textContent = fmtNum(earnedUncol) + ' / ' + fmtNum(tierUncol);
          uncolEl.className = 'v ' + (earnedUncol > 0 ? 'gold' : 'muted');
        } else {
          uncolEl.textContent = '0 / ' + fmtNum(tierUncol);
          uncolEl.className = 'v muted';
        }
      }

      const calcTierEl = document.getElementById('calcTier');
      const prevCalcTier = calcTierEl.value || 'standard';
      calcTierEl.innerHTML = tiers.map((t) => {
        const label = t.name + ' · ' + t.minScore + '–' + t.maxScore + ' · ' + (t.dailyRateBps / 100).toFixed(2) + '% · ' + t.collateralMultiplier + '× · ' + fmtCompactCap(t.uncollateralizedCap);
        return '<option value="' + esc(t.id) + '">' + esc(label) + '</option>';
      }).join('');
      calcTierEl.value = state.calcTierEdited ? prevCalcTier : activeTierId;

      const runsBody = document.getElementById('interestRunsBody');
      if (runsBody) {
        renderPaginatedTable('interestRuns', 'interestRunsBody', d.interestRuns ?? [], (r) => \`
          <tr>
            <td class="mono">\${esc(r.run_date)}</td>
            <td class="num muted">\${((r.rate_bps ?? 100) / 100).toFixed(2)}%/d</td>
            <td class="num gold">+\${fmtNum(r.total_paid)}</td>
            <td class="num muted">\${fmtUtc(r.executed_at)}</td>
          </tr>
        \`, { colSpan: 4, emptyText: 'No interest runs yet.', noun: 'runs' });
      }

      const wtBody = document.getElementById('wealthTaxRunsBody');
      if (wtBody) {
        renderPaginatedTable('wealthTaxRuns', 'wealthTaxRunsBody', d.wealthTaxRuns ?? [], (r) => \`
          <tr>
            <td class="mono">\${esc(r.run_date)}</td>
            <td class="mono muted">#\${esc(r.clod_entry_id)}</td>
            <td class="num neg">−\${fmtNum(r.bank_tax_amount)}</td>
            <td class="num muted">\${fmtNum(r.passed_through_amount)}</td>
            <td class="num \${r.reserve_absorbed_amount > 0 ? 'neg' : 'muted'}">−\${fmtNum(r.reserve_absorbed_amount)}</td>
            <td class="num muted">\${Number(r.depositors_taxed || 0)}</td>
          </tr>
        \`, { colSpan: 6, emptyText: 'No wealth tax runs yet.', noun: 'runs' });
      }

      const docVaultEl = document.getElementById('docVault');
      if (docVaultEl) docVaultEl.textContent = walletName;

      renderAuthState(d);
      renderAccounts();
      renderLoans();
      void loadFed();
      void loadActivity();
      if (d.auth?.user?.isAdmin || !d.auth?.enabled) {
        void loadAdminActivity();
      }
      void loadResearch();
      updateCalculator();
      if (typeof renderGuideDocsDynamic === 'function') {
        renderGuideDocsDynamic();
      }
      if (state.accountSub === 'goonpay' && typeof loadGoonPay === 'function' && d.me) {
        void loadGoonPay();
      }
      if (state.accountSub === 'goonworth' && typeof loadGoonWorth === 'function' && d.me) {
        void loadGoonWorth();
      }
      if ((state.accountSub === 'reserve' || state.accountSub === 'admin') && typeof loadReservePool === 'function') {
        void loadReservePool();
      }
      updateCountdown();
    }

    async function load() {
      try {
        const res = await fetch('/api/overview', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        render(await res.json());
      } catch (err) {
        console.error('[dashboard] load/render failed:', err);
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

    document.getElementById('accountSearch')?.addEventListener('input', (e) => {
      state.search = e.target.value;
      if (state.tablePages?.accounts) state.tablePages.accounts.page = 1;
      renderAccounts();
    });

    bindActivityEvents();

    document.getElementById('removeTokenBtn')?.addEventListener('click', async () => {
      try {
        await apiMutate('DELETE', '/api/me/clod-token');
        showInlineStatus('tokenFeedback', 'Clod connection removed. You can also revoke it anytime on clod.boratto.ca/profile.', 'ok');
        await load();
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      }
    });

    // Global data-copy-target handler for Guide copy buttons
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

    document.getElementById('queuedActionsBox')?.addEventListener('click', async (e) => {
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

    document.getElementById('loanLookupForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      void inspectAccount(document.getElementById('loanLookupInput').value);
    });

    document.getElementById('closeDetailBtn').addEventListener('click', closeLoanDetailModal);

    document.getElementById('loanDetailModal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        closeLoanDetailModal();
        return;
      }
      const row = e.target.closest('tr[data-loan-id]');
      if (row) {
        void inspectLoanById(row.dataset.loanId);
      }
    });

    document.getElementById('closeBorrowConfirmBtn')?.addEventListener('click', closeBorrowConfirmModal);
    document.getElementById('cancelBorrowConfirmBtn')?.addEventListener('click', closeBorrowConfirmModal);
    document.getElementById('borrowConfirmModal')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeBorrowConfirmModal();
    });
    document.getElementById('confirmBorrowSubmitBtn')?.addEventListener('click', async () => {
      const amt = pendingBorrowAmount;
      if (!Number.isFinite(amt) || amt < 1) {
        closeBorrowConfirmModal();
        return;
      }
      const btn = document.getElementById('confirmBorrowSubmitBtn');
      const formBtn = document.getElementById('borrowLoanBtn');
      if (btn) btn.disabled = true;
      if (formBtn) formBtn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/actions/borrow', { amount: amt });
        state.borrowDraft = '';
        closeBorrowConfirmModal();
        showInlineStatus('loanActionFeedback', 'Loan #' + res.loan.id + ' for ' + fmtNum(amt) + ' CC disbursed to your Clod wallet.', 'ok');
        await load();
      } catch (err) {
        closeBorrowConfirmModal();
        showInlineStatus('loanActionFeedback', err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
        if (formBtn) formBtn.disabled = false;
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeLoanDetailModal();
        closeBorrowConfirmModal();
      }
    });

    document.getElementById('page-account')?.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-loan-id]');
      if (!row) return;
      void inspectLoanById(row.dataset.loanId);
    });

    document.getElementById('calcTier')?.addEventListener('change', () => {
      state.calcTierEdited = true;
      updateCalculator();
    });
    document.getElementById('calcDeposits')?.addEventListener('input', () => {
      state.calcDepositsEdited = true;
      updateCalculator();
    });
    ['calcAmount', 'calcDays'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', updateCalculator);
    });

    document.querySelectorAll('.calc-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('calcAmount').value = formatNumForInput(Number(btn.dataset.amt));
        updateCalculator();
      });
    });

    setRoute(window.location.pathname, false);
    updateCalculator();
    void load().then(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('loan')) {
        setRoute('/account/loans', false);
        void inspectLoanById(params.get('loan'));
      } else if (params.get('account')) {
        setRoute('/account/admin', false);
        const inp = document.getElementById('loanLookupInput');
        if (inp) inp.value = params.get('account');
        void inspectAccount(params.get('account'));
      }
    });
    setInterval(load, 10_000);
    setInterval(updateCountdown, 1_000);
  </script>
</body>
</html>`;
}
