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
        <!-- Grouped Subpage Navigation -->
        <nav class="subnav" id="accountSubNav" aria-label="Account sections">
          <div class="subnav-group" role="group" aria-label="Cash">
            <span class="subnav-group-label">Cash</span>
            <a href="/account/wallet" data-route="/account/wallet" data-sub="wallet" class="active">Wallet</a>
            <a href="/account/goonpay" data-route="/account/goonpay" data-sub="goonpay">GoonPay™</a>
            <a href="/account/worth" data-route="/account/worth" data-sub="goonworth">GoonWorth™</a>
          </div>
          <span class="subnav-sep" aria-hidden="true"></span>
          <div class="subnav-group" role="group" aria-label="Earn">
            <span class="subnav-group-label">Earn</span>
            <a href="/account/bonds" data-route="/account/bonds" data-sub="bonds">Bonds</a>
            <a href="/account/reserve" data-route="/account/reserve" data-sub="reserve">Reserve Pool</a>
          </div>
          <span class="subnav-sep" aria-hidden="true"></span>
          <div class="subnav-group" role="group" aria-label="Credit and Log">
            <span class="subnav-group-label">Credit &amp; Log</span>
            <a href="/account/loans" data-route="/account/loans" data-sub="loans">Loans</a>
            <a href="/account/activity" data-route="/account/activity" data-sub="activity">Activity</a>
          </div>
          <a href="/account/admin" data-route="/account/admin" data-sub="admin" id="adminSubNavLink" class="subnav-admin hidden">Admin</a>
        </nav>

        <!-- SUBPAGE: WALLET (/account or /account/wallet) -->
        <div id="sub-wallet" class="account-subpage active stack">
          <section class="card highlight">
            <div class="grid-3" style="margin-bottom:14px;">
              <div class="mini-stat">
                <div class="k">Clod Wallet</div>
                <div class="v gold" id="walletClodBal">—</div>
                <div class="muted mono" style="font-size:11px;margin-top:4px;" id="walletClodLabel">wallet@user</div>
              </div>
              <div class="mini-stat">
                <div class="k">GoonBank Balance</div>
                <div class="v" id="walletGbTotal">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="walletGbWithdrawable">All withdrawable</div>
              </div>
              <div class="mini-stat">
                <div class="k">Locked Collateral</div>
                <div class="v muted" id="walletCollateral">0</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="walletCollateralNote">None locked</div>
              </div>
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
                  <input type="text" inputmode="decimal" data-comma-num="1" id="depositAmount" class="input" placeholder="Amount" autocomplete="off" required />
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
                  <input type="text" inputmode="decimal" data-comma-num="1" id="withdrawAmount" class="input" placeholder="Amount" autocomplete="off" required />
                  <button type="submit" class="btn" id="withdrawBtn">Withdraw</button>
                </div>
                <div id="withdrawFeedback" class="inline-status"></div>
              </form>
            </div>

            <p class="muted" style="font-size:12px;margin-top:12px;">GoonBank deposits pay 1% daily wealth tax vs 2% in Clod wallets above ¢1,000,000.</p>

            <div class="token-bar">
              <div id="tokenStatusText">Connect Clod for one-click deposits, GoonPay™, and /gb Discord commands.</div>
              <a href="/auth/clod" class="btn" id="connectClodBtn">Connect Clod</a>
              <div id="savedTokenActions" class="inline-form hidden">
                <a href="/auth/clod" class="btn ghost" id="reconnectClodBtn">Reconnect</a>
                <button type="button" class="btn danger" id="removeTokenBtn">Disconnect</button>
              </div>
              <div id="tokenFeedback" class="inline-status" style="width:100%;"></div>
            </div>

            <div id="queuedActionsBox" class="hidden" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
              <div class="section-head" style="margin-bottom:8px;">
                <span class="section-title" style="font-size:13px;">Queued Actions · Auto-retries when Clod recovers</span>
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

          <!-- Folded Cross-Collateral Card -->
          <section class="card" id="acctXcCard">
            <div class="section-head" style="margin-bottom:0;">
              <div>
                <h2 class="section-title">ClodStreet Cross-Collateral</h2>
                <p class="muted" id="acctXcSubtitle" style="font-size:12.5px;margin-top:3px;">Disabled · Use unlocked GoonBank deposits to back ClodStreet margin.</p>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" id="acctXcToggleBtn" class="btn">Enable Cross-Collateral</button>
                <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="btn ghost">ClodStreet ↗</a>
              </div>
            </div>

            <div id="acctXcStatsGrid" class="grid-3 hidden" style="margin-top:14px;margin-bottom:0;">
              <div class="mini-stat"><div class="k">Max Pledgeable</div><div class="v" id="acctXcMax">0</div></div>
              <div class="mini-stat"><div class="k" id="acctXcLtvLabel">Margin Credit · 80% LTV</div><div class="v gold" id="acctXcLimit">0</div></div>
              <div class="mini-stat"><div class="k">Currently Pledged</div><div class="v" id="acctXcPledged">0</div></div>
              <div class="mini-stat hidden" id="acctXcSeizedCard"><div class="k">Total Seized</div><div class="v neg" id="acctXcSeized">0</div></div>
            </div>

            <p class="muted hidden" id="acctXcYieldNote" style="font-size:12px;margin-top:12px;">Deposits earn 0% yield, so pledged funds forfeit no interest. 75% of ClodStreet fees flow into the Reserve Pool.</p>
            <div id="acctXcFeedback" class="inline-status" style="margin-top:10px;"></div>
          </section>
        </div>

${GOONWORTH_SUBPAGE_HTML}

${GOONPAY_SUBPAGE_HTML}

${LOANS_SUBPAGE_HTML}

