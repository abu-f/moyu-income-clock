const test = require('node:test');
const assert = require('node:assert/strict');

const dateUtil = require('../utils/date');
const salary = require('../utils/salary');

const D = (year, month, day, hour = 0, minute = 0, second = 0) =>
  new Date(year, month - 1, day, hour, minute, second);

test('默认设置在 2026-12-18 11:30:20 的状态', () => {
  const state = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 18, 11, 30, 20));

  assert.equal(state.dateText, '2026年12月18日 星期五');
  assert.equal(state.dateMonthDayText, '12月18日');
  assert.equal(state.dateYearText, '2026年');
  assert.equal(state.dateWeekdayText, '星期五');
  assert.equal(state.timeText, '11:30:20');
  assert.equal(state.timeHourMinuteText, '11:30');
  assert.equal(state.timeSecondsText, '20');
  assert.equal(state.hourlyRateText, '¥61.67');
  assert.equal(state.earnedTodayText, '185.36');
  assert.equal(state.workedTodayText, '03:00:20');
  assert.equal(state.restText, '0分钟');
  assert.equal(state.statusKey, 'working');
  assert.equal(state.todayProgressPercent, 38);
  assert.equal(state.todayProgressText, '38%');
  assert.equal(state.endTimeText, '17:30');
  assert.equal(state.careerStartShortText, '2025.08.24');
  assert.equal(state.monthWorkDays, 23);
  assert.equal(state.remainingWorkDays, 10);
  assert.equal(state.careerDays, 482);
  assert.equal(state.rankText, '高级牛马');
  assert.equal(state.fishText, '摸鱼新手');
  assert.equal(state.countdownLabel, '下班倒计时');
  assert.equal(state.countdownText, '05:59:40');
  assert.equal(state.tomorrowLabel, '休息日');
  assert.equal(state.paydayText, '2天');
  assert.equal(state.holidayText, '距离元旦还有 14 天');
  assert.equal(state.hideTotals, false);
  assert.equal(state.monthEarnedText, '¥6,599.45');
  assert.equal(state.careerEarnedText, '¥179,677.03');
});

test('时薪、今日已赚与本月已赚按秒累计', () => {
  const settings = salary.DEFAULT_SETTINGS;
  const state = salary.computeState(settings, D(2026, 12, 18, 11, 30, 20));
  const expectedHourly = 11348 / 23 / 8;
  const expectedToday = expectedHourly * (3 * 3600 + 20) / 3600;

  assert.ok(Math.abs(state.hourlyRateValue - expectedHourly) < 1e-9);
  assert.ok(Math.abs(state.todayEarnedValue - expectedToday) < 1e-9);
  assert.equal(state.paidSecondsPerDay, 8 * 3600);
  assert.equal(state.completedMonthWorkdays, 13);

  const expectedMonthSeconds = 13 * 8 * 3600 + 3 * 3600 + 20;
  const expectedMonth = expectedHourly * expectedMonthSeconds / 3600;
  assert.ok(Math.abs(state.monthEarnedValue - expectedMonth) < 1e-6);
});

test('整月工作后本月已赚正好等于月薪，不会超过月薪', () => {
  const state = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 31, 18, 0, 0));

  assert.equal(state.monthWorkDays, 23);
  assert.equal(state.monthEarnedText, '¥11,348.00');
  assert.equal(state.hourlyRateText, '¥61.67');
  assert.ok(state.monthEarnedValue <= salary.DEFAULT_SETTINGS.monthlySalary + 1e-6);
});

test('跨月只调整本月折算时薪，累计牛马费不跳变', () => {
  const before = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 31, 23, 59, 59));
  const after = salary.computeState(salary.DEFAULT_SETTINGS, D(2027, 1, 1, 0, 0, 1));

  assert.notEqual(before.hourlyRateText, after.hourlyRateText);
  assert.equal(before.careerEarnedText, after.careerEarnedText);
  assert.equal(after.careerEarnedText, '¥184,698.48');
  assert.ok(Math.abs(before.careerEarnedValue - after.careerEarnedValue) < 1e-6);
});

