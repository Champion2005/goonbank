export const GUIDE_PAGE_HTML = `    <!-- PAGE 5: GUIDE (DOCUMENTATION ONLY) -->
    <main id="page-guide" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">GoonBank <em>Guide</em></h1>
        <span class="mono muted" id="guideVaultBadge" style="font-size:12px;">Vault: goonbank@Champion</span>
      </div>

      <div class="stack">
        <div class="doc-nav-bar" style="padding-top:0;">
          <div class="tabs" id="guideTopicTabs" role="tablist" aria-label="Documentation topics">
            <button class="tab active" data-topic="all" type="button">All</button>
            <button class="tab" data-topic="quickstart" type="button">Quick Start</button>
            <button class="tab" data-topic="savings" type="button">Savings</button>
            <button class="tab" data-topic="loans" type="button">Loans</button>
            <button class="tab" data-topic="goonscore" type="button">GoonScore™</button>
            <button class="tab" data-topic="fedbonds" type="button">Fed &amp; Bonds</button>
            <button class="tab" data-topic="integrations" type="button">ClodStreet &amp; API</button>
          </div>
          <span class="mono muted" id="guideRateBadge" style="font-size:12px;">Fed: 1.00%/d</span>
        </div>

        <!-- DOC 1: QUICK START -->
        <section class="card doc-section" data-doc-topic="quickstart">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Quick Start</h2>
          </div>
          <div class="doc-steps">
            <div class="doc-step">
              <span class="doc-step-num">01</span>
              <h3>Sign In</h3>
              <p>Sign in with Discord (Doom Core membership required) to access your account, loans, and bonds.</p>
            </div>
            <div class="doc-step">
              <span class="doc-step-num">02</span>
              <h3>Save Clod Token (Optional)</h3>
              <p>Copy <strong>&ldquo;show my ledger token&rdquo;</strong> at <a class="doc-link" href="https://clod.boratto.ca/" target="_blank" rel="noopener noreferrer">clod.boratto.ca</a> and save it in <a class="doc-link" href="/account/wallet" data-route="/account/wallet">My Account → Wallet</a> (AES-256-GCM encrypted, removable anytime). Only used for actions you submit: Deposits, Wallet Repayments, Reserve Seeds, and initial ownership verification.</p>
            </div>
            <div class="doc-step">
              <span class="doc-step-num">03</span>
              <h3>Manage in My Account</h3>
              <p>Use <a class="doc-link" href="/account" data-route="/account">My Account</a> for Wallet, Loans, Bonds, Cross-Collateral, Reserve Seeding, and Activity.</p>
            </div>
          </div>
        </section>

        <!-- DOC 2: SAVINGS -->
        <section class="card doc-section" data-doc-topic="savings">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Savings: Deposits &amp; Withdrawals</h2>
            <a href="/account/wallet" data-route="/account/wallet" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Wallet →</a>
          </div>
          <div class="grid-3 doc-stat-strip">
            <div class="mini-stat">
              <div class="k">Interest Lockup</div>
              <div class="v">24 hours</div>
            </div>
            <div class="mini-stat">
              <div class="k">Compounding Schedule</div>
              <div class="v">12:00 AM ET</div>
            </div>
            <div class="mini-stat">
              <div class="k">Current Savings Rate</div>
              <div class="v gold" id="docLiveFedRate">1.00% / day</div>
            </div>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>Deposits &amp; Interest</h4>
              <ul>
                <li>Deposit via <a class="doc-link" href="/account/wallet" data-route="/account/wallet">My Account → Wallet</a> or direct Clod transfer to <span class="mono" id="docVault">goonbank@Champion</span>.</li>
                <li>Deposits become interest-eligible after <strong>24 hours</strong> (never blocks withdrawal) and compound nightly at <strong>12:00 AM ET</strong> at today&rsquo;s <strong>Federal Reserve</strong> base rate (<span class="mono">0.25%–2.00%/day</span>, floored to whole cents).</li>
                <li>Deposits stay withdrawable unless locked as loan collateral, active bonds, ClodStreet cross-collateral, or frozen by a defaulted loan.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Withdrawals, Queues &amp; Reserves</h4>
              <ul>
                <li><strong>Withdrawals (LIFO):</strong> Pull unlocked funds anytime via Wallet or a direct Clod <span class="mono">/request</span> (no token needed; 72h max SLA). Deducts newest lots first so older 24h+ lots keep earning interest.</li>
                <li><strong>Outage Auto-Queue:</strong> During Clod API downtime, UI deposits, withdrawals, and repayments queue and retry automatically.</li>
                <li><strong>Reserve Seeding:</strong> Sending via <strong>Seed</strong> (or memo starting with <span class="mono">SEED</span>) adds non-withdrawable vault liquidity. Do not start regular deposit memos with <span class="mono">SEED</span>.</li>
              </ul>
            </div>
          </div>
        </section>

        <!-- DOC 3: LOANS & COLLATERAL -->
        <section class="card doc-section" data-doc-topic="loans">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Loans &amp; Collateral</h2>
            <a href="/account/loans" data-route="/account/loans" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">My Loans →</a>
          </div>
          <div class="grid-4 doc-stat-strip">
            <div class="mini-stat">
              <div class="k">Rate Formula</div>
              <div class="v gold">Fed + Spread</div>
            </div>
            <div class="mini-stat">
              <div class="k">Term &amp; Accrual</div>
              <div class="v">7d · Continuous</div>
            </div>
            <div class="mini-stat">
              <div class="k">Utilization Surcharge</div>
              <div class="v" id="docLiveUtilSurcharge">0.00% (&gt;50% pool)</div>
            </div>
            <div class="mini-stat">
              <div class="k">Default Rate</div>
              <div class="v neg">100% / day</div>
            </div>
          </div>
          <div class="doc-tri">
            <div class="doc-pane">
              <h4>Fed-Based Pricing &amp; Compounding</h4>
              <p>Loan rates equal <strong>Today&rsquo;s Fed Rate + Tier Credit Spread</strong>, locked at origination for the <strong>7-day</strong> term (min <span class="mono">1 CC</span>). Interest accrues <strong>continuously</strong> via <span class="mono">(1 + r)^(elapsed / 24h)</span> (and continues accruing during Clod outages while defaults pause). Above <strong>50%</strong> pool utilization, new loans add <strong>+0.10%/day per 1%</strong> over 50% (up to <strong>+2.50%/day</strong> at the 75% pool cap).</p>
            </div>
            <div class="doc-pane">
              <h4>Collateral &amp; Repayment</h4>
              <p>1 open loan per user. Borrow freely up to your tier&rsquo;s uncollateralized cap; borrowing above it locks <span class="mono">loan ÷ multiplier</span> of unlocked deposits until repaid. Repay partially or in full anytime from your <strong>Clod Wallet</strong> (or memo <span class="mono">REPAY</span>) or <strong>GoonBank Deposits</strong> (interest first, then principal; partial deposit repayments keep required collateral covered). Avoid starting withdrawal <span class="mono">/request</span> memos with <span class="mono">LOAN</span>.</p>
            </div>
            <div class="doc-pane">
              <h4>Default &amp; Garnishment</h4>
              <p>Loans unpaid past <strong>7 days</strong> default at <strong>100%/day continuous</strong>, seize GoonBank deposits toward the debt, freeze withdrawals &amp; bond purchases, drop savings interest to <strong>0%</strong>, auto-garnish incoming deposits &amp; bond payouts until repaid, and deduct <strong>−150 pts</strong> from your GoonScore™.</p>
            </div>
          </div>
        </section>

        <!-- DOC 4: GOONSCORE -->
        <section class="card doc-section" data-doc-topic="goonscore">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">GoonScore™ Credit System (300–900)</h2>
              <p class="muted" style="font-size:12.5px;margin-top:2px;">Starts at <strong>500 (Standard)</strong>. Higher tiers tighten your credit spread over the Fed rate and unlock higher collateral multipliers and uncollateralized caps.</p>
            </div>
            <span class="mono muted" id="docMyScorePill" style="font-size:12px;">Base: 500 · Standard</span>
          </div>

          <div class="table-wrap" style="margin-bottom:16px;">
            <table class="tier-table">
              <thead>
                <tr>
                  <th>Score</th>
                  <th>Tier</th>
                  <th class="num">Credit Spread</th>
                  <th class="num">Live Loan Rate / d</th>
                  <th class="num">Deposit Mult.</th>
                  <th class="num">Uncollateralized</th>
                </tr>
              </thead>
              <tbody id="docTierTableBody">
                <tr><td class="mono muted">300–400</td><td>Restricted</td><td class="num muted">Fed + 17%</td><td class="num">18.00%</td><td class="num">2×</td><td class="num muted">None</td></tr>
                <tr class="is-current"><td class="mono muted">401–600</td><td>Standard</td><td class="num muted">Fed + 11%</td><td class="num gold">12.00%</td><td class="num">5×</td><td class="num">50,000</td></tr>
                <tr><td class="mono muted">601–800</td><td>Prime</td><td class="num muted">Fed + 9%</td><td class="num">10.00%</td><td class="num">10×</td><td class="num">200,000</td></tr>
                <tr><td class="mono muted">801–900</td><td>Apex</td><td class="num muted">Fed + 5%</td><td class="num">6.00%</td><td class="num">20×</td><td class="num">500,000</td></tr>
              </tbody>
            </table>
          </div>

          <div class="doc-cols">
            <div class="doc-pane">
              <h4>Earning Points <span class="mono muted" style="font-size:11px;font-weight:400;">(125 pts / day · resets 12:00 AM ET)</span></h4>
              <div class="doc-rule-list">
                <div class="doc-rule-item">
                  <span>On-time full repayment held <strong>&gt;4h</strong> <span class="muted">(+10/hr past 4h; cap: 1 pt / 250 interest; defaulted = 0)</span></span>
                  <span class="mono pos">+50 + 10/hr</span>
                </div>
                <div class="doc-rule-item">
                  <span>Matured <strong>GoonBank Bonds</strong> <span class="muted">(3d / 7d / 30d; ≥1k &amp; ≥50 yield; 1 pt / 250 yield)</span></span>
                  <span class="mono pos">up to +10 / +20 / +45</span>
                </div>
                <div class="doc-rule-item">
                  <span>Clean <strong>Cross-Collateral</strong> ClodStreet close <span class="muted">(&gt;4h hold; 1 pt / 250 fees+interest)</span></span>
                  <span class="mono pos">up to +30</span>
                </div>
              </div>
            </div>
            <div class="doc-pane">
              <h4>Penalties</h4>
              <div class="doc-rule-list">
                <div class="doc-rule-item">
                  <span>Loan default <span class="muted">(&gt;7d unpaid + collateral seizure)</span></span>
                  <span class="mono neg">−150 pts</span>
                </div>
                <div class="doc-rule-item">
                  <span>ClodStreet margin liquidation</span>
                  <span class="mono neg">−25 pts</span>
                </div>
                <div class="doc-rule-item">
                  <span>Liquidation triggering GoonBank Cross-Collateral seizure</span>
                  <span class="mono neg">−50 pts</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- DOC 5: FEDERAL RESERVE & BONDS -->
        <section class="card doc-section" data-doc-topic="fedbonds">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Federal Reserve &amp; GoonBank Bonds</h2>
            <div style="display:flex;gap:14px;align-items:center;">
              <a href="/fed" data-route="/fed" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Federal Reserve →</a>
              <a href="/account/bonds" data-route="/account/bonds" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Bonds →</a>
            </div>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>GoonBank Federal Reserve</h4>
              <ul>
                <li>Publishes the official daily base rate (<span class="mono">0.25%–2.00%/day</span>) and fixed bond yield curve every night at <strong>12:00 AM ET</strong>.</li>
                <li>Driven by live Clod macro telemetry: treasury issuance/inflation, bank deposit share, economy velocity, and loan pool/reserve health.</li>
                <li>Sets the benchmark for savings interest, new GoonBank loans (locked at origination), and ClodStreet margin (floating daily).</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>GoonBank Bonds (1d / 3d / 7d / 30d)</h4>
              <ul>
                <li>Lock unlocked GoonBank deposits (<span class="mono">min 10</span>) at today&rsquo;s fixed daily curve rate (curve cap <span class="mono">2.50%/day</span>) for <strong>100% Face Value</strong> at maturity.</li>
                <li><strong>Sell Early (MTM):</strong> Exit anytime at live Mark-to-Market Present Value <span class="mono">Face ÷ (1 + r_mkt)^daysLeft</span> minus a <strong>0.50%</strong> spread. Rate drops create gains; <strong>rate hikes can return less than your original principal</strong>.</li>
              </ul>
            </div>
          </div>
        </section>

        <!-- DOC 6: CLODSTREET & READ APIs -->
        <section class="card doc-section" data-doc-topic="integrations">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">ClodStreet Margin, Cross-Collateral &amp; APIs</h2>
            <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">ClodStreet ↗</a>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>ClodStreet Margin &amp; Cross-Collateral</h4>
              <ul>
                <li><strong>Fed-Based Margin Rates (Floating Daily):</strong> Standard <span class="mono">Fed + 1.00%</span> (2×), Prime <span class="mono">Fed + 0.60%</span> (3×), Apex <span class="mono">Fed + 0.25%</span> (5×) — adjusting at 12:00 AM ET.</li>
                <li><strong>Flat Commission:</strong> <span class="mono">0.50%</span> per buy &amp; sell (<span class="mono">1.00%</span> round-trip), <span class="mono">1.00%</span> liquidation fee, zero trade tax.</li>
                <li><strong>Opt-In Cross-Collateral:</strong> Back up to <strong>80% LTV</strong> of ClodStreet margin with unlocked deposits. Pledged funds still earn savings interest, stay locked from withdrawal/bonds/loans until XC positions close (opt-out requires zero pledged positions), cover losses &amp; opening commissions, and incur <strong>−50 pts</strong> on liquidation.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Public Read-Only JSON APIs</h4>
              <p style="margin-bottom:8px;">No sign-in required. Read full terms &amp; live rates (<span class="mono">/api/guide</span> supports <span class="mono">?topic=savings|loans|goonscore|fedbonds|integrations</span>):</p>
              <div class="code-row">
                <div class="code" id="docApiEndpoints">GET /api/guide · /api/overview · /api/fed · /api/research</div>
                <button type="button" class="btn ghost" data-copy-target="docApiEndpoints">Copy</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>`;

