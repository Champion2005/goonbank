export const GOONPAY_SUBPAGE_HTML = `      <!-- SUBPAGE: GOONPAY (/account/goonpay) -->
      <div id="sub-goonpay" class="account-subpage stack">
        <style>
          #sub-goonpay .goon-brand-title {
            font-family: var(--font-serif);
            font-size: 1.85rem;
            font-weight: 400;
            line-height: 1;
            letter-spacing: -0.01em;
            color: var(--text-0);
          }
          #sub-goonpay .goon-brand-title em {
            font-style: italic;
            color: var(--gold);
          }
          #sub-goonpay .goon-brand-title sup {
            font-family: var(--font-sans);
            font-size: 0.44em;
            font-style: normal;
            color: var(--text-2);
            vertical-align: super;
            margin-left: 2px;
            letter-spacing: 0;
          }
          #sub-goonpay .gp-grid {
            display: grid;
            grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
            gap: 16px;
            align-items: start;
          }
          #sub-goonpay .gp-grid > * {
            min-width: 0;
          }
          #sub-goonpay .gp-head {
            display: flex;
            flex-wrap: wrap;
            align-items: baseline;
            justify-content: space-between;
            gap: 8px 14px;
            margin-bottom: 14px;
          }
          #sub-goonpay .gp-token-notice {
            font-size: 12.5px;
            color: #fde68a;
            background: rgba(245, 158, 11, 0.08);
            border: 1px solid rgba(245, 158, 11, 0.3);
            border-radius: 7px;
            padding: 9px 12px;
            margin-bottom: 14px;
          }
          #sub-goonpay .gp-form {
            display: flex;
            flex-direction: column;
            gap: 13px;
          }
          #sub-goonpay .gp-field {
            display: flex;
            flex-direction: column;
            gap: 6px;
          }
          #sub-goonpay .gp-label {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 12px;
            color: var(--text-1);
          }
          #sub-goonpay .gp-field .input {
            width: 100%;
          }
          #sub-goonpay .gp-recipient-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            min-height: 44px;
            padding: 8px 12px;
            background: var(--bg-0);
            border: 1px solid var(--border);
            border-radius: 7px;
            transition: border-color 0.15s;
          }
          #sub-goonpay .gp-recipient-bar.has-recipient {
            border-color: var(--border-gold);
          }
          #sub-goonpay .gp-recipient-meta {
            display: flex;
            flex-direction: column;
            min-width: 0;
          }
          #sub-goonpay .gp-recipient-name {
            font-size: 13.5px;
            font-weight: 600;
            color: var(--text-0);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          #sub-goonpay .gp-recipient-sub {
            font-family: var(--font-mono);
            font-size: 11px;
            color: var(--text-2);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          #sub-goonpay .gp-clear-btn {
            cursor: pointer;
            border: none;
            background: transparent;
            color: var(--text-2);
            font-family: var(--font-mono);
            font-size: 11px;
            padding: 4px 6px;
            border-radius: 5px;
            transition: color 0.15s, background 0.15s;
          }
          #sub-goonpay .gp-clear-btn:hover {
            color: var(--text-0);
            background: rgba(255, 255, 255, 0.05);
          }
          #sub-goonpay .gp-fee-box {
            background: var(--bg-0);
            border: 1px solid var(--border);
            border-radius: 8px;
            padding: 11px 13px;
            display: flex;
            flex-direction: column;
            gap: 7px;
            font-size: 12.5px;
          }
          #sub-goonpay .gp-fee-row {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 10px;
            color: var(--text-1);
          }
          #sub-goonpay .gp-fee-row strong {
            font-family: var(--font-mono);
            font-weight: 500;
            color: var(--text-0);
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
          }
          #sub-goonpay .gp-fee-row.total {
            padding-top: 8px;
            margin-top: 2px;
            border-top: 1px solid var(--border);
            color: var(--text-0);
            font-weight: 500;
          }
          #sub-goonpay .gp-fee-row.total strong {
            color: var(--gold);
            font-weight: 600;
            font-size: 13.5px;
          }
          #sub-goonpay .gp-fee-note {
            font-size: 11.5px;
            color: var(--text-2);
            line-height: 1.45;
          }
          #sub-goonpay .gp-send-btn {
            width: 100%;
            min-height: 40px;
            font-size: 13px;
            font-weight: 600;
          }
          #sub-goonpay .gp-dir-section {
            margin-top: 14px;
          }
          #sub-goonpay .gp-dir-label {
            font-family: var(--font-mono);
            font-size: 10.5px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--text-2);
            margin-bottom: 7px;
            display: flex;
            align-items: center;
            justify-content: space-between;
          }
          #sub-goonpay .gp-dir-label.fav {
            color: var(--gold);
          }
          #sub-goonpay .gp-dir-list {
            display: flex;
            flex-direction: column;
            gap: 5px;
          }
          #sub-goonpay .gp-dir-scroll {
            max-height: 330px;
            overflow-y: auto;
            padding-right: 2px;
          }
          #sub-goonpay .gp-person {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            width: 100%;
            padding: 8px 10px;
            background: var(--bg-0);
            border: 1px solid var(--border);
            border-radius: 7px;
            cursor: pointer;
            text-align: left;
            transition: border-color 0.15s, background 0.15s;
          }
          #sub-goonpay .gp-person:hover {
            border-color: rgba(255, 255, 255, 0.18);
            background: rgba(255, 255, 255, 0.025);
          }
          #sub-goonpay .gp-person.is-selected {
            border-color: var(--border-gold);
            background: rgba(212, 168, 67, 0.09);
          }
          #sub-goonpay .gp-person-info {
            display: flex;
            flex-direction: column;
            min-width: 0;
            flex: 1;
          }
          #sub-goonpay .gp-person-name {
            font-size: 13px;
            font-weight: 500;
            color: var(--text-0);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          #sub-goonpay .gp-person-sub {
            font-family: var(--font-mono);
            font-size: 11px;
            color: var(--text-2);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          #sub-goonpay .gp-star {
            cursor: pointer;
            border: none;
            background: transparent;
            color: var(--text-2);
            font-size: 15px;
            line-height: 1;
            padding: 4px 6px;
            border-radius: 5px;
            flex-shrink: 0;
            transition: color 0.15s, background 0.15s;
          }
          #sub-goonpay .gp-star:hover {
            color: var(--gold);
            background: rgba(212, 168, 67, 0.1);
          }
          #sub-goonpay .gp-star.is-fav {
            color: var(--gold);
          }
          #sub-goonpay .gp-empty-inline {
            font-size: 12px;
            color: var(--text-2);
            padding: 10px 4px;
          }
          #sub-goonpay .gp-seg {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 6px;
          }
          #sub-goonpay .gp-seg-btn {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 2px;
            padding: 8px 11px;
            background: var(--bg-0);
            border: 1px solid var(--border);
            border-radius: 7px;
            cursor: pointer;
            color: var(--text-1);
            font-size: 12.5px;
            font-weight: 500;
            text-align: left;
            transition: border-color 0.15s, background 0.15s, color 0.15s;
          }
          #sub-goonpay .gp-seg-btn:hover {
            border-color: rgba(255, 255, 255, 0.2);
            color: var(--text-0);
          }
          #sub-goonpay .gp-seg-btn.is-active {
            border-color: var(--border-gold);
            background: rgba(212, 168, 67, 0.1);
            color: var(--text-0);
          }
          #sub-goonpay .gp-seg-sub {
            font-family: var(--font-mono);
            font-size: 11px;
            color: var(--text-2);
            font-variant-numeric: tabular-nums;
          }
          #sub-goonpay .gp-seg-btn.is-active .gp-seg-sub {
            color: var(--gold);
          }
          @media (max-width: 820px) {
            #sub-goonpay .gp-grid {
              grid-template-columns: 1fr;
            }
          }
        </style>

        <div class="gp-grid">
          <!-- Left Card: Send Money -->
          <section class="card highlight">
            <div class="gp-head">
              <div>
                <h2 class="goon-brand-title">Goon<em>Pay</em><sup>™</sup></h2>
                <p class="muted" style="font-size:12.5px;margin-top:4px;">Instant transfers between Clod wallets and GoonBank deposits.</p>
              </div>
              <span class="mono muted" id="gpWalletBalanceLabel" style="font-size:12px;">Wallet: —</span>
            </div>

            <div id="gpNoTokenNotice" class="gp-token-notice hidden">
              Connect your Clod account via Clod Connect in <a href="/account/wallet" data-route="/account/wallet" class="doc-link">My Account → Wallet</a> to send from your Clod wallet.
            </div>

            <form id="gpSendForm" class="gp-form">
              <div id="gpFromField" class="gp-field hidden">
                <div class="gp-label">
                  <span>Send from</span>
                </div>
                <div class="gp-seg" role="group" aria-label="Send from">
                  <button type="button" class="gp-seg-btn is-active" data-gp-from="wallet" aria-pressed="true">
                    <span>Clod Wallet</span>
                    <span class="gp-seg-sub" id="gpFromWalletBal">—</span>
                  </button>
                  <button type="button" class="gp-seg-btn" data-gp-from="deposit" aria-pressed="false">
                    <span>GoonBank Deposits</span>
                    <span class="gp-seg-sub" id="gpFromDepositBal">—</span>
                  </button>
                </div>
              </div>

              <div class="gp-field">
                <div class="gp-label">
                  <span>Recipient</span>
                </div>
                <div id="gpSelectedBar" class="gp-recipient-bar">
                  <div class="gp-recipient-meta">
                    <span class="gp-recipient-name muted" id="gpSelectedName">No recipient selected</span>
                    <span class="gp-recipient-sub" id="gpSelectedSub">Click anyone in Favourites or People</span>
                  </div>
                  <button type="button" id="gpClearRecipientBtn" class="gp-clear-btn hidden">Clear</button>
                </div>
              </div>

              <div id="gpToField" class="gp-field hidden">
                <div class="gp-label">
                  <span>Deliver to</span>
                </div>
                <div class="gp-seg" role="group" aria-label="Deliver to">
                  <button type="button" class="gp-seg-btn is-active" data-gp-to="wallet" aria-pressed="true">
                    <span>Clod Wallet</span>
                    <span class="gp-seg-sub">100,000 CC flat fee</span>
                  </button>
                  <button type="button" class="gp-seg-btn" data-gp-to="deposit" aria-pressed="false">
                    <span>GoonBank Deposit</span>
                    <span class="gp-seg-sub">0 CC bank-to-bank</span>
                  </button>
                </div>
              </div>

              <div class="gp-field">
                <div class="gp-label">
                  <label for="gpAmount">Amount</label>
                  <span class="runner-quick-group">
                    <button type="button" class="btn ghost runner-qf gp-qf" data-gpqf="0.25">25%</button>
                    <button type="button" class="btn ghost runner-qf gp-qf" data-gpqf="0.5">50%</button>
                    <button type="button" class="btn ghost runner-qf gp-qf" data-gpqf="1">Max</button>
                  </span>
                </div>
                <input type="text" inputmode="decimal" data-comma-num="1" id="gpAmount" class="input" placeholder="0.00" autocomplete="off" required />
              </div>

              <div class="gp-field">
                <div class="gp-label">
                  <label for="gpNote">Note</label>
                  <span class="mono muted" id="gpNoteCounter" style="font-size:11px;">0 / 60</span>
                </div>
                <input type="text" id="gpNote" class="input" maxlength="60" placeholder="Optional memo" autocomplete="off" />
              </div>

              <div class="gp-fee-box" aria-live="polite">
                <div class="gp-fee-row">
                  <span>Transfer</span>
                  <strong id="gpQuoteAmount">0 CC</strong>
                </div>
                <div class="gp-fee-row">
                  <span id="gpFeeFormulaLabel">Fee · 100,000 flat</span>
                  <strong id="gpQuoteFee">0 CC</strong>
                </div>
                <div class="gp-fee-row total">
                  <span id="gpTotalSourceLabel">Total from wallet</span>
                  <strong id="gpQuoteTotal">0 CC</strong>
                </div>
                <div id="gpFeeBalanceWarn" class="mono neg hidden" style="font-size:11.5px;"></div>
                <div id="gpWaiverNote" class="gp-fee-note hidden"></div>
              </div>

              <button type="submit" class="btn gp-send-btn" id="gpSendBtn" disabled>Send</button>
              <div id="gpFeedback" class="inline-status"></div>
            </form>
          </section>

          <!-- Right Card: Recipients & Favourites -->
          <section class="card">
            <div class="section-head" style="margin-bottom:10px;">
              <h3 class="section-title">Recipients</h3>
              <span class="mono muted" id="gpDirCount" style="font-size:11.5px;">0 people</span>
            </div>

            <input type="search" id="gpSearch" class="search" style="width:100%;" placeholder="Search people..." autocomplete="off" />

            <div class="gp-dir-section" id="gpFavoritesWrap">
              <div class="gp-dir-label fav">
                <span>Favourites</span>
                <span id="gpFavCount">0</span>
              </div>
              <div class="gp-dir-list" id="gpFavoritesList">
                <div class="gp-empty-inline">Star anyone below to pin them here.</div>
              </div>
            </div>

            <div class="gp-dir-section">
              <div class="gp-dir-label">
                <span>People</span>
                <span id="gpPeopleCount">0</span>
              </div>
              <div class="gp-dir-list gp-dir-scroll" id="gpPeopleList">
                <div class="gp-empty-inline">Loading directory...</div>
              </div>
            </div>
          </section>
        </div>

        <!-- Bottom Card: Recent GoonPay Transfers -->
        <section class="card">
          <div class="section-head">
            <h3 class="section-title">Recent GoonPay™ Transfers</h3>
            <span class="mono muted" id="gpHistoryCount" style="font-size:12px;">0 transfers</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Direction</th>
                  <th>Person</th>
                  <th>Route</th>
                  <th class="num">Amount</th>
                  <th class="num">Fee</th>
                  <th>Note</th>
                  <th class="num">Time</th>
                </tr>
              </thead>
              <tbody id="gpTransfersBody">
                <tr><td colspan="7" class="empty">No GoonPay™ transfers yet.</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>`;

