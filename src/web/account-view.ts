import { ACTIVITY_SUBPAGE_HTML } from './activity-view.js';
import { BONDS_SUBPAGE_HTML } from './bonds-view.js';
import { GOONPAY_SUBPAGE_HTML } from './goonpay-view.js';
import { GOONWORTH_SUBPAGE_HTML } from './goonworth-view.js';
import { LOANS_SUBPAGE_HTML } from './loans-view.js';

export const ACCOUNT_PAGE_HTML = `    <!-- PAGE: MY ACCOUNT (/account/*) -->
    <main id="page-account" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">My <em>Account</em></h1>
        <span class="mono muted" id="accountHeaderMeta" style="font-size:12px;">Sign in to manage your account</span>
      </div>

      <!-- Single Auth Gate for all My Account subpages -->
      <section id="accountAuthGate" class="card gate-card hidden">
        <h2 class="section-title">Account Access Restricted</h2>
        <p>Sign in with Discord and verify server membership to manage deposits, withdrawals, loans, bonds, and cross-collateral.</p>
        <div class="gate-actions">
          <a href="https://discord.gg/DKbT7mYXW" target="_blank" rel="noopener noreferrer" class="btn">Join Doom Core Discord ↗</a>
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </div>
      </section>

      <!-- Authenticated My Account Shell -->
      <div id="accountAuthedShell" class="stack hidden">
        <!-- Persistent Summary Strip -->
        <div class="grid-4" style="margin-bottom:0;">
          <div class="mini-stat"><div class="k">GoonBank Balance</div><div class="v" id="acctSumTotal">0</div></div>
          <div class="mini-stat"><div class="k">Withdrawable</div><div class="v pos" id="acctSumWithdrawable">0</div></div>
          <div class="mini-stat"><div class="k">Active Loan Owed</div><div class="v gold" id="acctSumLoanOwed">0</div></div>
          <div class="mini-stat"><div class="k">Active Bonds</div><div class="v gold" id="acctSumBonds">0</div></div>
        </div>

        <!-- Subpage Navigation -->
        <nav class="subnav" id="accountSubNav" aria-label="Account sections">
          <a href="/account/wallet" data-route="/account/wallet" data-sub="wallet" class="active">Wallet</a>
          <a href="/account/worth" data-route="/account/worth" data-sub="goonworth">GoonWorth™</a>
          <a href="/account/goonpay" data-route="/account/goonpay" data-sub="goonpay">GoonPay™</a>
          <a href="/account/loans" data-route="/account/loans" data-sub="loans">Loans</a>
          <a href="/account/bonds" data-route="/account/bonds" data-sub="bonds">Bonds</a>
          <a href="/account/collateral" data-route="/account/collateral" data-sub="collateral">Cross-Collateral</a>
          <a href="/account/reserve" data-route="/account/reserve" data-sub="reserve">Reserve Pool</a>
          <a href="/account/activity" data-route="/account/activity" data-sub="activity">Activity</a>
          <a href="/account/admin" data-route="/account/admin" data-sub="admin" id="adminSubNavLink" class="hidden">Admin</a>
        </nav>

        <!-- SUBPAGE: WALLET (/account or /account/wallet) -->
        <div id="sub-wallet" class="account-subpage active stack">
          <section class="card highlight">
            <div class="grid-4" style="margin-bottom:14px;">
              <div class="mini-stat"><div class="k" id="walletClodLabel">wallet@user</div><div class="v gold" id="walletClodBal">—</div></div>
              <div class="mini-stat"><div class="k">Eligible (≥24h)</div><div class="v pos" id="walletEligible">0</div><div class="muted" style="font-size:11px;margin-top:4px;" id="walletEstShare">0.00%/d yield · 1% vs 2% wealth tax</div></div>
              <div class="mini-stat"><div class="k">Locked (&lt;24h)</div><div class="v muted" id="walletLocked">0</div></div>
              <div class="mini-stat"><div class="k">Collateral / XC</div><div class="v muted" id="walletCollateral">0</div></div>
            </div>

            <div class="action-grid" style="margin-top:0;">
              <form id="depositForm" class="action-box">
                <div class="metric-label" style="margin-bottom:0;">
                  <span>Deposit to GoonBank</span>
                  <span class="runner-quick-group">
                    <button type="button" class="btn ghost runner-qf wallet-qf" data-wqf="deposit-0.25">25%</button>
                    <button type="button" class="btn ghost runner-qf wallet-qf" data-wqf="deposit-0.5">50%</button>
                    <button type="button" class="btn ghost runner-qf wallet-qf" data-wqf="deposit-1">Max</button>
                  </span>
                </div>
                <div class="action-row">
                  <input type="number" id="depositAmount" class="input" min="0.01" step="any" placeholder="Amount" required />
                  <button type="submit" class="btn" id="depositBtn">Deposit</button>
                </div>
                <div id="depositFeedback" class="inline-status"></div>
              </form>

              <form id="withdrawForm" class="action-box">
                <div class="metric-label" style="margin-bottom:0;">
                  <span>Withdraw to Wallet</span>
                  <span class="runner-quick-group">
                    <button type="button" class="btn ghost runner-qf wallet-qf" data-wqf="withdraw-0.25">25%</button>
                    <button type="button" class="btn ghost runner-qf wallet-qf" data-wqf="withdraw-0.5">50%</button>
                    <button type="button" class="btn ghost runner-qf wallet-qf" data-wqf="withdraw-1">Max</button>
                  </span>
                </div>
                <div class="action-row">
                  <input type="number" id="withdrawAmount" class="input" min="0.01" step="any" placeholder="Amount" required />
                  <button type="submit" class="btn" id="withdrawBtn">Withdraw</button>
                </div>
                <div id="withdrawFeedback" class="inline-status"></div>
              </form>
            </div>

            <div class="token-bar">
              <div id="tokenStatusText">Connect your Clod account once to enable one-click deposits, GoonPay™, wallet repayments, Reserve Pool staking, and /goonbank Discord commands.</div>
              <a href="/auth/clod" class="btn" id="connectClodBtn">Connect Clod</a>
              <div id="savedTokenActions" class="inline-form hidden">
                <a href="/auth/clod" class="btn ghost" id="reconnectClodBtn">Reconnect</a>
                <button type="button" class="btn danger" id="removeTokenBtn">Disconnect</button>
              </div>
              <div id="tokenFeedback" class="inline-status" style="width:100%;"></div>
            </div>

            <div id="queuedActionsBox" class="hidden" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
              <div class="section-head" style="margin-bottom:8px;">
                <span class="section-title" style="font-size:13px;">Queued Actions (Auto-retry on Clod recovery)</span>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th class="num">Amount</th>
                      <th>Status</th>
                      <th class="num">Created</th>
                      <th class="num"></th>
                    </tr>
                  </thead>
                  <tbody id="queuedActionsBody"></tbody>
                </table>
              </div>
            </div>
          </section>
        </div>

${GOONWORTH_SUBPAGE_HTML}

${GOONPAY_SUBPAGE_HTML}

${LOANS_SUBPAGE_HTML}

${BONDS_SUBPAGE_HTML}

        <!-- SUBPAGE: CROSS-COLLATERAL (/account/collateral) -->
        <div id="sub-collateral" class="account-subpage stack">
          <section class="card highlight">
            <div class="section-head">
              <div>
                <h2 class="section-title">ClodStreet Cross-Collateral</h2>
                <p class="muted" id="acctXcSubtitle" style="font-size:12.5px;margin-top:2px;">Disabled · Opt in to back ClodStreet margin with unlocked GoonBank deposits (LTV adjusts with the Fed regime).</p>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" id="acctXcToggleBtn" class="btn">Enable Cross-Collateral</button>
                <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="btn ghost">ClodStreet ↗</a>
              </div>
            </div>

            <div class="grid-4" style="margin-bottom:14px;">
              <div class="mini-stat"><div class="k">Max Pledgeable</div><div class="v" id="acctXcMax">0</div></div>
              <div class="mini-stat"><div class="k" id="acctXcLtvLabel">Regime LTV Margin Credit</div><div class="v gold" id="acctXcLimit">0</div></div>
              <div class="mini-stat"><div class="k">Currently Pledged</div><div class="v" id="acctXcPledged">0</div></div>
              <div class="mini-stat"><div class="k">Total Seized</div><div class="v muted" id="acctXcSeized">0</div></div>
            </div>

            <p class="muted" id="acctXcYieldNote" style="font-size:12.5px;">Deposits earn 0% yield, so pledged funds forfeit no interest. 75% of all ClodStreet fee revenue (commissions, margin interest, and 1.00% liquidation fees) flows to GoonBank&rsquo;s Reserve Pool.</p>
            <div id="acctXcFeedback" class="inline-status" style="margin-top:10px;"></div>
          </section>
        </div>

        <!-- SUBPAGE: RESERVE POOL (/account/reserve — replaces Seed) -->
        <div id="sub-reserve" class="account-subpage stack">
          <section class="card highlight">
            <div class="section-head">
              <div>
                <h2 class="section-title">Reserve Pool Shares</h2>
                <p class="muted" style="font-size:12px;margin-top:2px;">Managed equity buffer with capped share supply. 100% of GoonBank revenue and 75% of all ClodStreet fee revenue flow into the Reserve Pool (0% depositor split).</p>
              </div>
              <span class="mono muted" id="reserveWalletHint" style="font-size:12px;">Syncing...</span>
            </div>

            <div class="grid-4" style="margin-bottom:12px;">
              <div class="mini-stat">
                <div class="k">Share Price</div>
                <div class="v gold" id="resSharePrice">100.00</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resEstYield">Est. daily yield: —</div>
              </div>
              <div class="mini-stat">
                <div class="k">Your Value</div>
                <div class="v" id="resMyValue">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resMySharesMeta">0 shares</div>
              </div>
              <div class="mini-stat">
                <div class="k">Share Offering</div>
                <div class="v" id="resOfferingStatus">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resOfferingCapacity">Syncing capacity...</div>
              </div>
              <div class="mini-stat">
                <div class="k">Reserve Coverage</div>
                <div class="v" id="resRatio">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resGateStatus">—</div>
              </div>
            </div>

            <div class="grid-4" style="margin-bottom:12px;">
              <div class="mini-stat">
                <div class="k">Circulating Shares</div>
                <div class="v" id="resCirculatingShares">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resPoolEquity">Equity: —</div>
              </div>
              <div class="mini-stat">
                <div class="k">Authorized Supply</div>
                <div class="v" id="resAuthorizedShares">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resTargetEquity">Target equity: —</div>
              </div>
              <div class="mini-stat">
                <div class="k">Available New Shares</div>
                <div class="v gold" id="resAvailableShares">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resAvailableCapacity">Remaining: —</div>
              </div>
              <div class="mini-stat">
                <div class="k">7-Day Bank Revenue</div>
                <div class="v pos" id="resRev7d">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">100% retained in pool</div>
              </div>
            </div>

            <div class="muted mono" id="resNavBreakdown" style="font-size:11.5px;margin-bottom:14px;line-height:1.6;">
              NAV: Vault Balance + Performing Loans + ClodStreet Backing − Deposits − Active Bonds = Reserve Equity
            </div>

            <div class="action-grid" style="margin-top:0;">
              <form id="reserveStakeForm" class="action-box">
                <div class="metric-label" style="margin-bottom:0;">
                  <span>Stake into Reserve Pool</span>
                  <select id="reserveStakeSource" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
                    <option value="deposit">GoonBank Deposits</option>
                    <option value="wallet">Clod Wallet</option>
                  </select>
                </div>
                <div class="action-row">
                  <input type="number" id="reserveStakeAmount" class="input" min="10" step="any" placeholder="Amount (min 10 CC)" required />
                  <button type="submit" class="btn" id="reserveStakeBtn">Stake</button>
                </div>
                <div class="muted" id="resStakeHelp" style="font-size:11.5px;margin-top:6px;">72-hour lockup per stake lot. Historical seeds are grandfathered and unlocked.</div>
                <div id="reserveStakeFeedback" class="inline-status"></div>
              </form>

              <form id="reserveRedeemForm" class="action-box">
                <div class="metric-label" style="margin-bottom:0;">
                  <span>Redeem Unlocked Shares</span>
                  <button type="button" class="btn ghost runner-qf" id="reserveRedeemMaxBtn">Max</button>
                </div>
                <div class="action-row">
                  <input type="number" id="reserveRedeemShares" class="input" min="0.01" step="any" placeholder="Shares to redeem" required />
                  <button type="submit" class="btn ghost" id="reserveRedeemBtn">Redeem</button>
                </div>
                <div class="muted" id="resRedeemHelp" style="font-size:11.5px;margin-top:6px;">0.50% fee stays in the pool. Open while reserve equity stays above max(¢30M, 5% of committed liabilities) with full cash backing of deposits &amp; bonds.</div>
                <div id="reserveRedeemFeedback" class="inline-status"></div>
              </form>
            </div>
          </section>

          <section class="card" id="clodStreetTreasuryCard">
            <div class="section-head">
              <div>
                <h2 class="section-title">ClodStreet Treasury Health</h2>
                <p class="muted" style="font-size:12px;margin-top:2px;">75% of all ClodStreet fee revenue remits to the Reserve Pool; 25% stays in ClodStreet. Vault backing is NAV-neutral and auto-balanced inside its target band.</p>
              </div>
              <span class="mono muted" id="csTreasuryPolledAt" style="font-size:11.5px;">Syncing...</span>
            </div>
            <div class="grid-4" style="margin-bottom:0;">
              <div class="mini-stat">
                <div class="k">Effective Backing</div>
                <div class="v gold" id="csEffectiveBacking">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="csNetDeployed">Net deployed: —</div>
              </div>
              <div class="mini-stat">
                <div class="k">Free Risk Buffer</div>
                <div class="v" id="csFreeBuffer">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="csTargetBand">Target: —</div>
              </div>
              <div class="mini-stat">
                <div class="k">Pending Remittance (75%)</div>
                <div class="v pos" id="csPendingRemit">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">Queued for Reserve Pool</div>
              </div>
              <div class="mini-stat">
                <div class="k">Lifetime Remitted</div>
                <div class="v" id="csLifetimeRemit">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">25% retained by ClodStreet</div>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">Pool Revenue Breakdown</h2>
              <span class="mono muted" id="resRevLifetime" style="font-size:12px;">Lifetime: 0</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Revenue Source</th>
                    <th class="num">Last 7 Days</th>
                    <th class="num">Lifetime</th>
                  </tr>
                </thead>
                <tbody id="reserveRevenueBody">
                  <tr><td colspan="3" class="empty">No revenue recorded yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">Your Share Lots</h2>
              <span class="mono muted" id="resLotsSummary" style="font-size:12px;">0 lots</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Source</th>
                    <th class="num">Shares</th>
                    <th class="num">Cost Basis</th>
                    <th class="num">Current Value</th>
                    <th class="num">Unlock Status</th>
                  </tr>
                </thead>
                <tbody id="reserveLotsBody">
                  <tr><td colspan="5" class="empty">No reserve shares yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

${ACTIVITY_SUBPAGE_HTML}

        <!-- SUBPAGE: ADMIN (/account/admin — admins only) -->
        <div id="sub-admin" class="account-subpage stack">
          <section class="card highlight" id="adminHealthCard">
            <div class="section-head">
              <div>
                <h2 class="section-title">GoonBank Health &amp; Runway</h2>
                <p class="muted" style="font-size:12px;margin-top:2px;">Live vault solvency, daily cashflow burn, runway estimate, and next seed forecast.</p>
              </div>
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                <span class="mono muted" id="vaultName" style="font-size:12px;">goonbank@Champion</span>
              </div>
            </div>

            <div class="grid-4" style="margin-bottom:12px;">
              <div class="mini-stat">
                <div class="k">Vault Balance</div>
                <div class="v gold" id="kpiVault">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">Reserve ratio: <strong id="adminReserveRatio">—</strong></div>
              </div>
              <div class="mini-stat">
                <div class="k">Net Reserve (Equity)</div>
                <div class="v" id="kpiReserve">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">Free after bond yield: <strong id="adminFreeReserve">—</strong></div>
              </div>
              <div class="mini-stat">
                <div class="k">Estimated Runway</div>
                <div class="v gold" id="adminRunwayDays">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="adminDepletionDate">—</div>
              </div>
              <div class="mini-stat">
                <div class="k">Next Seed Forecast</div>
                <div class="v" id="adminNextSeedWhen">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="adminSuggestedSeeds">—</div>
              </div>
            </div>

            <div class="grid-4" style="margin-bottom:12px;">
              <div class="mini-stat">
                <div class="k">Deposit Yield</div>
                <div class="v gold" id="adminBurnSavings">0/d</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="kpiInterestHeading">0% deposit yield · 100% rev to Reserve</div>
              </div>
              <div class="mini-stat">
                <div class="k">Daily Bond Accrual</div>
                <div class="v" id="adminBurnBonds">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">Unpaid bond yield: <strong id="adminBondUnpaidYield">0</strong></div>
              </div>
              <div class="mini-stat">
                <div class="k">Operating Profit (Pre-Tax)</div>
                <div class="v pos" id="adminOperatingProfit">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">7d avg rev: <strong class="pos" id="adminLoanRevDaily">0</strong>/d</div>
              </div>
              <div class="mini-stat">
                <div class="k">Est. Bank Wealth Tax (1%)</div>
                <div class="v neg" id="adminBurnTax">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="adminBurnTaxSource">—</div>
              </div>
            </div>
            <div class="muted" style="font-size:12px;margin-bottom:12px;">
              Net daily cashflow (incl. 1% wealth tax on Reserve Pool capital): <strong class="mono" id="adminNetDailyBurn">—</strong> · <span id="adminAfterTaxNote"></span>
            </div>

            <div class="grid-4" style="margin-bottom:0;">
              <div class="mini-stat">
                <div class="k">Customer Liabilities</div>
                <div class="v" id="kpiDeposits">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;"><span id="kpiDepositorCount">0 accounts</span> · Elig <strong class="pos" id="kpiEligible">0</strong> · Lock <strong id="kpiLocked">0</strong></div>
              </div>
              <div class="mini-stat">
                <div class="k">Loan Pool</div>
                <div class="v" id="kpiLoansOut">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">Avail <strong class="gold" id="kpiLoansAvail">0</strong> · Act <strong id="kpiLoansActive">0</strong> · Def <strong id="kpiLoansDefault">0</strong> · <strong id="kpiLoansUtil">0%</strong></div>
              </div>
              <div class="mini-stat">
                <div class="k">Treasury Seeded</div>
                <div class="v" id="kpiSeeded">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;"><a href="/account/reserve" data-route="/account/reserve" style="color:var(--gold);text-decoration:none;">Open Reserve Pool →</a></div>
              </div>
              <div class="mini-stat">
                <div class="k">Lifetime Interest Paid</div>
                <div class="v gold" id="kpiTotalInterest">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">Bonds <strong id="adminBondsYieldPaid">0</strong> · Loan rev <strong class="pos" id="adminLoanRevTotal">0</strong> · Tax abs. <strong id="adminTaxAbsorbedTotal">0</strong></div>
              </div>
            </div>

            <div class="admin-workers-foot" id="adminWorkersFoot">
              <span>Workers: syncing...</span>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">Daily Interest Runs</h2>
              <span class="mono muted" id="adminInterestRunMeta" style="font-size:12px;">Next est: <strong class="gold" id="kpiNextPayout">+0</strong> · Last: <strong id="kpiLastRun">none</strong> · Active bonds: <strong class="gold" id="kpiActiveBonds">0</strong></span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date (ET)</th>
                    <th class="num">Effective Yield</th>
                    <th class="num">Paid to Savers</th>
                    <th class="num">Executed (UTC)</th>
                  </tr>
                </thead>
                <tbody id="interestRunsBody">
                  <tr><td colspan="4" class="empty">No interest runs yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">Wealth Tax Runs</h2>
              <span class="mono muted" id="adminWealthTaxRefundMeta" style="font-size:12px;">1 run/day cap · deposits-first, then active bonds (&gt;¢1M combined)</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date (ET)</th>
                    <th>Entry ID</th>
                    <th class="num">Bank Tax</th>
                    <th class="num">Passed Through</th>
                    <th class="num">Reserve Absorbed</th>
                    <th class="num">Depositors</th>
                  </tr>
                </thead>
                <tbody id="wealthTaxRunsBody">
                  <tr><td colspan="6" class="empty">No wealth tax runs yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">All Depositors</h2>
              <input type="search" id="accountSearch" class="search" placeholder="Search account..." autocomplete="off" />
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th class="num">Total</th>
                    <th class="num">Eligible (≥24h)</th>
                    <th class="num">Locked (&lt;24h)</th>
                    <th class="num">Collateral</th>
                    <th class="num">Loan Owed</th>
                  </tr>
                </thead>
                <tbody id="accountsBody">
                  <tr><td colspan="6" class="empty">No deposits yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">All Loans</h2>
              <form id="loanLookupForm" class="inline-form">
                <input type="search" id="loanLookupInput" class="search" placeholder="Inspect username or ID..." autocomplete="off" />
                <button type="submit" class="btn">Inspect</button>
              </form>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Borrower</th>
                    <th class="num">Principal</th>
                    <th class="num">Interest</th>
                    <th class="num">Owed / Paid</th>
                    <th class="num">Collateral</th>
                    <th>Status</th>
                    <th class="num">Due / Closed (UTC)</th>
                  </tr>
                </thead>
                <tbody id="adminLoansBody">
                  <tr><td colspan="8" class="empty">No loans yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="section-head">
              <h2 class="section-title">All Transactions</h2>
              <div class="filter-bar">
                <select id="adminActivityTypeFilter" class="select" aria-label="Filter all activity by type">
                  <option value="all" selected>All types</option>
                  <option value="deposit">Deposits</option>
                  <option value="withdrawal">Withdrawals</option>
                  <option value="borrow">Loan: Borrow</option>
                  <option value="repayment">Loan: Repayment</option>
                  <option value="collateral_seizure">Collateral Seizure</option>
                  <option value="bond_buy">GoonBank Bond: Buy</option>
                  <option value="bond_mature">GoonBank Bond: Matured</option>
                  <option value="bond_redeem">GoonBank Bond: Early Sell</option>
                  <option value="cross_collateral_seizure">Cross-Collateral Seizure</option>
                  <option value="wealth_tax">Wealth Tax</option>
                  <option value="interest">Interest</option>
                  <option value="seed">Seeds</option>
                </select>
                <select id="adminActivityOwnerFilter" class="select" aria-label="Filter all activity by person">
                  <option value="all" selected>All people</option>
                </select>
                <select id="adminActivityPerPage" class="select" aria-label="All activity records per page">
                  <option value="10">10 / page</option>
                  <option value="25" selected>25 / page</option>
                  <option value="100">100 / page</option>
                </select>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Account</th>
                    <th class="num">Amount</th>
                    <th>Status</th>
                    <th class="num">Time (UTC)</th>
                  </tr>
                </thead>
                <tbody id="adminActivityBody">
                  <tr><td colspan="5" class="empty">No matching transactions.</td></tr>
                </tbody>
              </table>
            </div>
            <div class="pagination-bar">
              <span id="adminActivityPageInfo" class="muted">0 transactions</span>
              <div class="pagination-controls">
                <button type="button" class="btn ghost" id="adminActivityPrevBtn" disabled>Prev</button>
                <span id="adminActivityPageNum" class="mono">Page 1 / 1</span>
                <button type="button" class="btn ghost" id="adminActivityNextBtn" disabled>Next</button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>`;

