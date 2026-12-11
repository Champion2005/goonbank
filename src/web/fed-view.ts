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
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="tag balanced" id="fedStanceTag">neutral</span>
            <span class="tag" id="fedCurveTag">normal curve</span>
            <a href="/bonds" data-route="/bonds" style="color:var(--gold);text-decoration:none;font-size:12px;margin-left:4px;">Trade Bonds →</a>
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:14px;">
          <div class="mini-stat">
            <div class="k">Today&rsquo;s Savings Rate</div>
            <div class="v gold" id="fedCurrentRate" style="font-size:1.4rem;">1.00% / day</div>
          </div>
          <div class="mini-stat">
            <div class="k">Projected Next Rate</div>
            <div class="v" id="fedProjectedRate" style="font-size:1.4rem;">1.00% / day</div>
          </div>
          <div class="mini-stat">
            <div class="k">30-Day Bond Yield</div>
            <div class="v pos" id="fed30dRate" style="font-size:1.4rem;">1.55% / day</div>
          </div>
        </div>

        <p class="muted" style="font-size:12.5px;margin-bottom:14px;">
          Daily savings and bond rates adjust automatically at 12:00 AM ET from live treasury issuance, deposit share, velocity, and credit demand.
        </p>

        <div class="grid-4" style="margin-bottom:16px;">
          <div class="mini-stat">
            <div class="k">Inflation / Issuance</div>
            <div class="v" id="fedDriverInfl">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Bank Share</div>
            <div class="v" id="fedDriverHoard">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Economy Velocity</div>
            <div class="v" id="fedDriverVel">0 bps</div>
          </div>
          <div class="mini-stat">
            <div class="k">Credit &amp; Reserve</div>
            <div class="v" id="fedDriverCred">0 bps</div>
          </div>
        </div>

        <div class="fed-curve-wrap">
          <div class="section-head" style="margin-bottom:8px;">
            <span class="mono muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.08em;">GoonBank Bonds Yield Curve (1D · 3D · 7D · 30D)</span>
            <div class="flow-legend">
              <span class="flow-legend-item"><span class="flow-swatch out"></span>Today&rsquo;s Locked Curve</span>
              <span class="flow-legend-item"><span class="flow-swatch proj"></span>Live Projection</span>
            </div>
          </div>
          <svg id="fedCurveSvg" viewBox="0 0 640 180" class="fed-curve-svg" role="img" aria-label="GoonBank Bonds Yield Curve"></svg>
        </div>
      </section>

      <!-- Merged Simplified Research: Treasury Flow Macro Gauge -->
      <section class="card" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title">Treasury Flow Research</h2>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="mono muted" id="researchSyncedAt" style="font-size:11.5px;">Syncing...</span>
            <span class="tag dormant" id="macroRegimeTag">syncing</span>
          </div>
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
      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Daily Policy History</h2>
          <span class="mono muted" style="font-size:12px;">Published at 12:00 AM ET</span>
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
              <tr><td colspan="8" class="empty">No policy history yet.</td></tr>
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

    function renderFedOverview(data) {
      if (!data || !data.current) return;
      state.fed.data = data;

      const cur = data.current;
      const proj = data.projected || cur;
      const deltaBps = Number(data.projectedDeltaBps || 0);

      const dateEl = document.getElementById('fedDecisionDate');
      if (dateEl) dateEl.textContent = 'Policy Date: ' + cur.runDate + ' ET';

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
        const deltaStr = deltaBps === 0 ? ' (steady)' : ' (' + fedFmtBpsSigned(deltaBps) + ')';
        projRateEl.textContent = fedFmtPct2(proj.baseDailyRateBps) + ' / d' + deltaStr;
        projRateEl.className = 'v ' + (deltaBps > 0 ? 'gold' : deltaBps < 0 ? 'pos' : '');
      }

      const rate30El = document.getElementById('fed30dRate');
      if (rate30El) rate30El.textContent = fedFmtPct2(cur.bond30dRateBps) + ' / day';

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

      const histBody = document.getElementById('fedHistoryBody');
      const history = Array.isArray(data.history) ? data.history : [];
      if (histBody) {
        if (history.length === 0) {
          histBody.innerHTML = '<tr><td colspan="8" class="empty">No policy history yet.</td></tr>';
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

      if (typeof renderBondsPage === 'function') {
        renderBondsPage(data);
      }
      if (typeof renderCommandRunner === 'function') {
        renderCommandRunner(false);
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
      const regimeEl = document.getElementById('macroRegimeTag');
      const needleEl = document.getElementById('macroGaugeNeedle');
      const net24El = document.getElementById('macroNet24h');
      const net7dEl = document.getElementById('macroNet7d');
      const infl24El = document.getElementById('macroInflation24h');
      const runwayEl = document.getElementById('macroRunway');
      const barsEl = document.getElementById('macroDailyBars');

      if (m) {
        if (syncedEl) syncedEl.textContent = m.syncedAt ? 'Synced ' + fmtUtc(m.syncedAt) : 'Synced';
        const regime = String(m.regime || 'dormant');
        if (regimeEl) {
          regimeEl.className = 'tag ' + regime;
          regimeEl.textContent = regime.replace(/_/g, ' ');
        }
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
    }`;