export const GOONPAY_CLIENT_SCRIPT = `    if (!state.goonpay) {
      state.goonpay = {
        data: null,
        selectedId: null,
        selectedName: null,
        selectedHasDeposits: false,
        fromSource: 'wallet',
        toSource: 'wallet',
        search: '',
        sending: false,
        loading: false,
        reqSeq: 0,
      };
    }

    let goonPayEventsBound = false;

    function gpComputeQuote(amount, gp, fromSource, toSource) {
      const flat = typeof gp?.flatFee === 'number' ? gp.flatFee : 100000;
      const ratePct = typeof gp?.feeRatePct === 'number' ? gp.feeRatePct : 0;
      const threshold = typeof gp?.feeWaiverThreshold === 'number' ? gp.feeWaiverThreshold : 10000000;
      const deposits = typeof gp?.goonBankDeposits === 'number' ? gp.goonBankDeposits : 0;
      const fromSrc = fromSource || state.goonpay.fromSource || 'wallet';
      const toSrc = toSource || state.goonpay.toSource || 'wallet';

      let feeWaived = false;
      let waiverReason = null;
      if (toSrc === 'wallet') {
        feeWaived = false;
        waiverReason = null;
      } else if (fromSrc === 'deposit') {
        feeWaived = true;
        waiverReason = 'internal_deposit';
      } else if (deposits > threshold) {
        feeWaived = true;
        waiverReason = 'deposit_threshold';
      }

      const amtUnits = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
      let feeUnits = 0;
      if (!feeWaived && amtUnits > 0) {
        feeUnits = Math.round(flat * 100) + Math.round(amtUnits * (ratePct / 100));
      }
      const totalUnits = amtUnits + feeUnits;
      return {
        amount: amtUnits / 100,
        fee: feeUnits / 100,
        total: totalUnits / 100,
        feeWaived,
        waiverReason,
        flat,
        ratePct,
        threshold,
        deposits,
      };
    }

    function gpMaxSendable(walletBalance, gp, fromSource, toSource) {
      if (typeof walletBalance !== 'number' || !Number.isFinite(walletBalance) || walletBalance <= 0) {
        return 0;
      }
      const balUnits = Math.floor(walletBalance * 100);
      const q = gpComputeQuote(1, gp, fromSource, toSource);
      if (q.feeWaived) return balUnits / 100;

      const flatUnits = Math.round(q.flat * 100);
      const rate = q.ratePct / 100;
      if (balUnits <= flatUnits) return 0;

      let candidateUnits = Math.floor((balUnits - flatUnits) / (1 + rate));
      while (candidateUnits > 0) {
        const feeUnits = flatUnits + Math.round(candidateUnits * rate);
        if (candidateUnits + feeUnits <= balUnits) break;
        candidateUnits -= 1;
      }
      return Math.max(0, candidateUnits) / 100;
    }

    function gpActiveSourceBalance(gp) {
      if (state.goonpay.fromSource === 'deposit') {
        if (typeof gp?.withdrawableDeposits === 'number') return gp.withdrawableDeposits;
        if (typeof state.data?.me?.account?.withdrawable === 'number') return state.data.me.account.withdrawable;
        return null;
      }
      if (typeof gp?.walletBalance === 'number') return gp.walletBalance;
      if (typeof state.data?.me?.account?.clodWalletBalance === 'number') return state.data.me.account.clodWalletBalance;
      return null;
    }

    function syncGoonPayChannelToggles() {
      const gp = state.goonpay.data;
      const senderHasDeposits = Boolean(gp?.hasGoonBankDeposits);
      if (!senderHasDeposits) {
        state.goonpay.fromSource = 'wallet';
      }
      const fromField = document.getElementById('gpFromField');
      if (fromField) {
        fromField.classList.toggle('hidden', !senderHasDeposits);
      }
      document.querySelectorAll('#sub-goonpay [data-gp-from]').forEach((btn) => {
        const active = btn.dataset.gpFrom === state.goonpay.fromSource;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      const canDeliverDeposit = Boolean(state.goonpay.selectedId && state.goonpay.selectedHasDeposits);
      if (!canDeliverDeposit) {
        state.goonpay.toSource = 'wallet';
      }
      const toField = document.getElementById('gpToField');
      if (toField) {
        toField.classList.toggle('hidden', !canDeliverDeposit);
      }
      document.querySelectorAll('#sub-goonpay [data-gp-to]').forEach((btn) => {
        const active = btn.dataset.gpTo === state.goonpay.toSource;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function updateGoonPayQuote() {
      syncGoonPayChannelToggles();
      const gp = state.goonpay.data;
      const amtInput = document.getElementById('gpAmount');
      const rawAmt = parseNumInput(amtInput ? amtInput.value : '');
      const fromSrc = state.goonpay.fromSource || 'wallet';
      const toSrc = state.goonpay.toSource || 'wallet';
      const q = gpComputeQuote(Number.isFinite(rawAmt) ? rawAmt : 0, gp, fromSrc, toSrc);

      const balEl = document.getElementById('gpWalletBalanceLabel');
      const fromField = document.getElementById('gpFromField');
      const srcBal = gpActiveSourceBalance(gp);
      if (balEl) {
        const hideDupBal = Boolean(fromField && !fromField.classList.contains('hidden'));
        balEl.classList.toggle('hidden', hideDupBal);
        const balStr = typeof srcBal === 'number' ? fmtNum(srcBal) + ' CC' : '—';
        balEl.textContent = (fromSrc === 'deposit' ? 'Withdrawable: ' : 'Wallet: ') + balStr;
      }

      const noTok = document.getElementById('gpNoTokenNotice');
      const hasToken = Boolean(gp ? gp.hasClodToken : state.data?.me?.hasClodToken);
      if (noTok) {
        noTok.classList.toggle('hidden', !(fromSrc === 'wallet' && gp && !hasToken));
      }

      const amtEl = document.getElementById('gpQuoteAmount');
      const feeLabelEl = document.getElementById('gpFeeFormulaLabel');
      const feeEl = document.getElementById('gpQuoteFee');
      const totalLabelEl = document.getElementById('gpTotalSourceLabel');
      const totalEl = document.getElementById('gpQuoteTotal');
      const warnEl = document.getElementById('gpFeeBalanceWarn');
      const waiverEl = document.getElementById('gpWaiverNote');
      const sendBtn = document.getElementById('gpSendBtn');

      if (amtEl) amtEl.textContent = fmtNum(q.amount) + ' CC';
      if (feeLabelEl) {
        if (q.waiverReason === 'internal_deposit') {
          feeLabelEl.textContent = 'Fee · Waived, GoonBank to GoonBank';
        } else if (q.waiverReason === 'deposit_threshold') {
          feeLabelEl.textContent = 'Fee · Waived, over 10,000,000 deposits';
        } else if (toSrc === 'wallet') {
          feeLabelEl.textContent = 'Fee · ' + fmtNum(q.flat) + ' flat, wallet delivery';
        } else {
          feeLabelEl.textContent = 'Fee · ' + fmtNum(q.flat) + ' flat';
        }
      }
      if (feeEl) {
        feeEl.textContent = q.feeWaived ? '0 CC' : (fmtNum(q.fee) + ' CC');
        feeEl.className = q.feeWaived ? 'pos' : '';
      }
      if (totalLabelEl) {
        totalLabelEl.textContent = fromSrc === 'deposit' ? 'Total from deposits' : 'Total from wallet';
      }
      if (totalEl) totalEl.textContent = fmtNum(q.total) + ' CC';

      if (waiverEl) {
        if (!gp || q.feeWaived) {
          waiverEl.textContent = '';
          waiverEl.classList.add('hidden');
        } else if (toSrc === 'wallet') {
          waiverEl.textContent = state.goonpay.selectedHasDeposits
            ? 'Wallet deliveries always charge ' + fmtNum(q.flat) + ' CC regardless of deposits. Deliver to GoonBank Deposit to pay 0 fees.'
            : 'Deliveries to a Clod wallet always charge a flat ' + fmtNum(q.flat) + ' CC fee regardless of deposits.';
          waiverEl.classList.remove('hidden');
        } else {
          const remaining = Math.max(0, Math.round((q.threshold - q.deposits) * 100) / 100);
          waiverEl.textContent =
            'Hold over ' + fmtNum(q.threshold) + ' CC in deposits for 0-fee wallet-to-deposit transfers · ' +
            fmtNum(remaining) + ' CC away · Or send from GoonBank Deposits for 0 fees.';
          waiverEl.classList.remove('hidden');
        }
      }

      const insufficient = srcBal !== null && q.total > 0 && (Math.round(q.total * 100) > Math.round(srcBal * 100));
      if (warnEl) {
        if (insufficient) {
          const shortfall = Math.max(0.01, Math.round((q.total - srcBal) * 100) / 100);
          const srcName = fromSrc === 'deposit' ? 'withdrawable deposits' : 'wallet balance';
          warnEl.textContent = 'Exceeds ' + srcName + ' by ' + fmtNum(shortfall) + ' CC · Available ' + fmtNum(srcBal) + ' CC.';
          warnEl.classList.remove('hidden');
        } else {
          warnEl.textContent = '';
          warnEl.classList.add('hidden');
        }
      }

      const clodOffline = Boolean(state.data?.clod?.circuitState && state.data.clod.circuitState !== 'closed');
      const needsToken = fromSrc === 'wallet';
      const needsClod = fromSrc === 'wallet' || toSrc === 'wallet';
      const hasRecipient = Boolean(state.goonpay.selectedId);
      const validAmount = q.amount > 0;
      const canSend =
        (!needsToken || hasToken) &&
        (!needsClod || !clodOffline) &&
        hasRecipient &&
        validAmount &&
        !insufficient &&
        !state.goonpay.sending;

      if (sendBtn) {
        sendBtn.disabled = !canSend;
        if (state.goonpay.sending) {
          sendBtn.textContent = 'Sending...';
        } else if (hasRecipient && validAmount) {
          sendBtn.textContent = 'Send ' + fmtNum(q.amount) + ' CC to ' + (state.goonpay.selectedName || state.goonpay.selectedId);
        } else {
          sendBtn.textContent = 'Send';
        }
      }
    }

    function renderGoonPaySelectedRecipient() {
      const bar = document.getElementById('gpSelectedBar');
      const nameEl = document.getElementById('gpSelectedName');
      const subEl = document.getElementById('gpSelectedSub');
      const clearBtn = document.getElementById('gpClearRecipientBtn');
      const selId = state.goonpay.selectedId;
      const selName = state.goonpay.selectedName;

      syncGoonPayChannelToggles();

      if (selId) {
        bar?.classList.add('has-recipient');
        if (nameEl) {
          nameEl.textContent = selName || selId;
          nameEl.className = 'gp-recipient-name';
        }
        if (subEl) {
          subEl.textContent = state.goonpay.toSource === 'deposit'
            ? ('GoonBank Deposit · ' + (selName || selId))
            : ('wallet@' + (selName || selId));
        }
        clearBtn?.classList.remove('hidden');
      } else {
        bar?.classList.remove('has-recipient');
        if (nameEl) {
          nameEl.textContent = 'No recipient selected';
          nameEl.className = 'gp-recipient-name muted';
        }
        if (subEl) subEl.textContent = 'Click anyone in Favourites or People';
        clearBtn?.classList.add('hidden');
      }
      updateGoonPayQuote();
    }

    function renderGoonPayPersonRow(person) {
      const isSelected = state.goonpay.selectedId && state.goonpay.selectedId.toLowerCase() === person.discordId.toLowerCase();
      const sub = person.lastSentAt
        ? ('Last sent ' + fmtUtc(person.lastSentAt))
        : ('wallet@' + person.username);
      const starGlyph = person.isFavorite ? '★' : '☆';
      const starLabel = person.isFavorite ? 'Remove from favourites' : 'Add to favourites';
      return (
        '<div class="gp-person ' + (isSelected ? 'is-selected' : '') + '" role="button" tabindex="0" data-gp-pick="' + esc(person.discordId) + '" data-gp-name="' + esc(person.username) + '" data-gp-hasdep="' + (person.hasGoonBankDeposits ? '1' : '0') + '">' +
          '<div class="gp-person-info">' +
            '<span class="gp-person-name">' + esc(person.username) + '</span>' +
            '<span class="gp-person-sub">' + esc(sub) + '</span>' +
          '</div>' +
          '<button type="button" class="gp-star ' + (person.isFavorite ? 'is-fav' : '') + '" data-gp-fav="' + esc(person.discordId) + '" data-gp-isfav="' + (person.isFavorite ? '1' : '0') + '" title="' + starLabel + '" aria-label="' + starLabel + '">' + starGlyph + '</button>' +
        '</div>'
      );
    }

    function renderGoonPayDirectory() {
      const gp = state.goonpay.data;
      const allRecipients = Array.isArray(gp?.recipients) ? gp.recipients : [];
      const query = (state.goonpay.search || '').trim().toLowerCase();

      const matches = (p) => {
        if (!query) return true;
        return p.username.toLowerCase().includes(query) || p.discordId.toLowerCase().includes(query);
      };

      const filteredAll = allRecipients.filter(matches);
      const favs = filteredAll.filter((p) => p.isFavorite);

      const dirCountEl = document.getElementById('gpDirCount');
      const favCountEl = document.getElementById('gpFavCount');
      const peopleCountEl = document.getElementById('gpPeopleCount');
      const favListEl = document.getElementById('gpFavoritesList');
      const peopleListEl = document.getElementById('gpPeopleList');

      if (dirCountEl) dirCountEl.textContent = allRecipients.length + (allRecipients.length === 1 ? ' person' : ' people');
      if (favCountEl) favCountEl.textContent = String(favs.length);
      if (peopleCountEl) peopleCountEl.textContent = String(filteredAll.length);

      if (favListEl) {
        if (favs.length === 0) {
          favListEl.innerHTML = '<div class="gp-empty-inline">' + (query ? 'No matching favourites.' : 'Star anyone below to pin them here.') + '</div>';
        } else {
          favListEl.innerHTML = favs.map(renderGoonPayPersonRow).join('');
        }
      }

      if (peopleListEl) {
        if (!gp) {
          peopleListEl.innerHTML = '<div class="gp-empty-inline">Loading directory...</div>';
        } else if (filteredAll.length === 0) {
          peopleListEl.innerHTML = '<div class="gp-empty-inline">' + (query ? 'No matching people.' : 'No sendable recipients found yet.') + '</div>';
        } else {
          peopleListEl.innerHTML = filteredAll.map(renderGoonPayPersonRow).join('');
        }
      }
    }

    function renderGoonPayTransfers() {
      const gp = state.goonpay.data;
      const items = Array.isArray(gp?.recentTransfers) ? gp.recentTransfers : [];
      const countEl = document.getElementById('gpHistoryCount');
      const body = document.getElementById('gpTransfersBody');
      if (countEl) countEl.textContent = items.length + (items.length === 1 ? ' transfer' : ' transfers');
      if (!body) return;

      if (items.length === 0) {
        body.innerHTML = '<tr><td colspan="7" class="empty">No GoonPay™ transfers yet.</td></tr>';
        return;
      }

      body.innerHTML = items.map((t) => {
        const isSent = t.direction === 'sent';
        const dirCls = isSent ? 'gold' : 'pos';
        const dirLabel = isSent ? 'Sent' : 'Received';
        const fromLbl = t.fromSource === 'deposit' ? 'Deposits' : 'Wallet';
        const toLbl = t.toSource === 'deposit' ? 'Deposits' : 'Wallet';
        const routeText = fromLbl + ' → ' + toLbl;
        const amtCls = isSent ? 'neg' : 'pos';
        const amtText = (isSent ? '−' : '+') + fmtNum(t.amount);
        const feeHtml = !isSent
          ? '<span class="muted">—</span>'
          : t.feeWaived
            ? '<span class="pos">Waived</span>'
            : '<span class="muted">' + fmtNum(t.fee) + '</span>';
        const noteText = t.memo ? esc(t.memo) : '<span class="muted">—</span>';
        return (
          '<tr>' +
            '<td class="mono ' + dirCls + '">' + dirLabel + '</td>' +
            '<td class="mono" title="' + esc(t.counterpartyId) + '">' + esc(t.counterpartyName || t.counterpartyId) + '</td>' +
            '<td class="mono muted">' + routeText + '</td>' +
            '<td class="num ' + amtCls + '"><strong>' + amtText + '</strong></td>' +
            '<td class="num">' + feeHtml + '</td>' +
            '<td>' + noteText + '</td>' +
            '<td class="num muted">' + fmtUtc(t.createdAt) + '</td>' +
          '</tr>'
        );
      }).join('');
    }

    function renderGoonPay(gp) {
      state.goonpay.data = gp;

      const fromWalletEl = document.getElementById('gpFromWalletBal');
      const fromDepositEl = document.getElementById('gpFromDepositBal');
      if (fromWalletEl) {
        fromWalletEl.textContent = typeof gp?.walletBalance === 'number' ? fmtNum(gp.walletBalance) + ' CC' : '—';
      }
      if (fromDepositEl) {
        fromDepositEl.textContent = typeof gp?.withdrawableDeposits === 'number' ? fmtNum(gp.withdrawableDeposits) + ' CC avail' : '—';
      }

      // Sync selected recipient name & deposit eligibility if directory updated it.
      if (state.goonpay.selectedId && Array.isArray(gp?.recipients)) {
        const found = gp.recipients.find((r) => r.discordId.toLowerCase() === state.goonpay.selectedId.toLowerCase());
        if (found) {
          state.goonpay.selectedName = found.username;
          state.goonpay.selectedHasDeposits = Boolean(found.hasGoonBankDeposits);
        }
      }

      renderGoonPaySelectedRecipient();
      renderGoonPayDirectory();
      renderGoonPayTransfers();
    }

    async function loadGoonPay() {
      const seq = ++state.goonpay.reqSeq;
      state.goonpay.loading = true;
      try {
        const res = await fetch('/api/goonpay', { cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json();
        if (seq !== state.goonpay.reqSeq) return;
        renderGoonPay(payload);
      } catch {
        // Non-fatal; keep existing rendered state.
      } finally {
        if (seq === state.goonpay.reqSeq) {
          state.goonpay.loading = false;
        }
      }
    }

    function selectGoonPayRecipient(discordId, username, hasDeposits) {
      state.goonpay.selectedId = discordId || null;
      state.goonpay.selectedName = username || discordId || null;
      state.goonpay.selectedHasDeposits = Boolean(hasDeposits);
      if (!state.goonpay.selectedHasDeposits) {
        state.goonpay.toSource = 'wallet';
      }
      renderGoonPaySelectedRecipient();
      renderGoonPayDirectory();
      if (discordId) {
        const amtEl = document.getElementById('gpAmount');
        if (amtEl && !amtEl.value) amtEl.focus();
      }
    }

    async function toggleGoonPayFavorite(recipientId, nextFav) {
      const gp = state.goonpay.data;
      if (gp && Array.isArray(gp.recipients)) {
        for (const r of gp.recipients) {
          if (r.discordId.toLowerCase() === recipientId.toLowerCase()) {
            r.isFavorite = nextFav;
          }
        }
        gp.favorites = gp.recipients.filter((r) => r.isFavorite);
        renderGoonPayDirectory();
      }
      try {
        await apiMutate('POST', '/api/goonpay/favorites', { recipientId, favorite: nextFav });
        void loadGoonPay();
      } catch (err) {
        showInlineStatus('gpFeedback', err.message, 'error');
        void loadGoonPay();
      }
    }

    function bindGoonPayEvents() {
      if (goonPayEventsBound) return;
      goonPayEventsBound = true;

      document.getElementById('gpSearch')?.addEventListener('input', (e) => {
        state.goonpay.search = e.target.value || '';
        renderGoonPayDirectory();
      });

      document.getElementById('gpAmount')?.addEventListener('input', updateGoonPayQuote);

      document.getElementById('gpNote')?.addEventListener('input', (e) => {
        const counter = document.getElementById('gpNoteCounter');
        if (counter) counter.textContent = String((e.target.value || '').length) + ' / 60';
      });

      document.getElementById('gpClearRecipientBtn')?.addEventListener('click', () => {
        selectGoonPayRecipient(null, null, false);
      });

      document.querySelectorAll('#sub-goonpay [data-gp-from]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.gpFrom === 'deposit' ? 'deposit' : 'wallet';
          if (next === 'deposit' && !state.goonpay.data?.hasGoonBankDeposits) return;
          state.goonpay.fromSource = next;
          updateGoonPayQuote();
        });
      });

      document.querySelectorAll('#sub-goonpay [data-gp-to]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.gpTo === 'deposit' ? 'deposit' : 'wallet';
          if (next === 'deposit' && !state.goonpay.selectedHasDeposits) return;
          state.goonpay.toSource = next;
          renderGoonPaySelectedRecipient();
        });
      });

      document.querySelectorAll('#sub-goonpay .gp-qf').forEach((btn) => {
        btn.addEventListener('click', () => {
          const gp = state.goonpay.data;
          const bal = gpActiveSourceBalance(gp) ?? 0;
          const frac = Number(btn.dataset.gpqf) || 1;
          const maxAmt = gpMaxSendable(bal, gp, state.goonpay.fromSource, state.goonpay.toSource);
          const val = frac >= 1
            ? maxAmt
            : Math.min(maxAmt, Math.floor(bal * frac * 100) / 100);
          const inp = document.getElementById('gpAmount');
          if (inp && val > 0) {
            inp.value = formatNumForInput(val);
            updateGoonPayQuote();
          }
        });
      });

      const handleDirActivate = (e) => {
        const star = e.target.closest('[data-gp-fav]');
        if (star) {
          e.stopPropagation();
          const id = star.dataset.gpFav;
          const nextFav = star.dataset.gpIsfav !== '1';
          if (id) void toggleGoonPayFavorite(id, nextFav);
          return;
        }
        const row = e.target.closest('[data-gp-pick]');
        if (row) {
          selectGoonPayRecipient(row.dataset.gpPick, row.dataset.gpName, row.dataset.gpHasdep === '1');
        }
      };

      const subEl = document.getElementById('sub-goonpay');
      subEl?.addEventListener('click', handleDirActivate);
      subEl?.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const row = e.target.closest('.gp-person[data-gp-pick]');
        if (!row || e.target.closest('[data-gp-fav]')) return;
        e.preventDefault();
        selectGoonPayRecipient(row.dataset.gpPick, row.dataset.gpName, row.dataset.gpHasdep === '1');
      });

      document.getElementById('gpSendForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (state.goonpay.sending) return;
        const recipientId = state.goonpay.selectedId;
        const amountInp = document.getElementById('gpAmount');
        const noteInp = document.getElementById('gpNote');
        const amount = parseNumInput(amountInp ? amountInp.value : '');
        const note = noteInp ? noteInp.value.trim() : '';

        if (!recipientId) {
          showInlineStatus('gpFeedback', 'Select a recipient first.', 'error');
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('gpFeedback', 'Enter a valid transfer amount.', 'error');
          return;
        }

        state.goonpay.sending = true;
        updateGoonPayQuote();
        try {
          const res = await apiMutate('POST', '/api/goonpay/send', {
            recipientId,
            amount,
            note: note || undefined,
            fromSource: state.goonpay.fromSource,
            toSource: state.goonpay.toSource,
          });
          if (amountInp) amountInp.value = '';
          if (noteInp) noteInp.value = '';
          const counter = document.getElementById('gpNoteCounter');
          if (counter) counter.textContent = '0 / 60';

          const feePart = res.feeWaived
            ? ' · 0 CC fee waived'
            : (' · ' + fmtNum(res.fee) + ' CC fee');
          const destPart = res.toSource === 'deposit' ? ' · GoonBank Deposit' : '';
          const entryPart = res.transferEntryId ? (' · entry #' + res.transferEntryId) : ' · instant book transfer';
          const msg =
            'Sent ' + fmtNum(res.amount) + ' CC to ' + (res.recipientName || recipientId) +
            destPart + feePart + entryPart + '.' +
            (res.feeWarning ? ' ' + res.feeWarning : '');
          showInlineStatus('gpFeedback', msg, 'ok');
          await Promise.all([loadGoonPay(), typeof load === 'function' ? load() : Promise.resolve()]);
        } catch (err) {
          showInlineStatus('gpFeedback', err.message, 'error');
        } finally {
          state.goonpay.sending = false;
          updateGoonPayQuote();
        }
      });
    }

    bindGoonPayEvents();`;
