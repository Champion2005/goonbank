export const RESEARCH_PAGE_HTML = `    <!-- PAGE 3: RESEARCH -->
    <main id="page-research" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">GoonBank <em>Research</em></h1>
        <span class="mono muted" id="researchSyncedAt" style="font-size:12px;">Syncing telemetry...</span>
      </div>

      <!-- Hero Card: Treasury Flow Macro Gauge -->
      <section class="card highlight" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title">Treasury Flow Macro Gauge</h2>
          <span class="mono muted" id="macroRegimeTag" style="font-size:12px;">Syncing</span>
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

        <div class="grid-4" style="margin-bottom:18px;">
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

      <!-- Row 2: Treasury & Supply Status -->
      <div class="grid-3">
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
            <span>Total supply: <strong id="macroTotalSupply">—</strong></span>
            <span>GoonBank share: <strong id="macroBankShare">—</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label"><span>Ledger Velocity (24h)</span></div>
          <div class="metric-val sm" id="macroVelocity">—</div>
          <div class="metric-foot">
            <span>Volume: <strong id="macroVol24h">—</strong></span>
            <span>Active wallets (24h / 7d): <strong id="macroActiveWallets">—</strong></span>
          </div>
        </section>
      </div>

      <!-- Row 3: Credit Health & Economy Signals -->
      <div class="grid-2" style="margin-bottom:0;">
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">GoonBank Credit &amp; Reserve Signals</h2>
          </div>
          <div class="grid-2" style="margin-bottom:14px;">
            <div class="mini-stat">
              <div class="k">Reserve Coverage</div>
              <div class="v" id="resReserveRatio">—</div>
            </div>
            <div class="mini-stat">
              <div class="k">Loan Utilization</div>
              <div class="v" id="resLoanUtil">—</div>
            </div>
            <div class="mini-stat">
              <div class="k">Avg GoonScore</div>
              <div class="v gold" id="resAvgScore">—</div>
            </div>
            <div class="mini-stat">
              <div class="k">On-Time vs Defaults</div>
              <div class="v" id="resRepayDefault">—</div>
            </div>
          </div>
          <div class="tier-list" id="resCreditTiers"></div>
        </section>

        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Supply Concentration &amp; Flow Breakdown</h2>
          </div>
          <div class="research-stat-list">
            <div class="research-stat-row">
              <span>Top 1 Wallet Share</span>
              <strong id="macroTop1Share">—</strong>
            </div>
            <div class="research-stat-row">
              <span>Top 3 Wallets Share</span>
              <strong id="macroTop3Share">—</strong>
            </div>
            <div class="research-stat-row">
              <span>7d Ledger Volume</span>
              <strong id="macroVol7d">—</strong>
            </div>
            <div class="research-stat-row">
              <span>7d Transfers</span>
              <strong id="macroTx7d">—</strong>
            </div>
            <div class="research-stat-row">
              <span>Wallets Tracked</span>
              <strong id="macroWalletsCnt">—</strong>
            </div>
          </div>
          <p class="research-footnote">
            All macro signals are derived strictly from public Clod Ledger <code>/api/ledger/transfers</code> &amp; <code>/api/ledger/accounts</code> telemetry alongside GoonBank reserve state. Indicators are observational only; borrowing rates remain fixed by each borrower&rsquo;s GoonScore tier.
          </p>
        </section>
      </div>
    </main>`;

