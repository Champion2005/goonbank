export const BONDS_SUBPAGE_HTML = `      <!-- SUBPAGE: BONDS (/account/bonds) -->
      <div id="sub-bonds" class="account-subpage stack">
        <section class="card highlight">
          <div class="section-head">
            <h2 class="section-title">Fixed-Rate GoonBank Bonds</h2>
            <a href="/fed" data-route="/fed" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Yield Curve &amp; Fed →</a>
          </div>

          <div class="grid-4" id="bondTenorCards" style="margin-bottom:16px;">
            <div class="empty" style="grid-column:1 / -1;">Loading bond curve...</div>
          </div>

          <form id="buyBondForm" class="bond-ticket">
            <div class="bond-ticket-row">
              <div>
                <label for="bondTermSelect" class="bond-label">Bond Maturity</label>
                <select id="bondTermSelect" class="select" style="width:100%;">
                  <option value="1">1-Day Bond</option>
                  <option value="3">3-Day Bond</option>
                  <option value="7" selected>7-Day Bond</option>
                  <option value="30">30-Day Bond</option>
                </select>
              </div>
              <div>
                <label for="bondAmountInput" class="bond-label">Principal (from unlocked deposits)</label>
                <input type="number" id="bondAmountInput" class="input" min="10" step="any" placeholder="e.g. 25000" required />
              </div>
              <div style="display:flex;align-items:flex-end;gap:6px;">
                <button type="button" class="btn ghost bond-pct-btn" data-pct="0.25">25%</button>
                <button type="button" class="btn ghost bond-pct-btn" data-pct="0.5">50%</button>
                <button type="button" class="btn ghost bond-pct-btn" data-pct="1">Max</button>
                <button type="submit" class="btn" id="buyBondBtn">Lock Bond</button>
              </div>
            </div>

            <div class="grid-4" style="margin-top:12px;margin-bottom:0;">
              <div class="mini-stat"><div class="k">Locked Daily Rate</div><div class="v gold" id="bondPvRate">—</div></div>
              <div class="mini-stat"><div class="k">Buy Spread Fee</div><div class="v muted" id="bondPvFee">—</div></div>
              <div class="mini-stat"><div class="k">Maturity Payout</div><div class="v pos" id="bondPvFace">—</div></div>
              <div class="mini-stat"><div class="k">Net Profit (after fee)</div><div class="v gold" id="bondPvProfit">—</div></div>
            </div>
            <div id="buyBondFeedback" class="inline-status" style="margin-top:10px;"></div>
          </form>
        </section>

        <section id="myBondsCard" class="card">
          <div class="section-head">
            <div>
              <h2 class="section-title">My Bonds Portfolio</h2>
              <p class="muted" style="font-size:12px;margin-top:2px;">
                Hold to maturity for 100% Face Value, or sell early at live Mark-to-Market PV (0.50% 1d/3d · 1.00% 7d · 1.50% 30d spread). Active bonds pay the 1% daily Clod wealth tax above your ¢1M combined threshold (deposits deducted first, then proportionally across active bonds).
              </p>
            </div>
            <span class="mono muted" id="myBondsSummary" style="font-size:12px;">0 active</span>
          </div>
          <div id="redeemBondFeedback" class="inline-status" style="margin-bottom:10px;"></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bond</th>
                  <th class="num">Principal</th>
                  <th class="num">Locked vs Mkt</th>
                  <th class="num">Book / MTM Value</th>
                  <th class="num">Early Buyback</th>
                  <th class="num">Maturity (Face)</th>
                  <th class="num">Action</th>
                </tr>
              </thead>
              <tbody id="myBondsBody">
                <tr><td colspan="7" class="empty">No bonds yet. Lock a fixed-rate bond above to start.</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>`;

