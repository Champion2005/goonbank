export const GUIDE_PAGE_HTML = `    <!-- PAGE 5: GUIDE & COMMAND RUNNER -->
    <main id="page-guide" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">GoonBank <em>Guide</em></h1>
        <span class="mono muted" id="guideVaultBadge" style="font-size:12px;">Vault: goonbank@Champion</span>
      </div>

      <div class="stack">
        <!-- Strict Allowlisted Command Runner -->
        <section class="card highlight runner-card">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">Command Runner</h2>
              <p class="muted" style="font-size:12.5px;margin-top:2px;">Execute verified GoonBank commands with structured inputs only. Custom commands are not allowed.</p>
            </div>
            <span class="mono muted" id="runnerContextBadge" style="font-size:12px;">Sign in to run commands</span>
          </div>

          <div class="tabs runner-tabs" id="runnerCommandTabs" role="tablist" aria-label="Available GoonBank commands">
            <button class="tab active" data-rcmd="deposit" type="button" role="tab" aria-selected="true">Deposit</button>
            <button class="tab" data-rcmd="withdraw" type="button" role="tab" aria-selected="false">Withdraw</button>
            <button class="tab" data-rcmd="borrow" type="button" role="tab" aria-selected="false">Borrow</button>
            <button class="tab" data-rcmd="repay" type="button" role="tab" aria-selected="false">Repay Loan</button>
            <button class="tab" data-rcmd="bond_buy" type="button" role="tab" aria-selected="false">Buy Bond</button>
            <button class="tab" data-rcmd="bond_redeem" type="button" role="tab" aria-selected="false">Sell Bond</button>
            <button class="tab" data-rcmd="seed" type="button" role="tab" aria-selected="false">Seed Reserve</button>
          </div>

          <form id="commandRunnerForm" class="runner-panel">
            <div class="runner-cmd-head">
              <div class="runner-cmd-meta">
                <span class="runner-cmd-name mono" id="runnerCmdTitle">DEPOSIT</span>
                <span class="muted" id="runnerCmdDesc" style="font-size:12.5px;">Transfer ClodCoins from your wallet into GoonBank savings.</span>
              </div>
              <span class="tag" id="runnerCmdReq">Requires Clod token</span>
            </div>

            <div class="runner-fields" id="runnerFields"></div>
            <div id="runnerRepayScoreWrap" class="hidden"></div>

            <div class="runner-exec-bar">
              <div class="runner-preview" id="runnerPreview" aria-live="polite">deposit · enter an amount to run</div>
              <div class="runner-exec-actions">
                <a href="/auth/discord" id="runnerSignInBtn" class="btn discord hidden">Sign in with Discord</a>
                <button type="submit" class="btn" id="runnerSubmitBtn">Run Deposit</button>
              </div>
            </div>

            <div id="runnerPrereqNote" class="runner-prereq hidden"></div>
            <div id="runnerFeedback" class="inline-status"></div>
          </form>

          <div id="runnerLogWrap" class="runner-log-wrap hidden">
            <div class="runner-log-head">
              <span class="mono muted" style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;">Session Output</span>
              <button type="button" id="runnerClearLogBtn" class="btn ghost" style="padding:3px 9px;font-size:11px;">Clear</button>
            </div>
            <div class="runner-log-list" id="runnerLogList"></div>
          </div>
        </section>

        <!-- Documentation Navigation -->
        <div class="doc-nav-bar">
          <h2 class="doc-nav-heading">Documentation</h2>
          <div class="tabs" id="guideTopicTabs" role="tablist" aria-label="Documentation topics">
            <button class="tab active" data-topic="all" type="button">All Topics</button>
            <button class="tab" data-topic="quickstart" type="button">Quick Start</button>
            <button class="tab" data-topic="savings" type="button">Savings</button>
            <button class="tab" data-topic="loans" type="button">Loans</button>
            <button class="tab" data-topic="goonscore" type="button">GoonScore™</button>
            <button class="tab" data-topic="fedbonds" type="button">Fed &amp; Bonds</button>
            <button class="tab" data-topic="integrations" type="button">ClodStreet &amp; API</button>
          </div>
        </div>

        <!-- DOC 1: QUICK START -->
        <section class="card doc-section" data-doc-topic="quickstart">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Quick Start &amp; Setup</h2>
            <span class="mono muted" style="font-size:12px;">3 steps to get started</span>
          </div>
          <div class="doc-steps">
            <div class="doc-step">
              <span class="doc-step-num">01</span>
              <h3>Verify Discord</h3>
              <p>Sign in with Discord (Doom Core server membership required) to unlock your private account, loans, bonds, and the Command Runner.</p>
            </div>
            <div class="doc-step">
              <span class="doc-step-num">02</span>
              <h3>Link Clod Token</h3>
              <p>Open <a class="doc-link" href="https://clod.boratto.ca/" target="_blank" rel="noopener noreferrer">clod.boratto.ca</a>, click <strong>&ldquo;show my ledger token&rdquo;</strong>, and save it under <a class="doc-link" href="/" data-route="/">Overview → My Account</a> (AES-256-GCM encrypted). Needed for Deposits, Wallet Repayments, and Seeds.</p>
            </div>
            <div class="doc-step">
              <span class="doc-step-num">03</span>
              <h3>Earn, Lock, or Borrow</h3>
              <p>Earn daily compounding savings interest, lock fixed-rate GoonBank Bonds, or borrow instantly against your GoonScore™ credit tier.</p>
            </div>
          </div>
        </section>

        <!-- DOC 2: SAVINGS (DEPOSIT & WITHDRAW) -->
        <section class="card doc-section" data-doc-topic="savings">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Savings: Deposits &amp; Withdrawals</h2>
            <a href="/" data-route="/" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Open Overview →</a>
          </div>
          <div class="grid-3 doc-stat-strip">
            <div class="mini-stat">
              <div class="k">Interest Eligibility Lockup</div>
              <div class="v">24 hours</div>
            </div>
            <div class="mini-stat">
              <div class="k">Daily Payout Schedule</div>
              <div class="v">12:00 AM ET</div>
            </div>
            <div class="mini-stat">
              <div class="k">Current Savings Rate</div>
              <div class="v gold" id="docLiveFedRate">1.00% / day</div>
            </div>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>Deposits &amp; Compounding</h4>
              <ul>
                <li>Deposit using the <strong>Command Runner</strong> above, <strong>Overview → My Account</strong>, or a direct Clod transfer to <span class="mono" id="docVault">goonbank@Champion</span>.</li>
                <li>Each deposit becomes interest-eligible after <strong>24 hours</strong> and compounds automatically every midnight ET at today&rsquo;s <strong>Federal Reserve</strong> rate (<span class="mono">0.25%–2.00%/day</span>).</li>
                <li>Deposits are immediately withdrawable unless locked as loan collateral, active bonds, or ClodStreet cross-collateral.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Withdrawals, Queues &amp; Reserve Seeding</h4>
              <ul>
                <li><strong>Instant Withdraw:</strong> Pull unlocked funds back to your Clod wallet anytime — no personal Clod token required.</li>
                <li><strong>Outage Auto-Queue:</strong> If the Clod API is temporarily unreachable, deposits, withdrawals, and repayments queue safely and retry on recovery.</li>
                <li><strong>Reserve Seeding:</strong> Running <strong>Seed Reserve</strong> (or sending with memo <span class="mono">SEED</span>) adds liquidity to bank reserves &amp; loan capacity without creating a customer deposit liability.</li>
              </ul>
            </div>
          </div>
        </section>

        <!-- DOC 3: LOANS & COLLATERAL -->
        <section class="card doc-section" data-doc-topic="loans">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Loans &amp; Collateral</h2>
            <a href="/loans" data-route="/loans" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Open Treasury →</a>
          </div>
          <div class="grid-4 doc-stat-strip">
            <div class="mini-stat">
              <div class="k">Loan Term</div>
              <div class="v">7 days</div>
            </div>
            <div class="mini-stat">
              <div class="k">Interest Accrual</div>
              <div class="v gold">Continuous</div>
            </div>
            <div class="mini-stat">
              <div class="k">Global Pool Cap</div>
              <div class="v">75% of vault</div>
            </div>
            <div class="mini-stat">
              <div class="k">Default Penalty Rate</div>
              <div class="v neg">100% / day</div>
            </div>
          </div>
          <div class="doc-tri">
            <div class="doc-pane">
              <h4>Borrowing &amp; Limits</h4>
              <p>Each user can hold <strong>1 open loan</strong> at a time. Borrow up to your tier&rsquo;s uncollateralized cap freely; borrowing above it locks <span class="mono">loan ÷ multiplier</span> of your GoonBank deposits as collateral until repaid.</p>
            </div>
            <div class="doc-pane">
              <h4>Repaying Anytime</h4>
              <p>Repay partially or in full from your <strong>Clod Wallet</strong> or <strong>GoonBank Deposits</strong> (deposit repayments require no Clod token). Payments cover accrued interest first, then principal; any overpayment credits to savings.</p>
            </div>
            <div class="doc-pane">
              <h4>Default &amp; Seizure</h4>
              <p>Loans unpaid past <strong>7 days</strong> enter default at <strong>100%/day</strong>, immediately seize locked collateral, auto-garnish incoming deposits toward the balance, and deduct <strong>−150 pts</strong> from your GoonScore™.</p>
            </div>
          </div>
        </section>

        <!-- DOC 4: GOONSCORE CREDIT SYSTEM -->
        <section class="card doc-section" data-doc-topic="goonscore">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">GoonScore™ Credit System (300–900)</h2>
              <p class="muted" style="font-size:12.5px;margin-top:2px;">Every account starts at <strong>500 (Standard)</strong>. Higher tiers unlock lower loan rates, higher deposit multipliers, and larger uncollateralized caps.</p>
            </div>
            <span class="mono muted" id="docMyScorePill" style="font-size:12px;">Base: 500 · Standard</span>
          </div>

          <div class="table-wrap" style="margin-bottom:16px;">
            <table class="tier-table">
              <thead>
                <tr>
                  <th>Score Range</th>
                  <th>Tier</th>
                  <th class="num">Loan Rate / Day</th>
                  <th class="num">Deposit Multiplier</th>
                  <th class="num">Uncollateralized Cap</th>
                </tr>
              </thead>
              <tbody id="docTierTableBody">
                <tr><td class="mono muted">300–400</td><td>Restricted</td><td class="num">18%</td><td class="num">2×</td><td class="num muted">None</td></tr>
                <tr class="is-current"><td class="mono muted">401–600</td><td>Standard</td><td class="num gold">12%</td><td class="num">5×</td><td class="num">50,000</td></tr>
                <tr><td class="mono muted">601–800</td><td>Prime</td><td class="num">10%</td><td class="num">10×</td><td class="num">200,000</td></tr>
                <tr><td class="mono muted">801–900</td><td>Apex</td><td class="num">6%</td><td class="num">20×</td><td class="num">500,000</td></tr>
              </tbody>
            </table>
          </div>

          <div class="doc-cols">
            <div class="doc-pane">
              <h4>Earning Points <span class="mono muted" style="font-size:11px;font-weight:400;">(125 pts / day · resets 12:00 AM ET)</span></h4>
              <div class="doc-rule-list">
                <div class="doc-rule-item">
                  <span>Repay a loan held <strong>&gt;4h</strong> <span class="muted">(capped at 1 pt / 250 interest paid)</span></span>
                  <span class="tag credited">+50 + 10/hr</span>
                </div>
                <div class="doc-rule-item">
                  <span>Hold <strong>GoonBank Bonds</strong> to maturity <span class="muted">(≥1k &amp; ≥50 yield)</span></span>
                  <span class="tag credited">+10 / +20 / +45</span>
                </div>
                <div class="doc-rule-item">
                  <span>Cleanly close <strong>Cross-Collateral</strong> ClodStreet trade (&gt;4h)</span>
                  <span class="tag credited">up to +30</span>
                </div>
              </div>
            </div>
            <div class="doc-pane">
              <h4>Penalties</h4>
              <div class="doc-rule-list">
                <div class="doc-rule-item">
                  <span>Loan default <span class="muted">(&gt;7d unpaid + collateral seizure)</span></span>
                  <span class="tag defaulted">−150 pts</span>
                </div>
                <div class="doc-rule-item">
                  <span>ClodStreet margin liquidation</span>
                  <span class="tag defaulted">−25 pts</span>
                </div>
                <div class="doc-rule-item">
                  <span>Liquidation triggering GoonBank Cross-Collateral seizure</span>
                  <span class="tag defaulted">−50 pts</span>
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
              <a href="/bonds" data-route="/bonds" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Bonds Market →</a>
            </div>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>GoonBank Federal Reserve</h4>
              <ul>
                <li>Publishes the official daily savings rate (<span class="mono">0.25%–2.00%/day</span>) and fixed bond yield curve every night at <strong>12:00 AM ET</strong>.</li>
                <li>Rates respond automatically to live Clod macro telemetry: treasury issuance/inflation, bank deposit share, economy velocity, and credit reserve utilization.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>GoonBank Bonds (1d / 3d / 7d / 30d)</h4>
              <ul>
                <li>Lock unlocked GoonBank deposits (<span class="mono">min 10</span>) at today&rsquo;s fixed daily rate for guaranteed <strong>100% Face Value</strong> at maturity.</li>
                <li><strong>Sell Early (Mark-to-Market):</strong> Sell active bonds back to GoonBank anytime at live Present Value minus a <strong>0.50%</strong> spread — earning capital gains if Federal Reserve rates drop after you lock.</li>
              </ul>
            </div>
          </div>
        </section>

        <!-- DOC 6: CLODSTREET & READ APIs -->
        <section class="card doc-section" data-doc-topic="integrations">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">ClodStreet Cross-Collateral &amp; Read APIs</h2>
            <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Open ClodStreet ↗</a>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>Opt-In Cross-Collateral</h4>
              <ul>
                <li>Strictly <strong>opt-in</strong> from your ClodStreet Portfolio.</li>
                <li>Lets unlocked GoonBank deposits back up to <strong>80% LTV</strong> of leveraged margin while continuing to earn daily Federal Reserve savings interest.</li>
                <li>Realized losses or margin liquidations settle automatically from pledged GoonBank deposits.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Public Read-Only JSON APIs</h4>
              <p style="margin-bottom:8px;">Inspect live vault state, daily Federal Reserve rates, loan pool telemetry, and macro research programmatically:</p>
              <div class="code-row">
                <div class="code" id="docApiEndpoints">GET /api/overview · /api/fed · /api/loans · /api/activity · /api/research</div>
                <button type="button" class="btn ghost" data-copy-target="docApiEndpoints">Copy</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>`;