test('隐藏金额会统一遮住今日、时薪、本月与累计金额', () => {
  const hidden = Object.assign({}, salary.DEFAULT_SETTINGS, { hideTotals: true });
  const state = salary.computeState(hidden, D(2026, 12, 18, 11, 30, 20));

  assert.equal(state.earnedTodayText, '***');
  assert.equal(state.hourlyRateText, '¥***');
  assert.equal(state.monthEarnedText, '¥***');
  assert.equal(state.careerEarnedText, '¥***');
  assert.equal(state.earnedTodaySizeClass, 'hero-amount--masked');
  assert.ok(state.todayEarnedValue > 0);
  assert.ok(state.careerEarnedValue > state.monthEarnedValue);

  const visible = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 18, 11, 30, 20));
  assert.equal(visible.earnedTodayText, '185.36');
  assert.equal(visible.hourlyRateText, '¥61.67');
  assert.match(visible.monthEarnedText, /^¥[\d,]+\.\d{2}$/);
  assert.match(visible.careerEarnedText, /^¥[\d,]+\.\d{2}$/);
});

test('午休不计薪，但下班倒计时照常走', () => {
  const settings = salary.DEFAULT_SETTINGS;
  const beforeLunch = salary.computeState(settings, D(2026, 12, 18, 12, 0, 0));
  const duringLunch = salary.computeState(settings, D(2026, 12, 18, 12, 30, 0));
  const lunchEnd = salary.computeState(settings, D(2026, 12, 18, 13, 0, 0));

  assert.equal(duringLunch.statusText, '午休中');
  assert.equal(duringLunch.statusKey, 'lunch');
  assert.equal(duringLunch.workedTodayText, '03:30:00');
  assert.equal(duringLunch.restText, '30分钟');
  assert.equal(duringLunch.todayEarnedValue, beforeLunch.todayEarnedValue);
  assert.equal(duringLunch.countdownText, '05:00:00');
  assert.equal(lunchEnd.statusText, '工作中');
  assert.equal(lunchEnd.restText, '60分钟');
  assert.equal(lunchEnd.paidSecondsToday, beforeLunch.paidSecondsToday);
});

test('下班后停止计薪，并正确显示收工状态', () => {
  const state = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 18, 18, 0, 0));

  assert.equal(state.statusText, '已下班');
  assert.equal(state.statusKey, 'off');
  assert.equal(state.todayProgressPercent, 100);
  assert.equal(state.workedTodayText, '08:00:00');
  assert.equal(state.earnedTodayText, '493.39');
  assert.equal(state.countdownLabel, '今日已收工');
  assert.equal(state.countdownText, '周末愉快');
  assert.equal(state.countdownMode, 'done');
  assert.equal(state.remainingWorkDays, 9);
  assert.equal(state.completedMonthWorkdays, 14);
  assert.equal(state.paydayText, '2天');
});

test('上班前与到点时刻的状态切换', () => {
  const settings = salary.DEFAULT_SETTINGS;
  const before = salary.computeState(settings, D(2026, 12, 18, 7, 30, 0));
  const justBefore = salary.computeState(settings, D(2026, 12, 18, 8, 29, 59));
  const atStart = salary.computeState(settings, D(2026, 12, 18, 8, 30, 0));
  const atEnd = salary.computeState(settings, D(2026, 12, 18, 17, 30, 0));

  assert.equal(before.statusText, '待上班');
  assert.equal(before.statusKey, 'before');
  assert.equal(before.countdownLabel, '距上班还有');
  assert.equal(before.countdownText, '01:00:00');
  assert.equal(before.earnedTodayText, '0.00');
  assert.equal(justBefore.statusText, '待上班');
  assert.equal(atStart.statusText, '工作中');
  assert.equal(atStart.earnedTodayText, '0.00');
  assert.equal(atEnd.statusText, '已下班');
  assert.equal(atEnd.countdownLabel, '今日已收工');
});

test('周末不计薪，并显示休息日', () => {
  const state = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 19, 10, 0, 0));

  assert.equal(state.workday, false);
  assert.equal(state.statusText, '休息日');
  assert.equal(state.statusKey, 'rest');
  assert.equal(state.todayProgressPercent, 0);
  assert.equal(state.workedTodayText, '00:00:00');
  assert.equal(state.earnedTodayText, '0.00');
  assert.equal(state.restText, '—');
  assert.equal(state.fishText, '躺平大师');
  assert.equal(state.countdownLabel, '今天休息日');
  assert.equal(state.countdownText, '好好放松');
  assert.equal(state.countdownMode, 'rest');
  assert.equal(state.remainingWorkDays, 9);
});

test('自定义工作日按所选星期统计', () => {
  const settings = Object.assign({}, salary.DEFAULT_SETTINGS, { workDays: [1] });
  const state = salary.computeState(settings, D(2026, 12, 18, 11, 30, 20));

  assert.equal(state.monthWorkDays, 4);
  assert.equal(state.remainingWorkDays, 2);
  assert.equal(state.workedTodayText, '00:00:00');
  assert.equal(state.earnedTodayText, '0.00');
  assert.equal(state.countdownLabel, '今天休息日');
});

