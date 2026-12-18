const test = require('node:test');
const assert = require('node:assert/strict');

const dateUtil = require('../utils/date');
const holidays = require('../utils/holidays');
const salary = require('../utils/salary');

const D = (year, month, day) => new Date(year, month - 1, day, 12, 0, 0);

test('2026-12-18 的下一个假期是 2027 元旦，还有 14 天', () => {
  const next = holidays.getNextHoliday(D(2026, 12, 18));
  assert.equal(next.name, '元旦');
  assert.equal(next.startDate, '2027-01-01');
  assert.equal(next.days, 14);
  assert.equal(next.ongoing, false);
  assert.equal(next.official, true);
});

test('假期当天显示假期中', () => {
  const next = holidays.getNextHoliday(D(2027, 1, 1));
  assert.equal(next.name, '元旦');
  assert.equal(next.days, 0);
  assert.equal(next.ongoing, true);

  const state = salary.computeState(salary.DEFAULT_SETTINGS, new Date(2027, 0, 1, 11, 0, 0));
  assert.equal(state.holidayText, '元旦假期中，好好享受');
});

test('未来假期按日期升序且不含已结束的假期', () => {
  const list = holidays.getUpcomingHolidays(D(2026, 12, 18), 6);
  assert.equal(list.length, 6);
  assert.deepEqual(list.map((item) => item.name), ['元旦', '春节', '清明', '劳动节', '端午', '中秋']);
  for (let i = 1; i < list.length; i++) {
    assert.ok(list[i - 1].startDate < list[i].startDate);
  }
  assert.ok(list.every((item) => item.endDate >= '2026-12-18'));
});

test('2028 年起使用固定日期节日兜底', () => {
  const list = holidays.getUpcomingHolidays(D(2027, 10, 8), 3);
  assert.equal(list[0].name, '元旦');
  assert.equal(list[0].startDate, '2028-01-01');
  assert.equal(list[0].official, false);
  assert.ok(list.every((item) => item.official === false));
});

test('所有收录假期的日期区间合法', () => {
  holidays.HOLIDAYS.forEach((holiday) => {
    assert.ok(dateUtil.fromDateKey(holiday.startDate));
    assert.ok(dateUtil.fromDateKey(holiday.endDate));
    assert.ok(holiday.startDate <= holiday.endDate);
  });
});
