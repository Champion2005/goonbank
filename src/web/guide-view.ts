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
          <div class="doc-nav-right">
            <span class="mono muted" id="guideRateBadge" style="font-size:12px;">Fed: 1.00%/d</span>
            <a href="/api-docs" data-route="/api-docs" class="btn ghost">API Docs →</a>
            <button type="button" class="btn ghost doc-details-toggle" id="guideDetailsToggle" aria-expanded="false">Full Rules &amp; Edge Cases</button>
          </div>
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
              <h3>Connect Clod (Optional)</h3>
              <p>Click <strong>Connect Clod</strong> in <a class="doc-link" href="/account/wallet" data-route="/account/wallet">My Account → Wallet</a> for one-click deposits, GoonPay™, wallet repayments, Reserve Pool staking, and <span class="mono">/goonbank</span> Discord commands. Disconnect anytime.</p>
            </div>
            <div class="doc-step">
              <span class="doc-step-num">03</span>
              <h3>Manage in My Account</h3>
              <p>Use <a class="doc-link" href="/account" data-route="/account">My Account</a> for Wallet, <a class="doc-link" href="/account/worth" data-route="/account/worth">GoonWorth™</a> (live net worth), <a class="doc-link" href="/account/goonpay" data-route="/account/goonpay">GoonPay™</a> (direct wallet transfers), Loans, Bonds, Cross-Collateral, Reserve Pool, and Activity.</p>
            </div>
          </div>
          <div class="doc-details hidden">
            <div class="doc-details-head">Full Rules &amp; Edge Cases</div>
            <ul>
              <li><strong>Clod Connect Scope:</strong> Obtained via one-click Clod Connect (encrypted with AES-256-GCM) and used only for actions you explicitly initiate: Deposits, GoonPay™ Transfers, Wallet Loan Repayments, Reserve Pool Staking, and ownership verification (<span class="mono">GET /api/ledger/accounts</span>). Programmatic REST API calls use <span class="mono">Authorization: Bearer &lt;clod_api_key&gt;</span>.</li>
              <li><strong>GoonPay™ Routing &amp; Fee:</strong> Send from Clod Wallet or unlocked GoonBank Deposits, and deliver to Clod Wallet or existing GoonBank Deposits (flat <span class="mono">100,000 CC</span> fee retained in GoonBank&rsquo;s Reserve Pool; <strong>waived to ¢0</strong> on GoonBank-to-GoonBank transfers and on wallet-to-deposit transfers when you hold &gt;10,000,000 CC in GoonBank deposits; <strong>always charged</strong> on deliveries to a Clod wallet regardless of deposits).</li>
              <li><strong>GoonWorth™ Formula:</strong> <span class="mono">Clod Wallet + GoonBank Deposits + Bonds (MTM) + Reserve Pool Shares + ClodStreet (excl. XC margin) − Active Loans</span>.</li>
              <li><strong>No Clod Connect Required:</strong> Withdrawals, borrowing, bond buys/redemptions, GoonWorth™, deposit-funded GoonPay™ transfers, and deposit loan repayments work without connecting Clod.</li>
            </ul>
          </div>
        </section>

        <!-- DOC 2: SAVINGS -->
        <section class="card doc-section" data-doc-topic="savings">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">Deposits, Reserve Pool &amp; Wealth Tax</h2>
            <a href="/account/wallet" data-route="/account/wallet" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Wallet →</a>
          </div>
          <div class="grid-3 doc-stat-strip">
            <div class="mini-stat">
              <div class="k">Deposit Yield</div>
              <div class="v">0.00% / day</div>
            </div>
            <div class="mini-stat">
              <div class="k">Wealth Tax Rate</div>
              <div class="v pos">1% vs. 2% wallet</div>
            </div>
            <div class="mini-stat">
              <div class="k">Federal Reserve Policy Rate</div>
              <div class="v gold" id="docLiveFedRate">1.00% / day</div>
            </div>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>Deposits &amp; 0% Yield</h4>
              <ul>
                <li>Deposit via <a class="doc-link" href="/account/wallet" data-route="/account/wallet">My Account → Wallet</a> or direct Clod transfer to <span class="mono" id="docVault">goonbank@Champion</span>.</li>
                <li>Deposits earn <strong>0.00%/d</strong> (no depositor revenue share). 100% of GoonBank revenue and 75% of all ClodStreet fee revenue flow to the <strong>Reserve Pool</strong>.</li>
                <li>Depositors keep the <strong>1% vs. 2% daily wealth tax advantage</strong> (above ¢1M combined), instant liquidity, free bank-to-bank GoonPay™, loans, bonds, and Cross-Collateral with no forfeited-yield penalty.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>100% Liquidity &amp; Reserve Pool Shares</h4>
              <ul>
                <li><strong>100% Liquid Backing:</strong> Deposits and active bonds are never lent out, so unlocked withdrawals settle directly on-ledger without vault-short queues (72h max SLA).</li>
                <li><strong>Managed Share Supply:</strong> Reserve Pool mints shares at live NAV while equity is below target (<span class="mono">max(¢60M, 25% liabilities, 8% macro supply) + extra capacity</span>). When full, direct wallet transfers overflow safely into deposits.</li>
              </ul>
            </div>
          </div>
          <div class="doc-details hidden">
            <div class="doc-details-head">Full Rules &amp; Edge Cases</div>
            <ul>
              <li><strong>Reserve Equity &amp; Solvency Floor:</strong> <span class="mono">reserveEquity = max(0, vaultBalance + performingLoansPrincipal + clodStreetBacking − totalDeposits − activeBondsBookValue)</span>. Redemptions stay open while equity exceeds <span class="mono">max(¢30M, 5% committed liabilities)</span> with full cash backing of deposits and active bond face value (72h lockup, 0.50% exit fee retained in pool).</li>
              <li><strong>LIFO Order &amp; Locks:</strong> Withdrawals deduct newest lots first (<span class="mono">LIFO</span>). Funds locked as loan collateral, active bonds, ClodStreet cross-collateral, or frozen by a defaulted loan cannot be withdrawn.</li>
              <li><strong>Wealth Tax Formula:</strong> Clod&rsquo;s daily wealth tax is <strong>2%</strong> on personal wallets (&gt;¢1M) vs. <strong>1%</strong> on GoonBank. <span class="mono">combined = wallet@user + deposits + activeBondBookValue + reserveShareNav</span>. Tax above ¢1M is deducted <strong>deposits-first</strong>, then proportionally across active bonds (reducing <span class="mono">principal</span> &amp; <span class="mono">face_value</span>, tracked in <span class="mono">wealthTaxDeducted</span>).</li>
              <li><strong>Outage Queue &amp; Reserve Pool Memo:</strong> Auto-queuing applies strictly to transient Clod API network outages. Sending with memo <span class="mono">RESERVE_STAKE</span> stakes into the <strong>Reserve Pool</strong> when the offering is open (overflows safely to deposits when full) — never start regular deposit memos with <span class="mono">RESERVE_STAKE</span> or <span class="mono">SEED</span>.</li>
            </ul>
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
              <h4>Fixed 7-Day Pricing</h4>
              <p>Rate locks at origination as <strong>Fed Rate + Tier Spread + Utilization Surcharge</strong> and compounds continuously. Loans draw only from free vault reserves above deposits and active bonds.</p>
            </div>
            <div class="doc-pane">
              <h4>Collateral &amp; Repayment</h4>
              <p>1 open loan per user. Borrow up to your earned uncollateralized cap (<span class="mono">50%</span> of repaid on-time loan interest, up to tier &amp; pool caps), or lock unlocked deposits (<span class="mono">loan ÷ multiplier</span>). Repay anytime from Wallet or Deposits.</p>
            </div>
            <div class="doc-pane">
              <h4>Default</h4>
              <p>Loans unpaid past <strong>7 days</strong> jump to <strong>100%/day</strong> (capped at <span class="mono">5×</span> principal), seize unlocked GoonBank deposits (protecting XC pledges), freeze withdrawals and bond buys, and deduct <strong>−150</strong> GoonScore™.</p>
            </div>
          </div>
          <div class="doc-details hidden">
            <div class="doc-details-head">Full Rules &amp; Edge Cases</div>
            <ul>
              <li><strong>Exact Accrual &amp; Midpoint Surcharge:</strong> Compounds continuously via <span class="mono">(1 + r)^(elapsed / 24h)</span> (min <span class="mono">1 CC</span>; accrues during Clod outages while default transitions pause). Above <strong>50%</strong> pool utilization (averaged pre/post-loan), new loans add <strong>+0.10%/day</strong> per 1% over 50% (max <strong>+2.50%/day</strong> at the 75% pool cap). Loans defaulted &gt;30 days exit pool utilization metrics.</li>
              <li><strong>Earned Uncollateralized &amp; Unsecured Caps:</strong> New accounts start with <strong>¢0</strong> uncollateralized capacity; repaying on-time loans unlocks <span class="mono">min(tier cap, 50% of repaid loan interest, 15% of loan pool)</span>. Collateralized loans also cap net unsecured exposure above collateral at <span class="mono">25%</span> of the loan pool.</li>
              <li><strong>Repayment &amp; Memo Rules:</strong> Payments cover interest first, then principal. Partial deposit repayments must keep required collateral covered (XC-pledged deposits cannot repay loans). Direct transfers with memo <span class="mono">REPAY</span> repay your loan; <span class="mono">/request</span> memos starting with <span class="mono">LOAN</span> originate a loan — avoid starting withdrawal memos with <span class="mono">LOAN</span>.</li>
              <li><strong>Default Garnishment &amp; XC Protection:</strong> On default, unlocked deposits are seized (Cross-Collateral pledges stay protected), and future incoming deposits plus bond payouts are auto-garnished until repaid.</li>
            </ul>
          </div>
        </section>

        <!-- DOC 4: GOONSCORE -->
        <section class="card doc-section" data-doc-topic="goonscore">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">GoonScore™ Credit System (300–900)</h2>
              <p class="muted" style="font-size:12.5px;margin-top:2px;">Starts at <strong>500 (Standard)</strong>. Higher tiers lower your loan spread over Fed and raise collateral multipliers and uncollateralized caps.</p>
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
                  <span>On-time full loan repayment <strong>&gt;4h</strong></span>
                  <span class="mono pos">+50 + up to 10/hr</span>
                </div>
                <div class="doc-rule-item">
                  <span>Matured <strong>3d / 7d / 30d Bonds</strong></span>
                  <span class="mono pos">up to +10 / +20 / +45</span>
                </div>
                <div class="doc-rule-item">
                  <span>Clean <strong>Cross-Collateral</strong> ClodStreet close <strong>&gt;4h</strong></span>
                  <span class="mono pos">up to +30</span>
                </div>
              </div>
            </div>
            <div class="doc-pane">
              <h4>Penalties</h4>
              <div class="doc-rule-list">
                <div class="doc-rule-item">
                  <span>Loan default <span class="muted">(&gt;7d unpaid)</span></span>
                  <span class="mono neg">−150 pts</span>
                </div>
                <div class="doc-rule-item">
                  <span>ClodStreet margin liquidation</span>
                  <span class="mono neg">−25 pts</span>
                </div>
                <div class="doc-rule-item">
                  <span>Cross-Collateral liquidation seizure</span>
                  <span class="mono neg">−50 pts</span>
                </div>
              </div>
            </div>
          </div>
          <div class="doc-details hidden">
            <div class="doc-details-head">Full Rules &amp; Edge Cases</div>
            <ul>
              <li><strong>Loan Earn Cap:</strong> <span class="mono">+50</span> base (always awarded if held &gt;4h) plus up to <span class="mono">+10</span> per full hour past 4h, where the hourly bonus is capped at <span class="mono">1 pt/hr per 10,000</span> interest paid (<span class="mono">100,000</span> interest reaches the full <span class="mono">+10/hr</span>), up to <span class="mono">125 pts/loan</span> and <span class="mono">125 pts/day</span> (resets 12:00 AM ET). Repaying a defaulted loan earns <strong>0 pts</strong>.</li>
              <li><strong>Bond &amp; XC Earn Caps:</strong> Matured 3d/7d/30d GoonBank Bonds (<span class="mono">≥1,000</span> principal &amp; <span class="mono">≥50</span> yield) earn <span class="mono">1 pt / 250</span> yield (min +1), capped at <span class="mono">+10 / +20 / +45</span>; 1d bonds and early exits earn 0. Clean XC closes (&gt;4h hold) earn <span class="mono">1 pt / 250</span> fees+interest, max <span class="mono">+30</span>.</li>
              <li><strong>Penalty Stacking:</strong> Penalties stack in raw score before clamping to <span class="mono">300–900</span>.</li>
            </ul>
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
                <li>Publishes the daily <strong>Policy Rate</strong> (<strong>0.25%–2.25%/d</strong>, updating at <strong>12:00 AM ET</strong>), driving loans, ClodStreet margin borrow rates, the bond yield curve, and Cross-Collateral LTV.</li>
                <li>Deposit yield is fixed at <strong>0.00%/d</strong>; 100% of GoonBank revenue and 75% of ClodStreet fee revenue back Reserve Pool shares.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>GoonBank Bonds (1d / 3d / 7d / 30d)</h4>
              <ul>
                <li>Policy-anchored curve (at 1.00% neutral): <strong>1d 0.25%</strong> (10–50 bps) · <strong>3d 0.40%</strong> (15–75 bps) · <strong>7d 0.60%</strong> (25–110 bps) · <strong>30d 0.85%</strong> (40–140 bps).</li>
                <li>Maturity Face Value and Early Redemptions pay <strong>directly to <span class="mono">wallet@&lt;user&gt;</span></strong> on-ledger. Active bonds are never lent out and pay the 1% daily wealth tax above ¢1M combined.</li>
              </ul>
            </div>
          </div>
          <div class="doc-details hidden">
            <div class="doc-details-head">Full Rules &amp; Edge Cases</div>
            <ul>
              <li><strong>Issuance, Buy Spreads &amp; Daily Quotas:</strong> Min <span class="mono">10 CC</span>; curve capped at <span class="mono">1.40%/day</span> (floor <span class="mono">0.10%/day</span>). Buy spreads (<strong>0.25%</strong> 1d · <strong>0.35%</strong> 3d · <strong>0.50%</strong> 7d · <strong>1.00%</strong> 30d) flow into Reserve Pool equity. Daily new committed yield is capped at <strong>15%</strong> of liquid free reserves (paused below 115% reserve ratio). Fed policy uses 3–5d smoothed flows, borrowing/margin heat, and activity momentum with a <strong>±0.25%/day</strong> max step.</li>
              <li><strong>Early Exit (MTM) &amp; Sell Spreads:</strong> <span class="mono">PV = Face ÷ (1 + r_mkt)^daysLeft</span> minus term spread (<strong>0.50%</strong> 1d/3d · <strong>1.00%</strong> 7d · <strong>1.50%</strong> 30d). Early exits within the first 24h cap MTM upside at principal. Falling Fed rates create gains after 24h; rising rates can return less than principal.</li>
              <li><strong>Bond 1% Wealth Tax &amp; Garnishment:</strong> Above the user&rsquo;s ¢1M combined threshold (<span class="mono">personal + deposits + activeBondBookValue + reserveShareNav</span>), daily 1% wealth tax deducts deposits-first, then proportionally across active bonds (reducing <span class="mono">principal</span> and <span class="mono">face_value</span>, tracked in <span class="mono">wealthTaxDeducted</span>). Defaulted loans are garnished first before sending bond proceeds to <span class="mono">wallet@&lt;user&gt;</span>.</li>
            </ul>
          </div>
        </section>

        <!-- DOC 6: CLODSTREET & READ APIs -->
        <section class="card doc-section" data-doc-topic="integrations">
          <div class="section-head" style="margin-bottom:14px;">
            <h2 class="section-title">ClodStreet Cross-Collateral &amp; APIs</h2>
            <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">ClodStreet ↗</a>
          </div>
          <div class="doc-cols">
            <div class="doc-pane">
              <h4>ClodStreet Margin, Revenue Split &amp; Backing</h4>
              <ul>
                <li><strong>Opt-In Cross-Collateral (60%–85% regime LTV):</strong> Off by default (85% Dovish / 80% Neutral / 65% Hawkish / 60% Crunch). Because deposits earn 0% yield, pledged funds incur <strong>no forfeited-yield penalty</strong>.</li>
                <li><strong>75%/25% Revenue Split &amp; Auto-Backing:</strong> <strong>75%</strong> of all ClodStreet fee revenue (commissions, margin interest, and 1.00% liquidation fees) flows to GoonBank&rsquo;s Reserve Pool (<span class="mono">CS_REV_SHARE</span>); 25% stays in ClodStreet. GoonBank automatically backs ClodStreet&rsquo;s vault inside a scaled target band (NAV-neutral <span class="mono">clodStreetBacking</span>).</li>
                <li><strong>Margin &amp; Fees:</strong> Floating daily (<span class="mono">Fed + 1.00% / 0.60% / 0.25%</span> for Standard 2× / Prime 3× / Apex 5×), <span class="mono">0.50%</span> commission per side, 0% trade tax.</li>
              </ul>
            </div>
            <div class="doc-pane">
              <h4>Discord Bot &amp; REST APIs</h4>
              <p style="margin-bottom:8px;">Read-only guide JSON and full Bearer-token <span class="mono">/api/v1/*</span> API for Discord slash commands (separate from ClodStreet&rsquo;s API):</p>
              <div class="code-row" style="margin-bottom:8px;">
                <div class="code" id="docApiEndpoints">GET /api/guide · GET /api/v1/rates · /api/v1/*</div>
                <button type="button" class="btn ghost" data-copy-target="docApiEndpoints">Copy</button>
              </div>
              <a href="/api-docs" data-route="/api-docs" class="mono" style="color:var(--gold);text-decoration:none;font-size:12px;">Open GoonBank API Documentation →</a>
            </div>
          </div>
          <div class="doc-details hidden">
            <div class="doc-details-head">Full Rules &amp; Edge Cases</div>
            <ul>
              <li><strong>XC Locks &amp; Seizure Cap:</strong> Pledged deposits stay locked from withdrawals, bond buys, loan collateral, and loan repayments until all XC positions close (required to opt out). Seizures require opt-in, cap strictly at your pledged amount, never touch loan collateral, and incur <strong>−50</strong> GoonScore™ on liquidation.</li>
              <li><strong>Bot Querying:</strong> <span class="mono">/api/guide</span> accepts <span class="mono">?topic=quickstart|savings|loans|goonscore|fedbonds|integrations</span> and returns both concise summaries and full rules/edge cases.</li>
            </ul>
          </div>
        </section>
      </div>
    </main>`;

export const GUIDE_CLIENT_SCRIPT = `    if (!state.guide) {
      state.guide = { topic: 'all', showDetails: false };
    }

    let guideEventsBound = false;

    function renderGuideDocsDynamic() {
      const d = state.data;
      const walletName = d?.clod?.walletDisplay || ((d?.config?.bankWalletName || 'goonbank') + '@' + (d?.config?.bankClodOwner || 'Champion'));
      const vaultBadge = document.getElementById('guideVaultBadge');
      if (vaultBadge) vaultBadge.textContent = 'Vault: ' + walletName;

      const fedRateBps = d?.config?.loanPricing?.fedBaseDailyRateBps ?? d?.fed?.policyDailyRateBps ?? state.fed?.data?.current?.policyDailyRateBps ?? 100;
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

    function applyGuideDetailsVisibility(show) {
      state.guide.showDetails = Boolean(show);
      const toggleBtn = document.getElementById('guideDetailsToggle');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', state.guide.showDetails ? 'true' : 'false');
        toggleBtn.classList.toggle('is-open', state.guide.showDetails);
        toggleBtn.textContent = state.guide.showDetails ? 'Hide Full Rules & Edge Cases' : 'Full Rules & Edge Cases';
      }
      document.querySelectorAll('#page-guide .doc-details').forEach((el) => {
        el.classList.toggle('hidden', !state.guide.showDetails);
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

      document.getElementById('guideDetailsToggle')?.addEventListener('click', () => {
        applyGuideDetailsVisibility(!state.guide.showDetails);
      });
    }

    bindGuideEvents();`;
