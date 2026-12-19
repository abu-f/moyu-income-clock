const test = require('node:test');
const assert = require('node:assert/strict');

const dateUtil = require('../utils/date');
const salary = require('../utils/salary');
const store = require('../utils/store');
const slack = require('../utils/slack');

function setByPath(target, path, value) {
  const parts = path.split('.');
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cursor[parts[i]]) cursor[parts[i]] = {};
    cursor = cursor[parts[i]];
  }
  cursor[parts[parts.length - 1]] = value;
}

function createWxStub() {
  const storage = {};
  const calls = {
    navigateTo: [],
    navigateBack: 0,
    reLaunch: [],
    showToast: [],
    showModal: [],
    enableAlertBeforeUnload: 0,
    disableAlertBeforeUnload: 0,
    pageScrollTo: []
  };

  return {
    storage,
    calls,
    api: {
      getStorageSync(key) {
        return storage[key] === undefined ? '' : storage[key];
      },
      setStorageSync(key, value) {
        storage[key] = JSON.parse(JSON.stringify(value));
      },
      removeStorageSync(key) {
        delete storage[key];
      },
      navigateTo(options) {
        calls.navigateTo.push(options.url);
      },
      navigateBack(options) {
        calls.navigateBack += 1;
        if (options && options.success) options.success({});
      },
      reLaunch(options) {
        calls.reLaunch.push(options.url);
      },
      showToast(options) {
        calls.showToast.push(options);
      },
      showModal(options) {
        calls.showModal.push(options);
        if (options.success) options.success({ confirm: true, cancel: false });
      },
      enableAlertBeforeUnload() {
        calls.enableAlertBeforeUnload += 1;
      },
      disableAlertBeforeUnload() {
        calls.disableAlertBeforeUnload += 1;
      },
      pageScrollTo(options) {
        calls.pageScrollTo.push(options);
      }
    }
  };
}

function loadPage(modulePath) {
  let captured = null;
  global.Page = (config) => { captured = config; };
  delete require.cache[require.resolve(modulePath)];
  require(modulePath);

  const page = Object.assign({}, captured);
  page.data = JSON.parse(JSON.stringify(captured.data));
  page.setData = function (patch) {
    Object.keys(patch).forEach((key) => setByPath(this.data, key, patch[key]));
  };
  return page;
}

test('首页 Page：加载、隐私切换、弹层、设置跳转与定时器清理', () => {
  const wxStub = createWxStub();
  global.wx = wxStub.api;
  const page = loadPage('../pages/index/index.js');

  page.onLoad();
  page.onShow();
  assert.ok(page.data.dateText.includes('年'));
  assert.ok(page.data.timeText.includes(':'));
  assert.equal(page.data.sheet.visible, false);
  assert.equal(page.data.monthWorkDays, 23);
  assert.equal(page.data.isSampleData, true);

  const before = page.data.hideTotals;
  page.togglePrivacy();
  assert.equal(page.data.hideTotals, !before);
  assert.equal(page.data.earnedTodayText, '***');
  assert.equal(page.data.hourlyRateText, '¥***');
  assert.equal(wxStub.storage[store.STORAGE_KEY].hideTotals, !before);
  page.togglePrivacy();
  assert.equal(page.data.hideTotals, before);
  assert.equal(store.hasUserSettings(), false);

  page.openSheet('detail');
  assert.equal(page.data.sheet.visible, true);
  assert.equal(page.data.sheet.title, '今日收入明细');
  assert.equal(page.data.sheet.rows.length, 5);
  assert.equal(page.data.sheet.rows[1].label, '其中：带薪摸鱼');
  assert.equal(page.data.sheet.rows[1].value, '未记录');
  page.closeSheet();
  assert.equal(page.data.sheet.visible, false);

  page.openSheet('summary');
  assert.equal(page.data.sheet.title, '本月小结');
  assert.equal(page.data.sheet.rows.length, 4);

  page.openSheet('holidays');
  assert.equal(page.data.sheet.title, '接下来的假期');
  assert.ok(page.data.sheet.rows.length >= 1);
  assert.match(page.data.sheet.rows[0].label, /元旦|春节|清明|劳动节|端午|中秋|国庆/);

  page.onQuoteTap();
  assert.ok(page.data.quoteText.length > 0);

  page.goSettings();
  assert.deepEqual(wxStub.calls.navigateTo, ['/pages/settings/settings']);

  assert.ok(page._ticker);
  page.onHide();
  assert.equal(page._ticker, null);
  page.onUnload();
});

