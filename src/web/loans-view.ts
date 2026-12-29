export const LOANS_SUBPAGE_HTML = `      <!-- SUBPAGE: LOANS (/account/loans) -->
      <div id="sub-loans" class="account-subpage stack">
        <!-- 1-Click Borrow or Active Loan Repay -->
        <section id="myLoanActionCard" class="card highlight">
          <div class="section-head">
            <h2 class="section-title" id="myLoanActionTitle">Borrow from Treasury</h2>
            <span class="mono gold" id="myLoanLimitLabel">Max borrowable · 0 CC</span>
          </div>
          <div id="myLoanActionBody"></div>
        </section>

        <!-- Merged Credit Profile Card -->
        <section class="card">
          <div class="metric-label" style="align-items:baseline;margin-bottom:8px;">
            <span class="score-brand">Goon<em>Score</em><sup class="tm">™</sup></span>
            <span class="mono gold" id="myLoanScoreLabel">500 · Standard</span>
          </div>
          <div class="score-bar-track" style="height:10px;border-radius:999px;">
            <div class="score-bar-fill" id="scoreBarFill" style="width:33.3%;border-radius:999px;"></div>
          </div>
          <div class="rate-sub" id="myLoanScoreNote" style="margin-top:8px;margin-bottom:16px;">Starts at 500 · resets 12:00 AM ET · See <a class="doc-link" href="/guide" data-route="/guide">Guide</a></div>

          <div class="loan-terms-grid" style="margin-bottom:12px;">
            <div class="loan-term-cell">
              <div class="k">Your Rate</div>
              <div class="v gold" id="termActiveRate">12.00% / day</div>
              <div class="muted" style="font-size:11px;margin-top:3px;" id="termWindow">Locked 7d</div>
            </div>
            <div class="loan-term-cell">
              <div class="k">Max Borrowable</div>
              <div class="v gold" id="termMaxBorrow">0 CC</div>
              <div class="muted" style="font-size:11px;margin-top:3px;" id="loanPoolSummaryLabel">Collateral-adjusted</div>
            </div>
            <div class="loan-term-cell">
              <div class="k">Deposit Multiplier</div>
              <div class="v" id="termMult">5× deposits</div>
            </div>
            <div class="loan-term-cell">
              <div class="k">Uncollateralized Cap</div>
              <div class="v" id="termUncol">0</div>
            </div>
          </div>

          <p class="muted" id="termDefaultRule" style="font-size:12px;margin-bottom:12px;">7-day term · Overdue loans accrue 100%/day and seize locked collateral · 1 open loan per user.</p>

          <details class="acct-drawer">
            <summary class="acct-drawer-summary">
              <span>View all GoonScore™ tiers</span>
              <span class="acct-drawer-chevron" aria-hidden="true">▸</span>
            </summary>
            <div class="acct-drawer-body">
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
                    <tr><td class="mono muted">300–400</td><td>Restricted</td><td class="num">18.00%</td><td class="num">2×</td><td class="num muted">None</td></tr>
                    <tr class="is-current"><td class="mono muted">401–600</td><td>Standard</td><td class="num gold">12.00%</td><td class="num">5×</td><td class="num">50,000</td></tr>
                    <tr><td class="mono muted">601–800</td><td>Prime</td><td class="num">10.00%</td><td class="num">10×</td><td class="num">200,000</td></tr>
                    <tr><td class="mono muted">801–900</td><td>Apex</td><td class="num">6.00%</td><td class="num">20×</td><td class="num">500,000</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </section>

        <!-- Personal Loans Table -->
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">My Loans</h2>
            <span class="muted" style="font-size:12px;">Click any loan for full breakdown &amp; history</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th class="num">Principal</th>
                  <th class="num">Interest</th>
                  <th class="num">Owed / Paid</th>
                  <th class="num">Collateral</th>
                  <th>Status</th>
                  <th class="num">Due / Closed</th>
                </tr>
              </thead>
              <tbody id="myLoansBody">
                <tr><td colspan="7" class="empty">No loans yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Collapsed Loan Payoff & Eligibility Calculator -->
        <details class="acct-drawer">
          <summary class="acct-drawer-summary">
            <span>Loan Payoff Calculator</span>
            <span class="acct-drawer-chevron" aria-hidden="true">▸</span>
          </summary>
          <div class="acct-drawer-body">
            <div class="section-head" style="margin-bottom:12px;">
              <span class="muted" style="font-size:12.5px;">Estimate daily interest, required collateral, and payoff total.</span>
              <span id="calcEligibility" class="mono pos" style="font-size:12px;">Eligible</span>
            </div>
            <div class="calc-grid">
              <div>
                <div class="field">
                  <label for="calcTier">
                    <span>GoonScore Tier</span>
                    <span class="mono muted" id="calcTierMeta">401–600 · 12.00%/day · 5×</span>
                  </label>
                  <select id="calcTier" class="select" style="width:100%;">
                    <option value="restricted">Restricted · 300–400 · 18.00% · 2× · none</option>
                    <option value="standard" selected>Standard · 401–600 · 12.00% · 5× · 50k</option>
                    <option value="prime">Prime · 601–800 · 10.00% · 10× · 200k</option>
                    <option value="apex">Apex · 801–900 · 6.00% · 20× · 500k</option>
                  </select>
                </div>
                <div class="field">
                  <label for="calcAmount">
                    <span>Borrow Amount</span>
                    <span class="mono muted" id="calcMaxHint">Max: 50,000</span>
                  </label>
                  <input type="text" inputmode="decimal" data-comma-num="1" id="calcAmount" value="10,000" autocomplete="off" />
                  <div class="presets">
                    <button type="button" class="btn ghost calc-preset" data-amt="10000">10,000</button>
                    <button type="button" class="btn ghost calc-preset" data-amt="50000">50,000</button>
                    <button type="button" class="btn ghost calc-preset" data-amt="100000">100,000</button>
                    <button type="button" class="btn ghost calc-preset" data-amt="500000">500,000</button>
                  </div>
                </div>
                <div class="field">
                  <label for="calcDeposits">
                    <span id="calcDepositsLabel">Unlocked GoonBank Deposits</span>
                  </label>
                  <input type="text" inputmode="decimal" data-comma-num="1" id="calcDeposits" value="0" autocomplete="off" />
                </div>
                <div class="field">
                  <label for="calcDays">
                    <span>Repay on Day <strong class="mono gold" id="calcDaysLabel">7</strong></span>
                    <span class="muted" id="calcRateLabel">12.00% / day</span>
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
          </div>
        </details>
      </div>`;
