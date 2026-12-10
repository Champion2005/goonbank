export const FED_PAGE_HTML = `    <!-- PAGE: GOONFED & GOONBONDS -->
    <main id="page-fed" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">Goon<em>Fed</em> &amp; Goon<em>Bonds</em></h1>
        <span class="mono muted" id="fedDecisionDate" style="font-size:12px;">Syncing daily policy...</span>
      </div>

      <!-- GoonFed Policy Hero -->
      <section class="card highlight" style="margin-bottom:20px;">
        <div class="section-head">
          <span class="score-brand">Goon<em>Fed</em> <span class="muted" style="font-family:var(--font-sans);font-size:0.85rem;font-weight:400;">Daily Monetary Policy</span></span>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="tag balanced" id="fedStanceTag">neutral</span>
            <span class="tag" id="fedCurveTag">normal curve</span>
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:16px;">
          <div class="mini-stat">
            <div class="k">Today&rsquo;s Savings Rate (Official)</div>
            <div class="v gold" id="fedCurrentRate" style="font-size:1.45rem;">1.00% / day</div>
          </div>
          <div class="mini-stat">
            <div class="k">Live Next-Day Projection</div>
            <div class="v" id="fedProjectedRate" style="font-size:1.45rem;">1.00% / day</div>
          </div>
          <div class="mini-stat">
            <div class="k">Active GoonBonds TVL</div>
            <div class="v" id="fedBondTvl" style="font-size:1.45rem;">0</div>
          </div>
        </div>

        <p id="fedRationale" class="muted" style="font-size:13px;margin-bottom:16px;">Driven daily by GoonBank Research telemetry (issuance, bank share, velocity, and credit utilization).</p>

        <div class="grid-4" style="margin-bottom:18px;">
          <div class="mini-stat">
            <div class="k">Inflation / Issuance</div>
            <div class="v" id="fedDriverInfl">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Bank Share / Hoarding</div>
            <div class="v" id="fedDriverHoard">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Economy Velocity</div>
            <div class="v" id="fedDriverVel">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Credit &amp; Reserve Guard</div>
            <div class="v" id="fedDriverCred">0 bps</div>
          </div>
        </div>

        <div class="fed-curve-wrap">
          <div class="section-head" style="margin-bottom:8px;">
            <span class="mono muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.08em;">GoonBond Yield Curve (1D · 3D · 7D · 30D)</span>
            <div class="flow-legend">
              <span class="flow-legend-item"><span class="flow-swatch out"></span>Today&rsquo;s Locked Curve</span>
              <span class="flow-legend-item"><span class="flow-swatch proj"></span>Live Next Projection</span>
            </div>
          </div>
          <svg id="fedCurveSvg" viewBox="0 0 640 180" class="fed-curve-svg" role="img" aria-label="GoonBond Yield Curve"></svg>
        </div>
      </section>

      <!-- GoonBonds Market (1d, 3d, 7d, 30d Fixed-Rate) -->
      <section class="card highlight" style="margin-bottom:20px;">
        <div class="section-head">
          <span class="score-brand">Goon<em>Bonds</em> <span class="muted" style="font-family:var(--font-sans);font-size:0.85rem;font-weight:400;">Fixed-Rate Market</span></span>
          <span class="mono gold" id="bondUnlockedLabel">Unlocked balance: —</span>
        </div>

        <div class="grid-4" id="bondTenorCards" style="margin-bottom:18px;">
          <div class="empty" style="grid-column:1 / -1;">Loading bond curve...</div>
        </div>

        <!-- Logged-out Bond Gate -->
        <div id="bondsAuthGate" class="gate-card hidden" style="padding:18px 0 4px;">
          <p style="margin-bottom:12px;">Sign in with Discord to lock fixed-rate GoonBonds or sell active bonds early at live mark-to-market yield.</p>
          <div class="gate-actions">
            <a href="https://discord.gg/DKbT7mYXW" target="_blank" rel="noopener noreferrer" class="btn">Join Doom Core Discord ↗</a>
            <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
          </div>
        </div>

        <!-- Authenticated Buy Bond Ticket -->
        <form id="buyBondForm" class="bond-ticket hidden">
          <div class="bond-ticket-row">
            <div>
              <label for="bondTermSelect" class="bond-label">Bond Maturity</label>
              <select id="bondTermSelect" class="select" style="width:100%;">
                <option value="1">1-Day GoonBond</option>
                <option value="3">3-Day GoonBond</option>
                <option value="7" selected>7-Day GoonBond</option>
                <option value="30">30-Day GoonBond</option>
              </select>
            </div>
            <div>
              <label for="bondAmountInput" class="bond-label">Principal (from GoonBank deposits)</label>
              <input type="number" id="bondAmountInput" class="input" min="10" step="any" placeholder="e.g. 25000" required />
            </div>
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <button type="button" class="btn ghost bond-pct-btn" data-pct="0.25">25%</button>
              <button type="button" class="btn ghost bond-pct-btn" data-pct="0.5">50%</button>
              <button type="button" class="btn ghost bond-pct-btn" data-pct="1">Max</button>
              <button type="submit" class="btn" id="buyBondBtn">Lock GoonBond</button>
            </div>
          </div>

          <div class="grid-4" style="margin-top:12px;margin-bottom:0;">
            <div class="mini-stat"><div class="k">Locked Daily Rate</div><div class="v gold" id="bondPvRate">—</div></div>
            <div class="mini-stat"><div class="k">Maturity Payout (Face)</div><div class="v pos" id="bondPvFace">—</div></div>
            <div class="mini-stat"><div class="k">Fixed Profit at Maturity</div><div class="v gold" id="bondPvProfit">—</div></div>
            <div class="mini-stat"><div class="k">GoonScore™ Bonus</div><div class="v" id="bondPvScore">Hold ≥3d to earn</div></div>
          </div>
          <div id="buyBondFeedback" class="inline-status" style="margin-top:10px;"></div>
        </form>
      </section>

      <!-- Active & Historical GoonBonds Portfolio (Mark-to-Market Buyback) -->
      <section id="myBondsCard" class="card hidden" style="margin-bottom:20px;">
        <div class="section-head">
          <div>
            <h2 class="section-title">My Goon<em>Bonds</em> Portfolio</h2>
            <p class="muted" style="font-size:12px;margin-top:2px;">
              Hold to maturity for 100% Face Value, or <strong>Sell Early</strong> back to GoonBank at live Mark-to-Market PV (0.50% exit spread). When GoonFed cuts rates, your locked bonds rise in resale value!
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
              <tr><td colspan="7" class="empty">No GoonBonds yet. Lock a fixed-rate bond above to play the yield curve.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- GoonFed Daily Rate Decision History -->
      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Goon<em>Fed</em> Daily Policy History</h2>
          <span class="mono muted" style="font-size:12px;">Published daily at 12:00 AM ET</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date (ET)</th>
                <th>Stance</th>
                <th class="num">Savings / d</th>
                <th class="num">1D Bond</th>
                <th class="num">3D Bond</th>
                <th class="num">7D Bond</th>
                <th class="num">30D Bond</th>
                <th>Curve</th>
              </tr>
            </thead>
            <tbody id="fedHistoryBody">
              <tr><td colspan="8" class="empty">No GoonFed history yet.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>`;

