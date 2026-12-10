export const ACTIVITY_PAGE_HTML = `    <!-- PAGE 3: ACTIVITY -->
    <main id="page-activity" class="page">
      <div class="stack">
        <section id="activityAuthGate" class="card gate-card hidden">
          <h2 class="section-title">Transaction History is Private</h2>
          <p>Sign in with Discord to view your deposits, withdrawals, and loan repayments.</p>
          <div class="gate-actions">
            <a href="https://discord.gg/DKbT7mYXW" target="_blank" rel="noopener noreferrer" class="btn">Join Doom Core Discord ↗</a>
            <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
          </div>
        </section>

        <section id="activityTableCard" class="card hidden">
          <div class="section-head">
            <h2 class="section-title" id="activityTitle">Transactions</h2>
            <div class="filter-bar">
              <select id="activityTypeFilter" class="select" aria-label="Filter by type">
                <option value="all" selected>All types</option>
                <option value="deposit">Deposits</option>
                <option value="withdrawal">Withdrawals</option>
                <option value="borrow">Loan: Borrow</option>
                <option value="repayment">Loan: Repayment</option>
                <option value="collateral_seizure">Collateral Seizure</option>
                <option value="bond_buy">GoonBank Bond: Buy</option>
                <option value="bond_mature">GoonBank Bond: Matured</option>
                <option value="bond_redeem">GoonBank Bond: Early Sell</option>
                <option value="cross_collateral_seizure">Cross-Collateral Seizure</option>
                <option value="interest">Interest</option>
                <option value="seed">Seeds</option>
              </select>
              <select id="activityOwnerFilter" class="select" aria-label="Filter by person">
                <option value="all" selected>All people</option>
              </select>
              <select id="activityPerPage" class="select" aria-label="Records per page">
                <option value="10">10 / page</option>
                <option value="25" selected>25 / page</option>
                <option value="100">100 / page</option>
              </select>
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
                <tr><td colspan="5" class="empty">No matching transactions.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="pagination-bar">
            <span id="activityPageInfo" class="muted">Showing 0 of 0</span>
            <div class="pagination-controls">
              <button type="button" class="btn ghost" id="activityPrevBtn" disabled>Prev</button>
              <span id="activityPageNum" class="mono">Page 1 / 1</span>
              <button type="button" class="btn ghost" id="activityNextBtn" disabled>Next</button>
            </div>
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
                  <th class="num">Federal Reserve Rate</th>
                  <th class="num">Total Paid</th>
                  <th class="num">Executed (UTC)</th>
                </tr>
              </thead>
              <tbody id="interestRunsBody">
                <tr><td colspan="4" class="empty">No interest runs yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>`;

