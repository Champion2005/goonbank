import { DASHBOARD_STYLES } from './styles.js';
import { ACTIVITY_CLIENT_SCRIPT, ACTIVITY_PAGE_HTML } from './activity-view.js';
import { BONDS_CLIENT_SCRIPT, BONDS_PAGE_HTML } from './bonds-view.js';
import { FED_CLIENT_SCRIPT, FED_PAGE_HTML } from './fed-view.js';

export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GoonBank</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2307090b'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='Georgia,serif' font-size='18' fill='%23d4a843'%3EG%3C/text%3E%3C/svg%3E" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
${DASHBOARD_STYLES}
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <a href="/" class="brand" data-route="/">
        <span id="statusDot" class="dot" title="Connection status"></span>
        <span class="brand-name">GoonBank</span>
      </a>
      <nav class="nav" id="mainNav">
        <a href="/" data-route="/">Overview</a>
        <a href="/loans" data-route="/loans">Loans</a>
        <a href="/fed" data-route="/fed">Fed</a>
        <a href="/bonds" data-route="/bonds">Bonds</a>
        <a href="/activity" data-route="/activity">Activity</a>
        <a href="/guide" data-route="/guide">Guide</a>
      </nav>
      <div class="topbar-right">
        <div class="countdown-box">
          <span>Next interest</span>
          <strong id="countdown">--:--:--</strong>
        </div>
        <div id="authArea">
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </div>
      </div>
    </header>

    <div id="alertBox" class="alert"></div>
    <div id="actionToast" class="alert"></div>

    <!-- PAGE 1: OVERVIEW -->
    <main id="page-overview" class="page">
      <section class="cs-promo" aria-label="ClodStreet, A GoonBank Service">
        <div class="cs-promo-copy">
          <span class="cs-promo-eyebrow">Live Brokerage · Powered by GoonScore™</span>
          <div class="cs-promo-title"><em>ClodStreet</em><span class="cs-promo-sub">, A GoonBank Service</span></div>
          <p class="cs-promo-desc">Trade 23/5 US stocks &amp; 24/7 crypto on ClodCoins with up to 5× isolated leverage and instant GoonBank transfers.</p>
        </div>
        <a href="https://clodstreet.apatel.xyz" target="_blank" rel="noopener noreferrer" class="btn cs-promo-cta">Trade on ClodStreet ↗</a>
      </section>

      <div class="grid-2">
        <section class="card highlight">
          <div class="metric-label">
            <span>Vault Balance</span>
            <span class="mono muted" id="vaultName">goonbank@Champion</span>
          </div>
          <div class="metric-val gold" id="kpiVault">—</div>
          <div class="metric-foot">
            <span>Net reserve: <strong id="kpiReserve">—</strong></span>
            <span>Seeded: <strong id="kpiSeeded">0</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label">
            <span>Total Deposits</span>
            <span class="mono muted" id="kpiDepositorCount">0 accounts</span>
          </div>
          <div class="metric-val" id="kpiDeposits">0</div>
          <div class="metric-foot">
            <span>Eligible (≥24h): <strong class="pos" id="kpiEligible">0</strong></span>
            <span>Locked (&lt;24h): <strong id="kpiLocked">0</strong></span>
          </div>
        </section>
      </div>

      <div class="grid-2" style="margin-bottom:24px;">
        <section class="card">
          <div class="metric-label">
            <span id="kpiInterestHeading">Next Interest Payment (1.00% / day · Federal Reserve)</span>
            <a href="/fed" data-route="/fed" style="color:var(--gold);text-decoration:none;font-size:12px;">Federal Reserve →</a>
          </div>
          <div class="metric-val sm gold" id="kpiNextPayout">+0</div>
          <div class="metric-foot">
            <span>Paid to date: <strong id="kpiTotalInterest">0</strong></span>
            <span>Active bonds: <strong class="gold" id="kpiActiveBonds">0</strong></span>
            <span>Last run: <strong id="kpiLastRun">none</strong></span>
          </div>
        </section>

        <section class="card">
          <div class="metric-label">
            <span>Loans</span>
            <a href="/loans" data-route="/loans" style="color:var(--gold);text-decoration:none;font-size:12px;">Open loans →</a>
          </div>
          <div class="metric-val sm" id="kpiLoansOut">0</div>
          <div class="metric-foot">
            <span>Available to lend: <strong class="gold" id="kpiLoansAvail">0</strong></span>
            <span>Active: <strong id="kpiLoansActive">0</strong></span>
            <span>Defaulted: <strong id="kpiLoansDefault">0</strong></span>
          </div>
        </section>
      </div>

      <!-- Signed-out Gate -->
      <section id="overviewAuthGate" class="card gate-card hidden">
        <h2 class="section-title">Account Access Restricted</h2>
        <p>Individual balances, deposits, and loans are private. Sign in with Discord and verify server membership to manage your account.</p>
        <div class="gate-actions">
          <a href="https://discord.gg/DKbT7mYXW" target="_blank" rel="noopener noreferrer" class="btn">Join Doom Core Discord ↗</a>
          <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
        </div>
      </section>

      <!-- Authenticated Member: My Account + 1-Click Deposit/Withdraw -->
      <section id="myAccountCard" class="card highlight hidden" style="margin-bottom:20px;">
        <div class="section-head">
          <h2 class="section-title" id="myAccountTitle">My Account</h2>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;" class="mono muted">
            <a href="/loans" data-route="/loans" id="myGoonScoreBadge" class="score-badge">GoonScore 500 · Standard</a>
            <span id="myWithdrawableLabel">Withdrawable: 0</span>
          </div>
        </div>
        <div class="grid-4" style="margin-bottom:0;">
          <div class="mini-stat"><div class="k">GoonBank Balance</div><div class="v" id="meTotal">0</div></div>
          <div class="mini-stat"><div class="k" id="meClodWalletLabel">wallet@user</div><div class="v gold" id="meClodWallet">—</div></div>
          <div class="mini-stat"><div class="k">Eligible / Locked</div><div class="v" style="font-size:0.95rem;"><span class="pos" id="meEligible">0</span> <span class="muted">/</span> <span class="muted" id="meLocked">0</span></div></div>
          <div class="mini-stat"><div class="k">Active Loan Owed</div><div class="v gold" id="meLoanOwed">0</div></div>
        </div>

        <div class="action-grid">
          <form id="depositForm" class="action-box">
            <div class="metric-label" style="margin-bottom:0;">
              <span>Deposit to GoonBank</span>
              <span class="muted" id="depositTokenHint">Requires Clod token</span>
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
              <span class="muted">Instant 1-click</span>
            </div>
            <div class="action-row">
              <input type="number" id="withdrawAmount" class="input" min="0.01" step="any" placeholder="Amount" required />
              <button type="submit" class="btn" id="withdrawBtn">Withdraw</button>
            </div>
            <div id="withdrawFeedback" class="inline-status"></div>
          </form>
        </div>

        <div class="token-bar">
          <div id="tokenStatusText">Get your token at <a class="doc-link" href="https://clod.boratto.ca/" target="_blank" rel="noopener noreferrer">clod.boratto.ca</a> → click "show my ledger token" (stored AES-256-GCM encrypted).</div>
          <form id="saveTokenForm" class="inline-form">
            <input type="password" id="clodTokenInput" class="input token-input" placeholder="Paste your Clod API token..." autocomplete="off" />
            <button type="submit" class="btn ghost" id="saveTokenBtn">Save Token</button>
          </form>
          <div id="savedTokenActions" class="inline-form hidden">
            <button type="button" class="btn ghost" id="viewTokenBtn">View Token</button>
            <button type="button" class="btn danger" id="removeTokenBtn">Remove</button>
          </div>
          <div id="tokenRevealBox" class="token-reveal-box hidden">
            <div class="code" id="revealedTokenCode"></div>
            <button type="button" class="btn ghost" id="copyRevealedTokenBtn">Copy</button>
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

      <!-- Admin-only: All Depositors Table -->
      <section id="adminDepositorsCard" class="card hidden">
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
    </main>

    <!-- PAGE 2: LOANS -->
    <main id="page-loans" class="page">
      <div class="loan-masthead">
        <h1 class="loan-masthead-title">GoonBank <em>Treasury</em></h1>
        <form id="loanLookupForm" class="inline-form hidden">
          <input type="search" id="loanLookupInput" class="search" placeholder="Admin lookup: username or ID..." autocomplete="off" />
          <button type="submit" class="btn">Inspect</button>
        </form>
      </div>

      <div class="grid-3">
        <section class="card highlight">
          <div class="metric-label"><span>Available to Lend</span></div>
          <div class="metric-val sm gold" id="loanAvail">0</div>
          <div class="metric-foot"><span>75% cap: <strong id="loanCap">0</strong></span></div>
        </section>
        <section class="card">
          <div class="metric-label"><span>Outstanding (Principal + Interest)</span></div>
          <div class="metric-val sm" id="loanOut">0</div>
          <div class="metric-foot"><span>Pool utilization: <strong id="loanUtil">0%</strong></span></div>
        </section>
        <section class="card">
          <div class="metric-label"><span>Total Loan Pool</span></div>
          <div class="metric-val sm" id="loanPool">0</div>
          <div class="metric-foot">
            <span>Active: <strong id="loanActiveCnt">0</strong></span>
            <span>Defaulted: <strong class="neg" id="loanDefaultCnt">0</strong></span>
          </div>
        </section>
      </div>

      <div class="grid-2" style="margin-bottom:24px;">
        <div class="card highlight">
          <div class="metric-label" style="align-items:baseline;">
            <span class="score-brand">Goon<em>Score</em><sup class="tm">™</sup></span>
            <span class="mono gold" id="myLoanScoreLabel">Starts at 500 · Standard</span>
          </div>
          <div class="score-bar-track">
            <div class="score-bar-fill" id="scoreBarFill" style="width:33.3%;"></div>
          </div>
          <div class="rate-sub" id="myLoanScoreNote" style="margin-top:6px;margin-bottom:12px;">Starts at 500 · See <a class="doc-link" href="/guide" data-route="/guide">Guide</a> for full loan terms</div>
          <div class="table-wrap">
            <table class="tier-table">
              <thead>
                <tr>
                  <th>Score</th>
                  <th>Tier</th>
                  <th class="num">Rate / Day</th>
                  <th class="num">Deposit Mult.</th>
                  <th class="num">Uncollateralized</th>
                </tr>
              </thead>
              <tbody id="loanTiersList">
                <tr><td class="mono muted">300–400</td><td>Restricted</td><td class="num">18%</td><td class="num">2×</td><td class="num muted">None</td></tr>
                <tr class="is-current"><td class="mono muted">401–600</td><td>Standard</td><td class="num gold">12%</td><td class="num">5×</td><td class="num">50,000</td></tr>
                <tr><td class="mono muted">601–800</td><td>Prime</td><td class="num">10%</td><td class="num">10×</td><td class="num">200,000</td></tr>
                <tr><td class="mono muted">801–900</td><td>Apex</td><td class="num">6%</td><td class="num">20×</td><td class="num">500,000</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="card terms-card">
          <div class="metric-label">
            <span id="termsCardHeading">Loan Interest &amp; Limits</span>
            <span class="tag standard" id="termsTierTag">Standard</span>
          </div>
          <div class="rate-split">
            <div>
              <div class="metric-val sm gold" id="termActiveRate">12% / day</div>
              <div class="rate-sub" id="termWindow">Standard continuous rate · 7d term</div>
            </div>
            <div>
              <div class="metric-val sm neg" id="termDefault">100% / day</div>
              <div class="rate-sub" id="termDefaultSub">After 7d unpaid · default penalty</div>
            </div>
          </div>
          <div class="grid-2" style="margin-bottom:0;gap:10px;">
            <div class="mini-stat">
              <div class="k">Deposit Multiplier</div>
              <div class="v" id="termMult">5× deposits</div>
            </div>
            <div class="mini-stat">
              <div class="k">Uncollateralized Cap</div>
              <div class="v gold" id="termUncol">50,000</div>
            </div>
          </div>
          <div class="metric-foot"><span>1 open loan per user · Collateral seized &amp; deposits garnished on default</span></div>
        </div>
      </div>

      <div class="stack">
        <!-- Logged-out Loans Gate -->
        <section id="loansAuthGate" class="card gate-card hidden">
          <h2 class="section-title">Sign in to Borrow or View Your Loan</h2>
          <p>Loan balances and borrowing actions require Discord server verification.</p>
          <div class="gate-actions">
            <a href="https://discord.gg/DKbT7mYXW" target="_blank" rel="noopener noreferrer" class="btn">Join Doom Core Discord ↗</a>
            <a href="/auth/discord" class="btn discord">Sign in with Discord</a>
          </div>
        </section>

        <!-- Authenticated Member: 1-Click Borrow or Repay Panel -->
        <section id="myLoanActionCard" class="card highlight hidden">
          <div class="section-head">
            <h2 class="section-title" id="myLoanActionTitle">Borrow from Treasury</h2>
            <span class="mono gold" id="myLoanLimitLabel">Max borrowable: 0</span>
          </div>
          <div id="myLoanActionBody"></div>
        </section>

        <!-- Scoped Loans Table (Own loans for member, All loans for admin) -->
        <section id="loansTableCard" class="card hidden">
          <div class="section-head">
            <h2 class="section-title" id="loansTableTitle">My Loans</h2>
            <span class="muted" style="font-size:12px;">Click any loan for full breakdown &amp; history</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Borrower</th>
                  <th class="num">Principal</th>
                  <th class="num">Interest</th>
                  <th class="num">Total Owed</th>
                  <th class="num">Collateral</th>
                  <th>Status</th>
                  <th class="num">Due (UTC)</th>
                </tr>
              </thead>
              <tbody id="loansBody">
                <tr><td colspan="8" class="empty">No loans yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Interactive Loan Payoff & Eligibility Calculator (Always available) -->
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Loan Calculator</h2>
            <span id="calcEligibility" class="tag credited">Eligible</span>
          </div>
          <div class="calc-grid">
            <div>
              <div class="field">
                <label for="calcTier">
                  <span>GoonScore Tier</span>
                  <span class="mono muted" id="calcTierMeta">401–600 · 12%/day · 5×</span>
                </label>
                <select id="calcTier" class="select" style="width:100%;">
                  <option value="restricted">Restricted (300–400 · 18% · 2× · none)</option>
                  <option value="standard" selected>Standard (401–600 · 12% · 5× · 50k)</option>
                  <option value="prime">Prime (601–800 · 10% · 10× · 200k)</option>
                  <option value="apex">Apex (801–900 · 6% · 20× · 500k)</option>
                </select>
              </div>
              <div class="field">
                <label for="calcAmount">
                  <span>Borrow Amount</span>
                  <span class="mono muted" id="calcMaxHint">Max: 50,000</span>
                </label>
                <input type="number" id="calcAmount" min="1" step="100" value="10000" />
                <div class="presets">
                  <button type="button" class="btn ghost calc-preset" data-amt="10000">10k</button>
                  <button type="button" class="btn ghost calc-preset" data-amt="50000">50k</button>
                  <button type="button" class="btn ghost calc-preset" data-amt="100000">100k</button>
                  <button type="button" class="btn ghost calc-preset" data-amt="500000">500k</button>
                </div>
              </div>
              <div class="field">
                <label for="calcDeposits">
                  <span id="calcDepositsLabel">Your GoonBank Deposits (for 5× collateral tier)</span>
                </label>
                <input type="number" id="calcDeposits" min="0" step="any" value="0" />
              </div>
              <div class="field">
                <label for="calcDays">
                  <span>Repay on Day <strong class="mono gold" id="calcDaysLabel">7</strong></span>
                  <span class="muted" id="calcRateLabel">12% / day</span>
                </label>
                <input type="range" id="calcDays" min="1" max="10" value="7" />
              </div>
              <div class="calc-summary">
                <div class="mini-stat">
                  <div class="k">Total Payoff</div>
                  <div class="v gold" id="calcTotal">22,106.81</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Total Interest</div>
                  <div class="v" id="calcInterest">12,106.81</div>
                </div>
                <div class="mini-stat">
                  <div class="k">Collateral Locked</div>
                  <div class="v" id="calcCollateral">0</div>
                </div>
              </div>
              <div class="copy-row">
                <div class="code" id="calcRequestCmd">POST /request ...</div>
                <button type="button" class="btn ghost" id="copyCalcCmd">Copy</button>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Rate</th>
                    <th class="num">Daily Interest</th>
                    <th class="num">Total Owed</th>
                  </tr>
                </thead>
                <tbody id="calcScheduleBody"></tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </main>