${BONDS_SUBPAGE_HTML}

        <!-- SUBPAGE: RESERVE POOL (/account/reserve) -->
        <div id="sub-reserve" class="account-subpage stack">
          <!-- Section A: Your Position -->
          <section class="card highlight">
            <div class="section-head" style="margin-bottom:10px;">
              <h2 class="section-title">Your Position</h2>
              <span class="mono muted" id="reserveWalletHint" style="font-size:12px;">Syncing...</span>
            </div>

            <div id="resPosEmpty">
              <div class="res-hero-shares" style="color:var(--text-0);font-size:1.7rem;">0<span class="res-hero-unit">shares owned</span></div>
              <p class="muted" style="font-size:13px;margin-top:8px;">Stake ClodCoins to own a share of GoonBank&rsquo;s equity pool. 100% of GoonBank fees and 75% of ClodStreet fees raise the share price over time.</p>
            </div>

            <div id="resPosFilled" class="hidden">
              <div class="res-hero-top">
                <div class="res-hero-shares"><span id="resMyShares">0</span><span class="res-hero-unit">shares</span></div>
                <span class="res-hero-slice" id="resMyOwnership">0% of Reserve Pool</span>
              </div>
              <div class="grid-3" style="margin-bottom:0;">
                <div class="mini-stat">
                  <div class="k">Current Value</div>
                  <div class="v" id="resMyValue">0 CC</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resMyPriceNote">At 100.00 CC per share</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Total P&amp;L</div>
                  <div class="v" id="resMyPnl">0 CC</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resMyCostBasis">Cost basis 0 CC</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Redeemable Now</div>
                  <div class="v pos" id="resMyUnlocked">0 shares</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resMyLockedNote">All shares unlocked</div>
                </div>
              </div>
            </div>
          </section>

          <!-- Section B: Stake & Redeem -->
          <section class="card">
            <div class="grid-3" style="margin-bottom:14px;">
              <div class="mini-stat">
                <div class="k">Share Price</div>
                <div class="v gold" id="resSharePrice">100.00 CC</div>
              </div>
              <div class="mini-stat">
                <div class="k">Staking Capacity</div>
                <div class="v" id="resOfferingStatus">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resOfferingCapacity">Syncing capacity...</div>
              </div>
              <div class="mini-stat">
                <div class="k">Redemptions</div>
                <div class="v" id="resRedemptionStatus">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="resGateStatus">—</div>
              </div>
            </div>

            <div class="action-grid" style="margin-top:0;">
              <form id="reserveStakeForm" class="action-box">
                <div class="metric-label" style="margin-bottom:0;">
                  <span>Stake ClodCoins</span>
                  <select id="reserveStakeSource" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
                    <option value="deposit">GoonBank Deposits</option>
                    <option value="wallet">Clod Wallet</option>
                  </select>
                </div>
                <div class="runner-quick-group" style="margin-top:8px;">
                  <button type="button" class="btn ghost runner-qf res-stake-qf" data-rsqf="0.25">25%</button>
                  <button type="button" class="btn ghost runner-qf res-stake-qf" data-rsqf="0.5">50%</button>
                  <button type="button" class="btn ghost runner-qf res-stake-qf" data-rsqf="1">Max</button>
                </div>
                <div class="action-row" style="margin-top:8px;">
                  <input type="text" inputmode="decimal" data-comma-num="1" id="reserveStakeAmount" class="input" placeholder="Min 10 CC" autocomplete="off" required />
                  <button type="submit" class="btn" id="reserveStakeBtn">Stake</button>
                </div>
                <div class="res-preview-line muted" id="resStakePreview">Enter an amount to preview shares</div>
                <div class="muted" id="resStakeHelp" style="font-size:11.5px;margin-top:4px;">Min 10 CC · 72h lockup per stake.</div>
                <div id="reserveStakeFeedback" class="inline-status"></div>
              </form>

              <form id="reserveRedeemForm" class="action-box">
                <div class="metric-label" style="margin-bottom:0;">
                  <span>Redeem Unlocked Shares</span>
                  <button type="button" class="btn ghost runner-qf" id="reserveRedeemMaxBtn">Max</button>
                </div>
                <div class="action-row" style="margin-top:8px;">
                  <input type="text" inputmode="decimal" data-comma-num="1" id="reserveRedeemShares" class="input" placeholder="Shares to redeem" autocomplete="off" required />
                  <button type="submit" class="btn ghost" id="reserveRedeemBtn">Redeem</button>
                </div>
                <div class="res-preview-line muted" id="resRedeemPreview">Enter shares to preview payout</div>
                <div class="muted" id="resRedeemHelp" style="font-size:11.5px;margin-top:4px;">0.50% exit fee stays in the pool · Unlocked shares only.</div>
                <div id="reserveRedeemFeedback" class="inline-status"></div>
              </form>
            </div>
          </section>

          <!-- Section C: Your Share Lots -->
          <section class="card" id="resLotsCard">
            <div class="section-head">
              <h2 class="section-title">Your Share Lots</h2>
              <span class="mono muted" id="resLotsSummary" style="font-size:12px;">0 lots</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Shares</th>
                    <th class="num">Value Now</th>
                    <th class="num">Cost Basis</th>
                    <th class="num">P&amp;L</th>
                    <th class="num">Status</th>
                  </tr>
                </thead>
                <tbody id="reserveLotsBody">
                  <tr><td colspan="5" class="empty">No share lots yet. Stake above to join the pool.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Section D: Collapsed Pool Internals & Daily P/L -->
          <details class="acct-drawer" id="resInternalsDrawer">
            <summary class="acct-drawer-summary">
              <span>Pool Internals &amp; Daily P/L</span>
              <span style="display:inline-flex;align-items:center;gap:12px;">
                <span class="mono muted" id="resDrawerPnlPreview" style="font-size:12px;font-weight:400;">Syncing daily P/L...</span>
                <span class="acct-drawer-chevron" aria-hidden="true">▸</span>
              </span>
            </summary>
            <div class="acct-drawer-body stack">
              <div class="grid-4" style="margin-bottom:0;">
                <div class="mini-stat">
                  <div class="k">Net Daily Pool P/L</div>
                  <div class="v" id="resDailyNetPnl">—</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resDailyNetPct">—</div>
                </div>
                <div class="mini-stat">
                  <div class="k" id="resUserDailyPnlLabel">Est. Daily per 100k CC</div>
                  <div class="v" id="resUserDailyPnl">—</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resUserDailyPnlSub">At current 7d run rate</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Daily Fee Revenue</div>
                  <div class="v pos" id="resDailyRev">—</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resRev24h">Last 24h —</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Daily Pool Costs</div>
                  <div class="v neg" id="resDailyCosts">—</div>
                  <div class="muted" style="font-size:11px;margin-top:4px;" id="resDailyCostsSub">Bonds — · Tax —</div>
                </div>
              </div>

              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>7-Day Pool P/L Item</th>
                      <th class="num">Daily Avg</th>
                      <th class="num">Last 7 Days</th>
                      <th class="num">Lifetime</th>
                    </tr>
                  </thead>
                  <tbody id="reserveRevenueBody">
                    <tr><td colspan="4" class="empty">No revenue recorded yet.</td></tr>
                  </tbody>
                </table>
              </div>

              <div class="grid-4" style="margin-bottom:0;">
                <div class="mini-stat">
                  <div class="k">Pool Equity</div>
                  <div class="v gold" id="resPoolEquity">—</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Circulating Shares</div>
                  <div class="v" id="resCirculatingShares">—</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Authorized Supply</div>
                  <div class="v" id="resAuthorizedShares">—</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Reserve Coverage</div>
                  <div class="v" id="resRatio">—</div>
                </div>
              </div>

              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Share Price Math</th>
                      <th class="num">Value</th>
                    </tr>
                  </thead>
                  <tbody id="resNavBody">
                    <tr><td colspan="2" class="empty">Syncing balance sheet...</td></tr>
                  </tbody>
                </table>
              </div>

              <p class="muted" style="font-size:12px;line-height:1.55;">Your share count stays fixed unless you stake or redeem. Pool profits and costs move the Share Price instead.</p>
            </div>
          </details>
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
                <div class="k">Net Reserve Equity</div>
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
                <div class="k">Pre-Tax Operating Profit</div>
                <div class="v pos" id="adminOperatingProfit">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;">7d avg rev: <strong class="pos" id="adminLoanRevDaily">0</strong>/d</div>
              </div>
              <div class="mini-stat">
                <div class="k">Est. Bank Wealth Tax · 1%</div>
                <div class="v neg" id="adminBurnTax">—</div>
                <div class="muted" style="font-size:11px;margin-top:4px;" id="adminBurnTaxSource">—</div>
              </div>
            </div>
            <div class="muted" style="font-size:12px;margin-bottom:12px;">
              Net daily cashflow incl. 1% wealth tax on Reserve Pool capital: <strong class="mono" id="adminNetDailyBurn">—</strong> · <span id="adminAfterTaxNote"></span>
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

          <!-- Moved from Reserve Pool: ClodStreet Treasury Health -->
          <section class="card" id="clodStreetTreasuryCard">
            <div class="section-head">
              <div>
                <h2 class="section-title">ClodStreet Treasury Health</h2>
                <p class="muted" style="font-size:12px;margin-top:2px;">75% of ClodStreet fee revenue remits to the Reserve Pool; 25% stays in ClodStreet. Vault backing balances automatically to preserve liquidity.</p>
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
                <div class="k">Pending Remittance · 75%</div>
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
              <h2 class="section-title">Daily Interest Runs</h2>
              <span class="mono muted" id="adminInterestRunMeta" style="font-size:12px;">Next est: <strong class="gold" id="kpiNextPayout">+0</strong> · Last: <strong id="kpiLastRun">none</strong> · Active bonds: <strong class="gold" id="kpiActiveBonds">0</strong></span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th class="num">Effective Yield</th>
                    <th class="num">Paid to Savers</th>
                    <th class="num">Executed</th>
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
              <span class="mono muted" id="adminWealthTaxRefundMeta" style="font-size:12px;">1 run/day cap · Deposits first, then active bonds above ¢1,000,000 combined</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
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
                    <th class="num">Eligible ≥24h</th>
                    <th class="num">Locked &lt;24h</th>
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
                    <th class="num">Due / Closed</th>
                  </tr>
                </thead>
                <tbody id="adminLoansBody">
                  <tr><td colspan="8" class="empty">No loans yet.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card">
            <div class="section-head" style="margin-bottom:10px;">
              <h2 class="section-title">All Transactions</h2>
              <div class="filter-bar">
                <select id="adminActivityTypeFilter" class="select" aria-label="Filter all activity by type">
                  <option value="all" selected>All transactions</option>
                  <optgroup label="Cash">
                    <option value="cash">All Cash</option>
                    <option value="deposit">Deposits</option>
                    <option value="withdrawal">Withdrawals</option>
                  </optgroup>
                  <optgroup label="GoonPay™">
                    <option value="goonpay">All GoonPay™</option>
                    <option value="goonpay_sent">Sent</option>
                    <option value="goonpay_received">Received</option>
                  </optgroup>
                  <optgroup label="Reserve Pool">
                    <option value="reserve">All Reserve Pool</option>
                    <option value="reserve_stake">Stake</option>
                    <option value="reserve_redeem">Redeem</option>
                    <option value="seed">Legacy Seeds</option>
                  </optgroup>
                  <optgroup label="Bonds">
                    <option value="bonds">All Bonds</option>
                    <option value="bond_buy">Buy</option>
                    <option value="bond_mature">Matured</option>
                    <option value="bond_redeem">Early Sell</option>
                  </optgroup>
                  <optgroup label="Loans">
                    <option value="loans">All Loans</option>
                    <option value="borrow">Borrow</option>
                    <option value="repayment">Repayment</option>
                    <option value="collateral_seizure">Collateral Seizure</option>
                  </optgroup>
                  <optgroup label="Tax &amp; Other">
                    <option value="other">All Tax &amp; Other</option>
                    <option value="wealth_tax">Wealth Tax</option>
                    <option value="cross_collateral_seizure">XC Seizure</option>
                    <option value="interest">Interest</option>
                  </optgroup>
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

            <div class="tabs" id="adminActivityCatTabs" role="tablist" aria-label="Filter all transactions by category" style="margin-bottom:14px;">
              <button type="button" class="tab active" data-act-cat="all">All</button>
              <button type="button" class="tab" data-act-cat="cash">Cash</button>
              <button type="button" class="tab" data-act-cat="goonpay">GoonPay™</button>
              <button type="button" class="tab" data-act-cat="reserve">Reserve Pool</button>
              <button type="button" class="tab" data-act-cat="bonds">Bonds</button>
              <button type="button" class="tab" data-act-cat="loans">Loans</button>
              <button type="button" class="tab" data-act-cat="other">Tax &amp; Other</button>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Account</th>
                    <th class="num">Amount</th>
                    <th>Status</th>
                    <th class="num">Time</th>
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
      const gbTotal = Number(me.account.total || 0);
      const gbFree = Number(me.account.withdrawable || 0);
      if (headerMeta) {
        const parts = [displayUser, 'GoonBank ' + fmtNum(gbTotal) + ' CC'];
        if (Math.abs(gbTotal - gbFree) >= 0.01) {
          parts.push(fmtNum(gbFree) + ' CC withdrawable');
        }
        if (gs && typeof gs.score === 'number') {
          parts.push('GoonScore™ ' + fmtNum(gs.score));
        }
        headerMeta.textContent = parts.join(' · ');
      }

      // Wallet subpage stats
      const walletTag = 'wallet@' + displayUser;
      const walletBalText = typeof me.account.clodWalletBalance === 'number'
        ? fmtNum(me.account.clodWalletBalance)
        : '—';
      document.getElementById('walletClodLabel').textContent = walletTag;
      document.getElementById('walletClodBal').textContent = walletBalText;

      document.getElementById('walletGbTotal').textContent = fmtNum(gbTotal);
      const gbWdrEl = document.getElementById('walletGbWithdrawable');
      if (gbWdrEl) {
        gbWdrEl.textContent = Math.abs(gbTotal - gbFree) >= 0.01
          ? (fmtNum(gbFree) + ' CC withdrawable')
          : 'All withdrawable';
      }

      const colLoan = Number(me.account.collateralLocked ?? 0);
      const colXc = Number(me.account.crossCollateralLocked ?? 0);
      const colTotal = colLoan + colXc;
      const colEl = document.getElementById('walletCollateral');
      if (colEl) {
        colEl.textContent = colTotal > 0 ? fmtNum(colTotal) : '0';
        colEl.className = 'v ' + (colTotal > 0 ? 'gold' : 'muted');
      }
      const colNoteEl = document.getElementById('walletCollateralNote');
      if (colNoteEl) {
        if (colLoan > 0 && colXc > 0) {
          colNoteEl.textContent = fmtNum(colLoan) + ' loan · ' + fmtNum(colXc) + ' ClodStreet';
        } else if (colLoan > 0) {
          colNoteEl.textContent = 'Loan collateral';
        } else if (colXc > 0) {
          colNoteEl.textContent = 'ClodStreet margin';
        } else {
          colNoteEl.textContent = 'None locked';
        }
      }

      const hasToken = Boolean(me.hasClodToken);
      const depBtn = document.getElementById('depositBtn');
      if (depBtn) depBtn.disabled = !hasToken;

      // Cross-Collateral card folded into Wallet
      const cc = me.crossCollateral || { enabled: false, pledgedAmount: 0, maxPledgeable: 0, totalSeized: 0 };
      const activeLtvPct = d.fed?.xcLtvPct ?? 80;
      const xcSubEl = document.getElementById('acctXcSubtitle');
      const xcBtn = document.getElementById('acctXcToggleBtn');
      const xcGrid = document.getElementById('acctXcStatsGrid');
      const xcNoteEl = document.getElementById('acctXcYieldNote');
      const xcSeizedCard = document.getElementById('acctXcSeizedCard');
      if (xcSubEl) {
        xcSubEl.textContent = cc.enabled
          ? ('Enabled · Up to ' + activeLtvPct + '% LTV margin credit on ClodStreet')
          : 'Disabled · Use unlocked GoonBank deposits to back ClodStreet margin.';
      }
      if (xcBtn) {
        xcBtn.textContent = cc.enabled ? 'Disable Cross-Collateral' : 'Enable Cross-Collateral';
        xcBtn.className = cc.enabled ? 'btn ghost' : 'btn';
        xcBtn.dataset.nextEnabled = cc.enabled ? 'false' : 'true';
        xcBtn.disabled = cc.enabled && (cc.pledgedAmount || 0) > 0.005;
        xcBtn.title = xcBtn.disabled ? 'Close cross-collateralized ClodStreet positions before disabling' : '';
      }
      if (xcGrid) {
        xcGrid.classList.toggle('hidden', !cc.enabled);
      }
      if (xcNoteEl) {
        xcNoteEl.classList.toggle('hidden', !cc.enabled);
        xcNoteEl.textContent =
          'Deposits earn 0% yield, so pledged funds forfeit no interest. Current LTV is ' + activeLtvPct +
          '% under the Fed regime. 75% of ClodStreet fees flow into the Reserve Pool.';
      }
      document.getElementById('acctXcMax').textContent = fmtNum(cc.maxPledgeable || 0);
      const xcLtvLabel = document.getElementById('acctXcLtvLabel');
      if (xcLtvLabel) xcLtvLabel.textContent = 'Margin Credit · ' + activeLtvPct + '% LTV';
      document.getElementById('acctXcLimit').textContent = fmtNum(Math.floor((cc.maxPledgeable || 0) * (activeLtvPct / 100)));
      document.getElementById('acctXcPledged').textContent = fmtNum(cc.pledgedAmount || 0);
      const seizedVal = Number(cc.totalSeized || 0);
      if (xcSeizedCard) {
        xcSeizedCard.classList.toggle('hidden', seizedVal <= 0);
      }
      const seizedEl = document.getElementById('acctXcSeized');
      if (seizedEl) seizedEl.textContent = fmtNum(seizedVal);

      const reserveHint = document.getElementById('reserveWalletHint');
      if (reserveHint) {
        reserveHint.textContent = hasToken ? (walletTag + ': ' + walletBalText) : 'Deposit staking ready';
      }
      updateReservePreviews();
    }

    function updateReservePreviews() {
      const data = state.reserve;
      const sharePrice = Number(data?.pool?.sharePrice || 100);
      const safePrice = sharePrice > 0 ? sharePrice : 100;

      const stakeEl = document.getElementById('reserveStakeAmount');
      const stakePreview = document.getElementById('resStakePreview');
      if (stakePreview) {
        const amt = parseNumInput(stakeEl ? stakeEl.value : '');
        if (Number.isFinite(amt) && amt >= 10) {
          const estShares = amt / safePrice;
          stakePreview.textContent = 'Est. ' + fmtNum(estShares) + ' shares at ' + fmtNumFixed(safePrice, 2) + ' CC per share';
          stakePreview.className = 'res-preview-line';
        } else {
          stakePreview.textContent = 'Enter an amount to preview shares';
          stakePreview.className = 'res-preview-line muted';
        }
      }

      const redeemEl = document.getElementById('reserveRedeemShares');
      const redeemPreview = document.getElementById('resRedeemPreview');
      if (redeemPreview) {
        const shares = parseNumInput(redeemEl ? redeemEl.value : '');
        const u = state.reserve?.user || null;
        const p = state.reserve?.pool || null;
        const unlockedShares = Number(u?.unlockedShares || 0);
        const redeemableShares = typeof u?.redeemableShares === 'number'
          ? u.redeemableShares
          : (p?.redemptionsOpen ? unlockedShares : 0);
        if (Number.isFinite(shares) && shares > 0) {
          if (p && !p.redemptionsOpen) {
            redeemPreview.textContent = p.redemptionGateReason || 'Redemptions are currently paused at the solvency floor';
            redeemPreview.className = 'res-preview-line neg';
          } else if (u && shares > unlockedShares + 1e-6) {
            redeemPreview.textContent = 'Exceeds unlocked shares · max ' + fmtNum(unlockedShares) + ' unlocked';
            redeemPreview.className = 'res-preview-line neg';
          } else if (u && shares > redeemableShares + 1e-6) {
            redeemPreview.textContent = 'Exceeds current pool cap · max ' + fmtNum(redeemableShares) + ' shares · ' + fmtNum(p?.maxRedeemablePayout || 0) + ' CC';
            redeemPreview.className = 'res-preview-line neg';
          } else {
            const gross = shares * safePrice;
            const fee = Math.round(gross * 0.005 * 100) / 100;
            const net = Math.max(0, Math.round((gross - fee) * 100) / 100);
            redeemPreview.textContent = 'Est. ' + fmtNumFixed(net, 2) + ' CC net payout · ' + fmtNumFixed(fee, 2) + ' CC fee';
            redeemPreview.className = 'res-preview-line';
          }
        } else {
          redeemPreview.textContent = 'Enter shares to preview payout';
          redeemPreview.className = 'res-preview-line muted';
        }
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

      const sharePrice = Number(p.sharePrice || 100);
      const totalSharesOwned = Number(u?.totalShares || 0);
      const unlockedShares = Number(u?.unlockedShares || 0);
      const lockedShares = Math.max(0, totalSharesOwned - unlockedShares);
      const redeemableShares = typeof u?.redeemableShares === 'number'
        ? u.redeemableShares
        : (p.redemptionsOpen ? unlockedShares : 0);
      const redeemableNetPayout = typeof u?.redeemableNetPayout === 'number'
        ? u.redeemableNetPayout
        : Math.max(0, Math.round(redeemableShares * sharePrice * 0.995 * 100) / 100);
      const cappedByPool = Boolean(u?.redeemableCappedByPool) || (p.redemptionsOpen && unlockedShares > 0 && redeemableShares + 1e-6 < unlockedShares);
      const hasShares = totalSharesOwned > 0;

      document.getElementById('resPosEmpty')?.classList.toggle('hidden', hasShares);
      document.getElementById('resPosFilled')?.classList.toggle('hidden', !hasShares);

      if (hasShares && u) {
        setTxt('resMyShares', fmtNum(totalSharesOwned));
        const ownershipPct = typeof u.ownershipPct === 'number' && Number.isFinite(u.ownershipPct)
          ? u.ownershipPct
          : (p.totalShares > 0 ? (totalSharesOwned / p.totalShares) * 100 : 0);
        setTxt('resMyOwnership', ownershipPct.toFixed(2) + '% of Reserve Pool');
        setTxt('resMyValue', fmtNum(u.currentValue || 0) + ' CC');
        setTxt('resMyPriceNote', 'At ' + fmtNumFixed(sharePrice, 2) + ' CC per share');

        const pnl = Number(u.unrealizedPnl || 0);
        const costBasis = Number(u.costBasis || 0);
        const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
        const pnlEl = document.getElementById('resMyPnl');
        if (pnlEl) {
          const sign = pnl > 0 ? '+' : pnl < 0 ? '−' : '';
          const pctSign = pnlPct > 0 ? '+' : pnlPct < 0 ? '−' : '';
          pnlEl.textContent = sign + fmtNum(Math.abs(pnl)) + ' CC · ' + pctSign + Math.abs(pnlPct).toFixed(2) + '%';
          pnlEl.className = 'v ' + (pnl > 0 ? 'pos' : pnl < 0 ? 'neg' : 'muted');
        }
        setTxt('resMyCostBasis', 'Cost basis ' + fmtNum(costBasis) + ' CC');

        const redValEl = document.getElementById('resMyUnlocked');
        if (redValEl) {
          redValEl.textContent = fmtNum(redeemableShares) + ' shares';
          redValEl.className = 'v ' + (redeemableShares > 0 ? 'pos' : 'muted');
        }
        let lockedNote = 'No unlocked shares';
        if (!p.redemptionsOpen) {
          lockedNote = 'Pool redemptions paused · ' + fmtNum(unlockedShares) + ' unlocked';
        } else if (cappedByPool) {
          lockedNote = 'Est. ' + fmtNum(redeemableNetPayout) + ' CC net · Pool cap · ' + fmtNum(unlockedShares) + ' unlocked';
        } else if (redeemableShares > 0 && lockedShares > 0) {
          lockedNote = 'Est. ' + fmtNum(redeemableNetPayout) + ' CC net · ' + fmtNum(lockedShares) + ' locked 72h';
        } else if (redeemableShares > 0) {
          lockedNote = 'Est. ' + fmtNum(redeemableNetPayout) + ' CC net · All unlocked';
        } else if (lockedShares > 0) {
          lockedNote = fmtNum(lockedShares) + ' shares locked · 72h';
        }
        setTxt('resMyLockedNote', lockedNote);
      }

      setTxt('resSharePrice', fmtNumFixed(sharePrice, 2) + ' CC');

      const offeringOpen = p.offeringOpen !== false;
      const offStatusEl = document.getElementById('resOfferingStatus');
      if (offStatusEl) {
        offStatusEl.textContent = offeringOpen ? 'Open' : 'Full';
        offStatusEl.className = 'v ' + (offeringOpen ? 'pos' : 'neg');
      }
      setTxt(
        'resOfferingCapacity',
        offeringOpen
          ? (fmtNum(p.availableOfferingCapacity || 0) + ' CC available')
          : 'No new shares available',
      );

      const redStatusEl = document.getElementById('resRedemptionStatus');
      if (redStatusEl) {
        redStatusEl.textContent = p.redemptionsOpen ? 'Open' : 'Paused';
        redStatusEl.className = 'v ' + (p.redemptionsOpen ? 'pos' : 'neg');
      }
      setTxt(
        'resGateStatus',
        p.redemptionsOpen
          ? ('Pool cap ' + fmtNum(p.maxRedeemablePayout) + ' CC' + (typeof p.maxRedeemableShares === 'number' ? ' · ' + fmtNum(p.maxRedeemableShares) + ' shares' : ''))
          : (p.redemptionGateReason || 'Solvency floor active'),
      );

      const ratioEl = document.getElementById('resRatio');
      if (ratioEl) {
        ratioEl.textContent = p.reserveRatioPct !== null ? (fmtNum(p.reserveRatioPct) + '%') : '—';
        ratioEl.className = 'v ' + (p.redemptionsOpen ? 'pos' : 'neg');
      }
      setTxt('resCirculatingShares', fmtNum(p.totalShares || 0));
      setTxt('resAuthorizedShares', fmtNum(p.authorizedShares ?? p.totalShares ?? 0));
      setTxt('resPoolEquity', p.reserveEquity !== null && p.reserveEquity !== undefined ? (fmtNum(p.reserveEquity) + ' CC') : '—');

      const pnlObj = data.pnl || {
        revenue24h: 0,
        dailyRevenue7dAvg: (rev.total7d || 0) / 7,
        dailyGrossYieldPct: p.estDailyRevenueYieldPct || 0,
        dailyBondCost: (rev.estBondYield7d || 0) / 7,
        dailyOperatingProfit: (rev.operatingProfit7d || 0) / 7,
        dailyWealthTax: (rev.wealthTaxReserveAbsorbed7d || 0) / 7,
        wealthTaxSource: (rev.wealthTaxReserveAbsorbed7d || 0) > 0 ? 'observed_7d_avg' : 'estimated_1pct',
        wealthTax7dEffective: rev.wealthTaxReserveAbsorbed7d || 0,
        dailyNetPnl: 0,
        dailyNetYieldPct: p.estRealDailyRevenueYieldPct || 0,
        weeklyNetPnl: 0,
        userEstDailyPnl: null,
        per100kEstDailyPnl: 0,
      };
      const fmtSignedCc = (v) => {
        const n = Number(v || 0);
        return (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum(Math.abs(n)) + ' CC';
      };
      const fmtSignedPct = (v) => {
        const n = Number(v || 0);
        return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%';
      };

      const dailyNet = Number(pnlObj.dailyNetPnl || 0);
      const dailyNetPct = Number(pnlObj.dailyNetYieldPct || 0);
      const netTone = dailyNet > 0 ? 'pos' : dailyNet < 0 ? 'neg' : 'muted';
      const drawerPrevEl = document.getElementById('resDrawerPnlPreview');
      if (drawerPrevEl) {
        drawerPrevEl.textContent = 'Net daily ' + fmtSignedCc(dailyNet) + ' · ' + fmtSignedPct(dailyNetPct) + '/d';
        drawerPrevEl.className = 'mono ' + netTone;
      }

      const netPnlEl = document.getElementById('resDailyNetPnl');
      if (netPnlEl) {
        netPnlEl.textContent = fmtSignedCc(dailyNet) + '/d';
        netPnlEl.className = 'v ' + netTone;
      }
      setTxt('resDailyNetPct', fmtSignedPct(dailyNetPct) + ' per day');

      const userPnlLabelEl = document.getElementById('resUserDailyPnlLabel');
      const userPnlEl = document.getElementById('resUserDailyPnl');
      const userPnlSubEl = document.getElementById('resUserDailyPnlSub');
      if (hasShares && u && pnlObj.userEstDailyPnl !== null) {
        const uDaily = Number(pnlObj.userEstDailyPnl || 0);
        if (userPnlLabelEl) userPnlLabelEl.textContent = 'Your Est. Daily P/L';
        if (userPnlEl) {
          userPnlEl.textContent = fmtSignedCc(uDaily) + '/d';
          userPnlEl.className = 'v ' + (uDaily > 0 ? 'pos' : uDaily < 0 ? 'neg' : 'muted');
        }
        const ownershipPct = typeof u.ownershipPct === 'number' ? u.ownershipPct : 0;
        if (userPnlSubEl) userPnlSubEl.textContent = 'Based on ' + ownershipPct.toFixed(2) + '% ownership';
      } else {
        const p100k = Number(pnlObj.per100kEstDailyPnl || 0);
        if (userPnlLabelEl) userPnlLabelEl.textContent = 'Est. Daily per 100k CC';
        if (userPnlEl) {
          userPnlEl.textContent = fmtSignedCc(p100k) + '/d';
          userPnlEl.className = 'v ' + (p100k > 0 ? 'pos' : p100k < 0 ? 'neg' : 'muted');
        }
        if (userPnlSubEl) userPnlSubEl.textContent = 'At current 7d run rate';
      }

      const dRev = Number(pnlObj.dailyRevenue7dAvg || 0);
      const dBond = Number(pnlObj.dailyBondCost || 0);
      const dTax = Number(pnlObj.dailyWealthTax || 0);
      const dCosts = dBond + dTax;
      setTxt('resDailyRev', '+' + fmtNum(dRev) + ' CC/d');
      setTxt('resRev24h', 'Last 24h +' + fmtNum(pnlObj.revenue24h || 0) + ' CC');
      setTxt('resDailyCosts', '−' + fmtNum(dCosts) + ' CC/d');
      setTxt('resDailyCostsSub', 'Bonds −' + fmtNum(dBond) + ' · Tax −' + fmtNum(dTax));

      const navBody = document.getElementById('resNavBody');
      if (navBody) {
        const navRows = [
          ['Vault Cash', fmtNum(p.vaultBalance || 0) + ' CC', 'pos', '+'],
          ['Performing Loans', fmtNum(p.performingLoansPrincipal || 0) + ' CC', 'pos', '+'],
          ['ClodStreet Backing', fmtNum(p.clodStreetBacking || 0) + ' CC', 'pos', '+'],
          ['Customer Deposits', fmtNum(p.totalDeposits || 0) + ' CC', 'neg', '−'],
          ['Active Bonds', fmtNum(p.activeBondsBookValue || 0) + ' CC', 'neg', '−'],
          ['Reserve Equity', (p.reserveEquity !== null && p.reserveEquity !== undefined ? fmtNum(p.reserveEquity) : '—') + ' CC', 'gold', '='],
          ['Circulating Shares', fmtNum(p.totalShares || 0) + ' shares', 'muted', '÷'],
          ['Share Price', fmtNumFixed(sharePrice, 2) + ' CC', 'gold', '='],
        ];
        navBody.innerHTML = navRows.map((r, i) => (
          '<tr' + (i === 5 || i === 7 ? ' style="border-top:1px solid var(--border-gold);font-weight:600;"' : '') + '>' +
            '<td>' + esc(r[0]) + '</td>' +
            '<td class="num ' + r[2] + '">' + r[3] + ' ' + esc(r[1]) + '</td>' +
          '</tr>'
        )).join('');
      }

      const cs = data.clodStreetTreasury || null;
      if (cs) {
        setTxt('csEffectiveBacking', fmtNum(cs.effectiveBacking || 0) + ' CC');
        setTxt('csNetDeployed', 'Net deployed: ' + fmtNum(cs.netDeployed || 0) + ' CC');
        setTxt('csFreeBuffer', fmtNum(cs.latestFreeRiskBuffer || 0) + ' CC');
        setTxt('csTargetBand', 'Target: ' + fmtNum(cs.targetBuffer || 0) + ' CC');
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
          ? 'Min 10 CC · 72h lockup per stake.'
          : 'Offering is full. Direct wallet transfers overflow safely into deposits.';
      }

      const revBody = document.getElementById('reserveRevenueBody');
      if (revBody) {
        const cs7d = Number(rev.bySource7d?.clodstreet_revenue_share ?? rev.bySource7d?.xc_fee_share ?? 0);
        const csLife = Number(rev.bySourceLifetime?.clodstreet_revenue_share ?? rev.bySourceLifetime?.xc_fee_share ?? 0);
        const loan7d = Number(rev.bySource7d?.loan_interest || 0);
        const loanLife = Number(rev.bySourceLifetime?.loan_interest || 0);
        const bondBuy7d = Number(rev.bySource7d?.bond_buy_spread || 0);
        const bondBuyLife = Number(rev.bySourceLifetime?.bond_buy_spread || 0);
        const bondSell7d = Number(rev.bySource7d?.bond_sell_spread || 0);
        const bondSellLife = Number(rev.bySourceLifetime?.bond_sell_spread || 0);
        const gp7d = Number(rev.bySource7d?.goonpay_fee || 0);
        const gpLife = Number(rev.bySourceLifetime?.goonpay_fee || 0);
        const totRev7d = cs7d + loan7d + bondBuy7d + bondSell7d + gp7d;
        const totRevLife = csLife + loanLife + bondBuyLife + bondSellLife + gpLife;
        const bondCost7d = Number(rev.estBondYield7d || 0);
        const wt7d = Number(pnlObj.wealthTax7dEffective || 0);
        const wtSub = pnlObj.wealthTaxSource === 'observed_7d_avg' ? 'Observed 7d avg' : 'Estimated 1% daily';
        const net7d = totRev7d - bondCost7d - wt7d;
        const netDaily = Number(pnlObj.dailyNetPnl || (net7d / 7));

        const rows = [
          { label: 'ClodStreet Fee Share · 75%', sub: null, d: cs7d / 7, w: cs7d, l: csLife, cls: 'pos', sign: '+', bold: false, sep: false },
          { label: 'Loan Interest', sub: null, d: loan7d / 7, w: loan7d, l: loanLife, cls: 'pos', sign: '+', bold: false, sep: false },
          { label: 'Bond Buy Spreads', sub: null, d: bondBuy7d / 7, w: bondBuy7d, l: bondBuyLife, cls: 'pos', sign: '+', bold: false, sep: false },
          { label: 'Bond Early-Exit Spreads', sub: null, d: bondSell7d / 7, w: bondSell7d, l: bondSellLife, cls: 'pos', sign: '+', bold: false, sep: false },
          { label: 'GoonPay Fees', sub: null, d: gp7d / 7, w: gp7d, l: gpLife, cls: 'pos', sign: '+', bold: false, sep: false },
          { label: 'Total Fee Revenue', sub: null, d: totRev7d / 7, w: totRev7d, l: totRevLife, cls: 'pos', sign: '+', bold: true, sep: true },
          { label: 'Bond Interest Accrued', sub: 'Cost', d: bondCost7d / 7, w: bondCost7d, l: null, cls: 'neg', sign: '−', bold: false, sep: false },
          { label: 'Wealth Tax on Pool · 1%', sub: wtSub, d: wt7d / 7, w: wt7d, l: null, cls: 'neg', sign: '−', bold: false, sep: false },
          { label: 'Net Pool P/L', sub: null, d: netDaily, w: net7d, l: null, cls: netDaily > 0 ? 'pos' : netDaily < 0 ? 'neg' : 'muted', sign: netDaily > 0 ? '+' : netDaily < 0 ? '−' : '', bold: true, sep: true },
        ];
        revBody.innerHTML = rows.map((r) => {
          const styleAttr = r.sep ? ' style="border-top:1px solid var(--border-gold);font-weight:600;"' : (r.bold ? ' style="font-weight:600;"' : '');
          const subHtml = r.sub ? '<div class="muted" style="font-size:11px;font-weight:400;">' + esc(r.sub) + '</div>' : '';
          const dVal = r.label === 'Net Pool P/L' ? Math.abs(r.d) : r.d;
          const wSign = r.label === 'Net Pool P/L' ? (r.w > 0 ? '+' : r.w < 0 ? '−' : '') : r.sign;
          const wVal = r.label === 'Net Pool P/L' ? Math.abs(r.w) : r.w;
          const wCls = r.label === 'Net Pool P/L' ? (r.w > 0 ? 'pos' : r.w < 0 ? 'neg' : 'muted') : r.cls;
          return (
            '<tr' + styleAttr + '>' +
              '<td><div>' + esc(r.label) + '</div>' + subHtml + '</td>' +
              '<td class="num ' + r.cls + '">' + r.sign + fmtNum(dVal) + '</td>' +
              '<td class="num ' + wCls + '">' + wSign + fmtNum(wVal) + '</td>' +
              '<td class="num">' + (r.l === null ? '—' : fmtNum(r.l)) + '</td>' +
            '</tr>'
          );
        }).join('');
      }

      const lotsBody = document.getElementById('reserveLotsBody');
      const lots = Array.isArray(u?.lots) ? u.lots : [];
      setTxt('resLotsSummary', lots.length + ' lot' + (lots.length === 1 ? '' : 's'));
      if (lotsBody) {
        if (lots.length === 0) {
          lotsBody.innerHTML = '<tr><td colspan="5" class="empty">No share lots yet. Stake above to join the pool.</td></tr>';
        } else {
          lotsBody.innerHTML = lots.map((l) => {
            const srcLabel = l.source === 'grandfathered' ? 'Grandfathered' : l.source === 'wallet' ? 'Wallet' : 'Deposit';
            const lotPnl = Number(l.currentValue || 0) - Number(l.costBasis || 0);
            const pnlCls = lotPnl > 0 ? 'pos' : lotPnl < 0 ? 'neg' : 'muted';
            const pnlText = (lotPnl > 0 ? '+' : lotPnl < 0 ? '−' : '') + fmtNum(Math.abs(lotPnl));
            const unlockMs = new Date(l.lockedUntil).getTime() - Date.now();
            const statusText = l.isUnlocked ? 'Unlocked' : ('Unlocks in ' + fmtDuration(Math.max(0, unlockMs)));
            return (
              '<tr>' +
                '<td><div><strong>' + fmtNum(l.shares) + '</strong></div><div class="muted" style="font-size:11px;">' + esc(srcLabel) + '</div></td>' +
                '<td class="num gold">' + fmtNum(l.currentValue) + '</td>' +
                '<td class="num muted">' + fmtNum(l.costBasis) + '</td>' +
                '<td class="num ' + pnlCls + '">' + pnlText + '</td>' +
                '<td class="num ' + (l.isUnlocked ? 'pos' : 'muted') + '">' + esc(statusText) + '</td>' +
              '</tr>'
            );
          }).join('');
        }
      }

      const redeemBtn = document.getElementById('reserveRedeemBtn');
      if (redeemBtn) {
        redeemBtn.disabled = !p.redemptionsOpen || !u || redeemableShares <= 0;
      }
      const redeemMaxBtn = document.getElementById('reserveRedeemMaxBtn');
      if (redeemMaxBtn) {
        redeemMaxBtn.disabled = !p.redemptionsOpen || !u || redeemableShares <= 0;
      }
      const redeemHelp = document.getElementById('resRedeemHelp');
      if (redeemHelp) {
        if (!p.redemptionsOpen) {
          redeemHelp.textContent = 'Redemptions paused at solvency floor · 0.50% exit fee.';
        } else if (hasShares && u) {
          redeemHelp.textContent = 'Redeemable now: ' + fmtNum(redeemableShares) + ' shares · ' + fmtNum(redeemableNetPayout) + ' CC net · 0.50% fee.';
        } else {
          redeemHelp.textContent = '0.50% exit fee stays in the pool · Unlocked shares only.';
        }
      }
      updateReservePreviews();
    }

    function activateAccountSubpage(sub) {
      const scrollToXc = sub === 'collateral';
      const normalized = sub === 'seed' ? 'reserve' : sub === 'collateral' ? 'wallet' : sub;
      const valid = ['wallet', 'goonworth', 'goonpay', 'loans', 'bonds', 'reserve', 'activity', 'admin'];
      const target = valid.includes(normalized) ? normalized : 'wallet';
      state.accountSub = target;
      document.querySelectorAll('#accountSubNav a').forEach((a) => {
        a.classList.toggle('active', a.dataset.sub === target);
      });
      document.querySelectorAll('#page-account .account-subpage').forEach((el) => {
        el.classList.toggle('active', el.id === 'sub-' + target);
      });
      if (scrollToXc) {
        requestAnimationFrame(() => {
          document.getElementById('acctXcCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      if (target === 'goonworth' && typeof loadGoonWorth === 'function') void loadGoonWorth();
      if (target === 'goonpay' && typeof loadGoonPay === 'function') void loadGoonPay();
      if (target === 'bonds' && typeof loadFed === 'function') void loadFed();
      if (target === 'reserve' || target === 'admin') void loadReservePool();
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
          if (inp && val > 0) inp.value = formatNumForInput(val);
        });
      });

      document.getElementById('depositForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('depositBtn');
        const input = document.getElementById('depositAmount');
        const amount = parseNumInput(input.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('depositFeedback', 'Enter a valid deposit amount.', 'error');
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/deposit', { amount });
          input.value = '';
          showInlineStatus(
            'depositFeedback',
            res.queued ? res.message : ('Deposited ' + fmtNum(amount) + ' CC to GoonBank · entry #' + res.entryId + '.'),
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
        const amount = parseNumInput(input.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('withdrawFeedback', 'Enter a valid withdrawal amount.', 'error');
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/withdraw', { amount });
          input.value = '';
          showInlineStatus(
            'withdrawFeedback',
            res.queued ? res.message : ('Withdrew ' + fmtNum(amount) + ' CC to your Clod wallet · entry #' + res.entryId + '.'),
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

      document.querySelectorAll('.res-stake-qf').forEach((btn) => {
        btn.addEventListener('click', () => {
          const me = state.data?.me;
          if (!me) return;
          const src = document.getElementById('reserveStakeSource')?.value || 'deposit';
          const frac = Number(btn.dataset.rsqf) || 1;
          const base = src === 'wallet'
            ? (Number(me.account.clodWalletBalance) || 0)
            : (Number(me.account.withdrawable) || 0);
          const cap = state.reserve?.pool?.offeringOpen !== false && typeof state.reserve?.pool?.availableOfferingCapacity === 'number'
            ? Math.min(base, state.reserve.pool.availableOfferingCapacity)
            : base;
          const val = Math.floor(Math.max(0, cap) * frac * 100) / 100;
          const inp = document.getElementById('reserveStakeAmount');
          if (inp && val > 0) {
            inp.value = formatNumForInput(val);
            updateReservePreviews();
          }
        });
      });

      document.getElementById('reserveStakeAmount')?.addEventListener('input', updateReservePreviews);
      document.getElementById('reserveRedeemShares')?.addEventListener('input', updateReservePreviews);

      document.getElementById('reserveRedeemMaxBtn')?.addEventListener('click', () => {
        const u = state.reserve?.user;
        const p = state.reserve?.pool;
        const inp = document.getElementById('reserveRedeemShares');
        const maxSh = typeof u?.redeemableShares === 'number'
          ? u.redeemableShares
          : (p?.redemptionsOpen ? (u?.unlockedShares || 0) : 0);
        if (inp && maxSh > 0) {
          inp.value = formatNumForInput(maxSh);
          updateReservePreviews();
        }
      });

      document.getElementById('reserveStakeForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('reserveStakeBtn');
        const inp = document.getElementById('reserveStakeAmount');
        const src = document.getElementById('reserveStakeSource')?.value || 'deposit';
        const amount = parseNumInput(inp.value);
        if (!Number.isFinite(amount) || amount < 10) {
          showInlineStatus('reserveStakeFeedback', 'Enter at least 10 CC to stake.', 'error');
          return;
        }
        if (!window.confirm('Stake ' + fmtNum(amount) + ' CC into the Reserve Pool from ' + (src === 'wallet' ? 'your Clod wallet' : 'your GoonBank deposits') + '? Shares lock for 72 hours.')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/reserve/stake', { source: src, amount });
          inp.value = '';
          showInlineStatus('reserveStakeFeedback', 'Staked ' + fmtNum(amount) + ' CC and received ' + fmtNum(res.sharesMinted) + ' shares at ' + fmtNumFixed(Number(res.sharePrice || 100), 2) + ' CC.', 'ok');
          await Promise.all([loadReservePool(), load()]);
        } catch (err) {
          showInlineStatus('reserveStakeFeedback', err.message, 'error');
        } finally {
          btn.disabled = state.reserve?.pool?.offeringOpen === false;
          updateReservePreviews();
        }
      });

      document.getElementById('reserveRedeemForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('reserveRedeemBtn');
        const inp = document.getElementById('reserveRedeemShares');
        const shares = parseNumInput(inp.value);
        if (!Number.isFinite(shares) || shares <= 0) {
          showInlineStatus('reserveRedeemFeedback', 'Enter a valid number of shares to redeem.', 'error');
          return;
        }
        if (!window.confirm('Redeem ' + fmtNum(shares) + ' Reserve Pool shares to your Clod wallet? A 0.50% exit fee stays in the pool.')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await apiMutate('POST', '/api/actions/reserve/redeem', { shares });
          inp.value = '';
          showInlineStatus('reserveRedeemFeedback', 'Redeemed ' + fmtNum(res.sharesBurned) + ' shares for ' + fmtNum(res.netPayout) + ' CC · ' + fmtNum(res.fee) + ' CC fee.', 'ok');
          await Promise.all([loadReservePool(), load()]);
        } catch (err) {
          showInlineStatus('reserveRedeemFeedback', err.message, 'error');
        } finally {
          const uNow = state.reserve?.user;
          const pNow = state.reserve?.pool;
          const maxShNow = typeof uNow?.redeemableShares === 'number'
            ? uNow.redeemableShares
            : (pNow?.redemptionsOpen ? (uNow?.unlockedShares || 0) : 0);
          btn.disabled = !pNow?.redemptionsOpen || !uNow || maxShNow <= 0;
          updateReservePreviews();
        }
      });
    }

    bindAccountEvents();`;