export const FED_CLIENT_SCRIPT = `    if (!state.fed) {
      state.fed = {
        data: null,
        selectedTerm: 7,
        reqSeq: 0,
      };
    }

    let fedEventsBound = false;

    function fedFmtBpsSigned(n) {
      const v = Math.round(Number(n) || 0);
      if (v > 0) return '+' + v + ' bps';
      if (v < 0) return '−' + Math.abs(v) + ' bps';
      return '0 bps';
    }

    function fedFmtPct2(bps) {
      if (typeof bps !== 'number' || !Number.isFinite(bps)) return '—';
      return (bps / 100).toFixed(2) + '%';
    }

    function renderFedCurveSvg(current, projected) {
      const svg = document.getElementById('fedCurveSvg');
      if (!svg || !current || !Array.isArray(current.curve)) return;

      const curPts = current.curve;
      const projPts = projected && Array.isArray(projected.curve) ? projected.curve : curPts;
      const allRates = curPts.map((p) => p.dailyRateBps).concat(projPts.map((p) => p.dailyRateBps));
      const minR = Math.max(0, Math.min.apply(null, allRates) - 15);
      const maxR = Math.max.apply(null, allRates) + 15;
      const span = Math.max(20, maxR - minR);

      const W = 640;
      const H = 180;
      const padL = 52;
      const padR = 32;
      const padT = 22;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const xs = [0, 0.25, 0.55, 1.0].map((f) => padL + f * plotW);
      const yFor = (bps) => padT + plotH - ((bps - minR) / span) * plotH;

      const gridLines = [];
      for (let i = 0; i <= 3; i++) {
        const val = minR + (span * i) / 3;
        const y = yFor(val);
        gridLines.push(
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,4" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + (val / 100).toFixed(2) + '%</text>'
        );
      }

      const curPath = curPts.map((p, i) => (i === 0 ? 'M' : 'L') + xs[i].toFixed(1) + ',' + yFor(p.dailyRateBps).toFixed(1)).join(' ');
      const projPath = projPts.map((p, i) => (i === 0 ? 'M' : 'L') + xs[i].toFixed(1) + ',' + yFor(p.dailyRateBps).toFixed(1)).join(' ');

      const areaPath = curPath + ' L' + xs[xs.length - 1].toFixed(1) + ',' + (H - padB) + ' L' + xs[0].toFixed(1) + ',' + (H - padB) + ' Z';

      const dotsAndLabels = curPts.map((p, i) => {
        const x = xs[i];
        const y = yFor(p.dailyRateBps);
        const py = yFor(projPts[i].dailyRateBps);
        return (
          '<circle cx="' + x.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="3.5" fill="#38bdf8" opacity="0.85" />' +
          '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="#d4a843" stroke="#07090b" stroke-width="1.5" />' +
          '<text x="' + x.toFixed(1) + '" y="' + (y - 10).toFixed(1) + '" text-anchor="middle" fill="#f3efe6" font-size="11" font-family="JetBrains Mono,monospace">' + (p.dailyRateBps / 100).toFixed(2) + '%</text>' +
          '<text x="' + x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#a4acb8" font-size="11" font-family="JetBrains Mono,monospace">' + p.termDays + 'D</text>'
        );
      }).join('');

      svg.innerHTML =
        '<defs><linearGradient id="fedCurveGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#d4a843" stop-opacity="0.22" />' +
        '<stop offset="100%" stop-color="#d4a843" stop-opacity="0" />' +
        '</linearGradient></defs>' +
        gridLines.join('') +
        '<path d="' + areaPath + '" fill="url(#fedCurveGrad)" />' +
        '<path d="' + projPath + '" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5,4" opacity="0.85" />' +
        '<path d="' + curPath + '" fill="none" stroke="#d4a843" stroke-width="2.5" />' +
        dotsAndLabels;
    }

    function updateBondPreview() {
      const data = state.fed.data;
      const cur = data?.current;
      const term = Number(document.getElementById('bondTermSelect')?.value || state.fed.selectedTerm || 7);
      const amt = Number(document.getElementById('bondAmountInput')?.value || 0);
      const pt = cur?.curve?.find((c) => c.termDays === term);

      const rateEl = document.getElementById('bondPvRate');
      const faceEl = document.getElementById('bondPvFace');
      const profEl = document.getElementById('bondPvProfit');
      const scoreEl = document.getElementById('bondPvScore');

      if (!pt) return;
      if (rateEl) rateEl.textContent = fedFmtPct2(pt.dailyRateBps) + ' / day';
      if (amt >= 10) {
        const face = Math.round(amt * Math.pow(1 + pt.dailyRateBps / 10000, term) * 100) / 100;
        const profit = Math.round((face - amt) * 100) / 100;
        if (faceEl) faceEl.textContent = fmtNum(face);
        if (profEl) profEl.textContent = '+' + fmtNum(profit) + ' (+' + fmtNum(pt.totalReturnPct) + '%)';
        if (scoreEl) {
          if (term < 3 || amt < 1000 || profit < 50) {
            scoreEl.textContent = term < 3 ? '0 pts (≥3d required)' : '0 pts (≥1k & ≥50 yield)';
            scoreEl.className = 'v muted';
          } else {
            const cap = term >= 30 ? 45 : term >= 7 ? 20 : 10;
            const pts = Math.max(1, Math.min(cap, Math.max(1, Math.floor(profit / 250))));
            scoreEl.textContent = '+' + pts + ' pts at maturity';
            scoreEl.className = 'v pos';
          }
        }
      } else {
        if (faceEl) faceEl.textContent = '—';
        if (profEl) profEl.textContent = '+' + fmtNum(pt.totalReturnPct) + '% total';
        if (scoreEl) {
          scoreEl.textContent = term >= 3 ? 'Up to +' + (term >= 30 ? 45 : term >= 7 ? 20 : 10) + ' pts' : '0 pts (1d)';
          scoreEl.className = 'v muted';
        }
      }
    }

    function renderFedPage(data) {
      if (!data || !data.current) return;
      state.fed.data = data;

      const cur = data.current;
      const proj = data.projected || cur;
      const deltaBps = Number(data.projectedDeltaBps || 0);
      const bm = data.bondMarket || {};

      const dateEl = document.getElementById('fedDecisionDate');
      if (dateEl) dateEl.textContent = 'Policy Date: ' + cur.runDate + ' ET · Updated ' + fmtUtc(cur.decidedAt);

      const stanceEl = document.getElementById('fedStanceTag');
      if (stanceEl) {
        stanceEl.textContent = cur.stance;
        stanceEl.className = 'tag ' + (cur.stance === 'hawkish' ? 'high_issuance' : cur.stance === 'dovish' ? 'contractionary' : 'balanced');
      }

      const curveEl = document.getElementById('fedCurveTag');
      if (curveEl) {
        curveEl.textContent = cur.curveShape + ' curve';
        curveEl.className = 'tag ' + (cur.curveShape === 'inverted' ? 'defaulted' : cur.curveShape === 'flat' ? 'pending' : 'credited');
      }

      const curRateEl = document.getElementById('fedCurrentRate');
      if (curRateEl) curRateEl.textContent = fedFmtPct2(cur.baseDailyRateBps) + ' / day';

      const projRateEl = document.getElementById('fedProjectedRate');
      if (projRateEl) {
        const deltaStr = deltaBps === 0 ? ' (unchanged)' : ' (' + fedFmtBpsSigned(deltaBps) + ')';
        projRateEl.textContent = fedFmtPct2(proj.baseDailyRateBps) + ' / d' + deltaStr;
        projRateEl.className = 'v ' + (deltaBps > 0 ? 'gold' : deltaBps < 0 ? 'pos' : '');
      }

      const tvlEl = document.getElementById('fedBondTvl');
      if (tvlEl) {
        tvlEl.textContent = fmtNum(bm.activePrincipal || 0) + ' (' + (bm.activeCount || 0) + ')';
      }

      const ratEl = document.getElementById('fedRationale');
      if (ratEl) ratEl.textContent = cur.drivers?.rationale || '';

      const setDriver = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = fedFmtBpsSigned(val);
        el.className = 'v ' + (val > 0 ? 'gold' : val < 0 ? 'neg' : 'muted');
      };
      setDriver('fedDriverInfl', cur.drivers?.inflationAdjBps || 0);
      setDriver('fedDriverHoard', cur.drivers?.hoardingAdjBps || 0);
      setDriver('fedDriverVel', cur.drivers?.velocityAdjBps || 0);
      setDriver('fedDriverCred', cur.drivers?.creditReserveAdjBps || 0);

      renderFedCurveSvg(cur, proj);

      // Render 4 tenor cards (1d, 3d, 7d, 30d)
      const cardsEl = document.getElementById('bondTenorCards');
      if (cardsEl && Array.isArray(cur.curve)) {
        const durationLabels = { 1: 'Ultra-Short', 3: 'Short Duration', 7: 'Benchmark', 30: 'Max Duration' };
        cardsEl.innerHTML = cur.curve.map((pt) => {
          const isSel = Number(state.fed.selectedTerm) === pt.termDays;
          const spreadStr = fedFmtBpsSigned(pt.spreadOverBaseBps) + ' vs base';
          return (
            '<button type="button" class="bond-tenor-card ' + (isSel ? 'is-selected' : '') + '" data-term="' + pt.termDays + '">' +
              '<div class="bond-tenor-head">' +
                '<span class="bond-tenor-name">' + pt.termDays + '-Day <em>Bond</em></span>' +
                '<span class="tag ' + (isSel ? 'gold' : '') + '" style="font-size:10px;">' + durationLabels[pt.termDays] + '</span>' +
              '</div>' +
              '<div class="bond-tenor-rate">' + fedFmtPct2(pt.dailyRateBps) + '<span>/day</span></div>' +
              '<div class="bond-tenor-meta">' +
                '<span class="pos">+' + fmtNum(pt.totalReturnPct) + '% at maturity</span>' +
                '<span class="muted">' + spreadStr + '</span>' +
              '</div>' +
            '</button>'
          );
        }).join('');
      }

      // Auth & buy ticket visibility
      const isAuthed = Boolean(state.data?.auth?.authenticated || data.myBalance);
      const oauthOn = state.data?.auth ? Boolean(state.data.auth.enabled) : true;
      const canTrade = isAuthed;
      document.getElementById('bondsAuthGate')?.classList.toggle('hidden', canTrade || !oauthOn);
      document.getElementById('buyBondForm')?.classList.toggle('hidden', !canTrade);
      document.getElementById('myBondsCard')?.classList.toggle('hidden', !canTrade);

      const unlockEl = document.getElementById('bondUnlockedLabel');
      if (unlockEl) {
        if (data.myBalance) {
          unlockEl.textContent = 'Unlocked GoonBank balance: ' + fmtNum(data.myBalance.withdrawable);
        } else {
          unlockEl.textContent = 'Sign in to buy GoonBonds';
        }
      }

      updateBondPreview();

      // Render My Bonds table
      const myBody = document.getElementById('myBondsBody');
      const myBonds = Array.isArray(data.myBonds) ? data.myBonds : [];
      const activeCount = myBonds.filter((b) => b.status === 'active').length;
      const sumEl = document.getElementById('myBondsSummary');
      if (sumEl) sumEl.textContent = activeCount + ' active · ' + myBonds.length + ' total';

      if (myBody) {
        if (myBonds.length === 0) {
          myBody.innerHTML = '<tr><td colspan="7" class="empty">No GoonBonds yet. Lock a fixed-rate bond above to play the GoonFed yield curve.</td></tr>';
        } else {
          myBody.innerHTML = myBonds.map((b) => {
            const v = b.valuation;
            if (b.status !== 'active') {
              const pnl = (b.settlementPayout ?? b.faceValue) - b.principal;
              return (
                '<tr>' +
                  '<td class="mono"><strong>#' + b.id + '</strong> · ' + b.termDays + 'd <span class="tag ' + esc(b.status) + '">' + esc(b.status.replace('_', ' ')) + '</span></td>' +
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
            return (
              '<tr>' +
                '<td class="mono"><strong>#' + b.id + '</strong> · ' + b.termDays + 'd<div class="muted" style="font-size:11px;">' + fmtDuration(msLeft) + ' left (' + v.progressPct + '%)</div></td>' +
                '<td class="num">' + fmtNum(b.principal) + '</td>' +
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

      // Render GoonFed Daily History
      const histBody = document.getElementById('fedHistoryBody');
      const history = Array.isArray(data.history) ? data.history : [];
      if (histBody) {
        if (history.length === 0) {
          histBody.innerHTML = '<tr><td colspan="8" class="empty">No GoonFed history yet.</td></tr>';
        } else {
          histBody.innerHTML = history.map((h) => (
            '<tr>' +
              '<td class="mono">' + esc(h.runDate) + '</td>' +
              '<td><span class="tag ' + (h.stance === 'hawkish' ? 'high_issuance' : h.stance === 'dovish' ? 'contractionary' : 'balanced') + '">' + esc(h.stance) + '</span></td>' +
              '<td class="num gold"><strong>' + fedFmtPct2(h.baseDailyRateBps) + '</strong></td>' +
              '<td class="num">' + fedFmtPct2(h.bond1dRateBps) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.bond3dRateBps) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.bond7dRateBps) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.bond30dRateBps) + '</td>' +
              '<td class="mono muted">' + esc(h.curveShape) + '</td>' +
            '</tr>'
          )).join('');
        }
      }
    }

    async function loadFed() {
      const seq = ++state.fed.reqSeq;
      try {
        const res = await fetch('/api/fed', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== state.fed.reqSeq) return;
        renderFedPage(data);
      } catch {
        // Ignore transient poll errors
      }
    }

    function bindFedEvents() {
      if (fedEventsBound) return;
      fedEventsBound = true;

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
          const avail = state.fed.data?.myBalance?.withdrawable ?? 0;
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
            'Locked ' + res.bond.termDays + 'd GoonBond #' + res.bond.id + ' (' + fmtNum(res.bond.principal) + ' @ ' + fedFmtPct2(res.bond.lockedDailyRateBps) + '/d -> ' + fmtNum(res.bond.faceValue) + ' at maturity).',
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
        if (!window.confirm('Sell GoonBond #' + bondId + ' early to GoonBank for ~' + fmtNum(payout) + ' ClodCoins (vs ' + fmtNum(face) + ' at maturity)?')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/bonds/' + bondId + '/redeem');
          showInlineStatus(
            'redeemBondFeedback',
            'Sold GoonBond #' + bondId + ' back to GoonBank for ' + fmtNum(res.payout) + ' ClodCoins (credited to your balance).',
            'ok',
          );
          await Promise.all([loadFed(), load()]);
        } catch (err) {
          showInlineStatus('redeemBondFeedback', err.message, 'error');
          btn.disabled = false;
        }
      });
    }

    bindFedEvents();`;