export const BONDS_CLIENT_SCRIPT = `    let bondsEventsBound = false;

    function updateBondPreview() {
      const data = state.fed.data;
      const cur = data?.current;
      const term = Number(document.getElementById('bondTermSelect')?.value || state.fed.selectedTerm || 7);
      const amt = Number(document.getElementById('bondAmountInput')?.value || 0);
      const pt = cur?.curve?.find((c) => c.termDays === term);

      const rateEl = document.getElementById('bondPvRate');
      const feeEl = document.getElementById('bondPvFee');
      const faceEl = document.getElementById('bondPvFace');
      const profEl = document.getElementById('bondPvProfit');

      const buySpreads = { 1: 25, 3: 35, 7: 50, 30: 100 };
      const spreadBps = data.bondRules?.buySpreadsBps?.[term + 'd'] ?? buySpreads[term] ?? 25;

      if (!pt) return;
      if (rateEl) rateEl.textContent = fedFmtPct2(pt.dailyRateBps) + ' / day';
      if (amt >= 10) {
        const fee = Math.round(amt * (spreadBps / 10000) * 100) / 100;
        const netPrin = Math.max(0, Math.round((amt - fee) * 100) / 100);
        const face = Math.round(netPrin * Math.pow(1 + pt.dailyRateBps / 10000, term) * 100) / 100;
        const profit = Math.round((face - amt) * 100) / 100;
        if (feeEl) feeEl.textContent = fmtNum(fee) + ' (' + (spreadBps / 100).toFixed(2) + '%)';
        if (faceEl) faceEl.textContent = fmtNum(face);
        if (profEl) profEl.textContent = (profit >= 0 ? '+' : '−') + fmtNum(Math.abs(profit)) + ' (' + fmtNum((profit / amt) * 100) + '%)';
      } else {
        if (feeEl) feeEl.textContent = (spreadBps / 100).toFixed(2) + '%';
        if (faceEl) faceEl.textContent = '—';
        if (profEl) profEl.textContent = '+' + fmtNum(pt.totalReturnPct) + '% gross';
      }
    }

    function renderBondsPage(data) {
      if (!data || !data.current) return;
      const cur = data.current;

      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

      const cardsEl = document.getElementById('bondTenorCards');
      if (cardsEl && Array.isArray(cur.curve)) {
        const quotas = data.quotas || null;
        const buySpreads = { 1: 25, 3: 35, 7: 50, 30: 100 };
        cardsEl.innerHTML = cur.curve.map((pt) => {
          const isSel = Number(state.fed.selectedTerm) === pt.termDays;
          const tq = quotas?.terms?.find((t) => t.termDays === pt.termDays) || null;
          const spBps = tq ? tq.buySpreadBps : (buySpreads[pt.termDays] ?? 25);
          const quotaText = quotas?.paused
            ? 'Paused (<115%)'
            : (tq ? ('Left: ' + fmtNum(tq.principalRemaining) + ' CC') : ('Buy fee: ' + (spBps / 100).toFixed(2) + '%'));
          return (
            '<button type="button" class="bond-tenor-card ' + (isSel ? 'is-selected' : '') + '" data-term="' + pt.termDays + '">' +
              '<div class="bond-tenor-head">' +
                '<span class="bond-tenor-name">' + pt.termDays + '-Day Bond</span>' +
              '</div>' +
              '<div class="bond-tenor-rate">' + fedFmtPct2(pt.dailyRateBps) + '<span>/day</span></div>' +
              '<div class="bond-tenor-meta">' +
                '<span class="pos">+' + fmtNum(pt.totalReturnPct) + '% gross</span>' +
                '<span class="muted">Fee ' + (spBps / 100).toFixed(2) + '% · ' + esc(quotaText) + '</span>' +
              '</div>' +
            '</button>'
          );
        }).join('');
      }

      updateBondPreview();

      const myBody = document.getElementById('myBondsBody');
      const myBonds = Array.isArray(data.myBonds) ? data.myBonds : [];
      const activeCount = myBonds.filter((b) => b.status === 'active').length;
      setTxt('myBondsSummary', activeCount + ' active · ' + myBonds.length + ' total');

      if (myBody) {
        if (myBonds.length === 0) {
          myBody.innerHTML = '<tr><td colspan="7" class="empty">No bonds yet. Lock a fixed-rate bond above to start.</td></tr>';
        } else {
          myBody.innerHTML = myBonds.map((b) => {
            const v = b.valuation;
            if (b.status !== 'active') {
              const pnl = (b.settlementPayout ?? b.faceValue) - b.principal;
              const statusCls = b.status === 'matured' ? 'pos' : 'gold';
              return (
                '<tr>' +
                  '<td class="mono"><strong>#' + b.id + '</strong> · ' + b.termDays + 'd <span class="' + statusCls + '" style="font-size:11px;margin-left:4px;">' + esc(b.status.replace('_', ' ')) + '</span></td>' +
                  '<td class="num">' + fmtNum(b.principal) + '</td>' +
                  '<td class="num muted">' + fedFmtPct2(b.lockedDailyRateBps) + '/d</td>' +
                  '<td class="num muted">' + (b.settlementMarketRateBps ? 'Sold @ ' + fedFmtPct2(b.settlementMarketRateBps) + '/d' : 'Matured') + '</td>' +
                  '<td class="num ' + (pnl >= 0 ? 'pos' : 'neg') + '"><strong>' + fmtNum(b.settlementPayout ?? b.faceValue) + '</strong><div class="muted" style="font-size:11px;">' + (pnl >= 0 ? '+' : '−') + fmtNum(Math.abs(pnl)) + '</div></td>' +
                  '<td class="num muted">' + fmtUtc(b.settledAt) + '</td>' +
                  '<td class="num muted">Settled</td>' +
                '</tr>'
              );
            }

            const msLeft = Math.max(0, new Date(b.maturityAt).getTime() - Date.now());
            const deltaCls = v.rateDeltaBps > 0 ? 'pos' : v.rateDeltaBps < 0 ? 'neg' : 'muted';
            const rateGainCls = v.rateGainPnl > 0 ? 'pos' : v.rateGainPnl < 0 ? 'neg' : 'muted';
            const netPnlCls = v.netPnlIfSoldNow >= 0 ? 'pos' : 'neg';
            const wtDed = Number(b.wealthTaxDeducted || 0);
            const wtSub = wtDed > 0 ? '<div class="neg" style="font-size:11px;">Tax −' + fmtNum(wtDed) + '</div>' : '';
            return (
              '<tr>' +
                '<td class="mono"><strong>#' + b.id + '</strong> · ' + b.termDays + 'd<div class="muted" style="font-size:11px;">' + fmtDuration(msLeft) + ' left (' + v.progressPct + '%)</div></td>' +
                '<td class="num">' + fmtNum(b.principal) + wtSub + '</td>' +
                '<td class="num"><strong>' + fedFmtPct2(b.lockedDailyRateBps) + '</strong><div class="' + deltaCls + '" style="font-size:11px;">Mkt ' + fedFmtPct2(v.marketDiscountRateBps) + ' (' + fedFmtBpsSigned(v.rateDeltaBps) + ')</div></td>' +
                '<td class="num"><div>' + fmtNum(v.fairMarkToMarket) + '</div><div class="' + rateGainCls + '" style="font-size:11px;">Book ' + fmtNum(v.bookValue) + ' (' + (v.rateGainPnl >= 0 ? '+' : '−') + fmtNum(Math.abs(v.rateGainPnl)) + ' rate)</div></td>' +
                '<td class="num ' + netPnlCls + '"><strong>' + fmtNum(v.netBuybackPayout) + '</strong><div style="font-size:11px;">' + (v.netPnlIfSoldNow >= 0 ? '+' : '−') + fmtNum(Math.abs(v.netPnlIfSoldNow)) + ' (' + (v.netPnlPctIfSoldNow >= 0 ? '+' : '') + v.netPnlPctIfSoldNow + '%)</div></td>' +
                '<td class="num gold"><strong>' + fmtNum(b.faceValue) + '</strong><div class="muted" style="font-size:11px;">' + fmtUtc(b.maturityAt) + '</div></td>' +
                '<td class="num"><button type="button" class="btn ghost redeem-bond-btn" data-bond-id="' + b.id + '" data-payout="' + v.netBuybackPayout + '" data-face="' + b.faceValue + '">Sell Early</button></td>' +
              '</tr>'
            );
          }).join('');
        }
      }
    }

    function bindBondsEvents() {
      if (bondsEventsBound) return;
      bondsEventsBound = true;

      document.getElementById('bondTenorCards')?.addEventListener('click', (e) => {
        const card = e.target.closest('.bond-tenor-card');
        if (!card) return;
        const term = Number(card.dataset.term);
        if (!term) return;
        state.fed.selectedTerm = term;
        const sel = document.getElementById('bondTermSelect');
        if (sel) sel.value = String(term);
        document.querySelectorAll('.bond-tenor-card').forEach((el) => {
          el.classList.toggle('is-selected', Number(el.dataset.term) === term);
        });
        updateBondPreview();
      });

      document.getElementById('bondTermSelect')?.addEventListener('change', (e) => {
        state.fed.selectedTerm = Number(e.target.value) || 7;
        document.querySelectorAll('.bond-tenor-card').forEach((el) => {
          el.classList.toggle('is-selected', Number(el.dataset.term) === state.fed.selectedTerm);
        });
        updateBondPreview();
      });

      document.getElementById('bondAmountInput')?.addEventListener('input', updateBondPreview);

      document.querySelectorAll('.bond-pct-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const avail = state.fed.data?.myBalance?.withdrawable ?? state.data?.me?.account?.withdrawable ?? 0;
          const pct = Number(btn.dataset.pct) || 0;
          const val = Math.floor(avail * pct * 100) / 100;
          const inp = document.getElementById('bondAmountInput');
          if (inp && val > 0) {
            inp.value = String(val);
            updateBondPreview();
          }
        });
      });

      document.getElementById('buyBondForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('buyBondBtn');
        const termDays = Number(document.getElementById('bondTermSelect').value);
        const amount = Number(document.getElementById('bondAmountInput').value);
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/bonds/buy', { termDays, amount });
          document.getElementById('bondAmountInput').value = '';
          showInlineStatus(
            'buyBondFeedback',
            'Locked ' + res.bond.termDays + 'd GoonBank Bond #' + res.bond.id + ' (' + fmtNum(res.bond.principal) + ' @ ' + fedFmtPct2(res.bond.lockedDailyRateBps) + '/d → ' + fmtNum(res.bond.faceValue) + ' at maturity).',
            'ok',
          );
          await Promise.all([loadFed(), load()]);
        } catch (err) {
          showInlineStatus('buyBondFeedback', err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });

      document.getElementById('myBondsBody')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('.redeem-bond-btn');
        if (!btn) return;
        const bondId = Number(btn.dataset.bondId);
        const payout = Number(btn.dataset.payout);
        const face = Number(btn.dataset.face);
        if (!window.confirm('Sell GoonBank Bond #' + bondId + ' early to GoonBank for ~' + fmtNum(payout) + ' ClodCoins (vs ' + fmtNum(face) + ' at maturity)?')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/bonds/' + bondId + '/redeem');
          showInlineStatus(
            'redeemBondFeedback',
            'Sold GoonBank Bond #' + bondId + ' back to GoonBank for ' + fmtNum(res.payout) + ' ClodCoins.',
            'ok',
          );
          await Promise.all([loadFed(), load()]);
        } catch (err) {
          showInlineStatus('redeemBondFeedback', err.message, 'error');
          btn.disabled = false;
        }
      });
    }

    bindBondsEvents();`;
