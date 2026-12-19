export const FED_PAGE_HTML = `    <!-- PAGE: GOONBANK FEDERAL RESERVE & MACRO RESEARCH -->
    <main id="page-fed" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">GoonBank <em>Federal Reserve</em></h1>
        <span class="mono muted" id="fedDecisionDate" style="font-size:12px;">Syncing daily policy...</span>
      </div>

      <!-- Federal Reserve Policy & Yield Curve -->
      <section class="card highlight" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title">Daily Policy Rate</h2>
          <a href="/account/bonds" data-route="/account/bonds" style="color:var(--gold);text-decoration:none;font-size:12px;">Trade Bonds →</a>
        </div>

        <div class="grid-3" style="margin-bottom:14px;">
          <div class="mini-stat">
            <div class="k">Savings Rate</div>
            <div class="v gold" id="fedCurrentRate" style="font-size:1.4rem;">1.00% / day</div>
            <div class="muted" id="fedRealSavingsRate" style="font-size:11.5px;margin-top:4px;">After 1% wealth tax: 0.00% / day</div>
          </div>
          <div class="mini-stat">
            <div class="k">Policy Rate (Margin &amp; Loans)</div>
            <div class="v" id="fedProjectedRate" style="font-size:1.4rem;">1.00% / day</div>
            <div class="muted" id="fedPolicyMeta" style="font-size:11.5px;margin-top:4px;">Tomorrow est: 1.00% · XC LTV: 80%</div>
          </div>
          <div class="mini-stat">
            <div class="k">30-Day Bond Yield</div>
            <div class="v pos" id="fed30dRate" style="font-size:1.4rem;">1.40% / day</div>
            <div class="muted" id="fedCurveShapeMeta" style="font-size:11.5px;margin-top:4px;">Curve: normal</div>
          </div>
        </div>

        <p class="muted" id="fedRationaleText" style="font-size:12.5px;margin-bottom:14px;">
          Rates update daily at 12:00 AM ET from smoothed deposit flows, borrowing and margin demand, activity momentum, and reserve health.
        </p>

        <div class="grid-4" style="margin-bottom:14px;">
          <div class="mini-stat">
            <div class="k">Deposit Flows &amp; Hoarding</div>
            <div class="v" id="fedDriverHoard">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Credit &amp; Margin Heat</div>
            <div class="v" id="fedDriverInfl">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Activity Momentum</div>
            <div class="v" id="fedDriverVel">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Reserve Adjustment</div>
            <div class="v" id="fedDriverCred">0 bps</div>
            <div class="muted" id="fedSavingsMultMeta" style="font-size:11px;margin-top:3px;">Savings scale: 100%</div>
          </div>
        </div>

        <div id="fedBondQuotasRow" class="grid-4" style="margin-bottom:16px;"></div>

        <div class="fed-curve-wrap">
          <div class="section-head" style="margin-bottom:8px;">
            <span class="mono muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.08em;">Bond Yield Curve (Proportional Days: 1D – 30D)</span>
            <div class="flow-legend">
              <span class="flow-legend-item"><span class="flow-swatch out"></span>Today&rsquo;s Locked Curve</span>
              <span class="flow-legend-item"><span class="flow-swatch proj"></span>Live Projection</span>
            </div>
          </div>
          <svg id="fedCurveSvg" viewBox="0 0 820 230" class="fed-curve-svg" role="img" aria-label="GoonBank Bonds Yield Curve"></svg>
          <div class="mono muted" id="fedCurveHoverInfo" style="font-size:11.5px;margin-top:6px;min-height:16px;">Hover a point for exact daily rate and total return.</div>
        </div>
      </section>

      <!-- Merged Simplified Research: Treasury Flow Macro Gauge -->
      <section class="card" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title">Treasury Flow Research</h2>
          <span class="mono muted" id="researchSyncedAt" style="font-size:11.5px;">Syncing...</span>
        </div>

        <div class="macro-gauge">
          <div class="gauge-track" role="img" aria-label="Treasury flow macro gauge from contractionary to expansionary">
            <div class="gauge-center"></div>
            <div class="gauge-needle" id="macroGaugeNeedle" style="left:50%;" title="Gauge position: 0"></div>
          </div>
          <div class="gauge-labels">
            <span>Contraction (Net Sink)</span>
            <span>Balanced</span>
            <span>Expansion (Net Mint)</span>
          </div>
        </div>

        <div class="grid-4" style="margin-bottom:16px;">
          <div class="mini-stat">
            <div class="k">24h Net Flow</div>
            <div class="v" id="macroNet24h">—</div>
          </div>
          <div class="mini-stat">
            <div class="k">7d Net Flow</div>
            <div class="v" id="macroNet7d">—</div>
          </div>
          <div class="mini-stat">
            <div class="k">24h Supply Growth</div>
            <div class="v" id="macroInflation24h">—</div>
          </div>
          <div class="mini-stat">
            <div class="k">Treasury Runway</div>
            <div class="v" id="macroRunway">—</div>
          </div>
        </div>

        <div class="flow-head">
          <span>7-Day Treasury Flow (UTC)</span>
          <div class="flow-legend">
            <span class="flow-legend-item"><span class="flow-swatch out"></span>Outflow (Mint)</span>
            <span class="flow-legend-item"><span class="flow-swatch in"></span>Inflow (Sink)</span>
          </div>
        </div>
        <div class="flow-bars" id="macroDailyBars">
          <div class="empty" style="grid-column:1 / -1;padding:24px 12px;">Waiting for Clod ledger telemetry...</div>
        </div>
      </section>

      <!-- Clean 3-Card Economy Snapshot -->
      <div class="grid-3" style="margin-bottom:20px;">
        <section class="card">
          <div class="metric-label"><span>Treasury Balance</span></div>
          <div class="metric-val sm gold" id="macroTreasuryBal">—</div>
          <div class="metric-foot">
            <span>24h Out: <strong class="gold" id="macroOut24h">—</strong></span>
            <span>24h In: <strong id="macroIn24h">—</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label"><span>Circulating Supply</span></div>
          <div class="metric-val sm" id="macroCirculating">—</div>
          <div class="metric-foot">
            <span>Bank share: <strong id="macroBankShare">—</strong></span>
            <span>Top 3 share: <strong id="macroTop3">—</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label"><span>Velocity &amp; Credit</span></div>
          <div class="metric-val sm" id="macroVelocity">—</div>
          <div class="metric-foot">
            <span>Active 7d: <strong id="macroActiveWallets">—</strong></span>
            <span>Avg GoonScore: <strong class="gold" id="resAvgScore">—</strong></span>
          </div>
        </section>
      </div>

      <!-- Federal Reserve Daily Policy History -->
      <section class="card" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title">Daily Policy History</h2>
          <div class="tabs" id="fedHistMaturityTabs" role="tablist" aria-label="Historical yield maturity">
            <button type="button" class="tab active" data-maturity="all">All</button>
            <button type="button" class="tab" data-maturity="base">Savings</button>
            <button type="button" class="tab" data-maturity="1d">1D</button>
            <button type="button" class="tab" data-maturity="3d">3D</button>
            <button type="button" class="tab" data-maturity="7d">7D</button>
            <button type="button" class="tab" data-maturity="30d">30D</button>
          </div>
        </div>
        <div class="fed-curve-wrap" style="margin-bottom:16px;">
          <div class="section-head" style="margin-bottom:6px;">
            <span class="mono muted" id="fedHistHoverInfo" style="font-size:11.5px;">Historical Daily Yields (12:00 AM EST)</span>
            <div class="fed-hist-legend">
              <span><span style="color:#a4acb8;">●</span> Savings</span>
              <span><span style="color:#22c55e;">●</span> 1D</span>
              <span><span style="color:#38bdf8;">●</span> 3D</span>
              <span><span style="color:#f59e0b;">●</span> 7D</span>
              <span><span style="color:#d4a843;">●</span> 30D</span>
            </div>
          </div>
          <svg id="fedHistoryChartSvg" viewBox="0 0 820 220" class="fed-curve-svg" role="img" aria-label="Historical Yield by Maturity"></svg>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date (EST)</th>
                <th class="num">Policy / d</th>
                <th class="num">Savings / d</th>
                <th class="num">1D Bond</th>
                <th class="num">3D Bond</th>
                <th class="num">7D Bond</th>
                <th class="num">30D Bond</th>
                <th>Curve</th>
              </tr>
            </thead>
            <tbody id="fedHistoryBody">
              <tr><td colspan="8" class="empty">No policy history yet.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Economy Supply Breakdown Over Time -->
      <section class="card">
        <div class="section-head">
          <div>
            <h2 class="section-title">Economy Supply Breakdown</h2>
            <div class="mono muted" id="econTotalSupplyLabel" style="font-size:11.5px; margin-top:2px;">Total Supply: — · EST (UTC-5)</div>
          </div>
          <div class="tabs" id="econCompTabs" role="tablist" aria-label="Economy supply component">
            <button type="button" class="tab active" data-comp="all">All</button>
            <button type="button" class="tab" data-comp="treasury">Treasury</button>
            <button type="button" class="tab" data-comp="minerBank">Miner</button>
            <button type="button" class="tab" data-comp="goonbank">GoonBank</button>
            <button type="button" class="tab" data-comp="clodstreet">ClodStreet</button>
            <button type="button" class="tab" data-comp="playerWallets">Players</button>
            <button type="button" class="tab" data-comp="gameBanks">Game Banks</button>
            <button type="button" class="tab" data-comp="tax">Tax</button>
          </div>
        </div>
        <div class="fed-curve-wrap" style="margin-bottom:14px;">
          <div class="section-head" style="margin-bottom:6px;">
            <span class="mono muted" id="econHoverInfo" style="font-size:11.5px;">Hover chart to inspect EST component balances</span>
            <div class="fed-hist-legend">
              <span><span style="color:#d4a843;">●</span> Treasury</span>
              <span><span style="color:#38bdf8;">●</span> Miner</span>
              <span><span style="color:#22c55e;">●</span> GoonBank</span>
              <span><span style="color:#a78bfa;">●</span> ClodStreet</span>
              <span><span style="color:#f472b6;">●</span> Players</span>
              <span><span style="color:#fb923c;">●</span> Game Banks</span>
              <span><span style="color:#94a3b8;">●</span> Tax</span>
            </div>
          </div>
          <svg id="economyComponentsChartSvg" viewBox="0 0 820 240" class="fed-curve-svg" role="img" aria-label="Economy Supply Breakdown Over Time"></svg>
        </div>
        <div id="econLegendGrid" class="grid-4" style="gap:10px;"></div>
      </section>
    </main>`;

