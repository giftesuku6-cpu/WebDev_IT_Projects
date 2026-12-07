(function () {
  'use strict';

  var STORAGE_KEY = 'student-results:v1';
  var Settings = { passMark: 40 };

  var els = {
    form: document.getElementById('studentForm'),
    name: document.getElementById('studentName'),
    score: document.getElementById('studentScore'),
    passMark: document.getElementById('passMark'),
    submit: document.getElementById('submitBtn'),
    cancelEdit: document.getElementById('cancelEdit'),
    formTitle: document.getElementById('formTitle'),
    message: document.getElementById('formMessage'),
    body: document.getElementById('resultsBody'),
    table: document.getElementById('resultsTable'),
    empty: document.getElementById('emptyState'),
    count: document.getElementById('statCount'),
    average: document.getElementById('statAverage'),
    passed: document.getElementById('statPassed'),
    failed: document.getElementById('statFailed'),
    banner: document.getElementById('topBanner'),
    topName: document.getElementById('topName'),
    topScore: document.getElementById('topScore'),
    topExtra: document.getElementById('topExtra'),
    clear: document.getElementById('clearBtn'),
    exportBtn: document.getElementById('exportBtn')
  };

  var students = loadStudents();
  var editingId = null;

  /* ---------- Storage ---------- */

  function loadStudents() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.students)) return [];
      Settings.passMark = clampPassMark(parsed.passMark);
      return parsed.students.filter(isValidStudent).map(function (s) {
        return { id: s.id || createId(), name: s.name, score: Number(s.score) };
      });
    } catch (err) {
      return [];
    }
  }

  function saveStudents() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        passMark: Settings.passMark,
        students: students
      }));
    } catch (err) {
      showMessage('Could not save results — your browser storage may be full.', 'error');
    }
  }

  function isValidStudent(s) {
    return s && typeof s.name === 'string' && s.name.trim() !== '' &&
      isFinite(Number(s.score));
  }

  function createId() {
    return 'stu-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function clampPassMark(value) {
    var n = Number(value);
    if (!isFinite(n) || n < 0 || n > 100) return 40;
    return Math.round(n);
  }

  /* ---------- Grading ---------- */

  // Standard 5-band scale: A 70+, B 60+, C 50+, D 45+, E 40+, F below pass mark.
  function getGrade(score, passMark) {
    if (score >= 70) return 'A';
    if (score >= 60) return 'B';
    if (score >= 50) return 'C';
    if (score >= 45) return 'D';
    if (score >= Math.max(passMark, 40)) return 'E';
    return 'F';
  }

  function isPassing(score, passMark) {
    return score >= passMark;
  }

  /* ---------- Rendering ---------- */

  function render() {
    renderStats();
    renderTable();
    renderBanner();
  }

  function renderStats() {
    var total = students.length;
    els.count.textContent = String(total);

    if (!total) {
      els.average.textContent = '\u2014';
      els.passed.textContent = '0';
      els.failed.textContent = '0';
      return;
    }

    var sum = 0;
    var passed = 0;
    students.forEach(function (s) {
      sum += s.score;
      if (isPassing(s.score, Settings.passMark)) passed += 1;
    });

    els.average.textContent = (sum / total).toFixed(1);
    els.passed.textContent = String(passed);
    els.failed.textContent = String(total - passed);
    els.passed.nextElementSibling.textContent = 'pass mark ' + Settings.passMark;
    els.failed.nextElementSibling.textContent = 'pass mark ' + Settings.passMark;
  }

  function renderBanner() {
    if (!students.length) {
      els.banner.classList.add('hidden');
      return;
    }
    var highest = students.reduce(function (best, s) {
      return s.score > best.score ? s : best;
    }, students[0]);
    var tied = students.filter(function (s) { return s.score === highest.score; }).length;

    els.topName.textContent = highest.name;
    els.topScore.textContent = highest.score + '/100';
    els.topExtra.textContent = tied > 1 ? '(' + tied + ' students tied)' : '(grade ' + getGrade(highest.score, Settings.passMark) + ')';
    els.banner.classList.remove('hidden');
  }

  function renderTable() {
    if (!students.length) {
      els.empty.classList.remove('hidden');
      els.table.classList.add('hidden');
      els.body.innerHTML = '';
      return;
    }

    els.empty.classList.add('hidden');
    els.table.classList.remove('hidden');

    var rows = students.map(function (s, index) {
      var grade = getGrade(s.score, Settings.passMark);
      var passed = isPassing(s.score, Settings.passMark);
      var isTop = s.score === maxScore();
      return '' +
        '<tr data-id="' + escapeAttr(s.id) + '">' +
          '<td class="num">' + (index + 1) + '</td>' +
          '<td class="name-cell">' + escapeHtml(s.name) + (isTop ? ' <span aria-label="highest score">🏆</span>' : '') + '</td>' +
          '<td class="num">' + s.score + '</td>' +
          '<td><span class="grade-badge grade-' + grade + '">' + grade + '</span></td>' +
          '<td><span class="' + (passed ? 'status-pass' : 'status-fail') + '">' + (passed ? 'PASS' : 'FAIL') + '</span></td>' +
          '<td style="text-align:right; white-space:nowrap;">' +
            '<button type="button" class="icon-btn" data-action="edit" title="Edit" aria-label="Edit ' + escapeAttr(s.name) + '">✎</button> ' +
            '<button type="button" class="icon-btn" data-action="delete" title="Delete" aria-label="Delete ' + escapeAttr(s.name) + '">✕</button>' +
          '</td>' +
        '</tr>';
    });

    els.body.innerHTML = rows.join('');
  }

  function maxScore() {
    return students.reduce(function (m, s) { return s.score > m ? s.score : m; }, -Infinity);
  }

  /* ---------- Form ---------- */

  els.form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearMessage();

    var name = els.name.value.trim();
    var scoreRaw = els.score.value.trim();
    var score = Number(scoreRaw);

    if (!name) {
      showMessage('Enter the student\u2019s name.', 'error');
      els.name.focus();
      return;
    }
    if (name.length > 60) {
      showMessage('Name is too long — keep it under 60 characters.', 'error');
      els.name.focus();
      return;
    }
    if (scoreRaw === '' || !isFinite(score)) {
      showMessage('Enter a numeric score between 0 and 100.', 'error');
      els.score.focus();
      return;
    }
    if (score < 0 || score > 100) {
      showMessage('Score must be between 0 and 100.', 'error');
      els.score.focus();
      return;
    }

    var rounded = Math.round(score);
    Settings.passMark = clampPassMark(els.passMark.value);
    els.passMark.value = String(Settings.passMark);

    if (editingId) {
      var target = students.find(function (s) { return s.id === editingId; });
      if (target) {
        target.name = name;
        target.score = rounded;
        showMessage('Updated ' + name + '.', 'success');
      }
      exitEditMode();
    } else {
      students.push({ id: createId(), name: name, score: rounded });
      showMessage('Added ' + name + ' — ' + getGrade(rounded, Settings.passMark) + ', ' +
        (isPassing(rounded, Settings.passMark) ? 'pass' : 'fail') + '.', 'success');
    }

    els.form.reset();
    els.passMark.value = String(Settings.passMark);
    saveStudents();
    render();
    els.name.focus();
  });

  els.body.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-action]');
    if (!button) return;
    var row = button.closest('tr');
    var id = row && row.getAttribute('data-id');
    if (!id) return;

    if (button.getAttribute('data-action') === 'delete') {
      removeStudent(id);
    } else {
      startEdit(id);
    }
  });

  function removeStudent(id) {
    var target = students.find(function (s) { return s.id === id; });
    if (!target) return;
    if (!window.confirm('Remove ' + target.name + ' from the class list?')) return;
    students = students.filter(function (s) { return s.id !== id; });
    if (editingId === id) exitEditMode();
    saveStudents();
    render();
    showMessage('Removed ' + target.name + '.', 'success');
  }

  function startEdit(id) {
    var target = students.find(function (s) { return s.id === id; });
    if (!target) return;
    editingId = id;
    els.name.value = target.name;
    els.score.value = String(target.score);
    els.submit.textContent = 'Save changes';
    els.formTitle.textContent = 'Edit student';
    els.cancelEdit.classList.remove('hidden');
    els.name.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function exitEditMode() {
    editingId = null;
    els.submit.textContent = 'Add student';
    els.formTitle.textContent = 'Add a student';
    els.cancelEdit.classList.add('hidden');
    els.form.reset();
    els.passMark.value = String(Settings.passMark);
  }

  els.cancelEdit.addEventListener('click', function () {
    exitEditMode();
    clearMessage();
  });

  els.clear.addEventListener('click', function () {
    if (!students.length) {
      showMessage('There is nothing to clear yet.', 'error');
      return;
    }
    if (!window.confirm('Clear all students? This cannot be undone.')) return;
    students = [];
    exitEditMode();
    saveStudents();
    render();
    showMessage('All results cleared.', 'success');
  });

  els.exportBtn.addEventListener('click', function () {
    if (!students.length) {
      showMessage('Add at least one student before exporting.', 'error');
      return;
    }
    var payload = {
      exportedAt: new Date().toISOString(),
      passMark: Settings.passMark,
      students: students.map(function (s) {
        return {
          name: s.name,
          score: s.score,
          grade: getGrade(s.score, Settings.passMark),
          status: isPassing(s.score, Settings.passMark) ? 'PASS' : 'FAIL'
        };
      })
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'student-results-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showMessage('Exported ' + students.length + ' result(s).', 'success');
  });

  /* ---------- Helpers ---------- */

  function showMessage(text, type) {
    els.message.textContent = text;
    els.message.className = 'message show ' + type;
  }

  function clearMessage() {
    els.message.textContent = '';
    els.message.className = 'message';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  /* ---------- Init ---------- */

  els.passMark.value = String(Settings.passMark);
  render();
})();
