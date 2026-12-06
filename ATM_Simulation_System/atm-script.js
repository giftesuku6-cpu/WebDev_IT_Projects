(function () {
  'use strict';

  var STORAGE_KEY = 'atm-simulation:v1';
  var DEMO_PIN = '1234';
  var MAX_PIN_ATTEMPTS = 3;
  var DAILY_LIMIT = 100000;
  var SESSION_SECONDS = 120;

  var state = {
    balance: 42500,
    transactions: [],
    dailyWithdrawn: 0
  };

  var session = {
    pin: '',
    attempts: 0,
    timer: null,
    secondsLeft: SESSION_SECONDS,
    withdrawnThisSession: 0
  };

  var els = {
    views: {},
    pinDots: document.getElementById('pinDots'),
    pinFeedback: document.getElementById('pinFeedback'),
    menuBalance: document.getElementById('menuBalance'),
    balanceAmount: document.getElementById('balanceAmount'),
    sessionTimer: document.getElementById('sessionTimer'),
    menuDate: document.getElementById('menuDate'),
    withdrawInput: document.getElementById('withdrawAmount'),
    withdrawFeedback: document.getElementById('withdrawFeedback'),
    depositInput: document.getElementById('depositAmount'),
    depositFeedback: document.getElementById('depositFeedback'),
    goodbyeSummary: document.getElementById('goodbyeSummary'),
    logList: document.getElementById('logList'),
    logEmpty: document.getElementById('logEmpty')
  };

  ['viewWelcome', 'viewPin', 'viewMenu', 'viewBalance', 'viewWithdraw', 'viewDeposit', 'viewGoodbye']
    .forEach(function (id) { els.views[id] = document.getElementById(id); });

  /* ---------- Storage ---------- */

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (typeof data.balance === 'number' && isFinite(data.balance) && data.balance >= 0) {
        state.balance = data.balance;
      }
      if (Array.isArray(data.transactions)) {
        state.transactions = data.transactions.filter(isValidTx).slice(0, 50);
      }
      if (typeof data.dailyWithdrawn === 'number' && data.dailyWithdrawn >= 0) {
        state.dailyWithdrawn = data.dailyWithdrawn;
      }
    } catch (err) {
      /* corrupt storage: start fresh */
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) { /* storage full or blocked */ }
  }

  function isValidTx(tx) {
    return tx && typeof tx.type === 'string' && typeof tx.amount === 'number' && isFinite(tx.amount) && typeof tx.time === 'string';
  }

  /* ---------- Rendering ---------- */

  function showView(id) {
    Object.keys(els.views).forEach(function (key) {
      els.views[key].classList.toggle('hidden', key !== id);
    });
    var firstFocusable = els.views[id].querySelector('button, input');
    if (firstFocusable) firstFocusable.focus({ preventScroll: true });
  }

  function money(value) {
    return '\u20A6' + Number(value).toLocaleString('en-NG', {
      minimumFractionDigits: 2, maximumFractionDigits: 2
    });
  }

  function syncBalances() {
    var text = money(state.balance);
    els.menuBalance.textContent = text;
    els.balanceAmount.textContent = text;
  }

  function renderLog() {
    if (!state.transactions.length) {
      els.logList.innerHTML = '';
      els.logEmpty.classList.remove('hidden');
      return;
    }
    els.logEmpty.classList.add('hidden');
    els.logList.innerHTML = state.transactions.map(function (tx) {
      var credit = tx.type === 'Deposit';
      var sign = credit ? '+' : '\u2212';
      return '' +
        '<li>' +
          '<span class="log-info">' +
            '<span class="log-type">' + escapeHtml(tx.type) + (tx.note ? ' \u00b7 ' + escapeHtml(tx.note) : '') + '</span>' +
            '<span class="log-time">' + escapeHtml(tx.time) + '</span>' +
          '</span>' +
          '<span class="log-amount ' + (credit ? 'credit' : 'debit') + '">' + sign + money(tx.amount) + '</span>' +
        '</li>';
    }).join('');
  }

  function addTransaction(type, amount, note) {
    state.transactions.unshift({
      type: type,
      amount: amount,
      note: note || '',
      time: new Date().toLocaleString('en-NG', { hour12: false })
    });
    state.transactions = state.transactions.slice(0, 50);
    saveState();
    renderLog();
  }

  function feedback(el, text, kind) {
    el.textContent = text;
    el.className = 'feedback ' + kind;
  }

  function clearFeedback(el) {
    el.textContent = '';
    el.className = 'feedback hidden';
  }

  /* ---------- PIN ---------- */

  function updateDots() {
    Array.prototype.forEach.call(els.pinDots.children, function (dot, i) {
      dot.textContent = i < session.pin.length ? '\u2022' : '';
      dot.classList.toggle('filled', i < session.pin.length);
    });
  }

  function handleKey(key) {
    clearFeedback(els.pinFeedback);

    if (key === 'clear') {
      session.pin = '';
      updateDots();
      return;
    }
    if (key === 'enter') {
      submitPin();
      return;
    }
    if (session.pin.length < 4) {
      session.pin += key;
      updateDots();
      if (session.pin.length === 4) submitPin();
    }
  }

  function submitPin() {
    if (session.pin.length < 4) {
      feedback(els.pinFeedback, 'PIN must be 4 digits.', 'err');
      return;
    }

    if (session.pin === DEMO_PIN) {
      session.attempts = 0;
      session.pin = '';
      updateDots();
      startSession();
      return;
    }

    session.attempts += 1;
    session.pin = '';
    updateDots();
    var left = MAX_PIN_ATTEMPTS - session.attempts;

    if (left <= 0) {
      feedback(els.pinFeedback, 'Card blocked after 3 incorrect attempts. Session ended.', 'err');
      setTimeout(endSession, 1600);
    } else {
      feedback(els.pinFeedback, 'Incorrect PIN. ' + left + ' attempt' + (left === 1 ? '' : 's') + ' left.', 'err');
    }
  }

  /* ---------- Session ---------- */

  function startSession() {
    clearFeedback(els.pinFeedback);
    session.secondsLeft = SESSION_SECONDS;
    session.withdrawnThisSession = 0;
    showView('viewMenu');
    updateBalanceView();
    startTimer();
  }

  function startTimer() {
    stopTimer();
    renderTimer();
    session.timer = setInterval(function () {
      session.secondsLeft -= 1;
      renderTimer();
      if (session.secondsLeft <= 0) {
        stopTimer();
        endSession('Your session timed out for security. Card returned.');
      }
    }, 1000);
  }

  function stopTimer() {
    if (session.timer) clearInterval(session.timer);
    session.timer = null;
  }

  function renderTimer() {
    var m = Math.floor(session.secondsLeft / 60);
    var s = session.secondsLeft % 60;
    els.sessionTimer.textContent = 'SESSION ' + (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
  }

  function updateBalanceView() {
    syncBalances();
    els.menuDate.textContent = new Date().toLocaleDateString('en-NG');
    var remaining = Math.max(0, DAILY_LIMIT - state.dailyWithdrawn);
    var note = document.getElementById('balanceNote');
    if (note) {
      note.textContent = 'Daily withdrawal limit remaining: ' + money(remaining) + '.';
    }
  }

  function endSession(reason) {
    stopTimer();
    session.pin = '';
    updateDots();
    els.goodbyeSummary.textContent = reason ||
      'Withdrawn this session: ' + money(session.withdrawnThisSession) + '. Balance: ' + money(state.balance) + '.';
    showView('viewGoodbye');
  }

  /* ---------- Transactions ---------- */

  function withdraw() {
    clearFeedback(els.withdrawFeedback);
    var amount = Number(els.withdrawInput.value);

    if (!els.withdrawInput.value.trim() || !isFinite(amount) || amount <= 0) {
      feedback(els.withdrawFeedback, 'Enter an amount greater than zero.', 'err');
      return;
    }
    if (amount % 100 !== 0) {
      feedback(els.withdrawFeedback, 'Amount must be a multiple of ₦100.', 'err');
      return;
    }
    if (amount > state.balance) {
      feedback(els.withdrawFeedback, 'Insufficient funds. Available: ' + money(state.balance) + '.', 'err');
      return;
    }
    if (amount > DAILY_LIMIT - state.dailyWithdrawn) {
      feedback(els.withdrawFeedback, 'That exceeds your remaining daily limit of ' + money(DAILY_LIMIT - state.dailyWithdrawn) + '.', 'err');
      return;
    }

    state.balance -= amount;
    state.dailyWithdrawn += amount;
    session.withdrawnThisSession += amount;
    addTransaction('Withdrawal', amount, 'cash dispensed');
    saveState();
    syncBalances();

    els.withdrawInput.value = '';
    feedback(els.withdrawFeedback, 'Dispensing ' + money(amount) + '. New balance: ' + money(state.balance) + '.', 'ok');

    if (state.balance <= 0) {
      setTimeout(function () { endSession('Your balance is now ' + money(0) + '. Card returned.'); }, 1400);
    }
  }

  function deposit() {
    clearFeedback(els.depositFeedback);
    var amount = Number(els.depositInput.value);

    if (!els.depositInput.value.trim() || !isFinite(amount) || amount <= 0) {
      feedback(els.depositFeedback, 'Enter an amount greater than zero.', 'err');
      return;
    }
    if (amount < 100) {
      feedback(els.depositFeedback, 'Minimum deposit is ₦100.', 'err');
      return;
    }

    state.balance += amount;
    addTransaction('Deposit', amount, 'cash accepted');
    saveState();
    syncBalances();

    els.depositInput.value = '';
    feedback(els.depositFeedback, 'Deposited ' + money(amount) + '. New balance: ' + money(state.balance) + '.', 'ok');
  }

  /* ---------- Events ---------- */

  document.getElementById('startBtn').addEventListener('click', function () {
    session.pin = '';
    session.attempts = 0;
    updateDots();
    clearFeedback(els.pinFeedback);
    showView('viewPin');
  });

  document.getElementById('keypad').addEventListener('click', function (event) {
    var button = event.target.closest('button[data-key]');
    if (button) handleKey(button.getAttribute('data-key'));
  });

  document.addEventListener('keydown', function (event) {
    if (els.views.viewPin.classList.contains('hidden')) return;
    if (/^[0-9]$/.test(event.key)) handleKey(event.key);
    else if (event.key === 'Backspace') { session.pin = session.pin.slice(0, -1); updateDots(); }
    else if (event.key === 'Enter') submitPin();
  });

  document.querySelectorAll('[data-view]').forEach(function (button) {
    button.addEventListener('click', function () {
      var target = button.getAttribute('data-view');
      if (target === 'viewMenu') updateBalanceView();
      if (target === 'viewBalance') updateBalanceView();
      if (target === 'viewWithdraw') {
        clearFeedback(els.withdrawFeedback);
        els.withdrawInput.value = '';
      }
      if (target === 'viewDeposit') {
        clearFeedback(els.depositFeedback);
        els.depositInput.value = '';
      }
      showView(target);
    });
  });

  document.querySelector('[data-action="exit"]').addEventListener('click', function () {
    endSession('You have been logged out. Card returned.');
  });

  document.getElementById('withdrawBtn').addEventListener('click', withdraw);
  document.getElementById('depositBtn').addEventListener('click', deposit);

  els.withdrawInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') withdraw(); });
  els.depositInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') deposit(); });

  document.getElementById('doneBtn').addEventListener('click', function () {
    clearFeedback(els.pinFeedback);
    showView('viewWelcome');
  });

  document.getElementById('clearLogBtn').addEventListener('click', function () {
    if (!state.transactions.length) return;
    if (!window.confirm('Clear the transaction history? Your balance is not affected.')) return;
    state.transactions = [];
    saveState();
    renderLog();
  });

  /* ---------- Helpers ---------- */

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /* ---------- Init ---------- */

  loadState();
  syncBalances();
  renderLog();
  updateDots();
})();