${FED_PAGE_HTML}

${BONDS_PAGE_HTML}

${ACTIVITY_PAGE_HTML}

    <!-- PAGE 5: GUIDE -->
    <main id="page-guide" class="page">
      <div class="stack">
        <!-- Interactive Command Builder -->
        <section class="card highlight">
          <div class="section-head">
            <h2 class="section-title">Command Builder</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <div class="tabs" id="builderActionTabs">
                <button class="tab active" data-bact="deposit" type="button">Deposit</button>
                <button class="tab" data-bact="withdraw" type="button">Withdraw</button>
                <button class="tab" data-bact="loan" type="button">Borrow</button>
                <button class="tab" data-bact="repay" type="button">Repay</button>
                <button class="tab" data-bact="seed" type="button">Seed</button>
              </div>
              <div class="tabs" id="builderFormatTabs">
                <button class="tab active" data-bfmt="json" type="button">API</button>
                <button class="tab" data-bfmt="curl" type="button">cURL</button>
              </div>
            </div>
          </div>

          <div class="builder-grid">
            <div class="field" style="margin-bottom:0;">
              <label for="builderAmount">
                <span>Amount</span>
                <button type="button" id="builderQuickFill" class="btn ghost hidden" style="padding:1px 7px;font-size:10.5px;">Auto-fill</button>
              </label>
              <input type="number" id="builderAmount" min="0.01" step="any" value="100" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="builderOwner">
                <span>Your Clod User ID</span>
                <span class="muted" id="builderOwnerHint">Auto-filled when signed in</span>
              </label>
              <input type="text" id="builderOwner" class="input" placeholder="e.g. 673358575506292746" autocomplete="off" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="builderMemo"><span>Memo (optional note)</span></label>
              <input type="text" id="builderMemo" class="input" placeholder="Auto-prefixed for LOAN / REPAY / SEED" autocomplete="off" />
            </div>
          </div>

          <div class="code-row">
            <div class="code" id="builderOutput">POST /send ...</div>
            <button type="button" class="btn" data-copy-target="builderOutput">Copy</button>
          </div>
          <p class="muted" id="builderNote" style="font-size:12px;margin-top:8px;"></p>
        </section>

        <!-- Clean Reference Cards -->
        <div class="grid-2" style="margin-bottom:0;">
          <section class="card doc-card">
            <h3>Deposit &amp; Withdraw</h3>
            <ul>
              <li><strong>Deposit:</strong> Use <strong>Deposit</strong> in <strong>My Account</strong> on Overview (or transfer to <span class="mono" id="docVault">goonbank@Champion</span>). 24h lockup, then <strong>1%/day</strong> compounding at 12:00 AM ET.</li>
              <li><strong>Withdraw:</strong> Use <strong>Withdraw</strong> in <strong>My Account</strong> on Overview anytime to pull your unlocked balance back to your Clod wallet.</li>
            </ul>
          </section>

          <section class="card doc-card">
            <h3>Borrowing, Loans &amp; GoonScore™ (300–900)</h3>
            <ul>
              <li><strong>How Loans Work:</strong> Sign in and click <strong>Borrow Now</strong> on the <strong>Loans</strong> tab (1 open loan per user, 75% global pool cap). Interest compounds <strong>continuously</strong> for a <strong>7-day term</strong>; use <strong>Repay</strong> or <strong>Pay Full</strong> on your active loan anytime (payments cover interest first, then principal; any overpayment credits to savings). Borrowing above your uncollateralized cap locks <span class="mono">loan ÷ multiplier</span> of your GoonBank deposits as collateral until repaid.</li>
              <li><strong>GoonScore™ Progression:</strong> Starts at <strong>500</strong> (<span class="mono">401–600</span> Standard: 12%/day, 5× deposits, 50k uncollateralized). Earn points by repaying loans held <strong>&gt;4h</strong> (up to +50 base + 10/hr, capped at 1 pt per 250 interest paid), holding <strong>GoonBank Bonds (3d/7d/30d)</strong> to maturity (+10 / +20 / +45 pts), or cleanly closing <strong>Cross-Collateral</strong> ClodStreet trades held &gt;4h (up to +30 pts) — all subject to a unified <strong>125 pts rolling 24h cap</strong>.</li>
              <li><strong>GoonScore™ Penalties:</strong> Loan default (&gt;7d unpaid) drops <strong>−150 pts</strong> (plus collateral seizure &amp; 100%/day default interest). ClodStreet margin liquidations deduct <strong>−25 pts</strong>, and liquidations triggering a <strong>Cross-Collateral GoonBank seizure</strong> deduct <strong>−50 pts</strong>.</li>
              <li><strong>GoonBank Federal Reserve &amp; GoonBank Bonds:</strong> Every day at 12:00 AM ET, the <strong>GoonBank Federal Reserve</strong> publishes the official daily savings rate (<span class="mono">0.25%–2.00%/day</span>) and fixed-rate <strong>1d / 3d / 7d / 30d GoonBank Bond</strong> yield curve derived from live macro data (issuance, bank share, velocity, credit utilization). Hold bonds to maturity for 100% Face Value, or <strong>Sell Early</strong> back to GoonBank at live Mark-to-Market PV (0.50% spread) to capture bond price gains when the Federal Reserve cuts rates!</li>
              <li><strong>Opt-In Cross-Collateral (ClodStreet):</strong> Strictly opt-in on ClodStreet Portfolio. Lets your unlocked GoonBank deposits back up to <strong>80% LTV</strong> of ClodStreet leveraged margin while continuing to earn daily GoonBank Federal Reserve savings interest in GoonBank. Losses/liquidations settle automatically from your pledged GoonBank deposit.</li>
            </ul>
          </section>

          <section class="card doc-card">
            <h3>Personal Clod Token (for 1-Click UI)</h3>
            <p>Sign into <a class="doc-link" href="https://clod.boratto.ca/" target="_blank" rel="noopener noreferrer">https://clod.boratto.ca/</a>, click <strong>"show my ledger token"</strong>, copy it, and save it in <strong>My Account</strong> on Overview (AES-256-GCM encrypted, verified against your Discord ID).</p>
          </section>

          <section class="card doc-card">
            <h3>Reserve Seeding &amp; Read APIs</h3>
            <p>Transfers with memo <span class="mono">SEED</span> (or from treasury owners) fund vault reserves &amp; loan capacity without creating customer liabilities.</p>
            <div class="code-row">
              <div class="code" id="docApiEndpoints">GET /api/overview · /api/fed · /api/loans · /api/activity · /api/research</div>
              <button type="button" class="btn ghost" data-copy-target="docApiEndpoints">Copy</button>
            </div>
          </section>
        </div>
      </div>
    </main>
  </div>

  <!-- Loan / Borrower Detail Modal -->
  <div id="loanDetailModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="detailHeading">
    <section class="modal-dialog" id="loanDetailBox">
      <div class="section-head">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <h2 class="section-title" id="detailHeading">Loan Details</h2>
          <span id="detailStatusTag" class="tag"></span>
        </div>
        <button type="button" id="closeDetailBtn" class="btn ghost" aria-label="Close modal">Close</button>
      </div>
      <div id="detailContent"></div>
    </section>
  </div>

  <script>
    const state = {
      data: null,
      route: '/',
      search: '',
      nextInterestIso: null,
      selectedLoanId: null,
      calcDepositsEdited: false,
      calcTierEdited: false,
      builderSyncedOnce: false,
      builderAction: 'deposit',
      builderFormat: 'json',
      tokenRevealed: false,
      repaySource: null,
    };

    const ROUTES = {
      '/': 'page-overview',
      '/loans': 'page-loans',
      '/fed': 'page-fed',
      '/research': 'page-fed',
      '/bonds': 'page-bonds',
      '/activity': 'page-activity',
      '/guide': 'page-guide',
    };

    const DEFAULT_LOAN_TIERS = [
      { id: 'restricted', name: 'Restricted', minScore: 300, maxScore: 400, dailyRateBps: 1800, collateralMultiplier: 2, uncollateralizedCap: 0 },
      { id: 'standard', name: 'Standard', minScore: 401, maxScore: 600, dailyRateBps: 1200, collateralMultiplier: 5, uncollateralizedCap: 50000 },
      { id: 'prime', name: 'Prime', minScore: 601, maxScore: 800, dailyRateBps: 1000, collateralMultiplier: 10, uncollateralizedCap: 200000 },
      { id: 'apex', name: 'Apex', minScore: 801, maxScore: 900, dailyRateBps: 600, collateralMultiplier: 20, uncollateralizedCap: 500000 },
    ];

    function getLoanTiers() {
      const tiers = state.data?.config?.loanTiers;
      return Array.isArray(tiers) && tiers.length > 0 ? tiers : DEFAULT_LOAN_TIERS;
    }

    function fmtCompactCap(cap) {
      if (!cap || cap <= 0) return 'none';
      if (cap >= 1000 && cap % 1000 === 0) return (cap / 1000) + 'k';
      return fmtNum(cap);
    }

    const AUTH_ERRORS = {
      not_in_server: 'Access denied: your Discord account must be a member of the authorized server.',
      cancelled: 'Discord sign-in was cancelled.',
      invalid_state: 'Sign-in session expired. Please try again.',
      token_exchange_failed: 'Discord OAuth token exchange failed. Check redirect URI configuration.',
      user_fetch_failed: 'Unable to verify Discord profile or server membership.',
      oauth_not_configured: 'Discord OAuth is not configured on this server.',
    };

    const esc = (s) => String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const fmtNum = (n) => {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
      const hasFrac = Math.round(n * 100) % 100 !== 0;
      return n.toLocaleString('en-US', {
        minimumFractionDigits: hasFrac ? 2 : 0,
        maximumFractionDigits: 2,
      });
    };

    const fmtUtc = (iso) => {
      if (!iso) return '—';
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? esc(iso) : d.toISOString().replace('T', ' ').slice(0, 16) + 'Z';
    };

    function fmtDuration(ms) {
      const abs = Math.abs(ms);
      const d = Math.floor(abs / 86400000);
      const h = Math.floor((abs % 86400000) / 3600000);
      const m = Math.floor((abs % 3600000) / 60000);
      if (d > 0) return d + 'd ' + h + 'h';
      if (h > 0) return h + 'h ' + m + 'm';
      return m + 'm';
    }

    function showInlineStatus(elOrId, message, type = 'ok') {
      const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
      if (!el) return;
      el.textContent = message;
      el.className = 'inline-status show ' + (type === 'error' ? 'err' : 'ok');
      clearTimeout(el._t);
      el._t = setTimeout(() => { el.className = 'inline-status'; }, 8000);
    }

    function showToast(message, type = 'success') {
      const el = document.getElementById('actionToast');
      el.textContent = message;
      el.className = 'alert show ' + (type === 'error' ? 'danger' : 'success');
      clearTimeout(el._t);
      el._t = setTimeout(() => { el.className = 'alert'; }, 6000);
    }

    async function apiMutate(method, path, body) {
      const res = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'goonbank',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || ('Request failed (HTTP ' + res.status + ')'));
      }
      return data;
    }

    function setRoute(path, push = false) {
      const normalized = ROUTES[path] ? path : '/';
      state.route = normalized;
      if (push && window.location.pathname !== normalized) {
        window.history.pushState({}, '', normalized);
      }
      const activePageId = ROUTES[normalized];
      new Set(Object.values(ROUTES)).forEach((id) => {
        document.getElementById(id).classList.toggle('active', id === activePageId);
      });
      document.querySelectorAll('#mainNav a').forEach((a) => {
        const matchRoute = normalized === '/research' ? '/fed' : normalized;
        a.classList.toggle('active', a.dataset.route === matchRoute);
      });
      if ((normalized === '/fed' || normalized === '/research' || normalized === '/bonds') && typeof loadFed === 'function') {
        void loadFed();
      }
      if ((normalized === '/fed' || normalized === '/research') && typeof loadResearch === 'function') {
        void loadResearch();
      }
    }

    function updateCountdown() {
      const el = document.getElementById('countdown');
      if (!state.nextInterestIso) {
        el.textContent = '--:--:--';
        return;
      }
      const diff = Math.max(0, new Date(state.nextInterestIso).getTime() - Date.now());
      const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
      el.textContent = h + ':' + m + ':' + s;
    }

    function renderAccounts() {
      const tbody = document.getElementById('accountsBody');
      const rows = (state.data?.accounts ?? []).filter((a) => {
        if (!state.search) return true;
        const q = state.search.toLowerCase();
        return a.clodOwner.toLowerCase().includes(q) || (a.displayName && a.displayName.toLowerCase().includes(q));
      });
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty">No deposits yet.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map((a) => \`
        <tr>
          <td class="mono" title="\${esc(a.clodOwner)}">\${esc(a.displayName || a.clodOwner)}</td>
          <td class="num"><strong>\${fmtNum(a.total)}</strong></td>
          <td class="num pos">\${fmtNum(a.eligible)}</td>
          <td class="num muted">\${fmtNum(a.locked)}</td>
          <td class="num muted">\${a.collateralLocked > 0 ? fmtNum(a.collateralLocked) : '—'}</td>
          <td class="num \${a.activeLoanStatus === 'defaulted' ? 'neg' : a.activeLoanOwed > 0 ? 'gold' : 'muted'}">\${a.activeLoanOwed > 0 ? fmtNum(a.activeLoanOwed) : '—'}</td>
        </tr>
      \`).join('');
    }

    function renderLoans() {
      const tbody = document.getElementById('loansBody');
      const loans = state.data?.loans ?? [];
      if (loans.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty">No loans yet.</td></tr>';
        return;
      }
      tbody.innerHTML = loans.map((l) => \`
        <tr class="clickable \${state.selectedLoanId === l.id ? 'selected-row' : ''}" data-loan-id="\${l.id}">
          <td class="mono muted">#\${l.id}</td>
          <td class="mono" title="\${esc(l.clodOwner)}">\${esc(l.displayName || l.clodOwner)}</td>
          <td class="num">\${fmtNum(l.principal)}</td>
          <td class="num \${l.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(l.accruedInterest)}</td>
          <td class="num"><strong>\${fmtNum(l.totalOwed)}</strong></td>
          <td class="num muted">\${l.collateralRequired > 0 ? fmtNum(l.collateralRequired) : '—'}</td>
          <td><span class="tag \${esc(l.status)}" title="\${esc(l.rejectionReason || '')}">\${esc(l.status)}</span>\${l.rejectionReason ? ' <span class="muted" style="font-size:11px">' + esc(l.rejectionReason) + '</span>' : ''}</td>
          <td class="num muted">\${l.status === 'repaid' ? fmtUtc(l.closedAt) : l.status === 'rejected' ? '—' : fmtUtc(l.dueAt)}</td>
        </tr>
      \`).join('');
    }

    function closeLoanDetailModal() {
      const modal = document.getElementById('loanDetailModal');
      if (!modal || !modal.classList.contains('show')) return;
      state.selectedLoanId = null;
      modal.classList.remove('show');
      document.body.style.overflow = '';
      renderLoans();
    }

    function renderLoanDetailCard(loan, borrowerBal, pastLoans) {
      const modal = document.getElementById('loanDetailModal');
      const dialog = document.getElementById('loanDetailBox');
      const heading = document.getElementById('detailHeading');
      const tag = document.getElementById('detailStatusTag');
      const content = document.getElementById('detailContent');
      const bankRef = state.data
        ? JSON.stringify({ name: state.data.config.bankWalletName, owner: state.data.config.bankClodOwner })
        : '{"name":"goonbank","owner":"673358575506292746"}';

      modal.classList.add('show');
      document.body.style.overflow = 'hidden';
      if (dialog) dialog.scrollTop = 0;

      if (!loan) {
        state.selectedLoanId = null;
        heading.textContent = (borrowerBal.displayName || borrowerBal.clodOwner) + ' — No Active Loan';
        tag.className = 'tag credited';
        tag.textContent = 'clear';
        const pastHtml = (pastLoans && pastLoans.length > 0)
          ? '<div class="table-wrap" style="margin-top:14px;"><table><thead><tr><th>ID</th><th class="num">Principal</th><th>Status</th><th class="num">Created</th></tr></thead><tbody>' +
            pastLoans.map((l) => \`<tr class="clickable" data-loan-id="\${l.id}"><td class="mono muted">#\${l.id}</td><td class="num">\${fmtNum(l.principal)}</td><td><span class="tag \${esc(l.status)}">\${esc(l.status)}</span></td><td class="num muted">\${fmtUtc(l.createdAt)}</td></tr>\`).join('') +
            '</tbody></table></div>'
          : '';
        content.innerHTML = \`
          <div class="grid-3" style="margin-bottom:0;">
            <div class="mini-stat"><div class="k">GoonBank Deposits</div><div class="v">\${fmtNum(borrowerBal.total)}</div></div>
            <div class="mini-stat"><div class="k">Personal Loan Limit</div><div class="v gold">\${fmtNum(borrowerBal.personalLoanCap ?? Math.max(50000, borrowerBal.total * 5))}</div></div>
            <div class="mini-stat"><div class="k">Max Borrowable Now</div><div class="v pos">\${fmtNum(borrowerBal.maxBorrowable ?? 0)}</div></div>
          </div>
          \${pastHtml}
        \`;
        return;
      }

      state.selectedLoanId = loan.id;
      heading.textContent = (loan.displayName || loan.clodOwner) + ' · Loan #' + loan.id;
      tag.className = 'tag ' + loan.status;
      tag.textContent = loan.status;

      const msLeft = new Date(loan.dueAt).getTime() - Date.now();
      const dueSummary = loan.status === 'repaid'
        ? 'Repaid ' + fmtUtc(loan.closedAt)
        : loan.status === 'rejected'
          ? (loan.rejectionReason || 'Rejected')
          : msLeft >= 0
            ? 'Due in ' + fmtDuration(msLeft) + ' (' + fmtUtc(loan.dueAt) + ')'
            : 'Overdue by ' + fmtDuration(msLeft);

      const repayPayload = 'POST /send {"to":' + bankRef + ',"amount":' + loan.totalOwed + ',"memo":"REPAY"}';
      const intRows = (loan.interestHistory ?? []).length > 0
        ? loan.interestHistory.map((r) => \`<tr><td class="mono">\${esc(r.runDate)}</td><td class="mono muted">\${Math.round(r.rateBps / 100)}%/day</td><td class="num gold">+\${fmtNum(r.interestAdded)}</td></tr>\`).join('')
        : '<tr><td colspan="3" class="empty">No interest accrued yet.</td></tr>';
      const repRows = (loan.repayments ?? []).length > 0
        ? loan.repayments.map((r) => \`<tr><td><span class="tag \${esc(r.source === 'collateral_seizure' ? 'collateral_seizure' : 'loan_repayment')}">\${esc(r.source.replace(/_/g, ' '))}</span></td><td class="num pos">\${fmtNum(r.amount)}</td><td class="num muted">\${fmtNum(r.appliedInterest)}</td><td class="num muted">\${fmtNum(r.appliedPrincipal)}</td><td class="num muted">\${fmtUtc(r.createdAt)}</td></tr>\`).join('')
        : '<tr><td colspan="5" class="empty">No repayments recorded yet.</td></tr>';

      content.innerHTML = \`
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="mini-stat"><div class="k">Original Principal</div><div class="v">\${fmtNum(loan.principal)}</div></div>
          <div class="mini-stat"><div class="k">Remaining Principal</div><div class="v">\${fmtNum(loan.remainingPrincipal)}</div></div>
          <div class="mini-stat"><div class="k">Accrued Interest</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(loan.accruedInterest)}</div></div>
          <div class="mini-stat"><div class="k">Current Payoff</div><div class="v \${loan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(loan.totalOwed)}</div></div>
        </div>
        <div class="metric-foot" style="margin-top:0;margin-bottom:12px;">
          <span>Deadline: <strong class="\${msLeft < 0 && loan.status !== 'repaid' ? 'neg' : ''}">\${esc(dueSummary)}</strong></span>
          <span>Collateral locked: <strong>\${fmtNum(loan.collateralRequired)}</strong></span>
          <span>Total repaid: <strong class="pos">\${fmtNum(loan.totalRepaid ?? 0)}</strong></span>
          <span>Est. 1h / 24h interest: <strong class="\${loan.status === 'defaulted' ? 'neg' : 'gold'}">+\${fmtNum(loan.nextHourInterest ?? 0)} / +\${fmtNum(loan.next24hInterest ?? loan.nextMidnightInterest ?? 0)}</strong></span>
        </div>
        \${(loan.status === 'active' || loan.status === 'defaulted') ? \`
          <div class="copy-row" style="margin-bottom:16px;">
            <div class="code">\${esc(repayPayload)}</div>
            <button type="button" class="btn ghost" id="copyRepayBtn">Copy Repay</button>
          </div>
        \` : ''}
        <div class="grid-2" style="margin-bottom:0;">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Interest Date (ET)</th><th>Rate</th><th class="num">Added</th></tr></thead>
              <tbody>\${intRows}</tbody>
            </table>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Payment</th><th class="num">Amount</th><th class="num">Interest</th><th class="num">Principal</th><th class="num">Time</th></tr></thead>
              <tbody>\${repRows}</tbody>
            </table>
          </div>
        </div>
      \`;

      const copyBtn = document.getElementById('copyRepayBtn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(repayPayload);
          copyBtn.textContent = 'Copied';
          setTimeout(() => { copyBtn.textContent = 'Copy Repay'; }, 1500);
        });
      }
      renderLoans();
    }

    function renderMyLoanActionPanel(d) {
      const card = document.getElementById('myLoanActionCard');
      const title = document.getElementById('myLoanActionTitle');
      const limitLabel = document.getElementById('myLoanLimitLabel');
      const body = document.getElementById('myLoanActionBody');
      if (!d.me) {
        card.classList.add('hidden');
        return;
      }
      card.classList.remove('hidden');

      const openLoan = d.me.openLoan;
      if (openLoan) {
        const cap = openLoan.depositRepayCapacity || {
          totalDeposits: d.me.account.total ?? 0,
          collateralLocked: d.me.account.collateralLocked ?? 0,
          unlockedDeposits: d.me.account.withdrawable ?? 0,
          totalOwed: openLoan.totalOwed,
          canPayFull: (d.me.account.total ?? 0) >= openLoan.totalOwed,
          maxAmount: Math.min(d.me.account.withdrawable ?? 0, openLoan.totalOwed),
        };
        if (!state.repaySource) {
          state.repaySource = !d.me.hasClodToken && cap.maxAmount > 0 ? 'deposits' : 'wallet';
        }
        const prevAmtInput = document.getElementById('repayLoanAmount');
        const activeFocus = document.activeElement && document.activeElement.id === 'repayLoanAmount';
        const preservedAmt = prevAmtInput && activeFocus ? prevAmtInput.value : null;

        title.textContent = 'My Active Loan (#' + openLoan.id + ')';
        limitLabel.textContent = 'Current payoff: ' + fmtNum(openLoan.totalOwed);
        const msLeft = new Date(openLoan.dueAt).getTime() - Date.now();
        const dueStr = msLeft >= 0 ? 'Due in ' + fmtDuration(msLeft) : 'Overdue by ' + fmtDuration(msLeft);
        const src = state.repaySource === 'deposits' ? 'deposits' : 'wallet';
        const defaultAmt = preservedAmt !== null
          ? preservedAmt
          : (src === 'deposits' ? Math.min(openLoan.totalOwed, cap.maxAmount || openLoan.totalOwed) : openLoan.totalOwed);

        const canRepayNow = src === 'deposits' ? cap.maxAmount > 0 : Boolean(d.me.hasClodToken);
        const canPayFullNow = src === 'deposits' ? Boolean(cap.canPayFull) : Boolean(d.me.hasClodToken);
        const buildHint = (mode) => {
          if (mode === 'deposits') {
            if (cap.canPayFull) {
              return cap.collateralLocked > 0
                ? 'Pay from GoonBank deposits (instant, no Clod token needed): ' + fmtNum(cap.totalDeposits) + ' available (includes ' + fmtNum(cap.collateralLocked) + ' collateral unlocked on full payoff).'
                : 'Pay from GoonBank deposits (instant, no Clod token needed): ' + fmtNum(cap.totalDeposits) + ' available.';
            }
            if (cap.collateralLocked > 0) {
              return 'Max partial payment from deposits: ' + fmtNum(cap.maxAmount) + ' (' + fmtNum(cap.collateralLocked) + ' locked as collateral — unlocked once full payoff of ' + fmtNum(openLoan.totalOwed) + ' is covered).';
            }
            return 'Available from GoonBank deposits: ' + fmtNum(cap.maxAmount) + ' of ' + fmtNum(openLoan.totalOwed) + ' owed.';
          }
          if (!d.me.hasClodToken) {
            return 'Save your personal Clod API token on Overview to repay from your Wallet (or switch to GoonBank deposits).';
          }
          const wb = d.me.account.clodWalletBalance;
          return 'Repay from your Clod wallet' + (typeof wb === 'number' ? ' (balance: ' + fmtNum(wb) + ')' : '') + '. Interest ticks continuously; Pay Full closes to 0.00 in one click.';
        };

        body.innerHTML = \`
          <div class="grid-4" style="margin-bottom:14px;">
            <div class="mini-stat"><div class="k">Remaining Principal</div><div class="v">\${fmtNum(openLoan.remainingPrincipal)}</div></div>
            <div class="mini-stat"><div class="k">Accrued Interest</div><div class="v \${openLoan.status === 'defaulted' ? 'neg' : 'gold'}">\${fmtNum(openLoan.accruedInterest)}</div></div>
            <div class="mini-stat"><div class="k">Locked Collateral</div><div class="v \${openLoan.collateralRequired > 0 ? 'gold' : 'muted'}">\${fmtNum(openLoan.collateralRequired)}</div></div>
            <div class="mini-stat"><div class="k">Deadline</div><div class="v \${msLeft < 0 ? 'neg' : ''}" style="font-size:0.9rem;">\${esc(dueStr)}</div></div>
          </div>
          <form id="repayLoanForm" class="action-row" style="flex-wrap:wrap;align-items:center;">
            <label for="repaySourceSelect" class="muted" style="font-size:12px;white-space:nowrap;">Pay from:</label>
            <select id="repaySourceSelect" class="select" style="min-width:170px;">
              <option value="wallet"\${src === 'wallet' ? ' selected' : ''}>Wallet</option>
              <option value="deposits"\${src === 'deposits' ? ' selected' : ''}>GoonBank deposits</option>
            </select>
            <input type="number" id="repayLoanAmount" class="input" min="0.01" step="any" value="\${defaultAmt}" placeholder="Repayment amount" required />
            <button type="submit" class="btn" id="repayLoanBtn" \${canRepayNow ? '' : 'disabled'}>Repay</button>
            <button type="button" class="btn" id="payFullLoanBtn" \${canPayFullNow ? '' : 'disabled'}>Pay Full</button>
            <button type="button" class="btn ghost" id="inspectMyLoanBtn">Full History</button>
          </form>
          <div id="loanActionFeedback" class="inline-status" style="margin-top:10px;"></div>
          <p id="repaySourceHint" class="muted" style="font-size:12px;margin-top:8px;">\${esc(buildHint(src))}</p>
        \`;

        if (activeFocus) {
          const inp = document.getElementById('repayLoanAmount');
          if (inp) inp.focus();
        }

        const srcSelect = document.getElementById('repaySourceSelect');
        srcSelect.addEventListener('change', () => {
          state.repaySource = srcSelect.value === 'deposits' ? 'deposits' : 'wallet';
          const isDep = state.repaySource === 'deposits';
          const repayBtn = document.getElementById('repayLoanBtn');
          const fullBtn = document.getElementById('payFullLoanBtn');
          const amtInput = document.getElementById('repayLoanAmount');
          repayBtn.disabled = isDep ? cap.maxAmount <= 0 : !d.me.hasClodToken;
          fullBtn.disabled = isDep ? !cap.canPayFull : !d.me.hasClodToken;
          amtInput.value = isDep ? String(Math.min(openLoan.totalOwed, cap.maxAmount || openLoan.totalOwed)) : String(openLoan.totalOwed);
          document.getElementById('repaySourceHint').textContent = buildHint(state.repaySource);
        });

        document.getElementById('inspectMyLoanBtn').addEventListener('click', () => {
          renderLoanDetailCard(openLoan, d.me.account, []);
        });

        document.getElementById('payFullLoanBtn').addEventListener('click', async () => {
          const btn = document.getElementById('payFullLoanBtn');
          const repayBtn = document.getElementById('repayLoanBtn');
          const mode = document.getElementById('repaySourceSelect').value === 'deposits' ? 'deposits' : 'wallet';
          btn.disabled = true;
          repayBtn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/repay', { payFull: true, source: mode });
            const msg = res.queued
              ? res.message
              : res.source === 'deposits'
                ? ('Paid off full loan balance of ' + fmtNum(res.amount) + ' from GoonBank deposits.')
                : ('Paid off full loan balance of ' + fmtNum(res.amount) + ' from Wallet (entry #' + res.entryId + ').');
            showInlineStatus('loanActionFeedback', msg, 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            const latestCap = state.data?.me?.openLoan?.depositRepayCapacity;
            const hasTok = Boolean(state.data?.me?.hasClodToken);
            if (mode === 'deposits') {
              btn.disabled = !latestCap?.canPayFull;
              repayBtn.disabled = !(latestCap && latestCap.maxAmount > 0);
            } else {
              btn.disabled = !hasTok;
              repayBtn.disabled = !hasTok;
            }
          }
        });

        document.getElementById('repayLoanForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('repayLoanBtn');
          const fullBtn = document.getElementById('payFullLoanBtn');
          const mode = document.getElementById('repaySourceSelect').value === 'deposits' ? 'deposits' : 'wallet';
          const amt = Number(document.getElementById('repayLoanAmount').value);
          btn.disabled = true;
          fullBtn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/repay', { amount: amt, source: mode });
            const msg = res.queued
              ? res.message
              : res.source === 'deposits'
                ? ('Applied ' + fmtNum(res.amount) + ' from GoonBank deposits toward your loan.')
                : ('Repayment of ' + fmtNum(res.amount) + ' submitted from Wallet (entry #' + res.entryId + ').');
            showInlineStatus('loanActionFeedback', msg, 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            const latestCap = state.data?.me?.openLoan?.depositRepayCapacity;
            const hasTok = Boolean(state.data?.me?.hasClodToken);
            if (mode === 'deposits') {
              fullBtn.disabled = !latestCap?.canPayFull;
              btn.disabled = !(latestCap && latestCap.maxAmount > 0);
            } else {
              fullBtn.disabled = !hasTok;
              btn.disabled = !hasTok;
            }
          }
        });
      } else {
        const clodOffline = d.clod.circuitState && d.clod.circuitState !== 'closed';
        title.textContent = 'Borrow from Treasury';
        limitLabel.textContent = clodOffline
          ? 'Paused during Clod outage'
          : 'Max borrowable: ' + fmtNum(d.me.account.maxBorrowable);
        body.innerHTML = \`
          <form id="borrowLoanForm" class="action-row" style="flex-wrap:wrap;">
            <input type="number" id="borrowLoanAmount" class="input" min="1" step="any" max="\${d.me.account.maxBorrowable}" placeholder="\${clodOffline ? 'Clod API offline — new loans paused' : 'Loan amount (max ' + fmtNum(d.me.account.maxBorrowable) + ')'}" \${clodOffline ? 'disabled' : 'required'} />
            <button type="submit" class="btn" id="borrowLoanBtn" \${!clodOffline && d.me.account.maxBorrowable > 0 ? '' : 'disabled'}>Borrow Now</button>
          </form>
          <div id="loanActionFeedback" class="inline-status" style="margin-top:10px;"></div>
          <p class="muted" style="font-size:12px;margin-top:8px;">\${clodOffline ? 'New loans automatically resume once Clod API recovers. Withdrawals, deposits, and repayments still auto-queue.' : 'Instant disbursement to your Clod wallet at your current GoonScore rate.'}</p>
        \`;

        document.getElementById('borrowLoanForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('borrowLoanBtn');
          const amt = Number(document.getElementById('borrowLoanAmount').value);
          btn.disabled = true;
          try {
            const res = await apiMutate('POST', '/api/actions/borrow', { amount: amt });
            showInlineStatus('loanActionFeedback', 'Loan #' + res.loan.id + ' for ' + fmtNum(amt) + ' disbursed to your Clod wallet.', 'ok');
            await load();
          } catch (err) {
            showInlineStatus('loanActionFeedback', err.message, 'error');
          } finally {
            btn.disabled = false;
          }
        });
      }
    }

    async function inspectLoanById(loanId) {
      try {
        const res = await fetch('/api/loans/' + encodeURIComponent(loanId), { cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json();
        renderLoanDetailCard(payload.loan, payload.borrowerBalance, []);
      } catch {}
    }

    async function inspectAccount(query) {
      const trimmed = query.trim();
      if (!trimmed) return;
      try {
        const res = await fetch('/api/accounts/' + encodeURIComponent(trimmed), { cache: 'no-store' });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Account lookup failed', 'error');
          return;
        }
        const payload = await res.json();
        renderLoanDetailCard(payload.openLoan, payload.account, payload.loans);
      } catch {}
    }

    function updateCalculator() {
      const lt = state.data?.config?.loans ?? {
        dailyRateBps: 1200,
        defaultDailyRateBps: 10000,
        termDays: 7,
        uncollateralizedCap: 50000,
        collateralMultiplier: 5,
        poolUtilizationCap: 0.75,
      };
      const tiers = getLoanTiers();
      const selectedTierId = document.getElementById('calcTier').value || 'standard';
      const tier = tiers.find((t) => t.id === selectedTierId) || tiers.find((t) => t.id === 'standard') || tiers[0];

      const availPool = state.data?.loanPool?.availableLoanPool ?? 1500000;
      const amt = Math.max(0, Number(document.getElementById('calcAmount').value) || 0);
      const dep = Math.max(0, Number(document.getElementById('calcDeposits').value) || 0);
      const days = Math.min(10, Math.max(1, Number(document.getElementById('calcDays').value) || 7));

      const personalCap = Math.max(tier.uncollateralizedCap, dep * tier.collateralMultiplier);
      const effectiveMax = Math.min(personalCap, availPool);
      const collateralReq = amt <= tier.uncollateralizedCap
        ? 0
        : Math.ceil((amt / tier.collateralMultiplier) * 100) / 100;

      document.getElementById('calcTierMeta').textContent =
        tier.minScore + '–' + tier.maxScore + ' · ' + (tier.dailyRateBps / 100) + '%/day · ' + tier.collateralMultiplier + '×';
      document.getElementById('calcDepositsLabel').textContent =
        'Your GoonBank Deposits (for ' + tier.collateralMultiplier + '× collateral tier)';
      document.getElementById('calcDaysLabel').textContent = String(days);
      document.getElementById('calcRateLabel').textContent =
        days > lt.termDays ? (lt.defaultDailyRateBps / 100) + '% / day (default penalty · continuous)' : (tier.dailyRateBps / 100) + '% / day (continuous)';
      document.getElementById('calcMaxHint').textContent = 'Max: ' + fmtNum(effectiveMax);

      const elig = document.getElementById('calcEligibility');
      if (amt <= 0) {
        elig.className = 'tag rejected';
        elig.textContent = 'Enter amount';
      } else if (tier.uncollateralizedCap <= 0 && dep <= 0) {
        elig.className = 'tag rejected';
        elig.textContent = 'Requires deposits (no uncollateralized loans in ' + tier.minScore + '–' + tier.maxScore + ')';
      } else if (amt > personalCap) {
        elig.className = 'tag rejected';
        elig.textContent = 'Exceeds ' + tier.name + ' cap (' + fmtNum(personalCap) + ')';
      } else if (amt > availPool) {
        elig.className = 'tag rejected';
        elig.textContent = 'Exceeds 75% pool cap (' + fmtNum(availPool) + ')';
      } else if (collateralReq > 0) {
        elig.className = 'tag active';
        elig.textContent = 'Collateralized (' + fmtNum(collateralReq) + ' locked)';
      } else {
        elig.className = 'tag credited';
        elig.textContent = 'Eligible (uncollateralized)';
      }

      let owedUnits = Math.round(amt * 100);
      const rows = [];
      let chosenTotal = owedUnits;
      for (let d = 1; d <= 10; d++) {
        const isDef = d > lt.termDays;
        const rateBps = isDef ? lt.defaultDailyRateBps : tier.dailyRateBps;
        const addUnits = owedUnits > 0 ? Math.max(1, Math.round((owedUnits * rateBps) / 10000)) : 0;
        owedUnits += addUnits;
        if (d === days) chosenTotal = owedUnits;
        rows.push(\`
          <tr class="\${d === days ? 'selected-row' : ''} \${isDef ? 'default-row' : ''}">
            <td class="mono">Day \${d}\${d === lt.termDays ? ' (due)' : isDef ? ' (default)' : ''}</td>
            <td class="mono muted">\${rateBps / 100}%</td>
            <td class="num \${isDef ? 'neg' : 'gold'}">+\${fmtNum(addUnits / 100)}</td>
            <td class="num"><strong>\${fmtNum(owedUnits / 100)}</strong></td>
          </tr>
        \`);
      }

      const totalClod = chosenTotal / 100;
      const interestClod = Math.max(0, totalClod - amt);
      document.getElementById('calcTotal').textContent = fmtNum(totalClod);
      document.getElementById('calcInterest').textContent = fmtNum(interestClod);
      document.getElementById('calcCollateral').textContent = fmtNum(collateralReq);
      document.getElementById('calcScheduleBody').innerHTML = rows.join('');

      const bankRef = state.data
        ? JSON.stringify({ name: state.data.config.bankWalletName, owner: state.data.config.bankClodOwner })
        : '{"name":"goonbank","owner":"673358575506292746"}';
      document.getElementById('calcRequestCmd').textContent =
        'POST /request {"from":' + bankRef + ',"to":{"name":"wallet","owner":"<user_id>"},"amount":' + amt + ',"memo":"LOAN"}';
    }

${ACTIVITY_CLIENT_SCRIPT}

${FED_CLIENT_SCRIPT}

${BONDS_CLIENT_SCRIPT}

    function renderAuthState(d) {
      const authArea = document.getElementById('authArea');
      const auth = d.auth;
      const isAuthed = auth.authenticated && auth.user;
      const isAdmin = Boolean(auth.user?.isAdmin);
      const gated = auth.enabled && !isAuthed;

      if (isAuthed) {
        const avatarHtml = auth.user.avatar
          ? '<img class="avatar" src="' + esc(auth.user.avatar) + '" alt="" />'
          : '';
        const adminBadge = isAdmin ? '<span class="tag interest">admin</span>' : '';
        authArea.innerHTML = \`
          <div class="user-chip">
            \${avatarHtml}
            <span>\${esc(auth.user.username)}</span>
            \${adminBadge}
            <a href="/auth/logout" class="btn ghost" style="padding:4px 9px;font-size:11px;">Log out</a>
          </div>
        \`;
      } else if (auth.enabled) {
        authArea.innerHTML = '<a href="/auth/discord" class="btn discord">Sign in with Discord</a>';
      } else {
        authArea.innerHTML = '';
      }

      // Toggle privacy gates vs member/admin views
      document.getElementById('overviewAuthGate').classList.toggle('hidden', !gated);
      document.getElementById('myAccountCard').classList.toggle('hidden', !isAuthed);
      document.getElementById('adminDepositorsCard').classList.toggle('hidden', !(isAdmin || !auth.enabled));

      document.getElementById('loansAuthGate').classList.toggle('hidden', !gated);
      document.getElementById('loansTableCard').classList.toggle('hidden', gated);
      document.getElementById('loanLookupForm').classList.toggle('hidden', !(isAdmin || !auth.enabled));
      document.getElementById('loansTableTitle').textContent = isAdmin || !auth.enabled ? 'All Loans' : 'My Loans';

      document.getElementById('activityAuthGate').classList.toggle('hidden', !gated);
      document.getElementById('activityTableCard').classList.toggle('hidden', gated);
      document.getElementById('activityTitle').textContent = isAdmin || !auth.enabled ? 'All Transactions' : 'My Transactions';

      if (isAuthed && d.me) {
        const displayUser = d.me.account.displayName || auth.user.username;
        const walletTag = 'wallet@' + displayUser;
        const walletBalText = d.me.account.clodWalletBalance !== null && d.me.account.clodWalletBalance !== undefined
          ? fmtNum(d.me.account.clodWalletBalance)
          : '—';

        const gs = d.me.account.goonScore;
        const badgeEl = document.getElementById('myGoonScoreBadge');
        if (gs && gs.tier) {
          badgeEl.textContent = 'GoonScore ' + gs.score + ' · ' + gs.tier.name;
          badgeEl.className = 'score-badge ' + gs.tier.id;
        } else {
          badgeEl.textContent = 'GoonScore 500 · Standard';
          badgeEl.className = 'score-badge';
        }

        document.getElementById('myAccountTitle').textContent = 'My Account · ' + displayUser;
        const extraLock = d.me.account.crossCollateralLocked > 0
          ? ' · XC pledged: ' + fmtNum(d.me.account.crossCollateralLocked)
          : '';
        const bondsNote = d.me.account.activeBondsPrincipal > 0
          ? ' · Bonds: ' + fmtNum(d.me.account.activeBondsPrincipal)
          : '';
        document.getElementById('myWithdrawableLabel').textContent = 'Withdrawable: ' + fmtNum(d.me.account.withdrawable) + extraLock + bondsNote;
        document.getElementById('meTotal').textContent = fmtNum(d.me.account.total);
        document.getElementById('meClodWalletLabel').textContent = walletTag;
        document.getElementById('meClodWallet').textContent = walletBalText;
        document.getElementById('meEligible').textContent = fmtNum(d.me.account.eligible);
        document.getElementById('meLocked').textContent = fmtNum(d.me.account.locked);
        document.getElementById('meLoanOwed').textContent = fmtNum(d.me.account.activeLoanOwed);

        const hasToken = d.me.hasClodToken;
        document.getElementById('depositBtn').disabled = !hasToken;
        document.getElementById('depositTokenHint').textContent = hasToken
          ? walletTag + ': ' + walletBalText
          : 'Save Clod token below';
        const tokenStatusEl = document.getElementById('tokenStatusText');
        if (hasToken) {
          tokenStatusEl.textContent = 'Personal Clod token saved (' + (d.me.clodUsername || auth.user.username) + ', AES-256-GCM encrypted).';
        } else {
          tokenStatusEl.innerHTML = 'Get your token at <a class="doc-link" href="https://clod.boratto.ca/" target="_blank" rel="noopener noreferrer">clod.boratto.ca</a> → click "show my ledger token" (stored AES-256-GCM encrypted).';
        }
        document.getElementById('saveTokenForm').classList.toggle('hidden', hasToken);
        document.getElementById('savedTokenActions').classList.toggle('hidden', !hasToken);
        if (!hasToken) {
          state.tokenRevealed = false;
          document.getElementById('tokenRevealBox').classList.add('hidden');
          document.getElementById('revealedTokenCode').textContent = '';
          document.getElementById('viewTokenBtn').textContent = 'View Token';
        }

        if (!state.builderSyncedOnce) {
          document.getElementById('builderOwner').value = auth.user.discordId;
          document.getElementById('builderOwnerHint').textContent = 'Filled from Discord (' + auth.user.username + ')';
          state.builderSyncedOnce = true;
        }
      }

      if (!state.calcDepositsEdited) {
        document.getElementById('calcDeposits').value = (isAuthed && d.me)
          ? String(d.me.account.total || 0)
          : '0';
      }

      renderMyLoanActionPanel(d);
    }

    function updateCommandBuilder() {
      const bank = state.data
        ? { name: state.data.config.bankWalletName, owner: state.data.config.bankClodOwner }
        : { name: 'goonbank', owner: '673358575506292746' };
      const baseUrl = state.data?.config?.clodApiBaseUrl || 'https://clod.boratto.ca';
      const userId = document.getElementById('builderOwner').value.trim() || state.data?.auth?.user?.discordId || '<user_id>';
      const rawAmt = Number(document.getElementById('builderAmount').value);
      const amount = Number.isFinite(rawAmt) && rawAmt > 0 ? Math.round(rawAmt * 100) / 100 : 100;
      const extraMemo = document.getElementById('builderMemo').value.trim();

      const me = state.data?.me;
      const quickBtn = document.getElementById('builderQuickFill');
      let quickVal = null;
      let quickLabel = '';
      if (me) {
        if (state.builderAction === 'withdraw' && me.account.withdrawable > 0) {
          quickVal = me.account.withdrawable;
          quickLabel = 'Max withdraw (' + fmtNum(quickVal) + ')';
        } else if (state.builderAction === 'loan' && me.account.maxBorrowable > 0) {
          quickVal = me.account.maxBorrowable;
          quickLabel = 'Max borrow (' + fmtNum(quickVal) + ')';
        } else if (state.builderAction === 'repay' && me.openLoan?.totalOwed > 0) {
          quickVal = me.openLoan.totalOwed;
          quickLabel = 'Exact payoff (' + fmtNum(quickVal) + ')';
        }
      }
      if (quickVal !== null) {
        quickBtn.textContent = quickLabel;
        quickBtn.dataset.fillAmt = String(quickVal);
        quickBtn.classList.remove('hidden');
      } else {
        quickBtn.classList.add('hidden');
      }

      let endpoint = '/send';
      let payload;
      let note = '';

      if (state.builderAction === 'deposit') {
        endpoint = '/send';
        payload = { from: { name: 'wallet', owner: userId }, to: bank, amount, memo: extraMemo || 'deposit' };
        note = 'Sends from your Clod wallet into GoonBank. Earns 1%/day compounding after 24h lockup.';
      } else if (state.builderAction === 'withdraw') {
        endpoint = '/request';
        payload = { from: bank, to: { name: 'wallet', owner: userId }, amount };
        if (extraMemo) payload.memo = extraMemo;
        note = 'Requests withdrawal from GoonBank to your Clod wallet. Auto-paid within 10s if unlocked balance covers it.';
      } else if (state.builderAction === 'loan') {
        endpoint = '/request';
        payload = { from: bank, to: { name: 'wallet', owner: userId }, amount, memo: extraMemo ? ('LOAN ' + extraMemo) : 'LOAN' };
        note = 'Requests a 7-day loan at your GoonScore tier rate (100%/day if unpaid after 7d). Auto-approved within tier & 75% pool caps.';
      } else if (state.builderAction === 'repay') {
        endpoint = '/send';
        payload = { from: { name: 'wallet', owner: userId }, to: bank, amount, memo: extraMemo ? ('REPAY ' + extraMemo) : 'REPAY' };
        note = 'Applies toward accrued loan interest first, then principal. Overpayment credits to your savings balance.';
      } else {
        endpoint = '/send';
        payload = { from: { name: 'wallet', owner: userId }, to: bank, amount, memo: extraMemo ? ('SEED ' + extraMemo) : 'SEED' };
        note = 'Funds bank reserves & loan pool without creating a customer deposit liability.';
      }

      const jsonStr = JSON.stringify(payload);
      const output = state.builderFormat === 'curl'
        ? "curl -X POST '" + baseUrl + endpoint + "' -H 'Authorization: Bearer <YOUR_CLOD_TOKEN>' -H 'Content-Type: application/json' -d '" + jsonStr + "'"
        : 'POST ' + endpoint + ' ' + jsonStr;

      document.getElementById('builderOutput').textContent = output;
      document.getElementById('builderNote').textContent = note;
    }

    function render(d) {
      state.data = d;
      state.nextInterestIso = d.nextInterestRunIso;

      const walletName = d.clod.walletDisplay || (d.config.bankWalletName + '@' + d.config.bankClodOwner);
      const dot = document.getElementById('statusDot');
      const alertBox = document.getElementById('alertBox');
      const urlErr = new URLSearchParams(window.location.search).get('auth_error');

      alertBox.className = 'alert';
      if (urlErr && AUTH_ERRORS[urlErr]) {
        alertBox.textContent = AUTH_ERRORS[urlErr];
        alertBox.classList.add('show', 'danger');
      } else if (!d.clod.configured) {
        dot.className = 'dot warn';
        alertBox.textContent = 'CLOD_API_TOKEN is not configured.';
        alertBox.classList.add('show');
      } else if (d.clod.circuitState && d.clod.circuitState !== 'closed') {
        dot.className = 'dot warn';
        const synced = d.clod.lastFetchedAt ? ' · showing cached snapshot from ' + fmtUtc(d.clod.lastFetchedAt) : '';
        alertBox.textContent = 'Clod API is currently offline (auto-retrying)' + synced + '. Withdrawals, deposits, and repayments auto-queue; loan defaults are paused.';
        alertBox.classList.add('show');
      } else if (!d.clod.connected && !d.clod.lastFetchedAt) {
        dot.className = 'dot warn';
        alertBox.textContent = 'Connecting to Clod Ledger API...';
        alertBox.classList.add('show');
      } else if (!d.clod.walletFound) {
        dot.className = 'dot warn';
        alertBox.textContent = 'Connected to Clod — waiting for ' + walletName + ' to receive its first transfer.';
        alertBox.classList.add('show');
      } else if (d.clod.vaultBalance !== null && d.clod.vaultBalance < d.liabilities.total) {
        dot.className = 'dot err';
        alertBox.textContent = 'Reserve warning: vault balance is below total user deposits.';
        alertBox.classList.add('show', 'danger');
      } else {
        dot.className = 'dot live';
      }

      if (d.clod.connected && d.clod.walletFound && !(d.clod.vaultBalance < d.liabilities.total)) {
        dot.className = 'dot live';
      }

      // Queued actions list inside My Account (only shown when actively queued actions exist)
      const qBox = document.getElementById('queuedActionsBox');
      const qBody = document.getElementById('queuedActionsBody');
      const visibleQueue = (d.queuedActions ?? []).filter((q) => q.status === 'queued');
      if (d.me && visibleQueue.length > 0) {
        qBox.classList.remove('hidden');
        qBody.innerHTML = visibleQueue.map((q) => \`
          <tr>
            <td><span class="tag \${esc(q.actionType === 'withdraw' ? 'withdrawal' : q.actionType === 'repay' ? 'loan_repayment' : 'deposit')}">\${esc(q.actionType)}</span></td>
            <td class="num">\${fmtNum(q.amount)}</td>
            <td><span class="tag pending" title="\${esc(q.lastError || '')}">queued</span></td>
            <td class="num muted">\${fmtUtc(q.createdAt)}</td>
            <td class="num"><button type="button" class="btn ghost cancel-queue-btn" data-qid="\${esc(q.id)}" style="padding:3px 8px;font-size:11px;">Cancel</button></td>
          </tr>
        \`).join('');
      } else {
        qBox.classList.add('hidden');
      }

      // Aggregate Bank KPIs
      document.getElementById('vaultName').textContent = walletName;
      document.getElementById('kpiVault').textContent = d.clod.vaultBalance !== null ? fmtNum(d.clod.vaultBalance) : '—';
      document.getElementById('kpiSeeded').textContent = fmtNum(d.counters.treasurySeededTotal);

      const reserveEl = document.getElementById('kpiReserve');
      if (d.clod.vaultBalance !== null) {
        const net = d.clod.vaultBalance - d.liabilities.total;
        reserveEl.textContent = (net < 0 ? '−' : '') + fmtNum(Math.abs(net));
        reserveEl.className = net < 0 ? 'neg' : '';
      } else {
        reserveEl.textContent = '—';
        reserveEl.className = '';
      }

      document.getElementById('kpiDeposits').textContent = fmtNum(d.liabilities.total);
      document.getElementById('kpiDepositorCount').textContent =
        d.liabilities.activeAccounts + (d.liabilities.activeAccounts === 1 ? ' account' : ' accounts');
      document.getElementById('kpiEligible').textContent = fmtNum(d.liabilities.eligible);
      document.getElementById('kpiLocked').textContent = fmtNum(d.liabilities.locked);

      const fedRateBps = d.fed?.baseDailyRateBps ?? 100;
      const fedStance = d.fed?.stance ? (' · ' + d.fed.stance) : '';
      const intHeadEl = document.getElementById('kpiInterestHeading');
      if (intHeadEl) {
        intHeadEl.textContent = 'Next Interest Payment (' + (fedRateBps / 100).toFixed(2) + '% / day · Federal Reserve' + fedStance + ')';
      }
      document.getElementById('kpiNextPayout').textContent = '+' + fmtNum(d.estNextTotalInterest ?? 0);
      document.getElementById('kpiTotalInterest').textContent = fmtNum(d.counters.cumulativeInterestPaid);
      const activeBondsEl = document.getElementById('kpiActiveBonds');
      if (activeBondsEl) {
        activeBondsEl.textContent = fmtNum(d.bondMarket?.activePrincipal ?? 0);
      }
      document.getElementById('kpiLastRun').textContent = d.interestRuns[0] ? d.interestRuns[0].run_date : 'none';

      // Loan Pool Metrics
      const lp = d.loanPool;
      const lt = d.config.loans;
      document.getElementById('kpiLoansOut').textContent = fmtNum(lp.totalOutstanding);
      document.getElementById('kpiLoansAvail').textContent = fmtNum(lp.availableLoanPool);
      document.getElementById('kpiLoansActive').textContent = String(lp.activeLoansCount);
      document.getElementById('kpiLoansDefault').textContent = String(lp.defaultedLoansCount);

      document.getElementById('loanAvail').textContent = fmtNum(lp.availableLoanPool);
      document.getElementById('loanCap').textContent = fmtNum(lp.globalLoanCap);
      document.getElementById('loanOut').textContent = fmtNum(lp.totalOutstanding);
      document.getElementById('loanUtil').textContent = lp.utilizationPct + '%';
      document.getElementById('loanPool').textContent = fmtNum(lp.totalLoanPool);
      document.getElementById('loanActiveCnt').textContent = String(lp.activeLoansCount);
      document.getElementById('loanDefaultCnt').textContent = String(lp.defaultedLoansCount);

      // GoonScore & Credit Tiers + Loan Rules cards
      const tiers = getLoanTiers();
      const gs = d.me?.account?.goonScore || null;
      const activeTierId = gs?.tier?.id || 'standard';
      const activeTier = tiers.find((t) => t.id === activeTierId) || tiers.find((t) => t.id === 'standard') || tiers[0];
      const scoreVal = gs ? gs.score : 500;
      const minScore = gs ? gs.minScore : 300;
      const maxScore = gs ? gs.maxScore : 900;
      const scorePct = Math.max(0, Math.min(100, ((scoreVal - minScore) / Math.max(1, maxScore - minScore)) * 100));

      document.getElementById('myLoanScoreLabel').textContent = gs && gs.tier
        ? gs.score + ' · ' + gs.tier.name
        : 'Starts at 500 · Standard';
      const scoreBarFillEl = document.getElementById('scoreBarFill');
      scoreBarFillEl.style.width = scorePct.toFixed(1) + '%';
      scoreBarFillEl.className = 'score-bar-fill ' + activeTierId;
      const guideLink = '<a class="doc-link" href="/guide" data-route="/guide">Guide</a>';
      document.getElementById('myLoanScoreNote').innerHTML = gs
        ? (gs.nextTier
          ? esc(gs.score + ' / ' + gs.maxScore + ' · ' + gs.nextTier.pointsNeeded + ' pts to ' + gs.nextTier.name) + ' · See ' + guideLink + ' for full loan terms'
          : esc(gs.score + ' / ' + gs.maxScore + ' · Top tier unlocked') + ' · See ' + guideLink + ' for full loan terms')
        : 'Starts at 500 · Sign in for your score · See ' + guideLink + ' for full loan terms';

      document.getElementById('loanTiersList').innerHTML = tiers.map((t) => {
        const isCur = t.id === activeTierId;
        const range = t.minScore + '–' + t.maxScore;
        const rateStr = (t.dailyRateBps / 100) + '%';
        const multStr = t.collateralMultiplier + '×';
        const uncolStr = t.uncollateralizedCap > 0 ? fmtNum(t.uncollateralizedCap) : 'None';
        return (
          '<tr class="' + (isCur ? 'is-current' : '') + '">' +
            '<td class="mono muted">' + esc(range) + '</td>' +
            '<td>' + esc(t.name) + '</td>' +
            '<td class="num ' + (isCur ? 'gold' : '') + '">' + esc(rateStr) + '</td>' +
            '<td class="num">' + esc(multStr) + '</td>' +
            '<td class="num ' + (t.uncollateralizedCap > 0 ? '' : 'muted') + '">' + esc(uncolStr) + '</td>' +
          '</tr>'
        );
      }).join('');

      document.getElementById('termsCardHeading').textContent = gs ? 'Your Loan Interest & Limits' : 'Standard Loan Interest & Limits';
      const termsTagEl = document.getElementById('termsTierTag');
      termsTagEl.textContent = activeTier.name + (gs ? ' · ' + gs.score : '');
      termsTagEl.className = 'tag ' + (activeTierId === 'restricted' ? 'defaulted' : activeTierId === 'prime' ? 'credited' : activeTierId === 'apex' ? 'interest' : 'active');
      document.getElementById('termActiveRate').textContent = (activeTier.dailyRateBps / 100) + '% / day';
      document.getElementById('termActiveRate').className = 'metric-val sm ' + (activeTierId === 'restricted' ? 'neg' : activeTierId === 'apex' || activeTierId === 'prime' ? 'pos' : 'gold');
      document.getElementById('termWindow').textContent = (gs ? 'Your ' + activeTier.name + ' rate' : 'Standard continuous rate') + ' · ' + lt.termDays + 'd term';
      document.getElementById('termDefault').textContent = (lt.defaultDailyRateBps / 100) + '% / day';
      document.getElementById('termDefaultSub').textContent = 'After ' + lt.termDays + 'd unpaid · default penalty';
      document.getElementById('termMult').textContent = activeTier.collateralMultiplier + '× deposits';
      document.getElementById('termUncol').textContent = activeTier.uncollateralizedCap > 0 ? fmtNum(activeTier.uncollateralizedCap) : 'None';
      document.getElementById('termUncol').className = 'v ' + (activeTier.uncollateralizedCap > 0 ? 'gold' : 'neg');

      const calcTierEl = document.getElementById('calcTier');
      const prevCalcTier = calcTierEl.value || 'standard';
      calcTierEl.innerHTML = tiers.map((t) => {
        const label = t.name + ' (' + t.minScore + '–' + t.maxScore + ' · ' + (t.dailyRateBps / 100) + '% · ' + t.collateralMultiplier + '× · ' + fmtCompactCap(t.uncollateralizedCap) + ')';
        return '<option value="' + esc(t.id) + '">' + esc(label) + '</option>';
      }).join('');
      calcTierEl.value = state.calcTierEdited ? prevCalcTier : activeTierId;

      const runsBody = document.getElementById('interestRunsBody');
      if (!d.interestRuns || d.interestRuns.length === 0) {
        runsBody.innerHTML = '<tr><td colspan="4" class="empty">No interest runs yet.</td></tr>';
      } else {
        runsBody.innerHTML = d.interestRuns.map((r) => \`
          <tr>
            <td class="mono">\${esc(r.run_date)}</td>
            <td class="num muted">\${((r.rate_bps ?? 100) / 100).toFixed(2)}%/d</td>
            <td class="num gold">+\${fmtNum(r.total_paid)}</td>
            <td class="num muted">\${fmtUtc(r.executed_at)}</td>
          </tr>
        \`).join('');
      }

      document.getElementById('docVault').textContent = walletName;

      renderAuthState(d);
      renderAccounts();
      renderLoans();
      void loadFed();
      void loadActivity();
      void loadResearch();
      updateCalculator();
      updateCommandBuilder();
      updateCountdown();
    }

    async function load() {
      try {
        const res = await fetch('/api/overview', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        render(await res.json());
      } catch {
        document.getElementById('statusDot').className = 'dot err';
      }
    }

    // Event bindings
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[data-route]');
      if (!link) return;
      e.preventDefault();
      setRoute(link.dataset.route, true);
    });

    window.addEventListener('popstate', () => setRoute(window.location.pathname, false));

    document.getElementById('accountSearch').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderAccounts();
    });

    bindActivityEvents();

    document.getElementById('saveTokenForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('clodTokenInput');
      const btn = document.getElementById('saveTokenBtn');
      const token = input.value.trim();
      if (!token) return;
      btn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/me/clod-token', { token });
        input.value = '';
        showInlineStatus('tokenFeedback', 'Clod API token verified & encrypted for ' + res.clodUsername + '.', 'ok');
        await load();
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('viewTokenBtn').addEventListener('click', async () => {
      const box = document.getElementById('tokenRevealBox');
      const code = document.getElementById('revealedTokenCode');
      const btn = document.getElementById('viewTokenBtn');
      if (state.tokenRevealed) {
        state.tokenRevealed = false;
        box.classList.add('hidden');
        code.textContent = '';
        btn.textContent = 'View Token';
        return;
      }
      btn.disabled = true;
      try {
        const res = await apiMutate('POST', '/api/me/clod-token/reveal');
        state.tokenRevealed = true;
        code.textContent = res.token;
        box.classList.remove('hidden');
        btn.textContent = 'Hide Token';
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('copyRevealedTokenBtn').addEventListener('click', () => {
      const txt = document.getElementById('revealedTokenCode').textContent;
      if (!txt) return;
      navigator.clipboard?.writeText(txt);
      const b = document.getElementById('copyRevealedTokenBtn');
      b.textContent = 'Copied';
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });

    document.getElementById('removeTokenBtn').addEventListener('click', async () => {
      try {
        await apiMutate('DELETE', '/api/me/clod-token');
        state.tokenRevealed = false;
        document.getElementById('tokenRevealBox').classList.add('hidden');
        document.getElementById('revealedTokenCode').textContent = '';
        showInlineStatus('tokenFeedback', 'Personal Clod token removed.', 'ok');
        await load();
      } catch (err) {
        showInlineStatus('tokenFeedback', err.message, 'error');
      }
    });

    // Global data-copy-target handler for Guide & Builder copy buttons
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-copy-target]');
      if (!btn) return;
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      navigator.clipboard?.writeText(target.textContent || '');
      const prev = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = prev; }, 1500);
    });

    document.getElementById('builderActionTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      state.builderAction = btn.dataset.bact;
      document.querySelectorAll('#builderActionTabs .tab').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      if (state.builderAction === 'repay' && state.data?.me?.openLoan?.totalOwed) {
        document.getElementById('builderAmount').value = String(state.data.me.openLoan.totalOwed);
      }
      updateCommandBuilder();
    });

    document.getElementById('builderFormatTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      state.builderFormat = btn.dataset.bfmt;
      document.querySelectorAll('#builderFormatTabs .tab').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      updateCommandBuilder();
    });

    ['builderAmount', 'builderOwner', 'builderMemo'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateCommandBuilder);
    });

    document.getElementById('builderQuickFill').addEventListener('click', (e) => {
      const amt = e.currentTarget.dataset.fillAmt;
      if (amt) {
        document.getElementById('builderAmount').value = amt;
        updateCommandBuilder();
      }
    });

    document.getElementById('depositForm').addEventListener('submit', async (e) => {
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
      } finally {
        btn.disabled = !state.data?.me?.hasClodToken;
      }
    });

    document.getElementById('withdrawForm').addEventListener('submit', async (e) => {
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

    document.getElementById('queuedActionsBox').addEventListener('click', async (e) => {
      const btn = e.target.closest('.cancel-queue-btn');
      if (!btn) return;
      btn.disabled = true;
      try {
        await apiMutate('DELETE', '/api/actions/queue/' + encodeURIComponent(btn.dataset.qid));
        showToast('Queued action cancelled.');
        await load();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });

    document.getElementById('loanLookupForm').addEventListener('submit', (e) => {
      e.preventDefault();
      void inspectAccount(document.getElementById('loanLookupInput').value);
    });

    document.getElementById('closeDetailBtn').addEventListener('click', closeLoanDetailModal);

    document.getElementById('loanDetailModal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        closeLoanDetailModal();
        return;
      }
      const row = e.target.closest('tr[data-loan-id]');
      if (row) {
        void inspectLoanById(row.dataset.loanId);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLoanDetailModal();
    });

    document.getElementById('page-loans').addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-loan-id]');
      if (!row) return;
      void inspectLoanById(row.dataset.loanId);
    });

    document.getElementById('calcTier').addEventListener('change', () => {
      state.calcTierEdited = true;
      updateCalculator();
    });
    document.getElementById('calcDeposits').addEventListener('input', () => {
      state.calcDepositsEdited = true;
      updateCalculator();
    });
    ['calcAmount', 'calcDays'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateCalculator);
    });

    document.querySelectorAll('.calc-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('calcAmount').value = btn.dataset.amt;
        updateCalculator();
      });
    });

    document.getElementById('copyCalcCmd').addEventListener('click', () => {
      const txt = document.getElementById('calcRequestCmd').textContent;
      navigator.clipboard?.writeText(txt);
      const b = document.getElementById('copyCalcCmd');
      b.textContent = 'Copied';
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });

    setRoute(window.location.pathname, false);
    updateCalculator();
    updateCommandBuilder();
    void load().then(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('loan')) {
        setRoute('/loans', false);
        void inspectLoanById(params.get('loan'));
      } else if (params.get('account')) {
        setRoute('/loans', false);
        document.getElementById('loanLookupInput').value = params.get('account');
        void inspectAccount(params.get('account'));
      }
    });
    setInterval(load, 10_000);
    setInterval(updateCountdown, 1_000);
  </script>
</body>
</html>`;
}