export const ACCOUNT_CLIENT_SCRIPT = `    let accountEventsBound = false;

    function renderAccountSubpages(d) {
      const auth = d.auth;
      const isAuthed = Boolean(auth.authenticated && auth.user);
      const isAdmin = Boolean(auth.user?.isAdmin);
      const gated = auth.enabled && !isAuthed;
      const showAdmin = isAdmin || !auth.enabled;

      document.getElementById('accountAuthGate')?.classList.toggle('hidden', !gated);
      document.getElementById('accountAuthedShell')?.classList.toggle('hidden', gated);
      document.getElementById('adminSubNavLink')?.classList.toggle('hidden', !showAdmin);

      // If non-admin landed on /account/admin, fall back to wallet
      if (!showAdmin && state.accountSub === 'admin') {
        state.accountSub = 'wallet';
        activateAccountSubpage('wallet');
      }

      const headerMeta = document.getElementById('accountHeaderMeta');
      if (!isAuthed || !d.me) {
        if (headerMeta) headerMeta.textContent = showAdmin ? 'Local admin mode' : 'Sign in to manage your account';
        return;
      }

      const me = d.me;
      const displayUser = me.account.displayName || auth.user.username;
      const gs = me.account.goonScore;
      if (headerMeta) {
        headerMeta.textContent = displayUser + (gs && gs.tier ? (' · GoonScore ' + gs.score + ' (' + gs.tier.name + ')') : '');
      }

      // Persistent 4-card summary
      document.getElementById('acctSumTotal').textContent = fmtNum(me.account.total);
      document.getElementById('acctSumWithdrawable').textContent = fmtNum(me.account.withdrawable);
      const loanOwedEl = document.getElementById('acctSumLoanOwed');
      loanOwedEl.textContent = fmtNum(me.account.activeLoanOwed);
      loanOwedEl.className = 'v ' + (me.account.activeLoanStatus === 'defaulted' ? 'neg' : me.account.activeLoanOwed > 0 ? 'gold' : 'muted');
      const bondsEl = document.getElementById('acctSumBonds');
      bondsEl.textContent = fmtNum(me.account.activeBondsPrincipal ?? 0);
      bondsEl.className = 'v ' + ((me.account.activeBondsPrincipal ?? 0) > 0 ? 'gold' : 'muted');

      // Wallet subpage stats
      const walletTag = 'wallet@' + displayUser;
      const walletBalText = typeof me.account.clodWalletBalance === 'number'
        ? fmtNum(me.account.clodWalletBalance)
        : '—';
      document.getElementById('walletClodLabel').textContent = walletTag;
      document.getElementById('walletClodBal').textContent = walletBalText;
      document.getElementById('walletEligible').textContent = fmtNum(me.account.eligible);
      const estShareEl = document.getElementById('walletEstShare');
      if (estShareEl) {
        estShareEl.textContent = '0.00%/d yield · 1% vs 2% wealth tax';
      }
      document.getElementById('walletLocked').textContent = fmtNum(me.account.locked);
      const colTotal = (me.account.collateralLocked ?? 0) + (me.account.crossCollateralLocked ?? 0);
      const colEl = document.getElementById('walletCollateral');
      colEl.textContent = colTotal > 0 ? fmtNum(colTotal) : '0';
      colEl.className = 'v ' + (colTotal > 0 ? 'gold' : 'muted');

      const hasToken = Boolean(me.hasClodToken);
      const depBtn = document.getElementById('depositBtn');
      if (depBtn) depBtn.disabled = !hasToken;

      // Cross-Collateral subpage
      const cc = me.crossCollateral || { enabled: false, pledgedAmount: 0, maxPledgeable: 0, totalSeized: 0 };
      const activeLtvPct = d.fed?.xcLtvPct ?? 80;
      const xcSubEl = document.getElementById('acctXcSubtitle');
      const xcBtn = document.getElementById('acctXcToggleBtn');
      if (xcSubEl) {
        xcSubEl.textContent = cc.enabled
          ? ('Enabled · Up to ' + activeLtvPct + '% LTV (current Fed regime) of your unlocked GoonBank deposits can back ClodStreet margin.')
          : ('Disabled · Opt in to back up to ' + activeLtvPct + '% LTV (current Fed regime) of ClodStreet margin with your unlocked GoonBank deposits.');
      }
      if (xcBtn) {
        xcBtn.textContent = cc.enabled ? 'Disable Cross-Collateral' : 'Enable Cross-Collateral';
        xcBtn.className = cc.enabled ? 'btn ghost' : 'btn';
        xcBtn.dataset.nextEnabled = cc.enabled ? 'false' : 'true';
        xcBtn.disabled = cc.enabled && (cc.pledgedAmount || 0) > 0.005;
        xcBtn.title = xcBtn.disabled ? 'Close cross-collateralized ClodStreet positions before disabling' : '';
      }
      document.getElementById('acctXcMax').textContent = fmtNum(cc.maxPledgeable || 0);
      const xcLtvLabel = document.getElementById('acctXcLtvLabel');
      if (xcLtvLabel) xcLtvLabel.textContent = activeLtvPct + '% LTV Margin Credit (current regime)';
      document.getElementById('acctXcLimit').textContent = fmtNum(Math.floor((cc.maxPledgeable || 0) * (activeLtvPct / 100)));
      document.getElementById('acctXcPledged').textContent = fmtNum(cc.pledgedAmount || 0);
      const seizedEl = document.getElementById('acctXcSeized');
      seizedEl.textContent = fmtNum(cc.totalSeized || 0);
      seizedEl.className = 'v ' + ((cc.totalSeized || 0) > 0 ? 'neg' : 'muted');
      const xcNoteEl = document.getElementById('acctXcYieldNote');
      if (xcNoteEl) {
        xcNoteEl.textContent =
          'Deposits earn 0% yield, so pledged funds forfeit no interest. New opens allow up to ' + activeLtvPct +
          '% LTV under the current Fed regime (85% Dovish / 80% Neutral / 65% Hawkish / 60% Crunch). 75% of all ClodStreet fee revenue flows to GoonBank Reserve Pool.';
      }

      const reserveHint = document.getElementById('reserveWalletHint');
      if (reserveHint) {
        reserveHint.textContent = hasToken ? (walletTag + ': ' + walletBalText) : 'Deposit staking ready · Connect Clod for wallet staking';
      }
    }

    async function loadReservePool() {
      try {
        const res = await fetch('/api/reserve');
        if (!res.ok) return;
        const data = await res.json();
        state.reserve = data;
        renderReservePool(data);
      } catch {
        // Ignore transient UI errors
      }
    }

    function renderReservePool(data) {
      if (!data || !data.pool) return;
      const p = data.pool;
      const rev = data.revenue || { total7d: 0, lifetimeTotal: 0, bySource7d: {}, bySourceLifetime: {} };
      const u = data.user || null;
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

      setTxt('resSharePrice', Number(p.sharePrice || 100).toFixed(2) + ' CC');
      const realSign = (p.estRealDailyRevenueYieldPct || 0) >= 0 ? '+' : '';
      setTxt('resEstYield', 'Est. ' + Number(p.estDailyRevenueYieldPct || 0).toFixed(2) + '%/d (' + realSign + Number(p.estRealDailyRevenueYieldPct || 0).toFixed(2) + '% real)');

      if (u) {
        setTxt('resMyValue', fmtNum(u.currentValue || 0) + ' CC');
        const pnl = Number(u.unrealizedPnl || 0);
        setTxt('resMySharesMeta', fmtNum(u.totalShares || 0) + ' shares · P&L ' + (pnl >= 0 ? '+' : '−') + fmtNum(Math.abs(pnl)));
      } else {
        setTxt('resMyValue', '0 CC');
        setTxt('resMySharesMeta', '0 shares');
      }

      const ratioEl = document.getElementById('resRatio');
      if (ratioEl) {
        ratioEl.textContent = p.reserveRatioPct !== null ? (fmtNum(p.reserveRatioPct) + '%') : '—';
        ratioEl.className = 'v ' + (p.redemptionsOpen ? 'pos' : 'neg');
      }
      const floorVal = typeof p.redemptionEquityFloor === 'number' ? fmtNum(p.redemptionEquityFloor) + ' CC' : 'max(¢30M, 5%)';
      setTxt('resGateStatus', p.redemptionsOpen ? ('Open (max ' + fmtNum(p.maxRedeemablePayout) + ' CC · floor ' + floorVal + ')') : (p.redemptionGateReason || 'Redemptions paused'));

      const offeringOpen = p.offeringOpen !== false;
      const offStatusEl = document.getElementById('resOfferingStatus');
      if (offStatusEl) {
        offStatusEl.textContent = offeringOpen ? 'Open' : 'Full';
        offStatusEl.className = 'v ' + (offeringOpen ? 'pos' : 'neg');
      }
      setTxt(
        'resOfferingCapacity',
        offeringOpen
          ? (fmtNum(p.availableOfferingCapacity || 0) + ' CC remaining')
          : '0 available · no dilution',
      );
      setTxt('resCirculatingShares', fmtNum(p.totalShares || 0));
      setTxt('resAuthorizedShares', fmtNum(p.authorizedShares ?? p.totalShares ?? 0));
      setTxt('resTargetEquity', 'Target equity: ' + (typeof p.targetReserveEquity === 'number' ? fmtNum(p.targetReserveEquity) + ' CC' : '—'));
      setTxt('resAvailableShares', offeringOpen ? fmtNum(p.availableSharesToMint || 0) : '0');
      setTxt('resAvailableCapacity', offeringOpen ? ('Capacity: ' + fmtNum(p.availableOfferingCapacity || 0) + ' CC') : 'Direct transfers go to deposits');

      setTxt('resRev7d', '+' + fmtNum(rev.total7d || 0) + ' CC');
      setTxt('resPoolEquity', 'Equity: ' + (p.reserveEquity !== null ? fmtNum(p.reserveEquity) + ' CC' : '—'));
      setTxt('resRevLifetime', 'Lifetime: ' + fmtNum(rev.lifetimeTotal || 0) + ' CC');

      const navEl = document.getElementById('resNavBreakdown');
      if (navEl) {
        const vb = fmtNum(p.vaultBalance || 0);
        const lp = fmtNum(p.performingLoansPrincipal || 0);
        const csb = fmtNum(p.clodStreetBacking || 0);
        const dep = fmtNum(p.totalDeposits || 0);
        const bnd = fmtNum(p.activeBondsBookValue || 0);
        const eq = p.reserveEquity !== null && p.reserveEquity !== undefined ? fmtNum(p.reserveEquity) : '—';
        navEl.textContent =
          'NAV: Vault ' + vb + ' + Loans ' + lp + ' + ClodStreet Backing ' + csb +
          ' − Deposits ' + dep + ' − Active Bonds ' + bnd + ' = Equity ' + eq + ' CC';
      }

      const cs = data.clodStreetTreasury || null;
      if (cs) {
        setTxt('csEffectiveBacking', fmtNum(cs.effectiveBacking || 0) + ' CC');
        setTxt('csNetDeployed', 'Net deployed: ' + fmtNum(cs.netDeployed || 0) + ' CC');
        setTxt('csFreeBuffer', fmtNum(cs.latestFreeRiskBuffer || 0) + ' CC');
        setTxt('csTargetBand', 'Target ' + fmtNum(cs.targetBuffer || 0) + ' (band ' + fmtNum(cs.floorBuffer || 0) + '–' + fmtNum(cs.ceilingBuffer || 0) + ')');
        setTxt('csPendingRemit', '+' + fmtNum(cs.pendingGoonBankRemittance || 0) + ' CC');
        setTxt('csLifetimeRemit', fmtNum(cs.lifetimeGoonBankRemitted || 0) + ' CC');
        setTxt('csTreasuryPolledAt', cs.polledAt ? ('Polled ' + fmtUtc(cs.polledAt)) : 'Live');
      }

      const stakeBtn = document.getElementById('reserveStakeBtn');
      const stakeHelp = document.getElementById('resStakeHelp');
      if (stakeBtn) {
        stakeBtn.disabled = !offeringOpen;
        stakeBtn.textContent = offeringOpen ? 'Stake' : 'Offering Full';
      }
      if (stakeHelp) {
        stakeHelp.textContent = offeringOpen
          ? '72-hour lockup per stake lot. Historical seeds are grandfathered and unlocked.'
          : 'Offering is currently full (0 shares available). Direct wallet transfers overflow safely into deposits.';
      }

      const revBody = document.getElementById('reserveRevenueBody');
      if (revBody) {
        const cs7d = rev.bySource7d?.clodstreet_revenue_share ?? rev.bySource7d?.xc_fee_share ?? 0;
        const csLife = rev.bySourceLifetime?.clodstreet_revenue_share ?? rev.bySourceLifetime?.xc_fee_share ?? 0;
        const retained7d = rev.retainedByReserve7d ?? rev.total7d ?? 0;
        const rows = [
          ['ClodStreet revenue share (75%)', cs7d, csLife, 'pos', '+'],
          ['Bond buy spreads', rev.bySource7d?.bond_buy_spread || 0, rev.bySourceLifetime?.bond_buy_spread || 0, 'pos', '+'],
          ['Bond early-exit spreads', rev.bySource7d?.bond_sell_spread || 0, rev.bySourceLifetime?.bond_sell_spread || 0, 'pos', '+'],
          ['Loan interest earned', rev.bySource7d?.loan_interest || 0, rev.bySourceLifetime?.loan_interest || 0, 'pos', '+'],
          ['GoonPay transfer fees', rev.bySource7d?.goonpay_fee || 0, rev.bySourceLifetime?.goonpay_fee || 0, 'pos', '+'],
          ['Paid to depositors (0% split)', rev.depositorSharePaid7d ?? 0, null, 'muted', '−'],
          ['Retained by Reserve Pool (100% net)', retained7d, null, 'pos', '+'],
          ['Est. bond yield accrued (7d)', rev.estBondYield7d || 0, null, 'muted', '−'],
          ['Operating profit (pre-tax, 7d)', rev.operatingProfit7d ?? 0, null, (rev.operatingProfit7d || 0) >= 0 ? 'pos' : 'neg', (rev.operatingProfit7d || 0) >= 0 ? '+' : '−'],
          ['1% wealth tax on Reserve Pool capital (7d)', rev.wealthTaxReserveAbsorbed7d || 0, null, 'neg', '−'],
        ];
        revBody.innerHTML = rows.map((r) => (
          '<tr>' +
            '<td>' + esc(r[0]) + '</td>' +
            '<td class="num ' + r[3] + '">' + r[4] + fmtNum(Math.abs(r[1])) + '</td>' +
            '<td class="num">' + (r[2] === null ? '—' : fmtNum(r[2])) + '</td>' +
          '</tr>'
        )).join('');
      }

      const lotsBody = document.getElementById('reserveLotsBody');
      const lots = Array.isArray(u?.lots) ? u.lots : [];
      setTxt('resLotsSummary', lots.length + ' lot' + (lots.length === 1 ? '' : 's'));
      if (lotsBody) {
        if (lots.length === 0) {
          lotsBody.innerHTML = '<tr><td colspan="5" class="empty">No reserve shares yet. Stake above to join the pool.</td></tr>';
        } else {
          lotsBody.innerHTML = lots.map((l) => (
            '<tr>' +
              '<td>' + esc(l.source === 'grandfathered' ? 'Grandfathered seed' : l.source === 'wallet' ? 'Clod wallet' : 'GoonBank deposit') + '</td>' +
              '<td class="num">' + fmtNum(l.shares) + '</td>' +
              '<td class="num muted">' + fmtNum(l.costBasis) + '</td>' +
              '<td class="num gold">' + fmtNum(l.currentValue) + '</td>' +
              '<td class="num ' + (l.isUnlocked ? 'pos' : 'muted') + '">' + (l.isUnlocked ? 'Unlocked' : ('Unlocks ' + esc(l.lockedUntil.slice(5, 16).replace('T', ' ')) + ' UTC')) + '</td>' +
            '</tr>'
          )).join('');
        }
      }

      const redeemBtn = document.getElementById('reserveRedeemBtn');
      if (redeemBtn) {
        redeemBtn.disabled = !p.redemptionsOpen || !u || (u.unlockedShares || 0) <= 0;
      }
    }

    function activateAccountSubpage(sub) {
      const normalized = sub === 'seed' ? 'reserve' : sub;
      const valid = ['wallet', 'goonworth', 'goonpay', 'loans', 'bonds', 'collateral', 'reserve', 'activity', 'admin'];
      const target = valid.includes(normalized) ? normalized : 'wallet';
      state.accountSub = target;
      document.querySelectorAll('#accountSubNav a').forEach((a) => {
        a.classList.toggle('active', a.dataset.sub === target);
      });
      document.querySelectorAll('#page-account .account-subpage').forEach((el) => {
        el.classList.toggle('active', el.id === 'sub-' + target);
      });
      if (target === 'goonworth' && typeof loadGoonWorth === 'function') void loadGoonWorth();
      if (target === 'goonpay' && typeof loadGoonPay === 'function') void loadGoonPay();
      if (target === 'bonds' && typeof loadFed === 'function') void loadFed();
      if (target === 'reserve') void loadReservePool();
      if (target === 'activity' && typeof loadActivity === 'function') void loadActivity();
      if (target === 'admin' && typeof loadAdminActivity === 'function') void loadAdminActivity();
    }

    function bindAccountEvents() {
      if (accountEventsBound) return;
      accountEventsBound = true;

      document.querySelectorAll('.wallet-qf').forEach((btn) => {
        btn.addEventListener('click', () => {
          const me = state.data?.me;
          if (!me) return;
          const parts = (btn.dataset.wqf || '').split('-');
          const kind = parts[0];
          const frac = Number(parts[1]) || 1;
          const base = kind === 'deposit'
            ? (Number(me.account.clodWalletBalance) || 0)
            : (Number(me.account.withdrawable) || 0);
          const val = Math.floor(base * frac * 100) / 100;
          const inp = document.getElementById(kind === 'deposit' ? 'depositAmount' : 'withdrawAmount');
          if (inp && val > 0) inp.value = String(val);
        });
      });

      document.getElementById('depositForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('depositBtn');
        const input = document.getElementById('depositAmount');
        const amount = Number(input.value);
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/deposit', { amount });
          input.value = '';
          showInlineStatus(
            'depositFeedback',
            res.queued ? res.message : ('Deposited ' + fmtNum(amount) + ' to GoonBank (entry #' + res.entryId + ').'),
            'ok',
          );
          await load();
        } catch (err) {
          showInlineStatus('depositFeedback', err.message, 'error');
          if (/connect clod|reconnect/i.test(err.message || '')) {
            await load();
          }
        } finally {
          btn.disabled = !state.data?.me?.hasClodToken;
        }
      });

      document.getElementById('withdrawForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('withdrawBtn');
        const input = document.getElementById('withdrawAmount');
        const amount = Number(input.value);
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/withdraw', { amount });
          input.value = '';
          showInlineStatus(
            'withdrawFeedback',
            res.queued ? res.message : ('Withdrew ' + fmtNum(amount) + ' to your Clod wallet (entry #' + res.entryId + ').'),
            'ok',
          );
          await load();
        } catch (err) {
          showInlineStatus('withdrawFeedback', err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });

      document.getElementById('acctXcToggleBtn')?.addEventListener('click', async () => {
        const btn = document.getElementById('acctXcToggleBtn');
        const nextEnabled = btn.dataset.nextEnabled === 'true';
        btn.disabled = true;
        try {
          await apiMutate('POST', '/api/actions/cross-collateral/opt-in', { enabled: nextEnabled });
          showInlineStatus(
            'acctXcFeedback',
            nextEnabled
              ? 'Cross-Collateral enabled. LTV adjusts with the Fed regime; deposits earn 0% yield so pledged funds forfeit no interest.'
              : 'Cross-Collateral disabled.',
            'ok',
          );
          await load();
        } catch (err) {
          showInlineStatus('acctXcFeedback', err.message, 'error');
          btn.disabled = false;
        }
      });

      document.getElementById('reserveRedeemMaxBtn')?.addEventListener('click', () => {
        const u = state.reserve?.user;
        const inp = document.getElementById('reserveRedeemShares');
        if (u && inp && u.unlockedShares > 0) inp.value = String(u.unlockedShares);
      });

      document.getElementById('reserveStakeForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('reserveStakeBtn');
        const inp = document.getElementById('reserveStakeAmount');
        const src = document.getElementById('reserveStakeSource')?.value || 'deposit';
        const amount = Number(inp.value);
        if (!Number.isFinite(amount) || amount <= 0) return;
        if (!window.confirm('Stake ' + fmtNum(amount) + ' CC into the Reserve Pool from ' + (src === 'wallet' ? 'your Clod wallet' : 'your GoonBank deposits') + '? Shares lock for 72 hours.')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/reserve/stake', { source: src, amount });
          inp.value = '';
          showInlineStatus('reserveStakeFeedback', 'Staked ' + fmtNum(amount) + ' CC and received ' + fmtNum(res.sharesMinted) + ' shares @ ' + Number(res.sharePrice || 100).toFixed(2) + ' CC.', 'ok');
          await Promise.all([loadReservePool(), load()]);
        } catch (err) {
          showInlineStatus('reserveStakeFeedback', err.message, 'error');
        } finally {
          btn.disabled = state.reserve?.pool?.offeringOpen === false;
        }
      });

      document.getElementById('reserveRedeemForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('reserveRedeemBtn');
        const inp = document.getElementById('reserveRedeemShares');
        const shares = Number(inp.value);
        if (!Number.isFinite(shares) || shares <= 0) return;
        if (!window.confirm('Redeem ' + fmtNum(shares) + ' Reserve Pool shares to your Clod wallet (0.50% fee retained in the pool)?')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/reserve/redeem', { shares });
          inp.value = '';
          showInlineStatus('reserveRedeemFeedback', 'Redeemed ' + fmtNum(res.sharesBurned) + ' shares for ' + fmtNum(res.netPayout) + ' CC (fee ' + fmtNum(res.fee) + ' CC).', 'ok');
          await Promise.all([loadReservePool(), load()]);
        } catch (err) {
          showInlineStatus('reserveRedeemFeedback', err.message, 'error');
        } finally {
          btn.disabled = !state.reserve?.pool?.redemptionsOpen || !state.reserve?.user || (state.reserve?.user?.unlockedShares || 0) <= 0;
        }
      });
    }

    bindAccountEvents();`;