export const RESEARCH_CLIENT_SCRIPT = `    if (!state.research) {
      state.research = {
        data: null,
        reqSeq: 0,
      };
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

    function researchFmtPct(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      return fmtNum(n) + '%';
    }

    function researchSignedClass(n) {
      if (typeof n !== 'number' || !Number.isFinite(n) || n === 0) return 'v';
      return n > 0 ? 'v gold' : 'v neg';
    }

    function researchRegimeLabel(regime) {
      if (!regime) return 'dormant';
      return String(regime).replace(/_/g, ' ');
    }

    function renderResearch(data) {
      if (!data) return;
      state.research.data = data;

      const m = data.macro || null;
      const b = data.bank || null;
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
        if (syncedEl) {
          syncedEl.textContent = m.syncedAt ? 'Synced ' + fmtUtc(m.syncedAt) : 'Synced';
        }
        const regime = String(m.regime || 'dormant');
        if (regimeEl) {
          regimeEl.className = 'mono muted';
          regimeEl.textContent = researchRegimeLabel(regime);
        }
        if (needleEl) {
          const pos = Math.max(-100, Math.min(100, Number(m.gaugePosition) || 0));
          const pct = (pos + 100) / 2;
          needleEl.style.left = pct.toFixed(1) + '%';
          needleEl.title = 'Gauge position: ' + (pos > 0 ? '+' : '') + pos + ' (' + researchRegimeLabel(regime) + ')';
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
          } else if (typeof m.treasuryNetFlow24h === 'number' && m.treasuryNetFlow24h < 0) {
            runwayEl.textContent = 'Net Inflow';
            runwayEl.className = 'v pos';
          } else if (m.treasuryNetFlow24h === 0) {
            runwayEl.textContent = 'Stable';
            runwayEl.className = 'v';
          } else {
            runwayEl.textContent = '—';
            runwayEl.className = 'v';
          }
        }

        if (barsEl) {
          const flows = Array.isArray(m.dailyFlows) ? m.dailyFlows : [];
          if (flows.length === 0) {
            barsEl.innerHTML = '<div class="empty" style="grid-column:1 / -1;padding:24px 12px;">No 7-day treasury flow data yet.</div>';
          } else {
            let maxVal = 0;
            for (let i = 0; i < flows.length; i++) {
              const outV = Math.max(0, Number(flows[i].outflow) || 0);
              const inV = Math.max(0, Number(flows[i].inflow) || 0);
              if (outV > maxVal) maxVal = outV;
              if (inV > maxVal) maxVal = inV;
            }
            const cols = [];
            for (let i = 0; i < flows.length; i++) {
              const f = flows[i];
              const outV = Math.max(0, Number(f.outflow) || 0);
              const inV = Math.max(0, Number(f.inflow) || 0);
              const netV = typeof f.netFlow === 'number' ? f.netFlow : (outV - inV);
              const outH = maxVal > 0 && outV > 0 ? Math.max(6, Math.round((outV / maxVal) * 100)) : 3;
              const inH = maxVal > 0 && inV > 0 ? Math.max(6, Math.round((inV / maxVal) * 100)) : 3;
              const dateFull = String(f.date || '');
              const dateShort = dateFull.length >= 10 ? dateFull.slice(5, 10) : dateFull;
              const tip = dateFull + ' UTC | Out: ' + fmtNum(outV) + ' | In: ' + fmtNum(inV) + ' | Net: ' + researchFmtSigned(netV) + ' | Txs: ' + (Number(f.txCount) || 0);
              cols.push(
                '<div class="flow-col" title="' + esc(tip) + '">' +
                  '<div class="flow-bar-pair">' +
                    '<div class="flow-bar-out' + (outV <= 0 ? ' is-zero' : '') + '" style="height:' + outH + '%;"></div>' +
                    '<div class="flow-bar-in' + (inV <= 0 ? ' is-zero' : '') + '" style="height:' + inH + '%;"></div>' +
                  '</div>' +
                  '<span class="flow-date">' + esc(dateShort) + '</span>' +
                '</div>'
              );
            }
            barsEl.innerHTML = cols.join('');
          }
        }

        const setTxt = (id, val) => {
          const el = document.getElementById(id);
          if (el) el.textContent = val;
        };
        setTxt('macroTreasuryBal', fmtNum(m.treasuryBalance));
        setTxt('macroOut24h', fmtNum(m.treasuryOutflow24h));
        setTxt('macroIn24h', fmtNum(m.treasuryInflow24h));
        setTxt('macroCirculating', fmtNum(m.circulatingSupply));
        setTxt('macroTotalSupply', fmtNum(m.totalSupply));
        setTxt('macroBankShare', researchFmtPct(m.bankShareOfCirculationPct));
        setTxt('macroVelocity', researchFmtPct(m.velocity24hPct));
        setTxt('macroVol24h', fmtNum(m.ledgerVolume24h));
        setTxt('macroActiveWallets', (Number(m.activeOwners24h) || 0) + ' / ' + (Number(m.activeOwners7d) || 0));
        setTxt('macroTop1Share', researchFmtPct(m.top1SharePct));
        setTxt('macroTop3Share', researchFmtPct(m.top3SharePct));
        setTxt('macroVol7d', fmtNum(m.ledgerVolume7d));
        setTxt('macroTx7d', fmtNum(m.ledgerTxCount7d));
        setTxt('macroWalletsCnt', fmtNum(m.walletsCount));
      } else {
        if (syncedEl) {
          syncedEl.textContent = data.clodConnected
            ? 'Awaiting first ledger sync...'
            : 'Clod telemetry unavailable';
        }
        if (regimeEl) {
          regimeEl.className = 'mono muted';
          regimeEl.textContent = data.clodConnected ? 'syncing' : 'offline';
        }
        if (needleEl) {
          needleEl.style.left = '50%';
          needleEl.title = 'Gauge position: unavailable';
        }
        const resetIds = [
          'macroNet24h', 'macroNet7d', 'macroInflation24h', 'macroRunway',
          'macroTreasuryBal', 'macroOut24h', 'macroIn24h',
          'macroCirculating', 'macroTotalSupply', 'macroBankShare',
          'macroVelocity', 'macroVol24h', 'macroActiveWallets',
          'macroTop1Share', 'macroTop3Share', 'macroVol7d', 'macroTx7d', 'macroWalletsCnt',
        ];
        for (let i = 0; i < resetIds.length; i++) {
          const el = document.getElementById(resetIds[i]);
          if (el) el.textContent = '—';
        }
        if (net24El) net24El.className = 'v';
        if (net7dEl) net7dEl.className = 'v';
        if (infl24El) infl24El.className = 'v';
        if (runwayEl) runwayEl.className = 'v';
        if (barsEl) {
          barsEl.innerHTML = '<div class="empty" style="grid-column:1 / -1;padding:24px 12px;">' +
            (data.clodConnected ? 'Waiting for first Clod ledger telemetry snapshot.' : 'Clod Ledger telemetry is not connected yet.') +
            '</div>';
        }
      }

      // GoonBank Credit & Reserve Signals (always rendered from bank + credit data)
      const ratioEl = document.getElementById('resReserveRatio');
      if (ratioEl) {
        if (b && typeof b.reserveRatioPct === 'number' && Number.isFinite(b.reserveRatioPct)) {
          ratioEl.textContent = fmtNum(b.reserveRatioPct) + '%';
          ratioEl.className = b.reserveRatioPct >= 100 ? 'v pos' : 'v neg';
        } else if (b && b.totalLiabilities === 0 && typeof b.vaultBalance === 'number') {
          ratioEl.textContent = '100%+';
          ratioEl.className = 'v pos';
        } else {
          ratioEl.textContent = '—';
          ratioEl.className = 'v';
        }
      }

      const utilEl = document.getElementById('resLoanUtil');
      if (utilEl) {
        const utilPct = b && b.loanPool && typeof b.loanPool.utilizationPct === 'number'
          ? b.loanPool.utilizationPct
          : null;
        utilEl.textContent = utilPct !== null ? fmtNum(utilPct) + '%' : '—';
      }

      const avgEl = document.getElementById('resAvgScore');
      if (avgEl) {
        if (c && typeof c.averageScore === 'number' && Number.isFinite(c.averageScore)) {
          avgEl.textContent = String(Math.round(c.averageScore));
          avgEl.title = (Number(c.scoredBorrowers) || 0) + ' scored borrower(s)';
        } else {
          avgEl.textContent = '500';
          avgEl.title = '0 scored borrowers';
        }
      }

      const repayDefEl = document.getElementById('resRepayDefault');
      if (repayDefEl) {
        const rep = c ? (Number(c.eligibleRepaymentsTotal) || 0) : 0;
        const def = c ? (Number(c.defaultsTotal) || 0) : 0;
        repayDefEl.innerHTML = '<span class="pos">' + fmtNum(rep) + '</span> <span class="muted">/</span> <span class="' + (def > 0 ? 'neg' : 'muted') + '">' + fmtNum(def) + '</span>';
      }

      const tiersEl = document.getElementById('resCreditTiers');
      if (tiersEl) {
        const defaultTiers = [
          { id: 'restricted', name: 'Restricted', minScore: 300, maxScore: 400, count: 0 },
          { id: 'standard', name: 'Standard', minScore: 401, maxScore: 600, count: 0 },
          { id: 'prime', name: 'Prime', minScore: 601, maxScore: 800, count: 0 },
          { id: 'apex', name: 'Apex', minScore: 801, maxScore: 900, count: 0 },
        ];
        const tiers = (c && Array.isArray(c.tiers) && c.tiers.length > 0) ? c.tiers : defaultTiers;
        let totalScored = c ? (Number(c.scoredBorrowers) || 0) : 0;
        if (totalScored <= 0) {
          for (let i = 0; i < tiers.length; i++) {
            totalScored += Number(tiers[i].count) || 0;
          }
        }
        const rows = [];
        for (let i = 0; i < tiers.length; i++) {
          const t = tiers[i];
          const cnt = Number(t.count) || 0;
          const pct = totalScored > 0 ? Math.round((cnt / totalScored) * 100) : 0;
          const barW = cnt > 0 ? Math.max(4, pct) : 0;
          rows.push(
            '<div class="tier-row">' +
              '<div class="tier-row-main">' +
                '<span class="tier-row-name">' + esc(t.name) + '</span>' +
                '<span class="tier-row-range">' + esc(t.minScore) + '–' + esc(t.maxScore) + '</span>' +
              '</div>' +
              '<div class="tier-row-bar"><div class="tier-row-fill ' + esc(t.id) + '" style="width:' + barW + '%;"></div></div>' +
              '<span class="tier-row-val">' + fmtNum(cnt) + (totalScored > 0 ? ' (' + pct + '%)' : '') + '</span>' +
            '</div>'
          );
        }
        tiersEl.innerHTML = rows.join('');
      }
    }

    async function loadResearch() {
      const r = state.research;
      const seq = ++r.reqSeq;
      try {
        const res = await fetch('/api/research', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== r.reqSeq) return;
        renderResearch(data);
      } catch {
        // Ignore transient fetch errors during background refresh
      }
    }`;