test('countWorkdays 支持整周、余数和异常区间', () => {
  const start = D(2026, 12, 1);
  const end = D(2027, 1, 1);

  assert.equal(salary.countWorkdays(start, end, [1, 2, 3, 4, 5]), 23);
  assert.equal(salary.countWorkdays(start, end, [1]), 4);
  assert.equal(salary.countWorkdays(start, end, [0, 1, 2, 3, 4, 5, 6]), 31);
  assert.equal(salary.countWorkdays(end, start, [1, 2, 3, 4, 5]), 0);
  assert.equal(salary.countWorkdays(start, start, [1, 2, 3, 4, 5]), 0);
});

test('发薪日计算处理跨月、小月和当天', () => {
  const today = salary.getPaydayInfo(D(2026, 12, 20), 20);
  const next = salary.getPaydayInfo(D(2026, 12, 21), 20);
  const clamp = salary.getPaydayInfo(D(2026, 2, 15), 31);
  const lastDay = salary.getPaydayInfo(D(2026, 2, 28), 31);

  assert.equal(today.days, 0);
  assert.equal(today.label, '发薪日');
  assert.equal(today.text, '今天');
  assert.equal(next.days, 30);
  assert.equal(next.label, '距离发薪日');
  assert.equal(next.text, '30天');
  assert.equal(dateUtil.toDateKey(clamp.date), '2026-02-28');
  assert.equal(clamp.days, 13);
  assert.equal(lastDay.days, 0);
});

test('入职天数包含入职当天', () => {
  const state = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 18, 9));
  assert.equal(state.careerDays, 482);
  assert.equal(state.rankText, '高级牛马');

  const shortCareer = Object.assign({}, salary.DEFAULT_SETTINGS, { careerStart: '2026-12-18' });
  assert.equal(salary.computeState(shortCareer, D(2026, 12, 18, 9)).careerDays, 1);
  assert.equal(salary.computeState(shortCareer, D(2026, 12, 18, 9)).rankText, '牛马新秀');
});

test('设置校验覆盖薪资、时间、午休、工作日、发薪日和入职日期', () => {
  const base = salary.DEFAULT_SETTINGS;
  const now = D(2026, 12, 18, 11);

  assert.equal(salary.validateSettings(base, now).ok, true);
  assert.equal(salary.validateSettings(Object.assign({}, base, { monthlySalary: 0 }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { monthlySalary: 'abc' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { monthlySalary: 10000001 }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { endTime: '08:00' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { lunchStart: '08:00' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { lunchEnd: '18:00' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { lunchStart: '13:00', lunchEnd: '12:00' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { lunchStart: '08:30', lunchEnd: '17:30' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { workDays: [] }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { payday: 32 }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { careerStart: '2026-12-19' }), now).ok, false);
  assert.equal(salary.validateSettings(Object.assign({}, base, { careerStart: 'not-a-date' }), now).ok, false);

  const noLunch = Object.assign({}, base, {
    lunchEnabled: false,
    lunchStart: '23:00',
    lunchEnd: '23:30'
  });
  assert.equal(salary.validateSettings(noLunch, now).ok, true);
});

test('设置规范化合并默认值并拒绝损坏的数据', () => {
  const normalized = salary.normalizeSettings({ monthlySalary: '9000', workDays: [1, 2, 3], hideTotals: false });
  assert.equal(normalized.monthlySalary, 9000);
  assert.deepEqual(normalized.workDays, [1, 2, 3]);
  assert.equal(normalized.startTime, '08:30');
  assert.equal(normalized.hideTotals, false);

  const invalid = salary.normalizeSettings({ startTime: '18:00', endTime: '09:00' });
  assert.deepEqual(invalid, salary.copyDefaults());
  assert.deepEqual(salary.normalizeSettings(null), salary.copyDefaults());

  const copy = salary.copyDefaults();
  copy.workDays.push(6);
  assert.equal(salary.DEFAULT_SETTINGS.workDays.includes(6), false);
});

test('金额格式化带千分位与两位小数', () => {
  assert.equal(salary.formatMoney(0), '0.00');
  assert.equal(salary.formatMoney(196.0175), '196.02');
  assert.equal(salary.formatMoney(1234.5), '1,234.50');
  assert.equal(salary.formatMoney(12345678.9), '12,345,678.90');
});