export const ACTIVITY_CLIENT_SCRIPT = `    if (!state.activity) {
      state.activity = {
        page: 1,
        perPage: 25,
        type: 'all',
        owner: 'all',
        total: 0,
        totalPages: 1,
        items: [],
        people: [],
        reqSeq: 0,
      };
    }

    let activityEventsBound = false;

    function activityTypeLabel(type) {
      if (type === 'borrow') return 'borrow';
      if (type === 'repayment') return 'repayment';
      if (type === 'collateral_seizure') return 'collateral seizure';
      if (type === 'bond_buy') return 'bond buy';
      if (type === 'bond_mature') return 'bond mature';
      if (type === 'bond_redeem') return 'bond sell';
      if (type === 'cross_collateral_seizure') return 'xc seizure';
      return String(type || '').replace(/_/g, ' ');
    }

    function renderActivity() {
      const a = state.activity;
      const ownerSelect = document.getElementById('activityOwnerFilter');
      const typeSelect = document.getElementById('activityTypeFilter');
      const perPageSelect = document.getElementById('activityPerPage');

      if (typeSelect && typeSelect.value !== a.type) {
        typeSelect.value = a.type;
      }
      if (perPageSelect && Number(perPageSelect.value) !== a.perPage) {
        perPageSelect.value = String(a.perPage);
      }

      if (ownerSelect) {
        const isNonAdmin = Boolean(
          state.data?.auth?.enabled &&
          state.data?.auth?.authenticated &&
          !state.data?.auth?.user?.isAdmin
        );
        ownerSelect.classList.toggle('hidden', isNonAdmin);
        if (!isNonAdmin) {
          const people = Array.isArray(a.people) ? a.people : [];
          const hasSelected = a.owner === 'all' || people.some((p) => p.clodOwner === a.owner);
          if (!hasSelected && people.length > 0) {
            a.owner = 'all';
          }
          const opts = ['<option value="all">All people</option>'];
          for (let i = 0; i < people.length; i++) {
            const p = people[i];
            opts.push('<option value="' + esc(p.clodOwner) + '">' + esc(p.displayName || p.clodOwner) + '</option>');
          }
          if (!hasSelected && people.length === 0 && a.owner !== 'all') {
            a.owner = 'all';
          }
          ownerSelect.innerHTML = opts.join('');
          ownerSelect.value = a.owner;
        }
      }

      const tbody = document.getElementById('activityBody');
      if (tbody) {
        const items = Array.isArray(a.items) ? a.items : [];
        if (items.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" class="empty">No matching transactions.</td></tr>';
        } else {
          tbody.innerHTML = items.map((item) => {
            const label = activityTypeLabel(item.type);
            const sign = item.type === 'withdrawal' || item.type === 'borrow' || item.type === 'bond_buy' || item.type === 'cross_collateral_seizure' ? '−' : '+';
            const cls = item.type === 'withdrawal' || item.type === 'collateral_seizure' || item.type === 'cross_collateral_seizure'
              ? 'neg'
              : item.type === 'interest' || item.type === 'borrow' || item.type === 'bond_buy' || item.type === 'bond_mature' || item.type === 'bond_redeem'
                ? 'gold'
                : item.type === 'seed'
                  ? ''
                  : 'pos';
            const numCls = cls ? 'num ' + cls : 'num';
            return (
              '<tr>' +
                '<td><span class="tag ' + esc(item.type) + '">' + esc(label) + '</span></td>' +
                '<td class="mono" title="' + esc(item.clodOwner) + '">' + esc(item.displayName || item.clodOwner) + '</td>' +
                '<td class="' + numCls + '">' + sign + fmtNum(item.amount) + '</td>' +
                '<td><span class="tag ' + esc(item.status) + '" title="' + esc(item.detail || '') + '">' + esc(item.status) + '</span></td>' +
                '<td class="num muted">' + fmtUtc(item.createdAt) + '</td>' +
              '</tr>'
            );
          }).join('');
        }
      }

      const pageInfo = document.getElementById('activityPageInfo');
      const pageNum = document.getElementById('activityPageNum');
      const prevBtn = document.getElementById('activityPrevBtn');
      const nextBtn = document.getElementById('activityNextBtn');

      const total = Number(a.total) || 0;
      const totalPages = Math.max(1, Number(a.totalPages) || 1);
      const page = Math.min(Math.max(1, Number(a.page) || 1), totalPages);
      const perPage = Number(a.perPage) || 25;
      const itemCount = Array.isArray(a.items) ? a.items.length : 0;

      if (pageInfo) {
        if (total === 0 || itemCount === 0) {
          pageInfo.textContent = '0 transactions';
        } else {
          const start = (page - 1) * perPage + 1;
          const end = Math.min(total, start + itemCount - 1);
          pageInfo.textContent = 'Showing ' + fmtNum(start) + '–' + fmtNum(end) + ' of ' + fmtNum(total);
        }
      }
      if (pageNum) {
        pageNum.textContent = 'Page ' + page + ' / ' + totalPages;
      }
      if (prevBtn) {
        prevBtn.disabled = page <= 1;
      }
      if (nextBtn) {
        nextBtn.disabled = page >= totalPages;
      }
    }

    async function loadActivity() {
      const a = state.activity;
      if (state.data?.auth?.enabled && !state.data?.auth?.authenticated) {
        a.items = [];
        a.people = [];
        a.total = 0;
        a.page = 1;
        a.totalPages = 1;
        renderActivity();
        return;
      }

      const seq = ++a.reqSeq;
      const params = new URLSearchParams({
        page: String(a.page),
        perPage: String(a.perPage),
        type: a.type || 'all',
        owner: a.owner || 'all',
      });

      try {
        const res = await fetch('/api/activity?' + params.toString(), { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== a.reqSeq) return;
        a.page = Number(data.page) || 1;
        a.perPage = Number(data.perPage) || a.perPage;
        a.total = Number(data.total) || 0;
        a.totalPages = Math.max(1, Number(data.totalPages) || 1);
        a.items = Array.isArray(data.items) ? data.items : [];
        a.people = Array.isArray(data.people) ? data.people : [];
        renderActivity();
      } catch {
        // Ignore transient fetch errors during background refresh
      }
    }

    function bindActivityEvents() {
      if (activityEventsBound) return;
      activityEventsBound = true;

      const typeSelect = document.getElementById('activityTypeFilter');
      if (typeSelect) {
        typeSelect.addEventListener('change', (e) => {
          state.activity.type = e.target.value || 'all';
          state.activity.page = 1;
          void loadActivity();
        });
      }

      const ownerSelect = document.getElementById('activityOwnerFilter');
      if (ownerSelect) {
        ownerSelect.addEventListener('change', (e) => {
          state.activity.owner = e.target.value || 'all';
          state.activity.page = 1;
          void loadActivity();
        });
      }

      const perPageSelect = document.getElementById('activityPerPage');
      if (perPageSelect) {
        perPageSelect.addEventListener('change', (e) => {
          state.activity.perPage = Number(e.target.value) || 25;
          state.activity.page = 1;
          void loadActivity();
        });
      }

      const prevBtn = document.getElementById('activityPrevBtn');
      if (prevBtn) {
        prevBtn.addEventListener('click', () => {
          if (state.activity.page > 1) {
            state.activity.page -= 1;
            void loadActivity();
          }
        });
      }

      const nextBtn = document.getElementById('activityNextBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          if (state.activity.page < state.activity.totalPages) {
            state.activity.page += 1;
            void loadActivity();
          }
        });
      }
    }`;
