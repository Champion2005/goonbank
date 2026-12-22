export const GOONWORTH_SUBPAGE_HTML = `      <!-- SUBPAGE: GOONWORTH (/account/worth) -->
      <div id="sub-goonworth" class="account-subpage stack">
        <style>
          #sub-goonworth .gw-hero-head {
            display: flex;
            flex-wrap: wrap;
            align-items: flex-start;
            justify-content: space-between;
            gap: 12px 16px;
            margin-bottom: 14px;
          }
          #sub-goonworth .gw-brand-wrap {
            display: flex;
            flex-direction: column;
            gap: 3px;
          }
          #sub-goonworth .gw-brand {
            font-size: 1.75rem;
            margin: 0;
          }
          #sub-goonworth .gw-submeta {
            font-family: var(--font-mono);
            font-size: 11.5px;
            color: var(--text-2);
          }
          #sub-goonworth .gw-hero-figure {
            display: flex;
            flex-wrap: wrap;
            align-items: baseline;
            gap: 8px 16px;
            margin-bottom: 16px;
          }
          #sub-goonworth .gw-net-val {
            font-family: var(--font-mono);
            font-size: clamp(2rem, 4vw, 2.9rem);
            font-weight: 600;
            letter-spacing: -0.025em;
            line-height: 1.05;
            font-variant-numeric: tabular-nums;
            color: var(--text-0);
          }
          #sub-goonworth .gw-net-val.gold { color: var(--gold); }
          #sub-goonworth .gw-net-val.neg { color: var(--crimson); }
          #sub-goonworth .gw-net-unit {
            font-family: var(--font-mono);
            font-size: 0.9rem;
            font-weight: 400;
            color: var(--text-2);
            margin-left: 4px;
          }
          #sub-goonworth .gw-delta {
            font-family: var(--font-mono);
            font-size: 13px;
            font-weight: 500;
            font-variant-numeric: tabular-nums;
          }
          #sub-goonworth .gw-delta-range {
            color: var(--text-2);
            font-weight: 400;
            margin-left: 4px;
          }
          #sub-goonworth .gw-chart-wrap {
            position: relative;
            padding: 12px 12px 8px;
            border-radius: 9px;
            background: var(--bg-0);
            border: 1px solid var(--border);
          }
          #sub-goonworth .gw-chart-svg {
            width: 100%;
            height: auto;
            display: block;
            max-height: 240px;
            user-select: none;
            -webkit-user-select: none;
            touch-action: pan-y;
          }
          #sub-goonworth .gw-chart-tip {
            position: absolute;
            top: 10px;
            left: 14px;
            pointer-events: none;
            background: rgba(14, 18, 23, 0.95);
            border: 1px solid var(--border-gold);
            border-radius: 8px;
            padding: 8px 11px;
            font-family: var(--font-mono);
            font-size: 11.5px;
            line-height: 1.45;
            color: var(--text-0);
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
            z-index: 4;
            min-width: 175px;
            opacity: 0;
            transition: opacity 0.1s ease;
          }
          #sub-goonworth .gw-chart-tip.show {
            opacity: 1;
          }
          #sub-goonworth .gw-chart-tip-val {
            font-size: 13px;
            font-weight: 600;
            color: var(--gold);
          }
          #sub-goonworth .gw-chart-tip-ts {
            font-size: 10.5px;
            color: var(--text-2);
            margin-bottom: 4px;
          }
          #sub-goonworth .gw-chart-tip-row {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            font-size: 10.5px;
            color: var(--text-1);
          }
          #sub-goonworth .gw-chart-note {
            margin-top: 8px;
            font-size: 11.5px;
            color: var(--text-2);
            text-align: center;
          }
          #sub-goonworth .gw-alloc-body {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 18px;
          }
          #sub-goonworth .gw-donut-wrap {
            position: relative;
            width: min(86%, 340px);
            height: auto;
            aspect-ratio: 1 / 1;
            margin: 4px auto 0;
          }
          #sub-goonworth .gw-donut-svg {
            width: 100%;
            height: 100%;
            display: block;
          }
          #sub-goonworth .gw-donut-arc {
            cursor: pointer;
            transition: opacity 0.15s ease, stroke-width 0.15s ease;
          }
          #sub-goonworth .gw-donut-center {
            position: absolute;
            inset: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            pointer-events: none;
            text-align: center;
            padding: 24px;
          }
          #sub-goonworth .gw-donut-center-k {
            font-family: var(--font-mono);
            font-size: 10.5px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--text-2);
            margin-bottom: 4px;
          }
          #sub-goonworth .gw-donut-center-v {
            font-family: var(--font-mono);
            font-size: 1.2rem;
            font-weight: 600;
            color: var(--text-0);
            font-variant-numeric: tabular-nums;
            line-height: 1.2;
          }
          #sub-goonworth .gw-donut-center-p {
            font-family: var(--font-mono);
            font-size: 11.5px;
            color: var(--text-1);
            margin-top: 3px;
          }
          #sub-goonworth .gw-legend {
            width: 100%;
            display: flex;
            flex-direction: column;
            gap: 7px;
            min-width: 0;
          }
          #sub-goonworth .gw-legend-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 7px 10px;
            border-radius: 7px;
            background: var(--bg-0);
            border: 1px solid var(--border);
            cursor: pointer;
            transition: border-color 0.15s, background 0.15s, opacity 0.15s;
          }
          #sub-goonworth .gw-legend-row:hover,
          #sub-goonworth .gw-legend-row.is-active {
            border-color: var(--border-gold);
            background: rgba(212, 168, 67, 0.06);
          }
          #sub-goonworth .gw-legend-row.is-dim {
            opacity: 0.52;
          }
          #sub-goonworth .gw-legend-left {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            font-size: 12.5px;
            color: var(--text-0);
          }
          #sub-goonworth .gw-swatch {
            width: 9px;
            height: 9px;
            border-radius: 2px;
            flex-shrink: 0;
          }
          #sub-goonworth .gw-legend-right {
            display: inline-flex;
            align-items: baseline;
            gap: 8px;
            font-family: var(--font-mono);
            font-size: 12px;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
          }
          #sub-goonworth .gw-legend-pct {
            color: var(--text-2);
            font-size: 11px;
            min-width: 42px;
            text-align: right;
          }
          #sub-goonworth .gw-bs-table td {
            padding: 10px 8px;
            vertical-align: middle;
          }
          #sub-goonworth .gw-bs-label {
            display: flex;
            flex-direction: column;
            gap: 2px;
            white-space: normal;
          }
          #sub-goonworth .gw-bs-name {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            font-size: 13px;
            font-weight: 500;
            color: var(--text-0);
          }
          #sub-goonworth .gw-bs-sub {
            font-family: var(--font-mono);
            font-size: 11px;
            color: var(--text-2);
          }
          #sub-goonworth .gw-bs-link {
            color: var(--text-2);
            text-decoration: none;
            font-family: var(--font-mono);
            font-size: 13px;
            padding: 2px 5px;
            border-radius: 5px;
            transition: color 0.15s, background 0.15s;
          }
          #sub-goonworth .gw-bs-link:hover {
            color: var(--gold);
            background: var(--gold-soft);
          }
          #sub-goonworth .gw-bs-liability td {
            border-top: 1px solid var(--border);
          }
          #sub-goonworth .gw-bs-total td {
            border-top: 1px solid var(--border-gold);
            padding-top: 12px;
            font-weight: 600;
          }
        </style>

        <!-- HERO NET WORTH CARD -->
        <section class="card highlight">
          <div class="gw-hero-head">
            <div class="gw-brand-wrap">
              <h2 class="score-brand gw-brand">Goon<em>Worth</em><sup class="tm">™</sup></h2>
              <span class="gw-submeta" id="gwUpdatedAt">Syncing live balance sheet...</span>
            </div>
            <div class="tabs" id="gwRangeTabs" role="tablist" aria-label="Net worth timeframe">
              <button type="button" class="tab" data-gw-range="1d" role="tab" aria-selected="false">1D</button>
              <button type="button" class="tab active" data-gw-range="7d" role="tab" aria-selected="true">7D</button>
              <button type="button" class="tab" data-gw-range="30d" role="tab" aria-selected="false">30D</button>
              <button type="button" class="tab" data-gw-range="all" role="tab" aria-selected="false">ALL</button>
            </div>
          </div>

          <div class="gw-hero-figure">
            <div>
              <span class="gw-net-val gold" id="gwNetWorth">—</span><span class="gw-net-unit">CC</span>
            </div>
            <div class="gw-delta muted" id="gwDelta">—</div>
          </div>

          <div class="grid-3" style="margin-bottom:16px;">
            <div class="mini-stat">
              <div class="k">Total Assets</div>
              <div class="v" id="gwTotalAssets">—</div>
            </div>
            <div class="mini-stat">
              <div class="k">Total Liabilities</div>
              <div class="v muted" id="gwTotalLiabilities">—</div>
            </div>
            <div class="mini-stat">
              <div class="k">Debt Ratio</div>
              <div class="v muted" id="gwDebtRatio">—</div>
            </div>
          </div>

          <div class="gw-chart-wrap" id="gwChartWrap">
            <div class="gw-chart-tip" id="gwChartTip"></div>
            <svg id="gwHistorySvg" viewBox="0 0 760 220" class="gw-chart-svg" role="img" aria-label="GoonWorth net worth history chart"></svg>
            <div class="gw-chart-note hidden" id="gwChartNote"></div>
          </div>
        </section>

        <!-- 2-COLUMN ALLOCATION & BALANCE SHEET BREAKDOWN -->
        <div class="grid-2" style="margin-bottom:0;">
          <!-- Left Card: Asset Allocation Donut -->
          <section class="card">
            <div class="section-head">
              <h3 class="section-title">Asset Allocation</h3>
              <span class="mono muted" id="gwAllocMeta" style="font-size:11.5px;"></span>
            </div>
            <div class="gw-alloc-body">
              <div class="gw-donut-wrap">
                <svg id="gwDonutSvg" viewBox="0 0 200 200" class="gw-donut-svg" role="img" aria-label="Asset allocation donut chart"></svg>
                <div class="gw-donut-center">
                  <div class="gw-donut-center-k" id="gwDonutCenterK">Total Assets</div>
                  <div class="gw-donut-center-v" id="gwDonutCenterV">—</div>
                  <div class="gw-donut-center-p" id="gwDonutCenterP"></div>
                </div>
              </div>
              <div class="gw-legend" id="gwAllocLegend">
                <div class="empty" style="padding:18px 8px;">Loading allocation...</div>
              </div>
            </div>
          </section>

          <!-- Right Card: Balance Sheet Breakdown -->
          <section class="card">
            <div class="section-head">
              <h3 class="section-title">Balance Sheet</h3>
            </div>
            <div class="table-wrap">
              <table class="gw-bs-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th class="num">Value</th>
                    <th class="num">Share</th>
                    <th class="num"></th>
                  </tr>
                </thead>
                <tbody id="gwBreakdownBody">
                  <tr><td colspan="4" class="empty">Loading balance sheet...</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>`;