test('首页摸鱼：当日记录、快捷累加、校验、隐私与清空', () => {
  const wxStub = createWxStub();
  global.wx = wxStub.api;
  const page = loadPage('../pages/index/index.js');
  page.onLoad();
  page.onShow();

  page.settings = Object.assign({}, salary.DEFAULT_SETTINGS, {
    startTime: '00:00',
    endTime: '23:59',
    lunchEnabled: false,
    workDays: [0, 1, 2, 3, 4, 5, 6]
  });
  page.refresh();
  const nowState = salary.computeState(page.settings, new Date());
  const dateKey = nowState.dateKey;
  assert.equal(page.data.workday, true);
  assert.equal(page.data.slack.hasRecord, false);
  assert.equal(page.data.slack.earnedText, '¥0.00');
  assert.ok(page.data.slack.maxMinutes > 30);

  page.openSlackSheet();
  assert.equal(page.data.slackSheetVisible, true);
  assert.equal(page.data.slackInput, '');
  assert.equal(page.data.slackPreviewText, '—');

  page.onSlackInput({ detail: { value: '30' } });
  assert.equal(page.data.slackPreviewText, slack.computeSlack(nowState, 30).earnedText);
  page.onSlackQuickAdd({ currentTarget: { dataset: { minutes: 15 } } });
  assert.equal(page.data.slackInput, '45');

  page.onSlackInput({ detail: { value: '99999' } });
  page.onSlackSave();
  assert.match(page.data.slackInputError, /最多可记/);
  assert.equal(page.data.slackSheetVisible, true);
  assert.equal(store.loadSlackMinutes(dateKey), 0);

  page.onSlackInput({ detail: { value: '30' } });
  page.onSlackSave();
  assert.equal(page.data.slackSheetVisible, false);
  assert.equal(page.data.slack.hasRecord, true);
  assert.equal(page.data.slack.minutes, 30);
  assert.equal(page.data.slack.durationText, '30分钟');
  assert.equal(store.loadSlackMinutes(dateKey), 30);
  assert.equal(store.hasUserSettings(), false);

  page.togglePrivacy();
  assert.equal(page.data.hideTotals, true);
  assert.equal(page.data.slack.earnedText, '¥***');
  assert.equal(page.data.slack.percentText, '已隐藏');
  page.togglePrivacy();
  assert.equal(page.data.slack.earnedText, slack.computeSlack(nowState, 30).earnedText);

  page.openSheet('detail');
  assert.equal(page.data.sheet.rows.length, 5);
  const slackRow = page.data.sheet.rows.find((row) => row.label === '其中：带薪摸鱼');
  assert.match(slackRow.value, /^30分钟 · ¥/);
  page.closeSheet();

  page.openSlackSheet();
  assert.equal(page.data.slackInput, '30');
  page.onSlackClear();
  assert.equal(page.data.slackSheetVisible, false);
  assert.equal(page.data.slack.hasRecord, false);
  assert.equal(store.loadSlackMinutes(dateKey), 0);

  page.onHide();
});

