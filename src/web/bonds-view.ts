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
                <label for="bondAmountInput" class="bond-label">Principal</label>
                <input type="text" inputmode="decimal" data-comma-num="1" id="bondAmountInput" class="input" placeholder="25,000" autocomplete="off" required />
              </div>
              <div style="display:flex;align-items:flex-end;gap:6px;">
                <button type="button" class="btn ghost bond-pct-btn" data-pct="0.25">25%</button>
                <button type="button" class="btn ghost bond-pct-btn" data-pct="0.5">50%</button>
                <button type="button" class="btn ghost bond-pct-btn" data-pct="1">Max</button>
                <button type="submit" class="btn" id="buyBondBtn">Lock Bond</button>
              </div>
            </div>

            <div class="grid-3" style="margin-top:12px;margin-bottom:0;">
              <div class="mini-stat"><div class="k">Maturity Payout</div><div class="v pos" id="bondPvFace">—</div></div>
              <div class="mini-stat"><div class="k">Net Profit</div><div class="v gold" id="bondPvProfit">—</div></div>
              <div class="mini-stat"><div class="k">Buy Fee</div><div class="v muted" id="bondPvFee">—</div></div>
            </div>
            <div id="buyBondFeedback" class="inline-status" style="margin-top:10px;"></div>
          </form>
        </section>

        <section id="myBondsCard" class="card">
          <div class="section-head">
            <div>
              <h2 class="section-title">My Bonds Portfolio</h2>
              <p class="muted" style="font-size:12px;margin-top:2px;">
                Hold to maturity for full payout, or sell early anytime at a 0.50%–1.50% spread. Active bonds count toward Clod&rsquo;s 1% daily wealth tax above ¢1,000,000.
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
                  <th class="num">Locked Rate</th>
                  <th class="num">Sell Now</th>
                  <th class="num">At Maturity</th>
                  <th class="num">Action</th>
                </tr>
              </thead>
              <tbody id="myBondsBody">
                <tr><td colspan="6" class="empty">No bonds yet. Lock a fixed-rate bond above to start.</td></tr>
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
      const amt = parseNumInput(document.getElementById('bondAmountInput')?.value || '');
      const pt = cur?.curve?.find((c) => c.termDays === term);

      const feeEl = document.getElementById('bondPvFee');
      const faceEl = document.getElementById('bondPvFace');
      const profEl = document.getElementById('bondPvProfit');

      const buySpreads = { 1: 25, 3: 35, 7: 50, 30: 100 };
      const spreadBps = data?.bondRules?.buySpreadsBps?.[term + 'd'] ?? buySpreads[term] ?? 25;

      if (!pt) return;
      if (Number.isFinite(amt) && amt >= 10) {
        const fee = Math.round(amt * (spreadBps / 10000) * 100) / 100;
        const netPrin = Math.max(0, Math.round((amt - fee) * 100) / 100);
        const face = Math.round(netPrin * Math.pow(1 + pt.dailyRateBps / 10000, term) * 100) / 100;
        const profit = Math.round((face - amt) * 100) / 100;
        if (feeEl) feeEl.textContent = fmtNum(fee) + ' · ' + (spreadBps / 100).toFixed(2) + '%';
        if (faceEl) faceEl.textContent = fmtNum(face);
        if (profEl) profEl.textContent = (profit >= 0 ? '+' : '−') + fmtNum(Math.abs(profit)) + ' · ' + (profit >= 0 ? '+' : '−') + fmtNum(Math.abs((profit / amt) * 100)) + '%';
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
            ? 'Paused'
            : (tq && tq.principalLimit > 0 && tq.principalRemaining < tq.principalLimit * 0.25)
              ? ('Left ' + fmtNum(tq.principalRemaining) + ' CC')
              : ('Fee ' + (spBps / 100).toFixed(2) + '%');
          return (
            '<button type="button" class="bond-tenor-card ' + (isSel ? 'is-selected' : '') + '" data-term="' + pt.termDays + '">' +
              '<div class="bond-tenor-head">' +
                '<span class="bond-tenor-name">' + pt.termDays + '-Day Bond</span>' +
              '</div>' +
              '<div class="bond-tenor-rate">' + fedFmtPct2(pt.dailyRateBps) + '<span>/day</span></div>' +
              '<div class="bond-tenor-meta">' +
                '<span class="pos">+' + fmtNum(pt.totalReturnPct) + '% gross</span>' +
                '<span class="muted">' + esc(quotaText) + '</span>' +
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
          myBody.innerHTML = '<tr><td colspan="6" class="empty">No bonds yet. Lock a fixed-rate bond above to start.</td></tr>';
        } else {
          myBody.innerHTML = myBonds.map((b) => {
            const v = b.valuation;
            if (b.status !== 'active') {
              const pnl = (b.settlementPayout ?? b.faceValue) - b.principal;
              const statusCls = b.status === 'matured' ? 'pos' : 'gold';
              return (
                '<tr>' +
                  '<td class="mono"><strong>#' + b.id + '</strong> · ' + b.termDays + 'd<div class="' + statusCls + '" style="font-size:11px;">' + esc(b.status.replace('_', ' ')) + '</div></td>' +
                  '<td class="num">' + fmtNum(b.principal) + '</td>' +
                  '<td class="num muted">' + fedFmtPct2(b.lockedDailyRateBps) + '/d</td>' +
                  '<td class="num ' + (pnl >= 0 ? 'pos' : 'neg') + '"><strong>' + fmtNum(b.settlementPayout ?? b.faceValue) + '</strong><div class="muted" style="font-size:11px;">' + (pnl >= 0 ? '+' : '−') + fmtNum(Math.abs(pnl)) + '</div></td>' +
                  '<td class="num muted">' + fmtUtc(b.settledAt) + '</td>' +
                  '<td class="num muted">Settled</td>' +
                '</tr>'
              );
            }

            const msLeft = Math.max(0, new Date(b.maturityAt).getTime() - Date.now());
            const netPnlCls = v.netPnlIfSoldNow >= 0 ? 'pos' : 'neg';
            const wtDed = Number(b.wealthTaxDeducted || 0);
            const wtSub = wtDed > 0 ? '<div class="neg" style="font-size:11px;">Tax −' + fmtNum(wtDed) + '</div>' : '';
            const mtmTip = 'Market discount ' + fedFmtPct2(v.marketDiscountRateBps) + '/d · Book ' + fmtNum(v.bookValue) + ' · MTM ' + fmtNum(v.fairMarkToMarket);
            return (
              '<tr>' +
                '<td class="mono"><strong>#' + b.id + '</strong> · ' + b.termDays + 'd<div class="muted" style="font-size:11px;">' + fmtDuration(msLeft) + ' left · ' + v.progressPct + '%</div></td>' +
                '<td class="num">' + fmtNum(b.principal) + wtSub + '</td>' +
                '<td class="num" title="' + esc(mtmTip) + '">' + fedFmtPct2(b.lockedDailyRateBps) + '/d</td>' +
                '<td class="num ' + netPnlCls + '" title="' + esc(mtmTip) + '"><strong>' + fmtNum(v.netBuybackPayout) + '</strong><div style="font-size:11px;">' + (v.netPnlIfSoldNow >= 0 ? '+' : '−') + fmtNum(Math.abs(v.netPnlIfSoldNow)) + ' · ' + (v.netPnlPctIfSoldNow >= 0 ? '+' : '') + v.netPnlPctIfSoldNow + '%</div></td>' +
                '<td class="num gold"><strong>' + fmtNum(b.faceValue) + '</strong><div class="muted" style="font-size:11px;">' + fmtUtc(b.maturityAt) + '</div></td>' +
                '<td class="num"><button type="button" class="btn ghost redeem-bond-btn" data-bond-id="' + b.id + '" data-payout="' + v.netBuybackPayout + '" data-face="' + b.faceValue + '" data-mkt="' + esc(fedFmtPct2(v.marketDiscountRateBps)) + '">Sell Early</button></td>' +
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
            inp.value = formatNumForInput(val);
            updateBondPreview();
          }
        });
      });

      document.getElementById('buyBondForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('buyBondBtn');
        const termDays = Number(document.getElementById('bondTermSelect').value);
        const amount = parseNumInput(document.getElementById('bondAmountInput').value);
        if (!Number.isFinite(amount) || amount < 10) {
          showInlineStatus('buyBondFeedback', 'Enter at least 10 CC to lock a bond.', 'error');
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/bonds/buy', { termDays, amount });
          document.getElementById('bondAmountInput').value = '';
          showInlineStatus(
            'buyBondFeedback',
            'Locked ' + res.bond.termDays + 'd GoonBank Bond #' + res.bond.id + ' · ' + fmtNum(res.bond.principal) + ' at ' + fedFmtPct2(res.bond.lockedDailyRateBps) + '/d → ' + fmtNum(res.bond.faceValue) + ' at maturity.',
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
        const mkt = btn.dataset.mkt || '';
        const rateNote = mkt ? ' Market discount rate: ' + mkt + '/d.' : '';
        if (!window.confirm('Sell GoonBank Bond #' + bondId + ' early for ~' + fmtNum(payout) + ' CC instead of ' + fmtNum(face) + ' CC at maturity?' + rateNote)) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/bonds/' + bondId + '/redeem');
          showInlineStatus(
            'redeemBondFeedback',
            'Sold GoonBank Bond #' + bondId + ' back to GoonBank for ' + fmtNum(res.payout) + ' CC.',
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
