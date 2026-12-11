export const RUNNER_ACCOUNT_HTML = `        <div class="grid-4" id="runnerStatStrip" style="margin-bottom:14px;">
          <div class="mini-stat"><div class="k">GoonBank Balance</div><div class="v">0</div></div>
          <div class="mini-stat"><div class="k">wallet</div><div class="v gold">—</div></div>
          <div class="mini-stat"><div class="k">Eligible / Locked</div><div class="v">—</div></div>
          <div class="mini-stat"><div class="k">Savings Rate</div><div class="v gold">—</div></div>
        </div>

        <div class="runner-box">
          <div class="tabs runner-tabs" id="runnerCommandTabs" role="tablist" aria-label="Account commands">
            <button class="tab active" data-rcmd="deposit" type="button" role="tab" aria-selected="true">Deposit</button>
            <button class="tab" data-rcmd="withdraw" type="button" role="tab" aria-selected="false">Withdraw</button>
            <button class="tab" data-rcmd="borrow" type="button" role="tab" aria-selected="false">Borrow</button>
            <button class="tab" data-rcmd="repay" type="button" role="tab" aria-selected="false">Repay</button>
            <button class="tab" data-rcmd="bond_buy" type="button" role="tab" aria-selected="false">Buy Bond</button>
            <button class="tab" data-rcmd="bond_redeem" type="button" role="tab" aria-selected="false">Sell Bond</button>
            <button class="tab" data-rcmd="seed" type="button" role="tab" aria-selected="false">Seed</button>
          </div>

          <form id="commandRunnerForm" class="runner-form">
            <div class="runner-fields-row">
              <div class="runner-fields" id="runnerFields"></div>
              <button type="submit" class="btn runner-submit" id="runnerSubmitBtn">Deposit</button>
            </div>

            <div id="runnerRepayScoreWrap" class="hidden"></div>
            <div id="runnerPrereqNote" class="runner-prereq hidden"></div>
            <div id="runnerFeedback" class="inline-status"></div>
          </form>

          <div id="runnerLogWrap" class="runner-log-wrap hidden">
            <div class="runner-log-head">
              <span class="mono muted" style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;">Recent Runs</span>
              <button type="button" id="runnerClearLogBtn" class="btn ghost" style="padding:2px 8px;font-size:11px;">Clear</button>
            </div>
            <div class="runner-log-list" id="runnerLogList"></div>
          </div>
        </div>`;