test('设置 Page：读取已保存设置、校验失败、保存成功与工作日切换', async () => {
  const wxStub = createWxStub();
  global.wx = wxStub.api;
  wxStub.api.setStorageSync(store.STORAGE_KEY, Object.assign({}, salary.DEFAULT_SETTINGS, {
    monthlySalary: 9000,
    workDays: [1, 2, 3, 4, 5],
    hideTotals: false
  }));

  const page = loadPage('../pages/settings/settings.js');
  page.onLoad();
  assert.equal(page.data.form.monthlySalary, '9000');
  assert.equal(page.data.form.hideTotals, false);
  assert.equal(page.data.weekdayOptions.filter((item) => item.selected).length, 5);
  assert.equal(page.data.todayKey, dateUtil.toDateKey(new Date()));
  assert.equal(page._dirty, false);

  page.onSalaryInput({ detail: { value: '0' } });
  assert.equal(page._dirty, true);
  assert.equal(wxStub.calls.enableAlertBeforeUnload, 1);
  page.onSave();
  assert.ok(page.data.errors.monthlySalary);
  assert.equal(wxStub.storage[store.STORAGE_KEY].monthlySalary, 9000);
  assert.equal(wxStub.calls.pageScrollTo[0].selector, '#field-monthlySalary');
  assert.equal(store.hasUserSettings(), false);

  page.onSalaryInput({ detail: { value: '20000' } });
  page.onSave();
  assert.equal(page._saving, true);
  assert.equal(page._dirty, false);
  assert.equal(wxStub.storage[store.STORAGE_KEY].monthlySalary, 20000);
  assert.equal(wxStub.storage[store.STORAGE_KEY].workDays.length, 5);
  assert.equal(store.hasUserSettings(), true);
  assert.equal(wxStub.calls.disableAlertBeforeUnload, 1);
  await new Promise((resolve) => setTimeout(resolve, 720));
  assert.equal(wxStub.calls.navigateBack, 1);

  page.onUnload();
  page._saving = false;

  page.onWorkdayTap({ currentTarget: { dataset: { day: 5 } } });
  assert.deepEqual(page.data.form.workDays, [1, 2, 3, 4]);
  page.onWorkdayTap({ currentTarget: { dataset: { day: 5 } } });
  assert.deepEqual(page.data.form.workDays, [1, 2, 3, 4, 5]);

  page.onWorkdayTap({ currentTarget: { dataset: { day: 1 } } });
  page.onWorkdayTap({ currentTarget: { dataset: { day: 2 } } });
  page.onWorkdayTap({ currentTarget: { dataset: { day: 3 } } });
  page.onWorkdayTap({ currentTarget: { dataset: { day: 4 } } });
  assert.equal(page.data.form.workDays.length, 1);
  page.onWorkdayTap({ currentTarget: { dataset: { day: 5 } } });
  assert.equal(page.data.form.workDays.length, 1);
  assert.match(wxStub.calls.showToast[wxStub.calls.showToast.length - 1].title, /至少/);
});

test('设置 Page：修改时间与发薪日、午休开关和恢复默认', () => {
  const wxStub = createWxStub();
  global.wx = wxStub.api;
  const page = loadPage('../pages/settings/settings.js');
  page.onLoad();

  page.onStartChange({ detail: { value: '09:00' } });
  page.onEndChange({ detail: { value: '18:00' } });
  page.onLunchStartChange({ detail: { value: '12:30' } });
  page.onLunchEndChange({ detail: { value: '13:30' } });
  page.onPaydayChange({ detail: { value: '24' } });
  page.onCareerStartChange({ detail: { value: '2024-01-01' } });
  assert.equal(page.data.form.startTime, '09:00');
  assert.equal(page.data.form.endTime, '18:00');
  assert.equal(page.data.form.lunchStart, '12:30');
  assert.equal(page.data.form.lunchEnd, '13:30');
  assert.equal(page.data.form.paydayText, '25日');
  assert.equal(page.data.form.paydayIndex, 24);
  assert.equal(page.data.form.careerStart, '2024-01-01');

  page.onLunchToggle({ detail: { value: false } });
  assert.equal(page.data.form.lunchEnabled, false);
  page.onHideTotalsChange({ detail: { value: false } });
  assert.equal(page.data.form.hideTotals, false);

  page.onReset();
  assert.equal(page.data.form.monthlySalary, String(salary.DEFAULT_SETTINGS.monthlySalary));
  assert.equal(page.data.form.startTime, salary.DEFAULT_SETTINGS.startTime);
  assert.equal(page.data.form.hideTotals, salary.DEFAULT_SETTINGS.hideTotals);
});

test('设置 Page：点击开关整行也能切换，并保留原 switch 的 change 事件', () => {
  const wxStub = createWxStub();
  global.wx = wxStub.api;
  const page = loadPage('../pages/settings/settings.js');
  page.onLoad();

  const hideBefore = page.data.form.hideTotals;
  page.onHideTotalsRowTap();
  assert.equal(page.data.form.hideTotals, !hideBefore);
  assert.equal(page._dirty, true);

  const lunchBefore = page.data.form.lunchEnabled;
  page.onLunchRowTap();
  assert.equal(page.data.form.lunchEnabled, !lunchBefore);
  assert.equal(typeof page.noop, 'function');

  page.onUnload();
});
