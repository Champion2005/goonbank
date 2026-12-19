export const ACTIVITY_SUBPAGE_HTML = `      <!-- SUBPAGE: PERSONAL ACTIVITY (/account/activity) -->
      <div id="sub-activity" class="account-subpage stack">
        <section id="activityTableCard" class="card">
          <div class="section-head">
            <h2 class="section-title">My Transactions</h2>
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
                <option value="wealth_tax">Wealth Tax</option>
                <option value="interest">Interest</option>
                <option value="seed">Seeds</option>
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
                  <th class="num">Amount</th>
                  <th>Status</th>
                  <th class="num">Time (UTC)</th>
                </tr>
              </thead>
              <tbody id="activityBody">
                <tr><td colspan="4" class="empty">No matching transactions.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="pagination-bar">
            <span id="activityPageInfo" class="muted">0 transactions</span>
            <div class="pagination-controls">
              <button type="button" class="btn ghost" id="activityPrevBtn" disabled>Prev</button>
              <span id="activityPageNum" class="mono">Page 1 / 1</span>
              <button type="button" class="btn ghost" id="activityNextBtn" disabled>Next</button>
            </div>
          </div>
        </section>
      </div>`;

export const ACTIVITY_CLIENT_SCRIPT = `    if (!state.activity) {
      state.activity = {
        page: 1,
        perPage: 25,
        type: 'all',
        total: 0,
        totalPages: 1,
        items: [],
        reqSeq: 0,
      };
    }
    if (!state.adminActivity) {
      state.adminActivity = {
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
      if (type === 'wealth_tax') return 'wealth tax';
      return String(type || '').replace(/_/g, ' ');
    }

    function activityToneClass(type) {
      if (type === 'withdrawal' || type === 'collateral_seizure' || type === 'cross_collateral_seizure' || type === 'wealth_tax' || type === 'defaulted' || type === 'rejected') return 'neg';
      if (type === 'interest' || type === 'borrow' || type === 'bond_buy' || type === 'bond_mature' || type === 'bond_redeem' || type === 'active' || type === 'pending') return 'gold';
      if (type === 'deposit' || type === 'repayment' || type === 'repaid' || type === 'completed' || type === 'credited') return 'pos';
      return 'muted';
    }

    function renderActivityRows(items, includeAccount) {
      if (!Array.isArray(items) || items.length === 0) {
        return '<tr><td colspan="' + (includeAccount ? 5 : 4) + '" class="empty">No matching transactions.</td></tr>';
      }
      return items.map((item) => {
        const label = activityTypeLabel(item.type);
        const sign = item.type === 'withdrawal' || item.type === 'borrow' || item.type === 'bond_buy' || item.type === 'cross_collateral_seizure' || item.type === 'wealth_tax' ? '−' : '+';
        const amtCls = activityToneClass(item.type);
        const statusCls = activityToneClass(item.status);
        return (
          '<tr>' +
            '<td class="mono ' + amtCls + '">' + esc(label) + '</td>' +
            (includeAccount ? '<td class="mono" title="' + esc(item.clodOwner) + '">' + esc(item.displayName || item.clodOwner) + '</td>' : '') +
            '<td class="num ' + amtCls + '">' + sign + fmtNum(item.amount) + '</td>' +
            '<td class="mono ' + statusCls + '" title="' + esc(item.detail || '') + '">' + esc(item.status) + '</td>' +
            '<td class="num muted">' + fmtUtc(item.createdAt) + '</td>' +
          '</tr>'
        );
      }).join('');
    }

    function renderActivityPagination(a, infoId, numId, prevId, nextId) {
      const pageInfo = document.getElementById(infoId);
      const pageNum = document.getElementById(numId);
      const prevBtn = document.getElementById(prevId);
      const nextBtn = document.getElementById(nextId);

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
      if (pageNum) pageNum.textContent = 'Page ' + page + ' / ' + totalPages;
      if (prevBtn) prevBtn.disabled = page <= 1;
      if (nextBtn) nextBtn.disabled = page >= totalPages;
    }

    function renderActivity() {
      const a = state.activity;
      const typeSelect = document.getElementById('activityTypeFilter');
      const perPageSelect = document.getElementById('activityPerPage');
      if (typeSelect && typeSelect.value !== a.type) typeSelect.value = a.type;
      if (perPageSelect && Number(perPageSelect.value) !== a.perPage) perPageSelect.value = String(a.perPage);

      const tbody = document.getElementById('activityBody');
      if (tbody) tbody.innerHTML = renderActivityRows(a.items, false);
      renderActivityPagination(a, 'activityPageInfo', 'activityPageNum', 'activityPrevBtn', 'activityNextBtn');
    }

    function renderAdminActivity() {
      const a = state.adminActivity;
      const typeSelect = document.getElementById('adminActivityTypeFilter');
      const ownerSelect = document.getElementById('adminActivityOwnerFilter');
      const perPageSelect = document.getElementById('adminActivityPerPage');
      if (typeSelect && typeSelect.value !== a.type) typeSelect.value = a.type;
      if (perPageSelect && Number(perPageSelect.value) !== a.perPage) perPageSelect.value = String(a.perPage);

      if (ownerSelect) {
        const people = Array.isArray(a.people) ? a.people : [];
        const hasSelected = a.owner === 'all' || people.some((p) => p.clodOwner === a.owner);
        if (!hasSelected && people.length > 0) a.owner = 'all';
        const opts = ['<option value="all">All people</option>'];
        for (let i = 0; i < people.length; i++) {
          const p = people[i];
          opts.push('<option value="' + esc(p.clodOwner) + '">' + esc(p.displayName || p.clodOwner) + '</option>');
        }
        ownerSelect.innerHTML = opts.join('');
        ownerSelect.value = a.owner;
      }

      const tbody = document.getElementById('adminActivityBody');
      if (tbody) tbody.innerHTML = renderActivityRows(a.items, true);
      renderActivityPagination(a, 'adminActivityPageInfo', 'adminActivityPageNum', 'adminActivityPrevBtn', 'adminActivityNextBtn');
    }

    async function loadActivity() {
      const a = state.activity;
      if (state.data?.auth?.enabled && !state.data?.auth?.authenticated) {
        a.items = [];
        a.total = 0;
        a.page = 1;
        a.totalPages = 1;
        renderActivity();
        return;
      }
      const seq = ++a.reqSeq;
      const params = new URLSearchParams({
        scope: 'mine',
        page: String(a.page),
        perPage: String(a.perPage),
        type: a.type || 'all',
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
        renderActivity();
      } catch {}
    }

    async function loadAdminActivity() {
      const a = state.adminActivity;
      const isAdmin = Boolean(state.data?.auth?.user?.isAdmin || (state.data?.auth && !state.data.auth.enabled));
      if (!isAdmin) return;
      const seq = ++a.reqSeq;
      const params = new URLSearchParams({
        scope: 'all',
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
        renderAdminActivity();
      } catch {}
    }

    function bindActivityEvents() {
      if (activityEventsBound) return;
      activityEventsBound = true;

      document.getElementById('activityTypeFilter')?.addEventListener('change', (e) => {
        state.activity.type = e.target.value || 'all';
        state.activity.page = 1;
        void loadActivity();
      });
      document.getElementById('activityPerPage')?.addEventListener('change', (e) => {
        state.activity.perPage = Number(e.target.value) || 25;
        state.activity.page = 1;
        void loadActivity();
      });
      document.getElementById('activityPrevBtn')?.addEventListener('click', () => {
        if (state.activity.page > 1) {
          state.activity.page -= 1;
          void loadActivity();
        }
      });
      document.getElementById('activityNextBtn')?.addEventListener('click', () => {
        if (state.activity.page < state.activity.totalPages) {
          state.activity.page += 1;
          void loadActivity();
        }
      });

      document.getElementById('adminActivityTypeFilter')?.addEventListener('change', (e) => {
        state.adminActivity.type = e.target.value || 'all';
        state.adminActivity.page = 1;
        void loadAdminActivity();
      });
      document.getElementById('adminActivityOwnerFilter')?.addEventListener('change', (e) => {
        state.adminActivity.owner = e.target.value || 'all';
        state.adminActivity.page = 1;
        void loadAdminActivity();
      });
      document.getElementById('adminActivityPerPage')?.addEventListener('change', (e) => {
        state.adminActivity.perPage = Number(e.target.value) || 25;
        state.adminActivity.page = 1;
        void loadAdminActivity();
      });
      document.getElementById('adminActivityPrevBtn')?.addEventListener('click', () => {
        if (state.adminActivity.page > 1) {
          state.adminActivity.page -= 1;
          void loadAdminActivity();
        }
      });
      document.getElementById('adminActivityNextBtn')?.addEventListener('click', () => {
        if (state.adminActivity.page < state.adminActivity.totalPages) {
          state.adminActivity.page += 1;
          void loadAdminActivity();
        }
      });
    }`;