export const GUIDE_CLIENT_SCRIPT = `    if (!state.guide) {
      state.guide = { topic: 'all' };
    }

    let guideEventsBound = false;

    function renderGuideDocsDynamic() {
      const d = state.data;
      const walletName = d?.clod?.walletDisplay || ((d?.config?.bankWalletName || 'goonbank') + '@' + (d?.config?.bankClodOwner || 'Champion'));
      const vaultBadge = document.getElementById('guideVaultBadge');
      if (vaultBadge) vaultBadge.textContent = 'Vault: ' + walletName;

      const fedRateBps = d?.config?.loanPricing?.fedBaseDailyRateBps ?? d?.fed?.baseDailyRateBps ?? state.fed?.data?.current?.baseDailyRateBps ?? 100;
      const utilSurchargeBps = d?.config?.loanPricing?.utilizationSurchargeBps ?? 0;
      const utilPct = d?.config?.loanPricing?.utilizationPct ?? d?.loanPool?.utilizationPct ?? 0;

      const liveFedEl = document.getElementById('docLiveFedRate');
      if (liveFedEl) liveFedEl.textContent = (fedRateBps / 100).toFixed(2) + '% / day';

      const rateBadge = document.getElementById('guideRateBadge');
      if (rateBadge) {
        rateBadge.textContent = utilSurchargeBps > 0
          ? ('Fed: ' + (fedRateBps / 100).toFixed(2) + '%/d · Util surcharge: +' + (utilSurchargeBps / 100).toFixed(2) + '%')
          : ('Fed: ' + (fedRateBps / 100).toFixed(2) + '%/d');
      }

      const surchargeEl = document.getElementById('docLiveUtilSurcharge');
      if (surchargeEl) {
        if (utilSurchargeBps > 0) {
          surchargeEl.textContent = '+' + (utilSurchargeBps / 100).toFixed(2) + '% (' + utilPct + '% pool)';
          surchargeEl.className = 'v gold';
        } else {
          surchargeEl.textContent = '+0.00% (' + utilPct + '% / 50%)';
          surchargeEl.className = 'v';
        }
      }

      const tiers = getLoanTiers();
      const gs = d?.me?.account?.goonScore || null;
      const activeTierId = gs?.tier?.id || 'standard';
      const scorePill = document.getElementById('docMyScorePill');
      if (scorePill) {
        scorePill.textContent = gs && gs.tier
          ? ('Your score: ' + gs.score + ' · ' + gs.tier.name)
          : 'Starts at 500 · Standard';
      }
      const tierBody = document.getElementById('docTierTableBody');
      if (tierBody) {
        tierBody.innerHTML = tiers.map((t) => {
          const isCur = t.id === activeTierId;
          const spreadBps = typeof t.spreadOverFedBps === 'number' ? t.spreadOverFedBps : Math.max(0, t.dailyRateBps - fedRateBps);
          const spreadTxt = 'Fed + ' + (spreadBps / 100).toFixed(0) + '%' + (utilSurchargeBps > 0 ? (' + ' + (utilSurchargeBps / 100).toFixed(2) + '%') : '');
          return (
            '<tr class="' + (isCur ? 'is-current' : '') + '">' +
              '<td class="mono muted">' + esc(t.minScore + '–' + t.maxScore) + '</td>' +
              '<td>' + esc(t.name) + '</td>' +
              '<td class="num muted">' + esc(spreadTxt) + '</td>' +
              '<td class="num ' + (isCur ? 'gold' : '') + '">' + esc((t.dailyRateBps / 100).toFixed(2) + '%') + '</td>' +
              '<td class="num">' + esc(t.collateralMultiplier + '×') + '</td>' +
              '<td class="num ' + (t.uncollateralizedCap > 0 ? '' : 'muted') + '">' + esc(t.uncollateralizedCap > 0 ? fmtNum(t.uncollateralizedCap) : 'None') + '</td>' +
            '</tr>'
          );
        }).join('');
      }
    }

    function applyGuideTopicFilter(topic) {
      state.guide.topic = topic || 'all';
      document.querySelectorAll('#guideTopicTabs .tab').forEach((el) => {
        el.classList.toggle('active', el.dataset.topic === state.guide.topic);
      });
      document.querySelectorAll('#page-guide .doc-section').forEach((sec) => {
        const show = state.guide.topic === 'all' || sec.dataset.docTopic === state.guide.topic;
        sec.classList.toggle('hidden', !show);
      });
    }

    function bindGuideEvents() {
      if (guideEventsBound) return;
      guideEventsBound = true;

      document.getElementById('guideTopicTabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab');
        if (!btn || !btn.dataset.topic) return;
        applyGuideTopicFilter(btn.dataset.topic);
      });
    }

    bindGuideEvents();`;
