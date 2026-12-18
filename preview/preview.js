(function () {
  'use strict';

  var dateUtil = window.MoyuDate;
  var holidayUtil = window.MoyuHolidays;
  var salary = window.MoyuSalary;
  var params = new URLSearchParams(window.location.search);
  var demo = params.get('demo') === '1';
  var fixedNow = demo ? new Date(2026, 11, 18, 11, 30, 20) : null;

  var QUOTES = [
    '打工就像喝咖啡，苦中带甜。',
    '上班是为了生活，摸鱼是为了快乐。',
    '认真生活，也认真摸鱼。',
    '每一秒的努力，都在悄悄变成底气。',
    '工作是做不完的，快乐是摸得到的。'
  ];

  var settings = salary.copyDefaults();
  var isSampleData = true;
  if (!demo) {
    try {
      var saved = window.localStorage.getItem('moyu_preview_settings_v1');
      if (saved) settings = salary.normalizeSettings(JSON.parse(saved));
      isSampleData = !window.localStorage.getItem('moyu_preview_configured_v1');
    } catch (error) {
      settings = salary.copyDefaults();
      isSampleData = true;
    }
  }

  var quoteIndex = demo ? 0 : getDailyIndex(QUOTES, new Date());
  var state = getState();
  var sheetOpen = false;

  function getNow() {
    return fixedNow ? new Date(fixedNow.getTime()) : new Date();
  }

  function getState() {
    return salary.computeState(settings, getNow());
  }

  function getDailyIndex(list, date) {
    var seed = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    return seed % list.length;
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function trimNumber(value) {
    return Number(value).toFixed(2).replace(/\.?0+$/, '');
  }

  function renderCopy() {
    setText('quoteText', QUOTES[quoteIndex]);
  }

  function render() {
    state = getState();

    setText('statusTime', state.timeHourMinuteText);
    setText('dateMonthDayText', state.dateMonthDayText);
    setText('dateYearText', state.dateYearText);
    setText('dateWeekdayText', state.dateWeekdayText);
    setText('timeText', state.timeText);
    setText('rankText', state.rankText);
    setText('statusText', state.statusText);
    setText('earnedTodayText', state.earnedTodayText);
    setText('workedTodayText', state.workedTodayText);
    setText('hourlyRateText', state.hourlyRateText);
    setText('restText', state.restText);
    setText('monthWorkDays', String(state.monthWorkDays));
    setText('remainingWorkDays', String(state.remainingWorkDays));
    setText('monthEarnedText', state.monthEarnedText);
    setText('careerDays', String(state.careerDays));
    setText('careerStartShortText', state.careerStartShortText);
    setText('careerEarnedText', state.careerEarnedText);
    setText('countdownLabel', state.countdownLabel);
    setText('countdownValue', state.countdownText);
    setText('tomorrowLabel', state.tomorrowLabel);
    setText('paydayLabel', state.paydayLabel);
    setText('paydayText', state.paydayText);
    setText('holidayText', state.holidayText);
    setText('todayProgressText', state.todayProgressText);
    setText('countdownCaption', '今天 ' + state.endTimeText + ' 结束');

    document.getElementById('statusDot').className = 'status-dot status-dot--' + state.statusKey;
    document.getElementById('todayProgressBlock').hidden = !state.workday;
    document.getElementById('todayProgressFill').style.width = state.todayProgressPercent + '%';
    document.getElementById('countdownCaption').hidden = state.countdownMode !== 'countdown';
    document.getElementById('sampleBanner').hidden = !isSampleData;
    document.getElementById('earnedTodayText').className = 'hero-amount ' + state.earnedTodaySizeClass;
    document.getElementById('monthEarnedText').className = 'ledger-value ledger-value--money ' + state.monthEarnedSizeClass;
    document.getElementById('careerEarnedText').className = 'ledger-value ledger-value--money ' + state.careerEarnedSizeClass;

    var countdown = document.getElementById('countdownValue');
    countdown.className = 'countdown-value' +
      (state.countdownMode === 'countdown' ? '' : ' countdown-value--text');

    var privacy = document.getElementById('privacyBtn');
    privacy.setAttribute('aria-label', state.hideTotals ? '显示所有金额' : '隐藏所有金额');
    document.getElementById('privacyIcon').src = state.hideTotals
      ? '../assets/icons/eye-slash.png'
      : '../assets/icons/eye.png';

    renderCopy();
  }

  function togglePrivacy() {
    settings = Object.assign({}, settings, { hideTotals: !settings.hideTotals });
    if (!demo) {
      try {
        window.localStorage.setItem('moyu_preview_settings_v1', JSON.stringify(settings));
      } catch (error) {
        // 浏览器禁用本地存储时忽略即可。
      }
    }
    render();
  }

  function buildSheet(type) {
    var current = getState();
    var currentDate = getNow();

    if (type === 'detail') {
      return {
        title: '今日收入明细',
        subtitle: current.dateText + ' · ' + current.statusText + ' · ' + current.fishText,
        rows: [
          { label: '今日已赚', value: '¥' + current.earnedTodayText, accent: true },
          { label: '今日工作时长', value: current.workedTodayText },
          { label: '本月折算时薪', value: current.hourlyRateText },
          { label: '午休已休', value: current.restText }
        ],
        footer: '本月折算时薪 = 月薪 ÷ 本月工作日 ÷ 每日计薪 ' +
          trimNumber(current.paidSecondsPerDay / 3600) +
          ' 小时；今日已赚 = 今日已计薪秒数 ÷ 3600 × 时薪。'
      };
    }

    if (type === 'summary') {
      return {
        title: '本月小结',
        subtitle: currentDate.getFullYear() + '年' + (currentDate.getMonth() + 1) + '月 · 工作日与收入',
        rows: [
          { label: '本月工作日', value: current.monthWorkDaysText },
          { label: '已完成工作日', value: current.completedMonthWorkdays + '天' },
          { label: '剩余工作日', value: current.remainingWorkDaysText },
          { label: '本月已赚', value: current.monthEarnedText, accent: true }
        ],
        footer: '本月已赚 = 本月已计薪秒数 ÷ 3600 × 本月折算时薪；累计牛马费 = 入职以来已计薪秒数 ÷ 3600 × 平均时薪（按 21.75 天/月估算）。按当前设置估算，未扣个税与社保；工作日按所选星期统计，未扣法定节假日。'
      };
    }

    if (type === 'holidays') {
      var holidays = holidayUtil.getUpcomingHolidays(currentDate, 8);
      return {
        title: '接下来的假期',
        subtitle: '放轻松，日子有盼头',
        rows: holidays.map(function (holiday) {
          var start = dateUtil.fromDateKey(holiday.startDate);
          var end = dateUtil.fromDateKey(holiday.endDate);
          var range = dateUtil.formatShortDateCN(start);
          if (holiday.endDate !== holiday.startDate) {
            range += '–' + dateUtil.formatShortDateCN(end);
          }
          return {
            label: holiday.name + ' · ' + range,
            value: holiday.ongoing ? '假期中' : (holiday.days === 0 ? '今天' : holiday.days + '天'),
            accent: holiday.ongoing || holiday.days <= 7
          };
        }),
        footer: '2026–2027 年日期来自国务院办公厅放假通知；2028 年起仅展示固定日期节日。假期仅用于倒计时，不改变工作日设置。'
      };
    }

    return null;
  }

  function openSheet(type) {
    var sheet = buildSheet(type);
    if (!sheet) return;

    setText('sheetTitle', sheet.title);
    setText('sheetSubtitle', sheet.subtitle);
    setText('sheetFooter', sheet.footer);

    var rows = document.getElementById('sheetRows');
    rows.textContent = '';
    sheet.rows.forEach(function (row) {
      var rowEl = document.createElement('div');
      rowEl.className = 'sheet-row';

      var labelEl = document.createElement('span');
      labelEl.className = 'sheet-row-label';
      labelEl.textContent = row.label;

      var valueEl = document.createElement('span');
      valueEl.className = 'sheet-row-value' + (row.accent ? ' sheet-row-value--accent' : '');
      valueEl.textContent = row.value;

      rowEl.appendChild(labelEl);
      rowEl.appendChild(valueEl);
      rows.appendChild(rowEl);
    });

    document.getElementById('sheetMask').hidden = false;
    sheetOpen = true;
    document.getElementById('sheetClose').focus();
  }

  function closeSheet() {
    document.getElementById('sheetMask').hidden = true;
    sheetOpen = false;
  }

  function bindEvents() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-tool]'), function (button) {
      button.addEventListener('click', function () {
        var tool = button.dataset.tool;
        if (tool === 'privacy') {
          togglePrivacy();
        } else if (tool === 'settings') {
          window.location.href = 'settings.html' + (demo ? '?demo=1' : '');
        } else {
          openSheet(tool);
        }
      });
    });

    document.getElementById('quoteBtn').addEventListener('click', function () {
      quoteIndex = (quoteIndex + 1) % QUOTES.length;
      renderCopy();
    });

    document.getElementById('sampleBanner').addEventListener('click', function () {
      window.location.href = 'settings.html' + (demo ? '?demo=1' : '');
    });

    document.getElementById('sheetClose').addEventListener('click', closeSheet);
    document.getElementById('sheetMask').addEventListener('click', function (event) {
      if (event.target === event.currentTarget) closeSheet();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && sheetOpen) closeSheet();
    });
  }

  bindEvents();
  render();
  if (!fixedNow) {
    window.setInterval(render, 1000);
  }
})();
