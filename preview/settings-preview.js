(function () {
  'use strict';

  var salary = window.MoyuSalary;
  var dateUtil = window.MoyuDate;
  var STORAGE_KEY = 'moyu_preview_settings_v1';
  var CONFIGURED_KEY = 'moyu_preview_configured_v1';
  var params = new URLSearchParams(window.location.search);
  var demo = params.get('demo') === '1';

  var salaryInput = document.getElementById('salaryInput');
  var salaryWrap = document.getElementById('salaryWrap');
  var startTime = document.getElementById('startTime');
  var endTime = document.getElementById('endTime');
  var lunchEnabled = document.getElementById('lunchEnabled');
  var lunchFields = document.getElementById('lunchFields');
  var lunchStart = document.getElementById('lunchStart');
  var lunchEnd = document.getElementById('lunchEnd');
  var payday = document.getElementById('payday');
  var careerStart = document.getElementById('careerStart');
  var hideTotals = document.getElementById('hideTotals');
  var weekdayRow = document.getElementById('weekdayRow');
  var saveBtn = document.getElementById('saveBtn');
  var resetBtn = document.getElementById('resetBtn');
  var toast = document.getElementById('toast');
  var workDays = [];
  var toastTimer = null;
  var dirty = false;

  var errorIds = {
    monthlySalary: 'monthlySalaryError',
    startTime: 'startTimeError',
    endTime: 'endTimeError',
    lunchStart: 'lunchStartError',
    lunchEnd: 'lunchEndError',
    workDays: 'workDaysError',
    payday: 'paydayError',
    careerStart: 'careerStartError'
  };

  function loadSettings() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return salary.normalizeSettings(JSON.parse(raw));
    } catch (error) {
      // 忽略损坏的本地存储，回退到默认值。
    }
    return salary.copyDefaults();
  }

  function fillForm(values) {
    salaryInput.value = String(values.monthlySalary);
    startTime.value = values.startTime;
    endTime.value = values.endTime;
    lunchEnabled.checked = !!values.lunchEnabled;
    lunchStart.value = values.lunchStart;
    lunchEnd.value = values.lunchEnd;
    payday.value = String(values.payday);
    careerStart.value = values.careerStart;
    hideTotals.checked = !!values.hideTotals;
    workDays = values.workDays.slice();
    careerStart.max = dateUtil.toDateKey(new Date());
    renderWeekdays();
    toggleLunchFields();
    clearErrors();
  }

  function renderWeekdays() {
    Array.prototype.forEach.call(weekdayRow.querySelectorAll('[data-day]'), function (button) {
      var selected = workDays.indexOf(Number(button.dataset.day)) !== -1;
      button.classList.toggle('weekday-chip--active', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
  }

  function toggleLunchFields() {
    lunchFields.hidden = !lunchEnabled.checked;
  }

  function clearErrors() {
    Object.keys(errorIds).forEach(function (key) {
      var el = document.getElementById(errorIds[key]);
      if (el) {
        el.hidden = true;
        el.textContent = '';
      }
    });
    salaryWrap.classList.remove('input-wrap--error');
  }

  function showErrors(errors) {
    var firstMessage = '';
    var firstKey = '';
    Object.keys(errorIds).forEach(function (key) {
      var el = document.getElementById(errorIds[key]);
      var message = errors[key] || '';
      el.textContent = message;
      el.hidden = !message;
      if (message && !firstMessage) {
        firstMessage = message;
        firstKey = key;
      }
    });
    salaryWrap.classList.toggle('input-wrap--error', !!errors.monthlySalary);
    if (firstMessage) {
      showToast(firstMessage, 2400);
      var errorEl = document.getElementById(errorIds[firstKey]);
      if (errorEl && errorEl.scrollIntoView) errorEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function showToast(message, duration) {
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.hidden = true;
    }, duration || 1800);
  }

  function buildCandidate() {
    return {
      monthlySalary: Number(String(salaryInput.value).replace(/,/g, '')),
      startTime: startTime.value,
      endTime: endTime.value,
      lunchEnabled: lunchEnabled.checked,
      lunchStart: lunchStart.value,
      lunchEnd: lunchEnd.value,
      payday: Number(payday.value),
      careerStart: careerStart.value,
      workDays: workDays.slice(),
      hideTotals: hideTotals.checked
    };
  }

  function initPaydayOptions() {
    for (var day = 1; day <= 31; day++) {
      var option = document.createElement('option');
      option.value = String(day);
      option.textContent = day + '日';
      payday.appendChild(option);
    }
  }

  function onWorkdayClick(event) {
    var button = event.currentTarget;
    var day = Number(button.dataset.day);
    var index = workDays.indexOf(day);

    if (index !== -1) {
      if (workDays.length === 1) {
        showToast('至少保留一个工作日');
        return;
      }
      workDays.splice(index, 1);
    } else {
      workDays.push(day);
      workDays.sort(function (a, b) { return a - b; });
    }

    renderWeekdays();
    clearErrors();
    dirty = true;
  }

  function bindEvents() {
    window.addEventListener('beforeunload', function (event) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    });

    function handleInput() {
      clearErrors();
      dirty = true;
    }

    [salaryInput, startTime, endTime, lunchStart, lunchEnd, payday, careerStart, hideTotals].forEach(function (input) {
      input.addEventListener('input', handleInput);
      input.addEventListener('change', handleInput);
    });

    lunchEnabled.addEventListener('change', function () {
      toggleLunchFields();
      clearErrors();
      dirty = true;
    });

    Array.prototype.forEach.call(document.querySelectorAll('.switch-row[data-switch]'), function (row) {
      row.addEventListener('click', function (event) {
        var input = document.getElementById(row.dataset.switch);
        if (!input || event.target === input) return;
        input.checked = !input.checked;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });

    Array.prototype.forEach.call(weekdayRow.querySelectorAll('[data-day]'), function (button) {
      button.addEventListener('click', onWorkdayClick);
    });

    saveBtn.addEventListener('click', function () {
      var candidate = buildCandidate();
      var check = salary.validateSettings(candidate, new Date());
      if (!check.ok) {
        showErrors(check.errors);
        return;
      }

      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
        window.localStorage.setItem(CONFIGURED_KEY, '1');
      } catch (error) {
        showToast('浏览器无法保存本地设置');
        return;
      }

      dirty = false;
      showToast('已保存', 900);
      setTimeout(function () {
        window.location.href = 'index.html';
      }, 500);
    });

    resetBtn.addEventListener('click', function () {
      if (!window.confirm('将把表单恢复为初始示例配置，点击「保存设置」后生效。')) return;
      fillForm(salary.copyDefaults());
      dirty = true;
      showToast('已填入默认值');
    });
  }

  initPaydayOptions();
  bindEvents();
  fillForm(demo ? salary.copyDefaults() : loadSettings());
})();