export const GOONWORTH_CLIENT_SCRIPT = `    if (!state.goonworth) {
      state.goonworth = {
        data: null,
        range: '7d',
        reqSeq: 0,
        hoveredSlice: null,
        chartMeta: null,
      };
    }

    let goonWorthEventsBound = false;

    const GW_PALETTE = [
      { key: 'wallet', label: 'Clod Wallet', color: '#38bdf8' },
      { key: 'deposits', label: 'GoonBank Deposits', color: '#d4a843' },
      { key: 'bonds', label: 'GoonBank Bonds', color: '#22c55e' },
      { key: 'reserveShares', label: 'Reserve Pool Shares', color: '#f59e0b' },
      { key: 'clodStreet', label: 'ClodStreet', color: '#a78bfa' },
    ];

    const GW_RANGE_LABELS = {
      '1d': 'past 24h',
      '7d': 'past 7d',
      '30d': 'past 30d',
      all: 'all time',
    };

    function gwFmtCompact(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
      const abs = Math.abs(n);
      const sign = n < 0 ? '−' : '';
      if (abs >= 1e9) return sign + (abs / 1e9).toFixed(2).replace(/\\.?0+$/, '') + 'B';
      if (abs >= 1e6) return sign + (abs / 1e6).toFixed(2).replace(/\\.?0+$/, '') + 'M';
      if (abs >= 1e4) return sign + (abs / 1e3).toFixed(1).replace(/\\.?0+$/, '') + 'k';
      return sign + fmtNum(abs);
    }

    function gwFmtSigned(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      if (n > 0) return '+' + fmtNum(n);
      if (n < 0) return '−' + fmtNum(Math.abs(n));
      return '0';
    }

    function gwFmtTimeTick(ms, spanMs, sameEstDay, sameEstYear) {
      const d = new Date(ms - 5 * 60 * 60 * 1000);
      if (Number.isNaN(d.getTime())) return '';
      const iso = d.toISOString();
      if (spanMs < 2 * 60 * 1000) return iso.slice(11, 19) + ' EST';
      if (spanMs <= 24 * 60 * 60 * 1000 && sameEstDay) return iso.slice(11, 16) + ' EST';
      if (spanMs <= 72 * 60 * 60 * 1000) return iso.slice(5, 10) + ' ' + iso.slice(11, 16);
      if (sameEstYear) return iso.slice(5, 10);
      return iso.slice(0, 10);
    }

    function gwFmtTooltipTs(iso) {
      if (typeof fmtUtc === 'function') return fmtUtc(iso);
      const d = new Date(new Date(iso).getTime() - 5 * 60 * 60 * 1000);
      return Number.isNaN(d.getTime()) ? String(iso || '') : d.toISOString().replace('T', ' ').slice(0, 16) + ' EST';
    }

    function renderGoonWorthChart(data) {
      const svg = document.getElementById('gwHistorySvg');
      const noteEl = document.getElementById('gwChartNote');
      const tipEl = document.getElementById('gwChartTip');
      if (!svg) return;
      if (tipEl) tipEl.classList.remove('show');

      const history = Array.isArray(data?.history) ? data.history : [];
      const range = data?.range || state.goonworth.range || '7d';
      const W = 760;
      const H = 220;
      const padL = 62;
      const padR = 20;
      const padT = 18;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      if (history.length === 0) {
        state.goonworth.chartMeta = null;
        svg.innerHTML =
          '<text x="' + (W / 2) + '" y="' + (H / 2) + '" text-anchor="middle" fill="#666f7d" font-size="12" font-family="JetBrains Mono,monospace">No net worth history recorded yet.</text>';
        if (noteEl) {
          noteEl.classList.add('hidden');
          noteEl.textContent = '';
        }
        return;
      }

      if (history.length === 1) {
        const pt = history[0];
        const yMid = padT + plotH * 0.5;
        const xEnd = W - padR - 4;
        const val = Number(pt.netWorth) || 0;
        const areaD = 'M' + padL + ',' + yMid.toFixed(1) + ' L' + xEnd.toFixed(1) + ',' + yMid.toFixed(1) + ' L' + xEnd.toFixed(1) + ',' + (H - padB) + ' L' + padL + ',' + (H - padB) + ' Z';
        svg.innerHTML =
          '<defs><linearGradient id="gwAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#d4a843" stop-opacity="0.18" />' +
            '<stop offset="100%" stop-color="#d4a843" stop-opacity="0" />' +
          '</linearGradient></defs>' +
          '<line x1="' + padL + '" y1="' + yMid.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yMid.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,4" />' +
          '<text x="' + (padL - 8) + '" y="' + (yMid + 4).toFixed(1) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(gwFmtCompact(val)) + '</text>' +
          '<path d="' + areaD + '" fill="url(#gwAreaGrad)" />' +
          '<line x1="' + padL + '" y1="' + yMid.toFixed(1) + '" x2="' + xEnd.toFixed(1) + '" y2="' + yMid.toFixed(1) + '" stroke="#d4a843" stroke-width="2" stroke-dasharray="5,4" opacity="0.75" />' +
          '<circle cx="' + xEnd.toFixed(1) + '" cy="' + yMid.toFixed(1) + '" r="8" fill="#d4a843" opacity="0.18" />' +
          '<circle cx="' + xEnd.toFixed(1) + '" cy="' + yMid.toFixed(1) + '" r="4.5" fill="#d4a843" stroke="#07090b" stroke-width="1.5" />' +
          '<text x="' + xEnd.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="end" fill="#a4acb8" font-size="10.5" font-family="JetBrains Mono,monospace">Now</text>';
        state.goonworth.chartMeta = {
          W, H, padL, padR, padT, padB,
          coords: [{ x: xEnd, y: yMid, pt }],
        };
        if (noteEl) {
          noteEl.textContent = 'Tracking started — live snapshots accumulate automatically as your balances move.';
          noteEl.classList.remove('hidden');
        }
        return;
      }

      if (noteEl) {
        noteEl.classList.add('hidden');
        noteEl.textContent = '';
      }

      const vals = history.map((p) => Number(p.netWorth) || 0);
      let minV = Math.min.apply(null, vals);
      let maxV = Math.max.apply(null, vals);
      if (Math.abs(maxV - minV) < 0.01) {
        const pad = Math.max(10, Math.abs(maxV) * 0.04);
        minV -= pad;
        maxV += pad;
      } else {
        const margin = (maxV - minV) * 0.1;
        minV -= margin;
        maxV += margin;
      }
      const spanV = Math.max(0.01, maxV - minV);

      const minT = Number(history[0].t) || 0;
      const maxT = Number(history[history.length - 1].t) || minT + 1;
      const spanT = Math.max(1, maxT - minT);

      const xFor = (pt, idx) => {
        if (maxT <= minT) {
          return padL + (idx / Math.max(1, history.length - 1)) * plotW;
        }
        return padL + ((Number(pt.t) - minT) / spanT) * plotW;
      };
      const yFor = (v) => padT + plotH - ((v - minV) / spanV) * plotH;

      const coords = history.map((pt, idx) => ({
        x: xFor(pt, idx),
        y: yFor(Number(pt.netWorth) || 0),
        pt,
      }));

      const gridLines = [];
      for (let i = 0; i <= 3; i++) {
        const val = minV + (spanV * i) / 3;
        const y = yFor(val);
        gridLines.push(
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,4" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(gwFmtCompact(val)) + '</text>'
        );
      }

      const sameUtcDay = new Date(minT - 5 * 60 * 60 * 1000).toISOString().slice(0, 10) === new Date(maxT - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const sameUtcYear = new Date(minT - 5 * 60 * 60 * 1000).toISOString().slice(0, 4) === new Date(maxT - 5 * 60 * 60 * 1000).toISOString().slice(0, 4);
      const tickCount = 5;
      const rawTicks = [];
      for (let i = 0; i < tickCount; i++) {
        const frac = i / (tickCount - 1);
        const t = minT + frac * spanT;
        const x = padL + frac * plotW;
        const anchor = i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle';
        const label = i === tickCount - 1 ? 'Now' : gwFmtTimeTick(t, spanT, sameUtcDay, sameUtcYear);
        rawTicks.push({ x, anchor, label, isEdge: i === 0 || i === tickCount - 1 });
      }
      const xTicks = [];
      const seenLabels = new Set();
      const firstTick = rawTicks[0];
      const lastTick = rawTicks[rawTicks.length - 1];
      const minGap = 76;
      if (firstTick) {
        seenLabels.add(firstTick.label);
        xTicks.push(firstTick);
      }
      for (let i = 1; i < rawTicks.length - 1; i++) {
        const tk = rawTicks[i];
        if (!tk.label || seenLabels.has(tk.label) || tk.label === lastTick?.label) continue;
        const prev = xTicks[xTicks.length - 1];
        if (prev && tk.x - prev.x < minGap) continue;
        if (lastTick && lastTick.x - tk.x < minGap) continue;
        seenLabels.add(tk.label);
        xTicks.push(tk);
      }
      if (lastTick) {
        xTicks.push(lastTick);
      }
      const xTicksHtml = xTicks.map((tk) => (
        '<text x="' + tk.x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + tk.anchor + '" fill="#666f7d" font-size="10.5" font-family="JetBrains Mono,monospace">' + esc(tk.label) + '</text>'
      ));

      const linePath = coords
        .map((c, i) => (i === 0 ? 'M' : 'L') + c.x.toFixed(1) + ',' + c.y.toFixed(1))
        .join(' ');
      const last = coords[coords.length - 1];
      const first = coords[0];
      const areaPath =
        linePath +
        ' L' + last.x.toFixed(1) + ',' + (H - padB) +
        ' L' + first.x.toFixed(1) + ',' + (H - padB) + ' Z';

      svg.innerHTML =
        '<defs><linearGradient id="gwAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#d4a843" stop-opacity="0.24" />' +
          '<stop offset="100%" stop-color="#d4a843" stop-opacity="0" />' +
        '</linearGradient></defs>' +
        gridLines.join('') +
        xTicksHtml.join('') +
        '<path d="' + areaPath + '" fill="url(#gwAreaGrad)" />' +
        '<path d="' + linePath + '" fill="none" stroke="#d4a843" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" />' +
        '<circle cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="4" fill="#d4a843" stroke="#07090b" stroke-width="1.5" />' +
        '<line id="gwCrosshairLine" x1="0" y1="' + padT + '" x2="0" y2="' + (H - padB) + '" stroke="rgba(212,168,67,0.5)" stroke-width="1" stroke-dasharray="3,3" style="display:none;" />' +
        '<circle id="gwCrosshairDot" cx="0" cy="0" r="5" fill="#d4a843" stroke="#07090b" stroke-width="2" style="display:none;" />' +
        '<rect id="gwChartHit" x="' + padL + '" y="' + padT + '" width="' + plotW + '" height="' + plotH + '" fill="transparent" style="cursor:crosshair;" />';

      state.goonworth.chartMeta = { W, H, padL, padR, padT, padB, coords };
    }

    function updateGoonWorthCrosshair(clientX) {
      const meta = state.goonworth.chartMeta;
      const svg = document.getElementById('gwHistorySvg');
      const wrap = document.getElementById('gwChartWrap');
      const tip = document.getElementById('gwChartTip');
      if (!meta || !svg || !wrap || !tip || !meta.coords || meta.coords.length === 0) return;

      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * meta.W;

      let nearest = meta.coords[0];
      let bestDist = Math.abs(svgX - nearest.x);
      for (let i = 1; i < meta.coords.length; i++) {
        const d = Math.abs(svgX - meta.coords[i].x);
        if (d < bestDist) {
          bestDist = d;
          nearest = meta.coords[i];
        }
      }

      const lineEl = document.getElementById('gwCrosshairLine');
      const dotEl = document.getElementById('gwCrosshairDot');
      if (lineEl) {
        lineEl.setAttribute('x1', nearest.x.toFixed(1));
        lineEl.setAttribute('x2', nearest.x.toFixed(1));
        lineEl.style.display = '';
      }
      if (dotEl) {
        dotEl.setAttribute('cx', nearest.x.toFixed(1));
        dotEl.setAttribute('cy', nearest.y.toFixed(1));
        dotEl.style.display = '';
      }

      const pt = nearest.pt;
      tip.innerHTML =
        '<div class="gw-chart-tip-val">' + esc(fmtNum(pt.netWorth)) + ' CC</div>' +
        '<div class="gw-chart-tip-ts">' + esc(gwFmtTooltipTs(pt.capturedAt)) + '</div>' +
        '<div class="gw-chart-tip-row"><span>Wallet</span><span>' + esc(fmtNum(pt.wallet)) + '</span></div>' +
        '<div class="gw-chart-tip-row"><span>Deposits</span><span>' + esc(fmtNum(pt.deposits)) + '</span></div>' +
        '<div class="gw-chart-tip-row"><span>Bonds</span><span>' + esc(fmtNum(pt.bonds)) + '</span></div>' +
        '<div class="gw-chart-tip-row"><span>Reserve Shares</span><span>' + esc(fmtNum(pt.reserveShares || 0)) + '</span></div>' +
        '<div class="gw-chart-tip-row"><span>ClodStreet</span><span>' + esc(fmtNum(pt.clodStreet)) + '</span></div>' +
        (pt.loans > 0 ? '<div class="gw-chart-tip-row"><span class="neg">Loans</span><span class="neg">−' + esc(fmtNum(pt.loans)) + '</span></div>' : '');

      const wrapRect = wrap.getBoundingClientRect();
      const pxX = (nearest.x / meta.W) * rect.width + (rect.left - wrapRect.left);
      const tipW = Math.max(185, tip.offsetWidth || 185);
      const placeLeft = pxX > wrapRect.width * 0.58;
      const leftPx = placeLeft ? Math.max(10, pxX - tipW - 14) : Math.min(wrapRect.width - tipW - 10, pxX + 14);
      tip.style.left = Math.max(10, leftPx).toFixed(0) + 'px';
      tip.classList.add('show');
    }

    function clearGoonWorthCrosshair() {
      const lineEl = document.getElementById('gwCrosshairLine');
      const dotEl = document.getElementById('gwCrosshairDot');
      const tip = document.getElementById('gwChartTip');
      if (lineEl) lineEl.style.display = 'none';
      if (dotEl) dotEl.style.display = 'none';
      if (tip) tip.classList.remove('show');
    }

    function renderGoonWorthDonut(data, hoverKey) {
      const svg = document.getElementById('gwDonutSvg');
      const legendEl = document.getElementById('gwAllocLegend');
      const centerK = document.getElementById('gwDonutCenterK');
      const centerV = document.getElementById('gwDonutCenterV');
      const centerP = document.getElementById('gwDonutCenterP');
      if (!svg || !legendEl) return;

      const slices = GW_PALETTE.map((item) => {
        const raw = Number(data?.[item.key]) || 0;
        return {
          key: item.key,
          label: item.label,
          color: item.color,
          raw,
          val: Math.max(0, raw),
        };
      });

      const positiveTotal = slices.reduce((s, item) => s + item.val, 0);
      const R = 74;
      const CX = 100;
      const CY = 100;
      const C = 2 * Math.PI * R;

      if (positiveTotal <= 0) {
        svg.innerHTML =
          '<circle cx="' + CX + '" cy="' + CY + '" r="' + R + '" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="18" />';
        if (centerK) centerK.textContent = 'Total Assets';
        if (centerV) centerV.textContent = '0';
        if (centerP) centerP.textContent = '';
      } else {
        let offset = 0;
        const arcs = [
          '<circle cx="' + CX + '" cy="' + CY + '" r="' + R + '" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="18" />',
        ];
        for (let i = 0; i < slices.length; i++) {
          const s = slices[i];
          if (s.val <= 0) continue;
          const frac = s.val / positiveTotal;
          const len = Math.max(1.5, frac * C);
          const gap = slices.filter((x) => x.val > 0).length > 1 ? Math.min(2.2, len * 0.25) : 0;
          const dashLen = Math.max(0.8, len - gap);
          const isActive = hoverKey === s.key;
          const isDim = Boolean(hoverKey && hoverKey !== s.key);
          arcs.push(
            '<circle class="gw-donut-arc" data-gw-slice="' + esc(s.key) + '"' +
              ' cx="' + CX + '" cy="' + CY + '" r="' + R + '"' +
              ' fill="none" stroke="' + s.color + '"' +
              ' stroke-width="' + (isActive ? '21' : '18') + '"' +
              ' opacity="' + (isDim ? '0.32' : '1') + '"' +
              ' stroke-dasharray="' + dashLen.toFixed(2) + ' ' + C.toFixed(2) + '"' +
              ' stroke-dashoffset="' + (-offset).toFixed(2) + '"' +
              ' transform="rotate(-90 ' + CX + ' ' + CY + ')" />'
          );
          offset += len;
        }
        svg.innerHTML = arcs.join('');

        const activeSlice = hoverKey ? slices.find((s) => s.key === hoverKey) : null;
        if (activeSlice) {
          const pct = positiveTotal > 0 ? (activeSlice.val / positiveTotal) * 100 : 0;
          if (centerK) centerK.textContent = activeSlice.label;
          if (centerV) centerV.textContent = fmtNum(activeSlice.raw);
          if (centerP) centerP.textContent = pct.toFixed(1) + '% of assets';
        } else {
          if (centerK) centerK.textContent = 'Total Assets';
          if (centerV) centerV.textContent = fmtNum(data?.totalAssets ?? positiveTotal);
          if (centerP) centerP.textContent = '100%';
        }
      }

      legendEl.innerHTML = slices.map((s) => {
        const pct = positiveTotal > 0 ? (s.val / positiveTotal) * 100 : 0;
        const isActive = hoverKey === s.key;
        const isDim = Boolean(hoverKey && hoverKey !== s.key);
        const cls = 'gw-legend-row' + (isActive ? ' is-active' : '') + (isDim ? ' is-dim' : '');
        const subSuffix = s.key === 'clodStreet' && data && !data.clodStreetConnected ? ' · offline' : '';
        return (
          '<div class="' + cls + '" data-gw-slice="' + esc(s.key) + '">' +
            '<span class="gw-legend-left">' +
              '<span class="gw-swatch" style="background:' + s.color + ';"></span>' +
              '<span>' + esc(s.label + subSuffix) + '</span>' +
            '</span>' +
            '<span class="gw-legend-right">' +
              '<span>' + esc(fmtNum(s.raw)) + '</span>' +
              '<span class="gw-legend-pct">' + pct.toFixed(1) + '%</span>' +
            '</span>' +
          '</div>'
        );
      }).join('');
    }

    function renderGoonWorthBreakdown(data) {
      const tbody = document.getElementById('gwBreakdownBody');
      if (!tbody || !data) return;

      const positiveAssets =
        Math.max(0, Number(data.wallet) || 0) +
        Math.max(0, Number(data.deposits) || 0) +
        Math.max(0, Number(data.bonds) || 0) +
        Math.max(0, Number(data.reserveShares) || 0) +
        Math.max(0, Number(data.clodStreet) || 0);
      const pctOf = (v) => (positiveAssets > 0 && v > 0 ? ((v / positiveAssets) * 100).toFixed(1) + '%' : '0.0%');

      const bd = data.breakdown || {};
      const csUrl = data.clodStreetBaseUrl || 'https://clodstreet.apatel.xyz';

      const walletSub = data.walletLive
        ? ('wallet@' + (data.displayName || 'user'))
        : 'Cached wallet balance';

      const depLocked = (bd.depositsCrossCollateral || 0) + (bd.depositsCollateral || 0);
      const depSub = depLocked > 0
        ? (fmtNum(bd.depositsWithdrawable ?? Math.max(0, (data.deposits || 0) - depLocked)) + ' withdrawable · ' + fmtNum(depLocked) + ' locked')
        : ('Withdrawable: ' + fmtNum(bd.depositsWithdrawable ?? data.deposits));

      const bondsSub = (data.bondsCount || 0) > 0
        ? (data.bondsCount + ' active · Principal ' + fmtNum(data.bondsPrincipal) + ' · Face ' + fmtNum(data.bondsFaceValue))
        : 'No active bonds';

      let csSub = 'Offline';
      if (data.clodStreetConnected) {
        const openN = bd.clodStreetOpenPositionsCount || 0;
        const cashStr = 'Cash ' + fmtNum(bd.clodStreetCash || 0);
        csSub = openN > 0
          ? (cashStr + ' · ' + openN + ' pos · P&L ' + gwFmtSigned(bd.clodStreetUnrealizedPnl || 0))
          : (cashStr + ' · 0 open positions');
      }

      const loansSub = (data.loans || 0) > 0
        ? ('Principal ' + fmtNum(data.loansPrincipal || 0) + ' · Interest ' + fmtNum(data.loansAccruedInterest || 0))
        : 'No active debt';

      const rows = [
        {
          color: '#38bdf8',
          name: 'Clod Wallet',
          sub: walletSub,
          valText: fmtNum(data.wallet),
          valCls: '',
          share: pctOf(data.wallet),
          linkHtml: '<a href="/account/wallet" data-route="/account/wallet" class="gw-bs-link" title="Open Wallet">→</a>',
          rowCls: '',
        },
        {
          color: '#d4a843',
          name: 'GoonBank Deposits',
          sub: depSub,
          valText: fmtNum(data.deposits),
          valCls: 'gold',
          share: pctOf(data.deposits),
          linkHtml: '<a href="/account/wallet" data-route="/account/wallet" class="gw-bs-link" title="Manage Deposits">→</a>',
          rowCls: '',
        },
        {
          color: '#22c55e',
          name: 'GoonBank Bonds',
          sub: bondsSub,
          valText: fmtNum(data.bonds),
          valCls: data.bonds > 0 ? 'pos' : 'muted',
          share: pctOf(data.bonds),
          linkHtml: '<a href="/account/bonds" data-route="/account/bonds" class="gw-bs-link" title="View Bonds">→</a>',
          rowCls: '',
        },
        {
          color: '#f59e0b',
          name: 'Reserve Pool Shares',
          sub: 'Reserve Pool shares',
          valText: fmtNum(data.reserveShares || 0),
          valCls: (data.reserveShares || 0) > 0 ? 'gold' : 'muted',
          share: pctOf(data.reserveShares || 0),
          linkHtml: '<a href="/account/reserve" data-route="/account/reserve" class="gw-bs-link" title="Open Reserve Pool">→</a>',
          rowCls: '',
        },
        {
          color: '#a78bfa',
          name: 'ClodStreet',
          sub: csSub,
          valText: data.clodStreetConnected ? fmtNum(data.clodStreet) : '—',
          valCls: !data.clodStreetConnected ? 'muted' : data.clodStreet < 0 ? 'neg' : '',
          share: data.clodStreetConnected ? pctOf(data.clodStreet) : '—',
          linkHtml: '<a href="' + esc(csUrl) + '" target="_blank" rel="noopener noreferrer" class="gw-bs-link" title="Open ClodStreet">↗</a>',
          rowCls: '',
        },
        {
          color: '#ef4444',
          name: 'Active Loans',
          sub: loansSub,
          valText: data.loans > 0 ? ('−' + fmtNum(data.loans)) : '0',
          valCls: data.loans > 0 ? 'neg' : 'muted',
          share: data.loans > 0 ? (fmtNum(data.debtRatioPct) + '%') : '0.0%',
          linkHtml: '<a href="/account/loans" data-route="/account/loans" class="gw-bs-link" title="Manage Loans">→</a>',
          rowCls: 'gw-bs-liability',
        },
      ];

      const bodyHtml = rows.map((r) => (
        '<tr class="' + r.rowCls + '">' +
          '<td>' +
            '<div class="gw-bs-label">' +
              '<span class="gw-bs-name"><span class="gw-swatch" style="background:' + r.color + ';"></span>' + esc(r.name) + '</span>' +
              '<span class="gw-bs-sub">' + esc(r.sub) + '</span>' +
            '</div>' +
          '</td>' +
          '<td class="num ' + r.valCls + '">' + esc(r.valText) + '</td>' +
          '<td class="num muted">' + esc(r.share) + '</td>' +
          '<td class="num">' + r.linkHtml + '</td>' +
        '</tr>'
      )).join('');

      const netCls = data.netWorth < 0 ? 'neg' : 'gold';
      const totalRow =
        '<tr class="gw-bs-total">' +
          '<td>Net Worth</td>' +
          '<td class="num ' + netCls + '">' + esc(fmtNum(data.netWorth)) + '</td>' +
          '<td class="num muted">Net</td>' +
          '<td class="num"></td>' +
        '</tr>';

      tbody.innerHTML = bodyHtml + totalRow;
    }

    function renderGoonWorth(data) {
      if (!data) return;
      state.goonworth.data = data;
      state.goonworth.range = data.range || state.goonworth.range;

      document.querySelectorAll('#gwRangeTabs .tab').forEach((btn) => {
        const active = btn.dataset.gwRange === state.goonworth.range;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      const updatedEl = document.getElementById('gwUpdatedAt');
      if (updatedEl) {
        updatedEl.textContent = 'Updated ' + gwFmtTooltipTs(data.capturedAt) + (data.clodStreetConnected ? '' : ' · ClodStreet offline');
      }

      const netEl = document.getElementById('gwNetWorth');
      if (netEl) {
        netEl.textContent = fmtNum(data.netWorth);
        netEl.className = 'gw-net-val ' + (data.netWorth < 0 ? 'neg' : 'gold');
      }

      const deltaEl = document.getElementById('gwDelta');
      if (deltaEl) {
        const amt = Number(data.changeAmount) || 0;
        const pct = Number(data.changePct) || 0;
        const tone = amt > 0 ? 'pos' : amt < 0 ? 'neg' : 'muted';
        const pctSigned = pct > 0 ? ('+' + pct.toFixed(2) + '%') : pct < 0 ? ('−' + Math.abs(pct).toFixed(2) + '%') : '0.00%';
        const rangeLabel = GW_RANGE_LABELS[state.goonworth.range] || 'period';
        deltaEl.className = 'gw-delta ' + tone;
        deltaEl.innerHTML =
          esc(gwFmtSigned(amt) + ' · ' + pctSigned) +
          '<span class="gw-delta-range">' + esc(rangeLabel) + '</span>';
      }

      const assetsEl = document.getElementById('gwTotalAssets');
      if (assetsEl) assetsEl.textContent = fmtNum(data.totalAssets);

      const liabEl = document.getElementById('gwTotalLiabilities');
      if (liabEl) {
        liabEl.textContent = data.totalLiabilities > 0 ? ('−' + fmtNum(data.totalLiabilities)) : '0';
        liabEl.className = 'v ' + (data.totalLiabilities > 0 ? 'neg' : 'muted');
      }

      const debtEl = document.getElementById('gwDebtRatio');
      if (debtEl) {
        const ratio = Number(data.debtRatioPct) || 0;
        debtEl.textContent = ratio.toFixed(1) + '%';
        debtEl.className = 'v ' + (ratio >= 35 ? 'neg' : ratio > 0 ? 'gold' : 'muted');
      }

      const allocMeta = document.getElementById('gwAllocMeta');
      if (allocMeta) {
        allocMeta.textContent = '';
      }

      renderGoonWorthChart(data);
      renderGoonWorthDonut(data, state.goonworth.hoveredSlice);
      renderGoonWorthBreakdown(data);
    }

    async function loadGoonWorth(rangeOverride) {
      if (rangeOverride) {
        state.goonworth.range = rangeOverride;
      }
      const range = state.goonworth.range || '7d';
      const seq = ++state.goonworth.reqSeq;

      document.querySelectorAll('#gwRangeTabs .tab').forEach((btn) => {
        const active = btn.dataset.gwRange === range;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      try {
        const res = await fetch('/api/goonworth?range=' + encodeURIComponent(range), { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== state.goonworth.reqSeq) return;
        renderGoonWorth(data);
      } catch {
        // Ignore transient poll errors
      }
    }

    function bindGoonWorthEvents() {
      if (goonWorthEventsBound) return;
      goonWorthEventsBound = true;

      const tabsEl = document.getElementById('gwRangeTabs');
      if (tabsEl) {
        tabsEl.addEventListener('click', (e) => {
          const btn = e.target.closest('button[data-gw-range]');
          if (!btn) return;
          const nextRange = btn.dataset.gwRange;
          if (!nextRange) return;
          void loadGoonWorth(nextRange);
        });
      }

      const chartSvg = document.getElementById('gwHistorySvg');
      if (chartSvg) {
        chartSvg.addEventListener('mousemove', (e) => {
          updateGoonWorthCrosshair(e.clientX);
        });
        chartSvg.addEventListener('mouseleave', () => {
          clearGoonWorthCrosshair();
        });
        chartSvg.addEventListener('touchmove', (e) => {
          if (e.touches && e.touches.length > 0) {
            updateGoonWorthCrosshair(e.touches[0].clientX);
          }
        }, { passive: true });
        chartSvg.addEventListener('touchend', () => {
          clearGoonWorthCrosshair();
        });
      }

      const setSliceHover = (key) => {
        if (state.goonworth.hoveredSlice === key) return;
        state.goonworth.hoveredSlice = key;
        if (state.goonworth.data) {
          renderGoonWorthDonut(state.goonworth.data, key);
        }
      };

      const donutSvg = document.getElementById('gwDonutSvg');
      if (donutSvg) {
        donutSvg.addEventListener('mouseover', (e) => {
          const el = e.target.closest('[data-gw-slice]');
          setSliceHover(el ? el.dataset.gwSlice : null);
        });
        donutSvg.addEventListener('mouseleave', () => setSliceHover(null));
      }

      const legendEl = document.getElementById('gwAllocLegend');
      if (legendEl) {
        legendEl.addEventListener('mouseover', (e) => {
          const el = e.target.closest('[data-gw-slice]');
          if (el) setSliceHover(el.dataset.gwSlice);
        });
        legendEl.addEventListener('mouseleave', () => setSliceHover(null));
      }
    }

    bindGoonWorthEvents();`;