export const FED_CLIENT_SCRIPT = `    if (!state.fed) {
      state.fed = {
        data: null,
        selectedTerm: 7,
        histMaturity: 'all',
        reqSeq: 0,
      };
    }
    if (!state.research) {
      state.research = {
        data: null,
        reqSeq: 0,
      };
    }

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

    function researchFmtSigned(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      if (n > 0) return '+' + fmtNum(n);
      if (n < 0) return '−' + fmtNum(Math.abs(n));
      return '0';
    }

    function researchFmtSignedPct(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      if (n > 0) return '+' + fmtNum(n) + '%';
      if (n < 0) return '−' + fmtNum(Math.abs(n)) + '%';
      return '0%';
    }

    function researchSignedClass(n) {
      if (typeof n !== 'number' || !Number.isFinite(n) || n === 0) return 'v';
      return n > 0 ? 'v gold' : 'v neg';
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

      const W = 820;
      const H = 230;
      const padL = 56;
      const padR = 36;
      const padT = 26;
      const padB = 34;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      // True proportional day scale (1D -> 30D)
      const xForDay = (d) => padL + ((Math.max(1, Math.min(30, d)) - 1) / 29) * plotW;
      const xs = curPts.map((p) => xForDay(p.termDays));
      const yFor = (bps) => padT + plotH - ((bps - minR) / span) * plotH;

      const gridLines = [];
      for (let i = 0; i <= 4; i++) {
        const val = minR + (span * i) / 4;
        const y = yFor(val);
        gridLines.push(
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,4" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + (val / 100).toFixed(2) + '%</text>'
        );
      }

      const dayTicks = [1, 3, 7, 14, 21, 30];
      const xTicks = dayTicks.map((d) => {
        const tx = xForDay(d);
        return (
          '<line x1="' + tx.toFixed(1) + '" y1="' + padT + '" x2="' + tx.toFixed(1) + '" y2="' + (H - padB) + '" stroke="rgba(255,255,255,0.04)" />' +
          '<text x="' + tx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + d + 'D</text>'
        );
      }).join('');

      const curPath = curPts.map((p, i) => (i === 0 ? 'M' : 'L') + xs[i].toFixed(1) + ',' + yFor(p.dailyRateBps).toFixed(1)).join(' ');
      const projPath = projPts.map((p, i) => (i === 0 ? 'M' : 'L') + xs[i].toFixed(1) + ',' + yFor(p.dailyRateBps).toFixed(1)).join(' ');
      const areaPath = curPath + ' L' + xs[xs.length - 1].toFixed(1) + ',' + (H - padB) + ' L' + xs[0].toFixed(1) + ',' + (H - padB) + ' Z';

      const dotsAndLabels = curPts.map((p, i) => {
        const x = xs[i];
        const y = yFor(p.dailyRateBps);
        const py = yFor(projPts[i].dailyRateBps);
        const labelDy = p.termDays === 3 ? 16 : -11;
        const labelAnchor = p.termDays === 1 ? 'start' : p.termDays === 30 ? 'end' : 'middle';
        return (
          '<circle cx="' + x.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="3.5" fill="#38bdf8" opacity="0.85" />' +
          '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="#d4a843" stroke="#07090b" stroke-width="1.5" />' +
          '<text x="' + x.toFixed(1) + '" y="' + (y + labelDy).toFixed(1) + '" text-anchor="' + labelAnchor + '" fill="#f3efe6" font-size="11" font-family="JetBrains Mono,monospace">' + p.termDays + 'D ' + (p.dailyRateBps / 100).toFixed(2) + '%</text>' +
          '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="16" fill="transparent" class="fed-curve-hit" data-idx="' + i + '" style="cursor:pointer;" />'
        );
      }).join('');

      svg.innerHTML =
        '<defs><linearGradient id="fedCurveGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#d4a843" stop-opacity="0.22" />' +
        '<stop offset="100%" stop-color="#d4a843" stop-opacity="0" />' +
        '</linearGradient></defs>' +
        gridLines.join('') +
        xTicks +
        '<path d="' + areaPath + '" fill="url(#fedCurveGrad)" />' +
        '<path d="' + projPath + '" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5,4" opacity="0.85" />' +
        '<path d="' + curPath + '" fill="none" stroke="#d4a843" stroke-width="2.5" />' +
        dotsAndLabels;

      const hoverEl = document.getElementById('fedCurveHoverInfo');
      if (hoverEl) {
        svg.querySelectorAll('.fed-curve-hit').forEach((hit) => {
          hit.addEventListener('mouseenter', () => {
            const i = Number(hit.dataset.idx);
            const p = curPts[i];
            const pr = projPts[i];
            if (!p) return;
            hoverEl.textContent = p.termDays + 'D Bond: ' + (p.dailyRateBps / 100).toFixed(2) + '%/day (' + fmtNum(p.totalReturnPct) + '% total return) · Projected next: ' + ((pr?.dailyRateBps ?? p.dailyRateBps) / 100).toFixed(2) + '%/day';
          });
        });
      }
    }

    function renderFedHistoryChart(history) {
      const svg = document.getElementById('fedHistoryChartSvg');
      if (!svg) return;
      const rows = Array.isArray(history) ? history.slice().reverse() : [];
      if (rows.length === 0) {
        svg.innerHTML = '<text x="410" y="110" text-anchor="middle" fill="#666f7d" font-size="12" font-family="JetBrains Mono,monospace">No policy history yet.</text>';
        return;
      }

      const mode = state.fed?.histMaturity || 'all';
      const seriesDefs = [
        { key: 'base', label: 'Savings', color: '#a4acb8', field: 'baseDailyRateBps' },
        { key: '1d', label: '1D', color: '#22c55e', field: 'bond1dRateBps' },
        { key: '3d', label: '3D', color: '#38bdf8', field: 'bond3dRateBps' },
        { key: '7d', label: '7D', color: '#f59e0b', field: 'bond7dRateBps' },
        { key: '30d', label: '30D', color: '#d4a843', field: 'bond30dRateBps' },
      ];
      // Always compute Y-axis domain across ALL maturities so clicking individual tabs never rescales Y
      const vals = [];
      for (const s of seriesDefs) {
        for (const r of rows) vals.push(Number(r[s.field] ?? 0));
      }
      const minR = Math.max(0, Math.min.apply(null, vals) - 10);
      const maxR = Math.max.apply(null, vals) + 10;
      const span = Math.max(20, maxR - minR);

      const W = 820;
      const H = 220;
      const padL = 56;
      const padR = 24;
      const padT = 18;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const xFor = (i) => rows.length <= 1 ? padL + plotW / 2 : padL + (i / (rows.length - 1)) * plotW;
      const yFor = (bps) => padT + plotH - ((bps - minR) / span) * plotH;

      const grid = [];
      for (let i = 0; i <= 4; i++) {
        const v = minR + (span * i) / 4;
        const y = yFor(v);
        grid.push(
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,4" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + (v / 100).toFixed(2) + '%</text>'
        );
      }

      const xLabels = [];
      const firstDate = rows[0]?.runDate || '';
      const lastDate = rows[rows.length - 1]?.runDate || '';
      if (firstDate) xLabels.push('<text x="' + padL + '" y="' + (H - 8) + '" text-anchor="start" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(firstDate) + '</text>');
      if (rows.length > 2) {
        const mid = rows[Math.floor(rows.length / 2)];
        xLabels.push('<text x="' + (padL + plotW / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(mid.runDate) + '</text>');
      }
      if (lastDate && lastDate !== firstDate) xLabels.push('<text x="' + (W - padR) + '" y="' + (H - 8) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(lastDate) + '</text>');

      // Draw dimmed unselected lines first, then selected line(s) on top
      const orderedSeries = mode === 'all'
        ? seriesDefs
        : seriesDefs.filter((s) => s.key !== mode).concat(seriesDefs.filter((s) => s.key === mode));

      const paths = orderedSeries.map((s) => {
        const isSelected = mode === 'all' || s.key === mode;
        const lineOpacity = isSelected ? (mode === 'all' ? '0.95' : '1') : '0.20';
        const strokeW = isSelected ? (mode === 'all' ? '2' : '2.6') : '1.3';
        const dotR = isSelected ? (mode === 'all' ? '3.5' : '4.5') : '2.5';
        if (rows.length === 1) {
          return '<circle cx="' + xFor(0).toFixed(1) + '" cy="' + yFor(Number(rows[0][s.field] ?? 0)).toFixed(1) + '" r="' + dotR + '" fill="' + s.color + '" opacity="' + lineOpacity + '" />';
        }
        const d = rows.map((r, i) => (i === 0 ? 'M' : 'L') + xFor(i).toFixed(1) + ',' + yFor(Number(r[s.field] ?? 0)).toFixed(1)).join(' ');
        const lastX = xFor(rows.length - 1);
        const lastY = yFor(Number(rows[rows.length - 1][s.field] ?? 0));
        return '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + strokeW + '" opacity="' + lineOpacity + '" />' +
          '<circle cx="' + lastX.toFixed(1) + '" cy="' + lastY.toFixed(1) + '" r="' + dotR + '" fill="' + s.color + '" opacity="' + lineOpacity + '" />';
      }).join('');

      const hitCols = rows.map((r, i) => {
        const colW = rows.length <= 1 ? plotW : plotW / rows.length;
        const cx = xFor(i) - colW / 2;
        return '<rect x="' + Math.max(padL, cx).toFixed(1) + '" y="' + padT + '" width="' + Math.max(8, colW).toFixed(1) + '" height="' + plotH + '" fill="transparent" class="fed-hist-hit" data-hidx="' + i + '" />';
      }).join('');

      svg.innerHTML = grid.join('') + xLabels.join('') + paths + hitCols;

      const infoEl = document.getElementById('fedHistHoverInfo');
      if (infoEl) {
        svg.querySelectorAll('.fed-hist-hit').forEach((hit) => {
          hit.addEventListener('mouseenter', () => {
            const r = rows[Number(hit.dataset.hidx)];
            if (!r) return;
            infoEl.textContent = r.runDate + ' EST · Savings ' + fedFmtPct2(r.baseDailyRateBps) + ' · 1D ' + fedFmtPct2(r.bond1dRateBps) + ' · 3D ' + fedFmtPct2(r.bond3dRateBps) + ' · 7D ' + fedFmtPct2(r.bond7dRateBps) + ' · 30D ' + fedFmtPct2(r.bond30dRateBps);
          });
        });
      }
    }

    function fmtCompactCc(val) {
      const n = Number(val || 0);
      if (n >= 1e9) return '¢' + (n / 1e9).toFixed(2) + 'B';
      if (n >= 1e6) return '¢' + (n / 1e6).toFixed(2) + 'M';
      if (n >= 1e3) return '¢' + (n / 1e3).toFixed(1) + 'K';
      return '¢' + n.toFixed(0);
    }

    function renderEconomyComponentsChart(econ) {
      const svg = document.getElementById('economyComponentsChartSvg');
      const legendGrid = document.getElementById('econLegendGrid');
      if (!svg) return;
      const rows = Array.isArray(econ?.history) ? econ.history : [];
      if (rows.length === 0) {
        svg.innerHTML = '<text x="410" y="120" text-anchor="middle" fill="#666f7d" font-size="12" font-family="JetBrains Mono,monospace">Economy telemetry syncing from Clod Ledger...</text>';
        if (legendGrid) legendGrid.innerHTML = '';
        return;
      }

      const mode = state.fed?.econComp || 'all';
      const seriesDefs = [
        { key: 'treasury', label: 'Treasury', color: '#d4a843' },
        { key: 'minerBank', label: 'Miner', color: '#38bdf8' },
        { key: 'goonbank', label: 'GoonBank', color: '#22c55e' },
        { key: 'clodstreet', label: 'ClodStreet', color: '#a78bfa' },
        { key: 'playerWallets', label: 'Players', color: '#f472b6' },
        { key: 'gameBanks', label: 'Game Banks', color: '#fb923c' },
        { key: 'tax', label: 'Tax', color: '#94a3b8' },
      ];

      // Fixed Y-axis across ALL 7 components so clicking individual tabs never rescales Y
      let maxVal = 1_000_000;
      for (const s of seriesDefs) {
        for (const r of rows) {
          const v = Number(r[s.key] ?? 0);
          if (v > maxVal) maxVal = v;
        }
      }
      maxVal = maxVal * 1.08;

      const W = 820;
      const H = 240;
      const padL = 64;
      const padR = 24;
      const padT = 18;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const xFor = (i) => rows.length <= 1 ? padL + plotW / 2 : padL + (i / (rows.length - 1)) * plotW;
      const yFor = (v) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;

      const grid = [];
      for (let i = 0; i <= 4; i++) {
        const v = (maxVal * i) / 4;
        const y = yFor(v);
        grid.push(
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,4" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(fmtCompactCc(v)) + '</text>'
        );
      }

      const xLabels = [];
      const firstLbl = rows[0]?.estLabel || '';
      const lastLbl = rows[rows.length - 1]?.estLabel || '';
      if (firstLbl) xLabels.push('<text x="' + padL + '" y="' + (H - 8) + '" text-anchor="start" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(firstLbl) + '</text>');
      if (rows.length > 2) {
        const mid = rows[Math.floor(rows.length / 2)];
        xLabels.push('<text x="' + (padL + plotW / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(mid.estLabel || '') + '</text>');
      }
      if (lastLbl && lastLbl !== firstLbl) xLabels.push('<text x="' + (W - padR) + '" y="' + (H - 8) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(lastLbl) + '</text>');

      const orderedSeries = mode === 'all'
        ? seriesDefs
        : seriesDefs.filter((s) => s.key !== mode).concat(seriesDefs.filter((s) => s.key === mode));

      const paths = orderedSeries.map((s) => {
        const isSelected = mode === 'all' || s.key === mode;
        const lineOpacity = isSelected ? (mode === 'all' ? '0.95' : '1') : '0.20';
        const strokeW = isSelected ? (mode === 'all' ? '2' : '2.6') : '1.3';
        const dotR = isSelected ? (mode === 'all' ? '3.5' : '4.5') : '2.5';
        if (rows.length === 1) {
          return '<circle cx="' + xFor(0).toFixed(1) + '" cy="' + yFor(Number(rows[0][s.key] ?? 0)).toFixed(1) + '" r="' + dotR + '" fill="' + s.color + '" opacity="' + lineOpacity + '" />';
        }
        const d = rows.map((r, i) => (i === 0 ? 'M' : 'L') + xFor(i).toFixed(1) + ',' + yFor(Number(r[s.key] ?? 0)).toFixed(1)).join(' ');
        const lastX = xFor(rows.length - 1);
        const lastY = yFor(Number(rows[rows.length - 1][s.key] ?? 0));
        return '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + strokeW + '" opacity="' + lineOpacity + '" />' +
          '<circle cx="' + lastX.toFixed(1) + '" cy="' + lastY.toFixed(1) + '" r="' + dotR + '" fill="' + s.color + '" opacity="' + lineOpacity + '" />';
      }).join('');

      const hitCols = rows.map((r, i) => {
        const colW = rows.length <= 1 ? plotW : plotW / rows.length;
        const cx = xFor(i) - colW / 2;
        return '<rect x="' + Math.max(padL, cx).toFixed(1) + '" y="' + padT + '" width="' + Math.max(8, colW).toFixed(1) + '" height="' + plotH + '" fill="transparent" class="econ-hist-hit" data-eidx="' + i + '" />';
      }).join('');

      svg.innerHTML = grid.join('') + xLabels.join('') + paths + hitCols;

      const infoEl = document.getElementById('econHoverInfo');
      if (infoEl) {
        svg.querySelectorAll('.econ-hist-hit').forEach((hit) => {
          hit.addEventListener('mouseenter', () => {
            const r = rows[Number(hit.dataset.eidx)];
            if (!r) return;
            infoEl.textContent = (r.estLabel || '') + ' · Treasury ' + fmtCompactCc(r.treasury) + ' · Miner ' + fmtCompactCc(r.minerBank) + ' · GoonBank ' + fmtCompactCc(r.goonbank) + ' · ClodStreet ' + fmtCompactCc(r.clodstreet) + ' · Players ' + fmtCompactCc(r.playerWallets) + ' · Games ' + fmtCompactCc(r.gameBanks) + ' · Tax ' + fmtCompactCc(r.tax);
          });
        });
      }

      if (legendGrid && econ.current) {
        const totalSupplyVal = Number(econ.totalSupply || econ.current.totalSupply || 0);
        const supplyEl = document.getElementById('econTotalSupplyLabel');
        if (supplyEl) {
          supplyEl.textContent = totalSupplyVal > 0
            ? ('Total Supply: ' + fmtNum(totalSupplyVal) + ' ClodCoins · EST (UTC-5)')
            : 'Total Supply: — · EST (UTC-5)';
        }
        const total = Math.max(1, totalSupplyVal);
        const visibleGameBanks = Array.isArray(econ.gameBanksBreakdown)
          ? econ.gameBanksBreakdown.filter((g) => {
              const lower = String(g?.name || '').trim().toLowerCase();
              return Boolean(lower && lower !== 'god' && !lower.includes('god_wallet') && lower !== 'godwallet');
            })
          : [];
        const gamesSub = visibleGameBanks.length > 0
          ? visibleGameBanks.map((g) => g.name + ': ' + fmtCompactCc(g.balance)).join(' · ')
          : 'Dynamic ledger game/service banks';
        legendGrid.innerHTML = seriesDefs.map((s) => {
          const val = Number(econ.current[s.key] ?? 0);
          const pct = ((val / total) * 100).toFixed(1);
          const sub = s.key === 'gameBanks' ? gamesSub : pct + '% of supply';
          return '<div class="stat-tile">' +
            '<div class="label"><span style="color:' + s.color + ';">●</span> ' + esc(s.label) + '</div>' +
            '<div class="value mono">' + esc(fmtCompactCc(val)) + '</div>' +
            '<div class="sub mono muted" style="font-size:11px;">' + esc(sub) + '</div>' +
          '</div>';
        }).join('');
      }
    }

    function renderFedOverview(data) {
      if (!data || !data.current) return;
      state.fed.data = data;

      const cur = data.current;
      const proj = data.projected || cur;
      const deltaBps = Number(data.projectedDeltaBps || 0);
      const savingsBps = cur.savingsDailyRateBps ?? cur.baseDailyRateBps;
      const policyBps = cur.policyDailyRateBps ?? cur.baseDailyRateBps;
      const projPolicyBps = proj.policyDailyRateBps ?? proj.baseDailyRateBps;
      const realPct = typeof cur.realSavingsDailyRatePct === 'number'
        ? cur.realSavingsDailyRatePct
        : Math.round(savingsBps - 100) / 100;

      const dateEl = document.getElementById('fedDecisionDate');
      if (dateEl) dateEl.textContent = 'Policy Date: ' + cur.runDate + ' EST';

      const curRateEl = document.getElementById('fedCurrentRate');
      if (curRateEl) curRateEl.textContent = fedFmtPct2(savingsBps) + ' / day';

      const realEl = document.getElementById('fedRealSavingsRate');
      if (realEl) {
        realEl.textContent = 'After 1% wealth tax: ' + (realPct >= 0 ? '+' : '−') + Math.abs(realPct).toFixed(2) + '% / day';
        realEl.className = realPct < 0 ? 'neg' : 'muted';
      }

      const projRateEl = document.getElementById('fedProjectedRate');
      if (projRateEl) {
        projRateEl.textContent = fedFmtPct2(policyBps) + ' / day';
        projRateEl.className = 'v';
      }
      const policyMetaEl = document.getElementById('fedPolicyMeta');
      if (policyMetaEl) {
        const deltaStr = deltaBps === 0 ? 'steady' : fedFmtBpsSigned(deltaBps);
        policyMetaEl.textContent = 'Tomorrow est: ' + fedFmtPct2(projPolicyBps) + ' (' + deltaStr + ') · XC LTV: ' + (cur.xcLtvPct || 80) + '%';
      }

      const rate30El = document.getElementById('fed30dRate');
      if (rate30El) rate30El.textContent = fedFmtPct2(cur.bond30dRateBps) + ' / day';
      const curveMetaEl = document.getElementById('fedCurveShapeMeta');
      if (curveMetaEl) curveMetaEl.textContent = 'Curve: ' + (cur.curveShape || 'normal');

      const ratEl = document.getElementById('fedRationaleText');
      if (ratEl && cur.drivers?.rationale) ratEl.textContent = cur.drivers.rationale;

      const setDriver = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = fedFmtBpsSigned(val);
        el.className = 'v ' + (val > 0 ? 'gold' : val < 0 ? 'neg' : 'muted');
      };
      setDriver('fedDriverInfl', cur.drivers?.creditMarginHeatAdjBps ?? cur.drivers?.inflationAdjBps ?? 0);
      setDriver('fedDriverHoard', cur.drivers?.vaultFlowHoardingAdjBps ?? cur.drivers?.hoardingAdjBps ?? 0);
      setDriver('fedDriverVel', cur.drivers?.activityMomentumAdjBps ?? cur.drivers?.velocityAdjBps ?? 0);
      setDriver('fedDriverCred', cur.drivers?.reserveScarcityAdjBps ?? cur.drivers?.creditReserveAdjBps ?? 0);
      const multEl = document.getElementById('fedSavingsMultMeta');
      if (multEl) {
        const mult = typeof cur.drivers?.savingsReserveMultiplier === 'number' ? cur.drivers.savingsReserveMultiplier : 1;
        multEl.textContent = 'Savings scale: ' + Math.round(mult * 100) + '%';
      }

      const quotaEl = document.getElementById('fedBondQuotasRow');
      if (quotaEl && data.quotas) {
        if (data.quotas.paused) {
          quotaEl.innerHTML = '<div class="mini-stat" style="grid-column:1 / -1;"><div class="k">Daily Bond Quotas</div><div class="muted" style="font-size:12.5px;margin-top:4px;">' + esc(data.quotas.pauseReason || 'New bond issuance paused below 115% reserve ratio.') + '</div></div>';
        } else {
          quotaEl.innerHTML = (data.quotas.terms || []).map((t) => (
            '<div class="mini-stat">' +
              '<div class="k">' + t.termDays + 'D Quota Left Today</div>' +
              '<div class="v" style="font-size:1.05rem;">' + fmtNum(t.principalRemaining) + ' CC</div>' +
              '<div class="muted" style="font-size:11px;margin-top:3px;">Buy spread: ' + (t.buySpreadBps / 100).toFixed(2) + '%</div>' +
            '</div>'
          )).join('');
        }
      }

      renderFedCurveSvg(cur, proj);

      const histBody = document.getElementById('fedHistoryBody');
      const history = Array.isArray(data.history) ? data.history : [];
      renderFedHistoryChart(history);
      renderEconomyComponentsChart(data.economy || null);
      if (histBody) {
        if (history.length === 0) {
          histBody.innerHTML = '<tr><td colspan="8" class="empty">No policy history yet.</td></tr>';
        } else {
          histBody.innerHTML = history.map((h) => (
            '<tr>' +
              '<td class="mono">' + esc(h.runDate) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.policyDailyRateBps ?? h.baseDailyRateBps) + '</td>' +
              '<td class="num gold"><strong>' + fedFmtPct2(h.savingsDailyRateBps ?? h.baseDailyRateBps) + '</strong></td>' +
              '<td class="num">' + fedFmtPct2(h.bond1dRateBps) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.bond3dRateBps) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.bond7dRateBps) + '</td>' +
              '<td class="num">' + fedFmtPct2(h.bond30dRateBps) + '</td>' +
              '<td class="mono muted">' + esc(h.curveShape) + '</td>' +
            '</tr>'
          )).join('');
        }
      }

      if (typeof renderBondsPage === 'function') {
        renderBondsPage(data);
      }
      if (typeof renderGuideDocsDynamic === 'function') {
        renderGuideDocsDynamic();
      }
    }

    function renderResearchSection(data) {
      if (!data) return;
      state.research.data = data;
      const m = data.macro || null;
      const c = data.credit || null;

      const syncedEl = document.getElementById('researchSyncedAt');
      const needleEl = document.getElementById('macroGaugeNeedle');
      const net24El = document.getElementById('macroNet24h');
      const net7dEl = document.getElementById('macroNet7d');
      const infl24El = document.getElementById('macroInflation24h');
      const runwayEl = document.getElementById('macroRunway');
      const barsEl = document.getElementById('macroDailyBars');

      if (m) {
        if (syncedEl) syncedEl.textContent = m.syncedAt ? 'Synced ' + fmtUtc(m.syncedAt) : 'Synced';
        if (needleEl) {
          const pos = Math.max(-100, Math.min(100, Number(m.gaugePosition) || 0));
          needleEl.style.left = ((pos + 100) / 2).toFixed(1) + '%';
        }
        if (net24El) {
          net24El.textContent = researchFmtSigned(m.treasuryNetFlow24h);
          net24El.className = researchSignedClass(m.treasuryNetFlow24h);
        }
        if (net7dEl) {
          net7dEl.textContent = researchFmtSigned(m.treasuryNetFlow7d);
          net7dEl.className = researchSignedClass(m.treasuryNetFlow7d);
        }
        if (infl24El) {
          infl24El.textContent = researchFmtSignedPct(m.inflation24hPct);
          infl24El.className = researchSignedClass(m.inflation24hPct);
        }
        if (runwayEl) {
          if (typeof m.treasuryRunwayDays === 'number' && Number.isFinite(m.treasuryRunwayDays)) {
            runwayEl.textContent = fmtNum(m.treasuryRunwayDays) + 'd';
            runwayEl.className = 'v gold';
          } else if (m.treasuryNetFlow24h < 0) {
            runwayEl.textContent = 'Net Inflow';
            runwayEl.className = 'v pos';
          } else {
            runwayEl.textContent = 'Stable';
            runwayEl.className = 'v';
          }
        }

        const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
        setEl('macroTreasuryBal', fmtNum(m.treasuryBalance));
        setEl('macroOut24h', fmtNum(m.treasuryOutflow24h));
        setEl('macroIn24h', fmtNum(m.treasuryInflow24h));
        setEl('macroCirculating', fmtNum(m.circulatingSupply));
        setEl('macroBankShare', fmtNum(m.bankShareOfCirculationPct) + '%');
        setEl('macroTop3', fmtNum(m.top3SharePct) + '%');
        setEl('macroVelocity', fmtNum(m.velocity24hPct) + '%');
        setEl('macroActiveWallets', String(m.activeOwners7d ?? 0));

        if (barsEl) {
          const flows = Array.isArray(m.dailyFlows) ? m.dailyFlows : [];
          if (flows.length === 0) {
            barsEl.innerHTML = '<div class="empty" style="grid-column:1 / -1;padding:24px 12px;">No 7-day flow data yet.</div>';
          } else {
            let maxVal = 0;
            for (let i = 0; i < flows.length; i++) {
              maxVal = Math.max(maxVal, Math.max(0, Number(flows[i].outflow) || 0), Math.max(0, Number(flows[i].inflow) || 0));
            }
            barsEl.innerHTML = flows.map((f) => {
              const outV = Math.max(0, Number(f.outflow) || 0);
              const inV = Math.max(0, Number(f.inflow) || 0);
              const outH = maxVal > 0 && outV > 0 ? Math.max(6, Math.round((outV / maxVal) * 100)) : 2;
              const inH = maxVal > 0 && inV > 0 ? Math.max(6, Math.round((inV / maxVal) * 100)) : 2;
              const tip = f.date + ': Out ' + fmtNum(outV) + ' / In ' + fmtNum(inV);
              return (
                '<div class="flow-day" title="' + esc(tip) + '">' +
                  '<div class="flow-bar-pair">' +
                    '<div class="flow-bar-out' + (outV === 0 ? ' is-zero' : '') + '" style="height:' + outH + '%;"></div>' +
                    '<div class="flow-bar-in' + (inV === 0 ? ' is-zero' : '') + '" style="height:' + inH + '%;"></div>' +
                  '</div>' +
                  '<span class="flow-date">' + esc(String(f.date || '').slice(5)) + '</span>' +
                '</div>'
              );
            }).join('');
          }
        }
      }

      if (c) {
        const avgEl = document.getElementById('resAvgScore');
        if (avgEl) avgEl.textContent = String(c.averageScore ?? 500);
      }
    }

    async function loadFed() {
      const seq = ++state.fed.reqSeq;
      try {
        const res = await fetch('/api/fed', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== state.fed.reqSeq) return;
        renderFedOverview(data);
      } catch {
        // Ignore transient poll errors
      }
    }

    async function loadResearch() {
      const seq = ++state.research.reqSeq;
      try {
        const res = await fetch('/api/research', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== state.research.reqSeq) return;
        renderResearchSection(data);
      } catch {
        // Ignore transient poll errors
      }
    }

    document.getElementById('fedHistMaturityTabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-maturity]');
      if (!btn) return;
      const mat = btn.dataset.maturity || 'all';
      state.fed.histMaturity = mat;
      document.querySelectorAll('#fedHistMaturityTabs .tab').forEach((b) => {
        b.classList.toggle('active', b.dataset.maturity === mat);
      });
      if (state.fed?.data?.history) {
        renderFedHistoryChart(state.fed.data.history);
      }
    });

    document.getElementById('econCompTabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-comp]');
      if (!btn) return;
      const comp = btn.dataset.comp || 'all';
      state.fed.econComp = comp;
      document.querySelectorAll('#econCompTabs .tab').forEach((b) => {
        b.classList.toggle('active', b.dataset.comp === comp);
      });
      if (state.fed?.data?.economy) {
        renderEconomyComponentsChart(state.fed.data.economy);
      }
    });`;