export const RUNNER_CLIENT_SCRIPT = `    if (!state.runner) {
      state.runner = {
        cmd: 'deposit',
        busy: false,
        renderedCmd: null,
        repaySource: 'wallet',
        repayMode: 'custom',
        bondTerm: 7,
        selectedBondId: '',
        logs: [],
      };
    }

    let runnerEventsBound = false;

    const RUNNER_COMMANDS = {
      deposit: { label: 'Deposit', btnLabel: 'Deposit' },
      withdraw: { label: 'Withdraw', btnLabel: 'Withdraw' },
      borrow: { label: 'Borrow', btnLabel: 'Borrow' },
      repay: { label: 'Repay', btnLabel: 'Repay' },
      bond_buy: { label: 'Buy Bond', btnLabel: 'Lock Bond' },
      bond_redeem: { label: 'Sell Bond', btnLabel: 'Sell Early' },
      seed: { label: 'Seed', btnLabel: 'Seed Reserve' },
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
      if (state.runner.logs.length > 6) {
        state.runner.logs.length = 6;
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
        const meta = RUNNER_COMMANDS[item.cmdKey] || { label: item.cmdKey };
        const tagCls = item.status === 'error' ? 'defaulted' : item.status === 'queued' ? 'pending' : 'credited';
        const statusText = item.status === 'error' ? 'error' : item.status === 'queued' ? 'queued' : 'ok';
        return (
          '<div class="runner-log-row">' +
            '<span class="mono muted" style="font-size:11px;">' + esc(item.ts) + '</span>' +
            '<span class="tag ' + tagCls + '">' + esc(meta.label) + ' · ' + esc(statusText) + '</span>' +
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
              '<span>Amount</span>' +
              '<span class="runner-quick-group">' +
                '<button type="button" class="btn ghost runner-qf" data-qf="wallet-0.25">25%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="wallet-0.5">50%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="wallet-1">Max</button>' +
              '</span>' +
            '</label>' +
            '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="Deposit amount" required />' +
          '</div>'
        );
      }
      if (cmd === 'withdraw') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerAmount">' +
              '<span>Amount</span>' +
              '<span class="runner-quick-group">' +
                '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-0.25">25%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-0.5">50%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="withdrawable-1">Max</button>' +
              '</span>' +
            '</label>' +
            '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="Withdraw amount" required />' +
          '</div>'
        );
      }
      if (cmd === 'borrow') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerAmount">' +
              '<span>Amount</span>' +
              '<span class="runner-quick-group">' +
                '<button type="button" class="btn ghost runner-qf" data-qf="borrow-0.5">50%</button>' +
                '<button type="button" class="btn ghost runner-qf" data-qf="borrow-1">Max</button>' +
              '</span>' +
            '</label>' +
            '<input type="number" id="runnerAmount" class="input" min="1" step="any" placeholder="Borrow amount" required />' +
          '</div>'
        );
      }
      if (cmd === 'repay') {
        return (
          '<div class="runner-grid-3">' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerRepaySource"><span>Pay From</span></label>' +
              '<select id="runnerRepaySource" class="select" style="width:100%;">' +
                '<option value="wallet">Clod Wallet</option>' +
                '<option value="deposits">GoonBank Deposits</option>' +
              '</select>' +
            '</div>' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerRepayMode"><span>Mode</span></label>' +
              '<select id="runnerRepayMode" class="select" style="width:100%;">' +
                '<option value="custom">Specific amount</option>' +
                '<option value="full">Pay full balance</option>' +
              '</select>' +
            '</div>' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerAmount">' +
                '<span>Amount</span>' +
                '<span class="runner-quick-group">' +
                  '<button type="button" class="btn ghost runner-qf" data-qf="payoff-1">Exact</button>' +
                '</span>' +
              '</label>' +
              '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="Repayment amount" required />' +
            '</div>' +
          '</div>'
        );
      }
      if (cmd === 'bond_buy') {
        return (
          '<div class="runner-grid-2">' +
            '<div class="field" style="margin-bottom:0;">' +
              '<label for="runnerBondTerm"><span>Maturity</span></label>' +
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
              '<input type="number" id="runnerAmount" class="input" min="10" step="any" placeholder="Bond principal" required />' +
            '</div>' +
          '</div>'
        );
      }
      if (cmd === 'bond_redeem') {
        return (
          '<div class="field" style="margin-bottom:0;">' +
            '<label for="runnerBondSelect"><span>Active Bond</span></label>' +
            '<select id="runnerBondSelect" class="select" style="width:100%;">' +
              '<option value="">No active bonds</option>' +
            '</select>' +
          '</div>'
        );
      }
      return (
        '<div class="field" style="margin-bottom:0;">' +
          '<label for="runnerAmount">' +
            '<span>Amount</span>' +
            '<span class="muted" style="font-size:11px;">Funds bank reserves (not your personal deposit)</span>' +
          '</label>' +
          '<input type="number" id="runnerAmount" class="input" min="0.01" step="any" placeholder="Reserve seed amount" required />' +
        '</div>'
      );
    }

    function renderRunnerStatStrip() {
      const strip = document.getElementById('runnerStatStrip');
      const d = state.data;
      const me = d?.me;
      if (!strip || !me) return;

      const cmd = state.runner.cmd;
      const displayUser = me.account.displayName || d.auth?.user?.username || 'user';
      const walletTag = 'wallet@' + displayUser;
      const walletBalText = typeof me.account.clodWalletBalance === 'number'
        ? fmtNum(me.account.clodWalletBalance)
        : '—';
      const fedRateBps = d.fed?.baseDailyRateBps ?? state.fed?.data?.current?.baseDailyRateBps ?? 100;
      const openLoan = me.openLoan;
      const tier = me.account.goonScore?.tier;

      const card = (k, vHtml, vCls = '') =>
        '<div class="mini-stat"><div class="k">' + esc(k) + '</div><div class="v' + (vCls ? ' ' + vCls : '') + '">' + vHtml + '</div></div>';

      let cards = [];
      if (cmd === 'deposit') {
        cards = [
          card('GoonBank Balance', esc(fmtNum(me.account.total))),
          card(walletTag, esc(walletBalText), 'gold'),
          card('Eligible / Locked', '<span class="pos">' + esc(fmtNum(me.account.eligible)) + '</span> <span class="muted">/</span> <span class="muted">' + esc(fmtNum(me.account.locked)) + '</span>', 'sm-inline'),
          card('Savings Rate', esc((fedRateBps / 100).toFixed(2) + '% / d'), 'gold'),
        ];
      } else if (cmd === 'withdraw') {
        cards = [
          card('Withdrawable', esc(fmtNum(me.account.withdrawable)), 'pos'),
          card('GoonBank Balance', esc(fmtNum(me.account.total))),
          card(walletTag, esc(walletBalText), 'gold'),
          card('Active Loan Owed', esc(fmtNum(me.account.activeLoanOwed)), me.account.activeLoanStatus === 'defaulted' ? 'neg' : me.account.activeLoanOwed > 0 ? 'gold' : 'muted'),
        ];
      } else if (cmd === 'borrow') {
        const rateTxt = tier ? ((tier.dailyRateBps / 100).toFixed(2) + '% / d') : '12.00% / d';
        cards = [
          card('Max Borrowable', esc(fmtNum(me.account.maxBorrowable)), 'gold'),
          card('Your Loan Rate', esc(rateTxt), tier?.id === 'restricted' ? 'neg' : tier?.id === 'apex' || tier?.id === 'prime' ? 'pos' : 'gold'),
          card('GoonBank Balance', esc(fmtNum(me.account.total))),
          card('Active Loan Owed', esc(fmtNum(me.account.activeLoanOwed)), me.account.activeLoanStatus === 'defaulted' ? 'neg' : me.account.activeLoanOwed > 0 ? 'gold' : 'muted'),
        ];
      } else if (cmd === 'repay') {
        if (openLoan) {
          const msLeft = new Date(openLoan.dueAt).getTime() - Date.now();
          const dueStr = msLeft >= 0 ? 'Due in ' + fmtDuration(msLeft) : 'Overdue ' + fmtDuration(msLeft);
          cards = [
            card('Current Payoff', esc(fmtNum(openLoan.totalOwed)), openLoan.status === 'defaulted' ? 'neg' : 'gold'),
            card('Principal / Interest', esc(fmtNum(openLoan.remainingPrincipal)) + ' <span class="muted">/</span> <span class="' + (openLoan.status === 'defaulted' ? 'neg' : 'gold') + '">' + esc(fmtNum(openLoan.accruedInterest)) + '</span>', 'sm-inline'),
            card('Locked Collateral', esc(fmtNum(openLoan.collateralRequired)), openLoan.collateralRequired > 0 ? 'gold' : 'muted'),
            card('Deadline', esc(dueStr), msLeft < 0 ? 'neg sm-inline' : 'sm-inline'),
          ];
        } else {
          cards = [
            card('Active Loan', 'None', 'muted'),
            card('GoonBank Balance', esc(fmtNum(me.account.total))),
            card(walletTag, esc(walletBalText), 'gold'),
            card('Max Borrowable', esc(fmtNum(me.account.maxBorrowable)), 'gold'),
          ];
        }
      } else if (cmd === 'bond_buy') {
        const term = Number(document.getElementById('runnerBondTerm')?.value || state.runner.bondTerm || 7);
        const pt = state.fed?.data?.current?.curve?.find((c) => c.termDays === term);
        const amt = Number(document.getElementById('runnerAmount')?.value || 0);
        const rateTxt = pt ? ((pt.dailyRateBps / 100).toFixed(2) + '% / d') : '—';
        let faceTxt = '—';
        let profitTxt = pt ? ('+' + fmtNum(pt.totalReturnPct) + '%') : '—';
        if (pt && Number.isFinite(amt) && amt >= 10) {
          const face = Math.round(amt * Math.pow(1 + pt.dailyRateBps / 10000, term) * 100) / 100;
          const prof = Math.round((face - amt) * 100) / 100;
          faceTxt = fmtNum(face);
          profitTxt = '+' + fmtNum(prof);
        }
        cards = [
          card('Unlocked Balance', esc(fmtNum(me.account.withdrawable)), 'pos'),
          card(term + 'd Bond Rate', esc(rateTxt), 'gold'),
          card('Maturity Payout', esc(faceTxt), 'pos'),
          card('Fixed Profit', esc(profitTxt), 'gold'),
        ];
      } else if (cmd === 'bond_redeem') {
        const activeBonds = getRunnerActiveBonds();
        const chosenId = Number(document.getElementById('runnerBondSelect')?.value || state.runner.selectedBondId || 0);
        const bond = activeBonds.find((b) => b.id === chosenId) || activeBonds[0] || null;
        const totalPrin = activeBonds.reduce((s, b) => s + (Number(b.principal) || 0), 0);
        cards = [
          card('Active Bonds', esc(activeBonds.length + (activeBonds.length > 0 ? ' (' + fmtNum(totalPrin) + ')' : '')), activeBonds.length > 0 ? '' : 'muted'),
          card('Early Buyback', bond ? esc(fmtNum(bond.valuation.netBuybackPayout)) : '—', bond ? (bond.valuation.netPnlIfSoldNow >= 0 ? 'pos' : 'neg') : 'muted'),
          card('Maturity Face', bond ? esc(fmtNum(bond.faceValue)) : '—', bond ? 'gold' : 'muted'),
          card('Exit Spread', '0.50%', 'muted'),
        ];
      } else {
        const vb = d.clod?.vaultBalance;
        const netRes = typeof vb === 'number' ? vb - d.liabilities.total : null;
        cards = [
          card('Vault Balance', typeof vb === 'number' ? esc(fmtNum(vb)) : '—', 'gold'),
          card(walletTag, esc(walletBalText)),
          card('Net Reserve', netRes !== null ? esc((netRes < 0 ? '−' : '') + fmtNum(Math.abs(netRes))) : '—', netRes !== null && netRes < 0 ? 'neg' : ''),
          card('Total Seeded', esc(fmtNum(d.counters?.treasurySeededTotal ?? 0))),
        ];
      }

      strip.innerHTML = cards.join('');
    }

    function updateRunnerState() {
      const cmd = state.runner.cmd;
      const meta = RUNNER_COMMANDS[cmd] || RUNNER_COMMANDS.deposit;
      const d = state.data;
      const isAuthed = Boolean(d?.auth?.authenticated && d?.me);
      const me = d?.me || null;
      const hasToken = Boolean(me?.hasClodToken);
      const clodOffline = Boolean(d?.clod?.circuitState && d.clod.circuitState !== 'closed');

      const repayScoreWrap = document.getElementById('runnerRepayScoreWrap');
      const submitBtn = document.getElementById('runnerSubmitBtn');
      const prereqEl = document.getElementById('runnerPrereqNote');

      let blockedReason = '';

      if (cmd === 'deposit') {
        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if (!hasToken) blockedReason = 'Save your personal Clod API token below to deposit.';
      } else if (cmd === 'withdraw') {
        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if ((me.account.withdrawable ?? 0) <= 0) blockedReason = 'No unlocked balance available to withdraw.';
      } else if (cmd === 'borrow') {
        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if (clodOffline) blockedReason = 'New loans are paused while Clod API is offline.';
        else if (me.openLoan) blockedReason = 'Repay active Loan #' + me.openLoan.id + ' before borrowing again.';
        else if ((me.account.maxBorrowable ?? 0) <= 0) blockedReason = 'Max borrowable amount is currently 0.';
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

        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if (!openLoan) blockedReason = 'No active loan to repay.';
        else if (src === 'wallet' && !hasToken) blockedReason = 'Save your Clod token below to pay from Wallet, or switch to GoonBank Deposits.';
        else if (src === 'deposits' && mode === 'full' && cap && !cap.canPayFull) blockedReason = 'Deposits (' + fmtNum(cap.totalDeposits) + ') are below full payoff (' + fmtNum(openLoan.totalOwed) + ').';
        else if (src === 'deposits' && cap && cap.maxAmount <= 0) blockedReason = 'No unlocked GoonBank deposits available.';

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
        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if ((me.account.withdrawable ?? 0) < 10) blockedReason = 'Requires at least 10 unlocked ClodCoins.';
      } else if (cmd === 'bond_redeem') {
        const activeBonds = getRunnerActiveBonds();
        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if (activeBonds.length === 0) blockedReason = 'No active bonds to sell.';
      } else if (cmd === 'seed') {
        if (!isAuthed) blockedReason = 'Sign in with Discord first.';
        else if (!hasToken) blockedReason = 'Save your personal Clod API token below to seed reserves.';
        else if (clodOffline) blockedReason = 'Clod API is offline.';
      }

      if (cmd !== 'repay' && repayScoreWrap) {
        repayScoreWrap.innerHTML = '';
        repayScoreWrap.classList.add('hidden');
      }

      renderRunnerStatStrip();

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
              pt.termDays + 'd · ' + (pt.dailyRateBps / 100).toFixed(2) + '%/d (+' + fmtNum(pt.totalReturnPct) + '%)' +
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
                'Bond #' + b.id + ' (' + b.termDays + 'd) · ~' + fmtNum(b.valuation.netBuybackPayout) + ' vs Face ' + fmtNum(b.faceValue) +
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

    function renderCommandRunner(forceRebuildFields = false) {
      const cmd = RUNNER_COMMANDS[state.runner.cmd] ? state.runner.cmd : 'deposit';
      state.runner.cmd = cmd;

      document.querySelectorAll('#runnerCommandTabs .tab').forEach((el) => {
        const isAct = el.dataset.rcmd === cmd;
        el.classList.toggle('active', isAct);
        el.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });

      const fieldsEl = document.getElementById('runnerFields');
      if (fieldsEl && (forceRebuildFields || state.runner.renderedCmd !== cmd)) {
        fieldsEl.innerHTML = buildRunnerFieldsHtml(cmd);
        state.runner.renderedCmd = cmd;
      }

      syncRunnerDynamicSelects();
      updateRunnerState();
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
        updateRunnerState();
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
            : ('Deposited ' + fmtNum(res.amount ?? amount) + ' (entry #' + res.entryId + ').');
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
            : ('Withdrew ' + fmtNum(res.amount ?? amount) + ' to wallet (entry #' + res.entryId + ').');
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
          const rateTxt = res.loan?.dailyRateBps ? (' @ ' + (res.loan.dailyRateBps / 100).toFixed(2) + '%/d') : '';
          const msg = 'Disbursed Loan #' + res.loan.id + ' for ' + fmtNum(amount) + rateTxt + '.';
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
              ? ('Applied ' + fmtNum(res.amount) + ' from GoonBank deposits.' + scoreSuffix)
              : ('Repaid ' + fmtNum(res.amount) + ' from Wallet (entry #' + res.entryId + ').' + scoreSuffix);
          return { status: res.queued ? 'queued' : 'ok', msg };
        };
      } else if (cmd === 'bond_buy') {
        const termDays = Number(document.getElementById('runnerBondTerm')?.value);
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (![1, 3, 7, 30].includes(termDays)) {
          showInlineStatus('runnerFeedback', 'Select a valid maturity (1d, 3d, 7d, or 30d).', 'error');
          return;
        }
        if (!Number.isFinite(amount) || amount < 10) {
          showInlineStatus('runnerFeedback', 'Minimum bond principal is 10.', 'error');
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/bonds/buy', { termDays, amount });
          const msg = 'Locked ' + res.bond.termDays + 'd Bond #' + res.bond.id + ' (' + fmtNum(res.bond.principal) + ' → ' + fmtNum(res.bond.faceValue) + ').';
          return { status: 'ok', msg };
        };
      } else if (cmd === 'bond_redeem') {
        const bondId = Number(document.getElementById('runnerBondSelect')?.value);
        const activeBonds = getRunnerActiveBonds();
        const bond = activeBonds.find((b) => b.id === bondId);
        if (!bond) {
          showInlineStatus('runnerFeedback', 'Select an active bond.', 'error');
          return;
        }
        if (!window.confirm('Sell GoonBank Bond #' + bond.id + ' early for ~' + fmtNum(bond.valuation.netBuybackPayout) + ' (vs ' + fmtNum(bond.faceValue) + ' at maturity)?')) {
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/bonds/' + bond.id + '/redeem');
          const msg = 'Sold Bond #' + bond.id + ' early for ' + fmtNum(res.payout) + '.';
          return { status: 'ok', msg };
        };
      } else if (cmd === 'seed') {
        const amount = Number(document.getElementById('runnerAmount')?.value);
        if (!Number.isFinite(amount) || amount <= 0) {
          showInlineStatus('runnerFeedback', 'Enter a valid seed amount.', 'error');
          return;
        }
        if (!window.confirm('Seed ' + fmtNum(amount) + ' into GoonBank vault reserves? This does not add to your personal deposit balance.')) {
          return;
        }
        actionFn = async () => {
          const res = await apiMutate('POST', '/api/actions/seed', { amount });
          const msg = 'Seeded ' + fmtNum(res.amount ?? amount) + ' into vault reserves (entry #' + res.entryId + ').';
          return { status: 'ok', msg };
        };
      }

      if (!actionFn) return;
      state.runner.busy = true;
      updateRunnerState();
      try {
        const result = await actionFn();
        showInlineStatus('runnerFeedback', result.msg, 'ok');
        appendRunnerLog(cmd, result.status, result.msg);
        const amtEl = document.getElementById('runnerAmount');
        if (amtEl && !amtEl.disabled) amtEl.value = '';
        await Promise.all([load(), loadFed()]);
      } catch (err) {
        const errMsg = err?.message || 'Command failed';
        showInlineStatus('runnerFeedback', errMsg, 'error');
        appendRunnerLog(cmd, 'error', errMsg);
      } finally {
        state.runner.busy = false;
        renderCommandRunner(false);
      }
    }

    function bindRunnerEvents() {
      if (runnerEventsBound) return;
      runnerEventsBound = true;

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
        updateRunnerState();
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
        updateRunnerState();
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
    }

    bindRunnerEvents();
    renderCommandRunner(true);`;