export const GUIDE_CLIENT_SCRIPT = `    if (!state.runner) {
      state.runner = {
        cmd: 'deposit',
        topic: 'all',
        busy: false,
        renderedCmd: null,
        repaySource: 'wallet',
        repayMode: 'custom',
        bondTerm: 7,
        selectedBondId: '',
        logs: [],
      };
    }

    let guideEventsBound = false;

    const RUNNER_COMMANDS = {
      deposit: {
        title: 'DEPOSIT',
        btnLabel: 'Run Deposit',
        desc: 'Transfer ClodCoins from your Clod wallet into GoonBank savings.',
        reqLabel: 'Requires Clod token',
        reqTag: 'pending',
      },
      withdraw: {
        title: 'WITHDRAW',
        btnLabel: 'Run Withdraw',
        desc: 'Withdraw unlocked ClodCoins from GoonBank straight to your Clod wallet.',
        reqLabel: 'Instant · No token needed',
        reqTag: 'credited',
      },
      borrow: {
        title: 'BORROW',
        btnLabel: 'Run Borrow',
        desc: 'Disburse a 7-day loan from GoonBank Treasury at your current GoonScore™ rate.',
        reqLabel: 'Instant · 1 open loan max',
        reqTag: 'active',
      },
      repay: {
        title: 'REPAY LOAN',
        btnLabel: 'Run Repay',
        desc: 'Pay part or all of your active loan from your Clod wallet or GoonBank deposits.',
        reqLabel: 'Active loan required',
        reqTag: 'credited',
      },
      bond_buy: {
        title: 'BUY BOND',
        btnLabel: 'Run Buy Bond',
        desc: 'Lock unlocked GoonBank deposits into a fixed-rate 1d, 3d, 7d, or 30d GoonBank Bond.',
        reqLabel: 'Uses unlocked deposits',
        reqTag: 'interest',
      },
      bond_redeem: {
        title: 'SELL BOND EARLY',
        btnLabel: 'Run Sell Bond',
        desc: 'Sell an active GoonBank Bond back to GoonBank at live Mark-to-Market PV (0.50% spread).',
        reqLabel: 'Active bond required',
        reqTag: 'active',
      },
      seed: {
        title: 'SEED RESERVE',
        btnLabel: 'Run Seed Reserve',
        desc: 'Fund bank reserves & loan pool from your Clod wallet (does not create a personal deposit).',
        reqLabel: 'Requires Clod token',
        reqTag: 'seed',
      },
    };

    function getRunnerActiveBonds() {
      const bonds = state.fed?.data?.myBonds;
      if (!Array.isArray(bonds)) return [];
      return bonds.filter((b) => b && b.status === 'active');
    }

    function appendRunnerLog(cmdKey, status, summary) {
      const now = new Date();
      const ts = now.toISOString().slice(11, 19) + 'Z';
      state.runner.logs.unshift({ cmdKey, status, summary, ts });
      if (state.runner.logs.length > 8) {
        state.runner.logs.length = 8;
      }
      renderRunnerLogs();
    }

    function renderRunnerLogs() {
      const wrap = document.getElementById('runnerLogWrap');
      const list = document.getElementById('runnerLogList');
      if (!wrap || !list) return;
      const logs = state.runner.logs;
      if (!logs || logs.length === 0) {
        wrap.classList.add('hidden');
        list.innerHTML = '';
        return;
      }
      wrap.classList.remove('hidden');
      list.innerHTML = logs.map((item) => {
        const meta = RUNNER_COMMANDS[item.cmdKey] || { title: item.cmdKey };
        const tagCls = item.status === 'error' ? 'defaulted' : item.status === 'queued' ? 'pending' : 'credited';
        const statusText = item.status === 'error' ? 'error' : item.status === 'queued' ? 'queued' : 'ok';
        return (
          '<div class="runner-log-row">' +
            '<span class="mono muted" style="font-size:11px;">' + esc(item.ts) + '</span>' +
            '<span class="tag ' + tagCls + '">' + esc(meta.title) + ' · ' + esc(statusText) + '</span>' +
            '<span class="runner-log-msg">' + esc(item.summary) + '</span>' +
          '</div>'
        );
      }).join('');
    }

    function buildRunnerFieldsHtml(cmd) {
      if (cmd === 'deposit') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerAmount">' +
              '<span>Deposit Amount (ClodCoins)</span>' +
              '<span class="runner-quick-group">' +
                '<button type="button" class="btn ghost runner-qf" data-qf="wallet-0.25">25%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="wallet-0.5">50%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="wallet-1">Wallet Max</button>' +
              '</span>' +
            '</label>' +
            '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="e.g. 1000" required />' +
          '</div>'
        );
      }
      if (cmd === 'withdraw') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerAmount">' +
              '<span>Withdraw Amount (ClodCoins)</span>' +
              '<span class="runner-quick-group">' +
                '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-0.25">25%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-0.5">50%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-1">Max</button>' +
              '</span>' +
            '</label>' +
            '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="e.g. 500" required />' +
          '</div>'
        );
      }
      if (cmd === 'borrow') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerAmount">' +
              '<span>Borrow Amount (ClodCoins)</span>' +
              '<span class="runner-quick-group">' +
                '<button type="button" class="btn ghost runner-qf" data-qf="borrow-0.5">50%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="borrow-1">Max Borrowable</button>' +
              '</span>' +
            '</label>' +
            '<input type="number" id="runnerAmount" class="input" min="1" step="any" placeholder="e.g. 10000" required />' +
          '</div>'
        );
      }
      if (cmd === 'repay') {
        return (
          '<div class="runner-grid-3">' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerRepaySource"><span>Payment Source</span></label>' +
              '<select id="runnerRepaySource" class="select" style="width:100%;">' +
                '<option value="wallet">Clod Wallet</option>' +
                '<option value="deposits">GoonBank Deposits</option>' +
              '</select>' +
            '</div>' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerRepayMode"><span>Repayment Mode</span></label>' +
              '<select id="runnerRepayMode" class="select" style="width:100%;">' +
                '<option value="custom">Specific amount</option>' +
                '<option value="full">Pay full balance</option>' +
              '</select>' +
            '</div>' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerAmount">' +
                '<span>Amount</span>' +
                '<span class="runner-quick-group">' +
                  '<button type="button" class="btn ghost runner-qf" data-qf="payoff-1">Exact Payoff</button>' +
                '</span>' +
              '</label>' +
              '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="e.g. 5000" required />' +
            '</div>' +
          '</div>'
        );
      }
      if (cmd === 'bond_buy') {
        return (
          '<div class="runner-grid-2">' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerBondTerm"><span>Bond Maturity</span></label>' +
              '<select id="runnerBondTerm" class="select" style="width:100%;">' +
                '<option value="1">1-Day Bond</option>' +
                '<option value="3">3-Day Bond</option>' +
                '<option value="7" selected>7-Day Bond</option>' +
                '<option value="30">30-Day Bond</option>' +
              '</select>' +
            '</div>' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerAmount">' +
                '<span>Principal (min 10)</span>' +
                '<span class="runner-quick-group">' +
                  '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-0.25">25%</button>' +
                  '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-0.5">50%</button>' +
                  '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-1">Max</button>' +
                '</span>' +
              '</label>' +
              '<input type="number" id="runnerAmount" class="input" min="10" step="any" placeholder="e.g. 25000" required />' +
            '</div>' +
          '</div>'
        );
      }
      if (cmd === 'bond_redeem') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerBondSelect"><span>Select Active Bond to Sell Early</span></label>' +
            '<select id="runnerBondSelect" class="select" style="width:100%;">' +
              '<option value="">Loading active bonds...</option>' +
            '</select>' +
          '</div>'
        );
      }
      return (
        '<div class="field" style="margin-bottom:0;">' +
          '<label for="runnerAmount">' +
            '<span>Reserve Seed Amount (ClodCoins)</span>' +
            '<span class="muted" style="font-size:11px;">Non-refundable vault reserve contribution</span>' +
          '</label>' +
          '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="e.g. 50000" required />' +
        '</div>'
      );
    }

    function updateRunnerPreviewAndState() {
      const cmd = state.runner.cmd;
      const meta = RUNNER_COMMANDS[cmd] || RUNNER_COMMANDS.deposit;
      const d = state.data;
      const isAuthed = Boolean(d?.auth?.authenticated && d?.me);
      const me = d?.me || null;
      const hasToken = Boolean(me?.hasClodToken);
      const clodOffline = Boolean(d?.clod?.circuitState && d.clod.circuitState !== 'closed');
      const walletName = d?.clod?.walletDisplay || ((d?.config?.bankWalletName || 'goonbank') + '@' + (d?.config?.bankClodOwner || 'Champion'));

      const previewEl = document.getElementById('runnerPreview');
      const repayScoreWrap = document.getElementById('runnerRepayScoreWrap');
      const submitBtn = document.getElementById('runnerSubmitBtn');
      const signInBtn = document.getElementById('runnerSignInBtn');
      const prereqEl = document.getElementById('runnerPrereqNote');
      const ctxBadge = document.getElementById('runnerContextBadge');

      if (signInBtn) {
        signInBtn.classList.toggle('hidden', isAuthed || (d?.auth && !d.auth.enabled));
      }

      if (ctxBadge) {
        if (!isAuthed) {
          ctxBadge.textContent = 'Sign in with Discord to run commands';
        } else if (cmd === 'deposit' || cmd === 'seed') {
          const wb = me.account.clodWalletBalance;
          ctxBadge.textContent = typeof wb === 'number'
            ? ('Clod wallet: ' + fmtNum(wb) + (hasToken ? '' : ' · Token not saved'))
            : (hasToken ? 'Clod token ready' : 'Clod token not saved');
        } else if (cmd === 'withdraw' || cmd === 'bond_buy') {
          ctxBadge.textContent = 'Unlocked balance: ' + fmtNum(me.account.withdrawable);
        } else if (cmd === 'borrow') {
          ctxBadge.textContent = me.openLoan
            ? 'Active loan #' + me.openLoan.id + ' open (repay first)'
            : 'Max borrowable: ' + fmtNum(me.account.maxBorrowable);
        } else if (cmd === 'repay') {
          ctxBadge.textContent = me.openLoan
            ? ('Loan #' + me.openLoan.id + ' payoff: ' + fmtNum(me.openLoan.totalOwed))
            : 'No active loan';
        } else if (cmd === 'bond_redeem') {
          const activeBonds = getRunnerActiveBonds();
          ctxBadge.textContent = activeBonds.length + (activeBonds.length === 1 ? ' active bond' : ' active bonds');
        }
      }

      let blockedReason = '';
      let previewText = '';

      if (cmd === 'deposit') {
        const amt = Number(document.getElementById('runnerAmount')?.value);
        previewText = Number.isFinite(amt) && amt > 0
          ? ('DEPOSIT · ' + fmtNum(amt) + ' ClodCoins · wallet → ' + walletName)
          : ('DEPOSIT · enter amount · wallet → ' + walletName);
        if (!isAuthed) blockedReason = 'Sign in with Discord to deposit.';
        else if (!hasToken) blockedReason = 'Save your personal Clod API token in Overview → My Account before depositing.';
      } else if (cmd === 'withdraw') {
        const amt = Number(document.getElementById('runnerAmount')?.value);
        previewText = Number.isFinite(amt) && amt > 0
          ? ('WITHDRAW · ' + fmtNum(amt) + ' ClodCoins · ' + walletName + ' → wallet')
          : ('WITHDRAW · enter amount · ' + walletName + ' → wallet');
        if (!isAuthed) blockedReason = 'Sign in with Discord to withdraw.';
        else if ((me.account.withdrawable ?? 0) <= 0) blockedReason = 'No unlocked GoonBank balance available to withdraw.';
      } else if (cmd === 'borrow') {
        const amt = Number(document.getElementById('runnerAmount')?.value);
        const ratePct = me?.account?.goonScore?.tier ? (me.account.goonScore.tier.dailyRateBps / 100) + '%/day' : 'tier rate';
        previewText = Number.isFinite(amt) && amt > 0
          ? ('BORROW · ' + fmtNum(amt) + ' ClodCoins · 7d @ ' + ratePct)
          : ('BORROW · enter amount · 7d @ ' + ratePct);
        if (!isAuthed) blockedReason = 'Sign in with Discord to borrow.';
        else if (clodOffline) blockedReason = 'New loans are temporarily paused while Clod API is offline.';
        else if (me.openLoan) blockedReason = 'You already have open Loan #' + me.openLoan.id + '. Repay it before borrowing again.';
        else if ((me.account.maxBorrowable ?? 0) <= 0) blockedReason = 'Your current max borrowable amount is 0.';
      } else if (cmd === 'repay') {
        const srcEl = document.getElementById('runnerRepaySource');
        const modeEl = document.getElementById('runnerRepayMode');
        const amtEl = document.getElementById('runnerAmount');
        const src = srcEl ? srcEl.value : state.runner.repaySource;
        const mode = modeEl ? modeEl.value : state.runner.repayMode;
        const openLoan = me?.openLoan || null;
        const cap = openLoan?.depositRepayCapacity || null;

        if (amtEl) {
          const isFull = mode === 'full';
          amtEl.disabled = isFull;
          amtEl.required = !isFull;
          if (isFull && openLoan) {
            amtEl.value = String(openLoan.totalOwed);
          }
        }
        const amt = Number(amtEl?.value);
        const srcLabel = src === 'deposits' ? 'GoonBank deposits' : 'Clod wallet';
        if (mode === 'full') {
          previewText = 'REPAY · FULL PAYOFF' + (openLoan ? ' (~' + fmtNum(openLoan.totalOwed) + ')' : '') + ' · from ' + srcLabel;
        } else {
          previewText = Number.isFinite(amt) && amt > 0
            ? ('REPAY · ' + fmtNum(amt) + ' ClodCoins · from ' + srcLabel)
            : ('REPAY · enter amount · from ' + srcLabel);
        }

        if (!isAuthed) blockedReason = 'Sign in with Discord to repay a loan.';
        else if (!openLoan) blockedReason = 'You do not have an active or defaulted loan to repay.';
        else if (src === 'wallet' && !hasToken) blockedReason = 'Save your Clod API token on Overview to repay from Wallet, or switch Payment Source to GoonBank Deposits.';
        else if (src === 'deposits' && mode === 'full' && cap && !cap.canPayFull) blockedReason = 'GoonBank deposits (' + fmtNum(cap.totalDeposits) + ') are below full payoff (' + fmtNum(openLoan.totalOwed) + '). Switch to Specific amount or Wallet.';
        else if (src === 'deposits' && cap && cap.maxAmount <= 0) blockedReason = 'No unlocked GoonBank deposits available for partial repayment.';

        if (repayScoreWrap) {
          if (isAuthed && openLoan && openLoan.goonScorePreview && typeof buildRepayScoreImpactHtml === 'function') {
            repayScoreWrap.innerHTML = buildRepayScoreImpactHtml(openLoan, amt, mode === 'full');
            repayScoreWrap.classList.remove('hidden');
          } else {
            repayScoreWrap.innerHTML = '';
            repayScoreWrap.classList.add('hidden');
          }
        }
      } else if (cmd === 'bond_buy') {
        const termEl = document.getElementById('runnerBondTerm');
        const term = Number(termEl?.value || state.runner.bondTerm || 7);
        const pt = state.fed?.data?.current?.curve?.find((c) => c.termDays === term);
        const amt = Number(document.getElementById('runnerAmount')?.value);
        const rateTxt = pt ? ((pt.dailyRateBps / 100).toFixed(2) + '%/d') : '';
        if (Number.isFinite(amt) && amt >= 10 && pt) {
          const face = Math.round(amt * Math.pow(1 + pt.dailyRateBps / 10000, term) * 100) / 100;
          previewText = 'BUY BOND · ' + term + 'd @ ' + rateTxt + ' · ' + fmtNum(amt) + ' → ' + fmtNum(face) + ' at maturity';
        } else {
          previewText = 'BUY BOND · ' + term + 'd' + (rateTxt ? ' @ ' + rateTxt : '') + ' · enter principal (min 10)';
        }
        if (!isAuthed) blockedReason = 'Sign in with Discord to purchase GoonBank Bonds.';
        else if ((me.account.withdrawable ?? 0) < 10) blockedReason = 'Requires at least 10 unlocked ClodCoins in GoonBank deposits.';
      } else if (cmd === 'bond_redeem') {
        const selEl = document.getElementById('runnerBondSelect');
        const activeBonds = getRunnerActiveBonds();
        const chosenId = Number(selEl?.value || state.runner.selectedBondId || 0);
        const bond = activeBonds.find((b) => b.id === chosenId) || activeBonds[0] || null;
        previewText = bond
          ? ('SELL BOND #' + bond.id + ' (' + bond.termDays + 'd) · Early buyback ~' + fmtNum(bond.valuation.netBuybackPayout) + ' vs Face ' + fmtNum(bond.faceValue))
          : 'SELL BOND · no active bonds available';
        if (!isAuthed) blockedReason = 'Sign in with Discord to sell active bonds early.';
        else if (activeBonds.length === 0) blockedReason = 'You have no active GoonBank Bonds to sell early.';
      } else if (cmd === 'seed') {
        const amt = Number(document.getElementById('runnerAmount')?.value);
        previewText = Number.isFinite(amt) && amt > 0
          ? ('SEED RESERVE · ' + fmtNum(amt) + ' ClodCoins · wallet → ' + walletName + ' (memo: SEED)')
          : ('SEED RESERVE · enter amount · wallet → ' + walletName + ' (memo: SEED)');
        if (!isAuthed) blockedReason = 'Sign in with Discord to seed bank reserves.';
        else if (!hasToken) blockedReason = 'Save your personal Clod API token in Overview → My Account to run Seed Reserve.';
        else if (clodOffline) blockedReason = 'Clod API is currently offline — reserve seeding requires live Clod connectivity.';
      }

      if (cmd !== 'repay' && repayScoreWrap) {
        repayScoreWrap.innerHTML = '';
        repayScoreWrap.classList.add('hidden');
      }

      if (previewEl) previewEl.textContent = previewText;
      document.querySelectorAll('#runnerFields .runner-qf').forEach((btn) => {
        btn.disabled = !isAuthed || state.runner.busy;
      });
      if (submitBtn) {
        submitBtn.textContent = state.runner.busy ? 'Running...' : meta.btnLabel;
        submitBtn.disabled = state.runner.busy || Boolean(blockedReason);
      }
      if (prereqEl) {
        if (blockedReason) {
          prereqEl.textContent = blockedReason;
          prereqEl.classList.remove('hidden');
        } else {
          prereqEl.textContent = '';
          prereqEl.classList.add('hidden');
        }
      }
    }

    function syncRunnerDynamicSelects() {
      const cmd = state.runner.cmd;
      if (cmd === 'bond_buy') {
        const termEl = document.getElementById('runnerBondTerm');
        const curve = state.fed?.data?.current?.curve;
        if (termEl && Array.isArray(curve) && curve.length > 0) {
          const curVal = String(state.runner.bondTerm || termEl.value || 7);
          termEl.innerHTML = curve.map((pt) => (
            '<option value="' + pt.termDays + '">' +
              pt.termDays + '-Day Bond · ' + (pt.dailyRateBps / 100).toFixed(2) + '%/d (+' + fmtNum(pt.totalReturnPct) + '%)' +
            '</option>'
          )).join('');
          termEl.value = curVal;
        }
      } else if (cmd === 'bond_redeem') {
        const selEl = document.getElementById('runnerBondSelect');
        if (selEl) {
          const activeBonds = getRunnerActiveBonds();
          if (activeBonds.length === 0) {
            selEl.innerHTML = '<option value="">No active bonds</option>';
            selEl.disabled = true;
            state.runner.selectedBondId = '';
          } else {
            const prev = String(state.runner.selectedBondId || selEl.value || '');
            selEl.disabled = false;
            selEl.innerHTML = activeBonds.map((b) => (
              '<option value="' + b.id + '">' +
                'Bond #' + b.id + ' (' + b.termDays + 'd) · Buyback ~' + fmtNum(b.valuation.netBuybackPayout) + ' vs Face ' + fmtNum(b.faceValue) +
              '</option>'
            )).join('');
            const exists = activeBonds.some((b) => String(b.id) === prev);
            const chosen = exists ? prev : String(activeBonds[0].id);
            selEl.value = chosen;
            state.runner.selectedBondId = chosen;
          }
        }
      } else if (cmd === 'repay') {
        const srcEl = document.getElementById('runnerRepaySource');
        const modeEl = document.getElementById('runnerRepayMode');
        if (srcEl) srcEl.value = state.runner.repaySource;
        if (modeEl) modeEl.value = state.runner.repayMode;
      }
    }

    function renderGuideDocsDynamic() {
      const d = state.data;
      const walletName = d?.clod?.walletDisplay || ((d?.config?.bankWalletName || 'goonbank') + '@' + (d?.config?.bankClodOwner || 'Champion'));
      const vaultBadge = document.getElementById('guideVaultBadge');
      if (vaultBadge) vaultBadge.textContent = 'Vault: ' + walletName;

      const fedRateBps = d?.fed?.baseDailyRateBps ?? state.fed?.data?.current?.baseDailyRateBps ?? 100;
      const liveFedEl = document.getElementById('docLiveFedRate');
      if (liveFedEl) liveFedEl.textContent = (fedRateBps / 100).toFixed(2) + '% / day';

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
          return (
            '<tr class="' + (isCur ? 'is-current' : '') + '">' +
              '<td class="mono muted">' + esc(t.minScore + '–' + t.maxScore) + '</td>' +
              '<td>' + esc(t.name) + '</td>' +
              '<td class="num ' + (isCur ? 'gold' : '') + '">' + esc((t.dailyRateBps / 100) + '%') + '</td>' +
              '<td class="num">' + esc(t.collateralMultiplier + '×') + '</td>' +
              '<td class="num ' + (t.uncollateralizedCap > 0 ? '' : 'muted') + '">' + esc(t.uncollateralizedCap > 0 ? fmtNum(t.uncollateralizedCap) : 'None') + '</td>' +
            '</tr>'
          );
        }).join('');
      }
    }

    function renderCommandRunner(forceRebuildFields = false) {
      const cmd = RUNNER_COMMANDS[state.runner.cmd] ? state.runner.cmd : 'deposit';
      state.runner.cmd = cmd;
      const meta = RUNNER_COMMANDS[cmd];

      document.querySelectorAll('#runnerCommandTabs .tab').forEach((el) => {
        const isAct = el.dataset.rcmd === cmd;
        el.classList.toggle('active', isAct);
        el.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });

      const titleEl = document.getElementById('runnerCmdTitle');
      const descEl = document.getElementById('runnerCmdDesc');
      const reqEl = document.getElementById('runnerCmdReq');
      if (titleEl) titleEl.textContent = meta.title;
      if (descEl) descEl.textContent = meta.desc;
      if (reqEl) {
        reqEl.textContent = meta.reqLabel;
        reqEl.className = 'tag ' + meta.reqTag;
      }

      const fieldsEl = document.getElementById('runnerFields');
      if (fieldsEl && (forceRebuildFields || state.runner.renderedCmd !== cmd)) {
        fieldsEl.innerHTML = buildRunnerFieldsHtml(cmd);
        state.runner.renderedCmd = cmd;
      }

      syncRunnerDynamicSelects();
      updateRunnerPreviewAndState();
      renderGuideDocsDynamic();
    }

    function applyGuideTopicFilter(topic) {
      state.runner.topic = topic || 'all';
      document.querySelectorAll('#guideTopicTabs .tab').forEach((el) => {
        el.classList.toggle('active', el.dataset.topic === state.runner.topic);
      });
      document.querySelectorAll('#page-guide .doc-section').forEach((sec) => {
        const show = state.runner.topic === 'all' || sec.dataset.docTopic === state.runner.topic;
        sec.classList.toggle('hidden', !show);
      });
    }

    function handleRunnerQuickFill(qfCode) {
      const me = state.data?.me;
      const amtEl = document.getElementById('runnerAmount');
      if (!me || !amtEl || !qfCode) return;
      const parts = qfCode.split('-');
      const kind = parts[0];
      const frac = Number(parts[1]) || 1;
      let base = 0;
      if (kind === 'wallet') base = Number(me.account.clodWalletBalance) || 0;
      else if (kind === 'withdrawable') base = Number(me.account.withdrawable) || 0;
      else if (kind === 'borrow') base = Number(me.account.maxBorrowable) || 0;
      else if (kind === 'payoff') base = Number(me.openLoan?.totalOwed) || 0;

      const val = Math.floor(base * frac * 100) / 100;
      if (val > 0) {
        amtEl.value = String(val);
        updateRunnerPreviewAndState();
      }
    }

    async function executeRunnerCommand() {
      const cmd = state.runner.cmd;
      if (!RUNNER_COMMANDS[cmd] || state.runner.busy) return;

      const feedbackEl = document.getElementById('runnerFeedback');
      if (feedbackEl) feedbackEl.className = 'inline-status';

      let actionFn = null;

      if (cmd === 'deposit') {
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('runnerFeedback', 'Enter a valid deposit amount.', 'error');
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/actions/deposit', { amount });
          const msg = res.queued
            ? res.message
            : ('Deposited ' + fmtNum(res.amount ?? amount) + ' ClodCoins (entry #' + res.entryId + ').');
          return { status: res.queued ? 'queued' : 'ok', msg };
        };
      } else if (cmd === 'withdraw') {
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('runnerFeedback', 'Enter a valid withdrawal amount.', 'error');
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/actions/withdraw', { amount });
          const msg = res.queued
            ? res.message
            : ('Withdrew ' + fmtNum(res.amount ?? amount) + ' ClodCoins to your wallet (entry #' + res.entryId + ').');
          return { status: res.queued ? 'queued' : 'ok', msg };
        };
      } else if (cmd === 'borrow') {
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('runnerFeedback', 'Enter a valid borrow amount.', 'error');
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/actions/borrow', { amount });
          const msg = 'Disbursed Loan #' + res.loan.id + ' for ' + fmtNum(amount) + ' ClodCoins to your wallet.';
          return { status: 'ok', msg };
        };
      } else if (cmd === 'repay') {
        const source = document.getElementById('runnerRepaySource')?.value === 'deposits' ? 'deposits' : 'wallet';
        const mode = document.getElementById('runnerRepayMode')?.value === 'full' ? 'full' : 'custom';
        const payload = mode === 'full' ? { payFull: true, source } : { amount: Number(document.getElementById('runnerAmount')?.value), source };
        if (mode !== 'full' && (!Number.isFinite(payload.amount) || payload.amount <= 0)) {
          showInlineStatus('runnerFeedback', 'Enter a valid repayment amount.', 'error');
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/actions/repay', payload);
          const scoreSuffix = typeof formatGoonScoreChangeSuffix === 'function'
            ? formatGoonScoreChangeSuffix(res.goonScoreChange)
            : '';
          const msg = res.queued
            ? res.message
            : res.source === 'deposits'
              ? ('Applied ' + fmtNum(res.amount) + ' ClodCoins from GoonBank deposits toward your loan.' + scoreSuffix)
              : ('Repaid ' + fmtNum(res.amount) + ' ClodCoins from Wallet (entry #' + res.entryId + ').' + scoreSuffix);
          return { status: res.queued ? 'queued' : 'ok', msg };
        };
      } else if (cmd === 'bond_buy') {
        const termDays = Number(document.getElementById('runnerBondTerm')?.value);
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (![1, 3, 7, 30].includes(termDays)) {
          showInlineStatus('runnerFeedback', 'Select a valid bond maturity (1d, 3d, 7d, or 30d).', 'error');
          return;
        }
        if (!Number.isFinite(amount) || amount < 10) {
          showInlineStatus('runnerFeedback', 'Enter a bond principal of at least 10 ClodCoins.', 'error');
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/bonds/buy', { termDays, amount });
          const msg = 'Locked ' + res.bond.termDays + 'd GoonBank Bond #' + res.bond.id + ' (' + fmtNum(res.bond.principal) + ' → ' + fmtNum(res.bond.faceValue) + ' at maturity).';
          return { status: 'ok', msg };
        };
      } else if (cmd === 'bond_redeem') {
        const bondId = Number(document.getElementById('runnerBondSelect')?.value);
        const activeBonds = getRunnerActiveBonds();
        const bond = activeBonds.find((b) => b.id === bondId);
        if (!bond) {
          showInlineStatus('runnerFeedback', 'Select an active bond to sell early.', 'error');
          return;
        }
        if (!window.confirm('Sell GoonBank Bond #' + bond.id + ' early for ~' + fmtNum(bond.valuation.netBuybackPayout) + ' ClodCoins (vs ' + fmtNum(bond.faceValue) + ' at maturity)?')) {
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/bonds/' + bond.id + '/redeem');
          const msg = 'Sold GoonBank Bond #' + bond.id + ' early for ' + fmtNum(res.payout) + ' ClodCoins.';
          return { status: 'ok', msg };
        };
      } else if (cmd === 'seed') {
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('runnerFeedback', 'Enter a valid reserve seed amount.', 'error');
          return;
        }
        if (!window.confirm('Seed ' + fmtNum(amount) + ' ClodCoins into GoonBank vault reserves? This funds bank reserves and does NOT add to your personal deposit balance.')) {
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/actions/seed', { amount });
          const msg = 'Seeded ' + fmtNum(res.amount ?? amount) + ' ClodCoins into vault reserves (entry #' + res.entryId + ').';
          return { status: 'ok', msg };
        };
      }

      if (!actionFn) return;
      state.runner.busy = true;
      updateRunnerPreviewAndState();
      try {
        const result = await actionFn();
        showInlineStatus('runnerFeedback', result.msg, 'ok');
        appendRunnerLog(cmd, result.status, result.msg);
        const amtEl = document.getElementById('runnerAmount');
        if (amtEl && !amtEl.disabled) amtEl.value = '';
        await Promise.all([load(), loadFed()]);
      } catch (err) {
        const errMsg = err?.message || 'Command execution failed';
        showInlineStatus('runnerFeedback', errMsg, 'error');
        appendRunnerLog(cmd, 'error', errMsg);
      } finally {
        state.runner.busy = false;
        renderCommandRunner(false);
      }
    }

    function bindGuideEvents() {
      if (guideEventsBound) return;
      guideEventsBound = true;

      document.getElementById('runnerCommandTabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab');
        if (!btn || !btn.dataset.rcmd) return;
        const nextCmd = btn.dataset.rcmd;
        if (!RUNNER_COMMANDS[nextCmd]) return;
        state.runner.cmd = nextCmd;
        const fb = document.getElementById('runnerFeedback');
        if (fb) fb.className = 'inline-status';
        renderCommandRunner(true);
      });

      document.getElementById('runnerFields')?.addEventListener('input', () => {
        updateRunnerPreviewAndState();
      });

      document.getElementById('runnerFields')?.addEventListener('change', (e) => {
        const t = e.target;
        if (t.id === 'runnerRepaySource') {
          state.runner.repaySource = t.value === 'deposits' ? 'deposits' : 'wallet';
        } else if (t.id === 'runnerRepayMode') {
          state.runner.repayMode = t.value === 'full' ? 'full' : 'custom';
        } else if (t.id === 'runnerBondTerm') {
          state.runner.bondTerm = Number(t.value) || 7;
        } else if (t.id === 'runnerBondSelect') {
          state.runner.selectedBondId = t.value;
        }
        updateRunnerPreviewAndState();
      });

      document.getElementById('runnerFields')?.addEventListener('click', (e) => {
        const btn = e.target.closest('.runner-qf');
        if (!btn) return;
        handleRunnerQuickFill(btn.dataset.qf);
      });

      document.getElementById('commandRunnerForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        void executeRunnerCommand();
      });

      document.getElementById('runnerClearLogBtn')?.addEventListener('click', () => {
        state.runner.logs = [];
        renderRunnerLogs();
      });

      document.getElementById('guideTopicTabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab');
        if (!btn || !btn.dataset.topic) return;
        applyGuideTopicFilter(btn.dataset.topic);
      });
    }

    bindGuideEvents();
    renderCommandRunner(true);`;
