const test = require('node:test');
const assert = require('node:assert/strict');

const salary = require('../utils/salary');
const slack = require('../utils/slack');
const store = require('../utils/store');

const D = (year, month, day, hour = 0, minute = 0, second = 0) =>
  new Date(year, month - 1, day, hour, minute, second);

function defaultStateAt(hour, minute, second) {
  return salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 18, hour, minute, second));
}

test('摸鱼金额按本月折算时薪计算，并标明是今日已赚的一部分', () => {
  const state = defaultStateAt(11, 30, 20);
  const result = slack.computeSlack(state, 30);

  assert.equal(state.earnedTodayText, '185.36');
  assert.equal(result.hasRecord, true);
  assert.equal(result.minutes, 30);
  assert.equal(result.durationText, '30分钟');
  assert.equal(result.earnedText, '¥30.84');
  assert.equal(result.percentText, '16.6%');
  assert.ok(Math.abs(result.earnedValue - state.hourlyRateValue / 2) < 1e-9);
  assert.equal(slack.computeSlack(state, 90).durationText, '1小时30分钟');
});

test('摸鱼时间受今日已计薪时长限制，并自动处理午休与下班后', () => {
  const beforeWork = defaultStateAt(7, 30, 0);
  const duringLunch = defaultStateAt(12, 30, 0);
  const afterWork = defaultStateAt(18, 0, 0);

  assert.equal(slack.getMaxMinutes(beforeWork), 0);
  assert.equal(slack.getMaxMinutes(duringLunch), 210);
  assert.equal(slack.getMaxMinutes(afterWork), 480);
  assert.equal(slack.getLimitText(beforeWork), '上班满 1 分钟后才能记录');
  assert.match(slack.getLimitText(duringLunch), /210 分钟/);

  const capped = slack.computeSlack(duringLunch, 9999);
  assert.equal(capped.minutes, 210);
  assert.equal(capped.isClamped, true);
  assert.equal(capped.durationText, '3小时30分钟');
  assert.equal(slack.computeSlack(afterWork, 480).earnedText, '¥493.39');

  const weekend = salary.computeState(salary.DEFAULT_SETTINGS, D(2026, 12, 19, 10, 0, 0));
  assert.equal(slack.getMaxMinutes(weekend), 0);
  assert.equal(slack.getLimitText(weekend), '今天休息，摸鱼不计薪');
  assert.equal(slack.computeSlack(weekend, 30).hasRecord, false);
});

test('隐藏金额会同时遮住摸鱼金额与占比', () => {
  const hidden = Object.assign({}, salary.DEFAULT_SETTINGS, { hideTotals: true });
  const state = salary.computeState(hidden, D(2026, 12, 18, 11, 30, 20));
  const result = slack.computeSlack(state, 30);

  assert.equal(result.earnedText, '¥***');
  assert.equal(result.percentText, '已隐藏');
  assert.equal(result.hasRecord, true);

  const empty = slack.computeSlack(state, 0);
  assert.equal(empty.hasRecord, false);
  assert.equal(empty.earnedText, '¥***');
});

test('分钟输入只接受不超过今日上限的非负整数', () => {
  assert.deepEqual(slack.validateMinutes('0', 180), { ok: true, value: 0 });
  assert.deepEqual(slack.validateMinutes(' 30 ', 180), { ok: true, value: 30 });
  assert.deepEqual(slack.validateMinutes('180', 180), { ok: true, value: 180 });
  assert.equal(slack.validateMinutes('', 180).ok, false);
  assert.match(slack.validateMinutes('', 180).error, /请输入/);
  assert.equal(slack.validateMinutes('30.5', 180).ok, false);
  assert.equal(slack.validateMinutes('-1', 180).ok, false);
  assert.equal(slack.validateMinutes('abc', 180).ok, false);
  assert.match(slack.validateMinutes('181', 180).error, /最多可记 180 分钟/);
  assert.match(slack.validateMinutes('1', 0).error, /还没有可计薪/);
  assert.equal(slack.formatMinutesText(0), '0分钟');
  assert.equal(slack.formatMinutesText(60), '1小时');
  assert.equal(slack.formatMinutesText(125), '2小时5分钟');
});

test('摸鱼记录按日期独立保存，不影响设置与示例数据', () => {
  const storage = {};
  global.wx = {
    getStorageSync(key) {
      return storage[key] === undefined ? '' : storage[key];
    },
    setStorageSync(key, value) {
      storage[key] = JSON.parse(JSON.stringify(value));
    },
    removeStorageSync(key) {
      delete storage[key];
    }
  };

  assert.equal(store.loadSlackMinutes('2026-12-18'), 0);
  store.saveSlackMinutes('2026-12-18', 30);
  assert.equal(store.loadSlackMinutes('2026-12-18'), 30);
  assert.equal(store.loadSlackMinutes('2026-12-19'), 0);
  assert.deepEqual(storage[store.SLACK_KEY], { '2026-12-18': { minutes: 30 } });

  store.resetSettings();
  assert.equal(store.loadSlackMinutes('2026-12-18'), 30);

  store.saveSlackMinutes('2026-12-18', 0);
  assert.equal(store.loadSlackMinutes('2026-12-18'), 0);
  assert.deepEqual(storage[store.SLACK_KEY], {});
  assert.throws(() => store.saveSlackMinutes('bad-date', 10));
  assert.throws(() => store.saveSlackMinutes('2026-12-18', 1.5));

  storage[store.SLACK_KEY] = {
    '2026-12-18': { minutes: '45' },
    '2026-12-19': { minutes: 0 },
    '2026-12-20': 20,
    bad: { minutes: 100 }
  };
  assert.equal(store.loadSlackMinutes('2026-12-18'), 45);
  assert.equal(store.loadSlackMinutes('2026-12-19'), 0);
  assert.equal(store.loadSlackMinutes('2026-12-20'), 20);
  assert.equal(store.loadSlackMinutes('bad'), 0);
});
