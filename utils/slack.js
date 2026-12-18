(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./salary'));
  } else {
    root.MoyuSlack = factory(root.MoyuSalary);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (salary) {
  'use strict';

  function getMaxMinutes(state) {
    if (!state || !state.workday) return 0;
    var seconds = Number(state.paidSecondsToday);
    if (!isFinite(seconds) || seconds < 60) return 0;
    return Math.floor(seconds / 60);
  }

  function getLimitText(state) {
    if (!state || !state.workday) return '今天休息，摸鱼不计薪';
    var max = getMaxMinutes(state);
    if (max <= 0) {
      return state.statusKey === 'before'
        ? '上班满 1 分钟后才能记录'
        : '现在还没有可计薪的摸鱼时间';
    }
    return '今天最多可记 ' + max + ' 分钟（截至现在的计薪时间）';
  }

  function formatMinutesText(minutes) {
    var value = Math.max(0, Math.floor(Number(minutes) || 0));
    var hours = Math.floor(value / 60);
    var rest = value % 60;
    if (hours > 0 && rest > 0) return hours + '小时' + rest + '分钟';
    if (hours > 0) return hours + '小时';
    return rest + '分钟';
  }

  function validateMinutes(input, maxMinutes) {
    var text = String(input === null || input === undefined ? '' : input).trim();
    var max = Math.max(0, Math.floor(Number(maxMinutes) || 0));
    if (text === '') return { ok: false, error: '请输入今天的摸鱼分钟数' };
    if (!/^\d+$/.test(text)) return { ok: false, error: '请输入整数分钟' };
    var value = Number(text);
    if (!isFinite(value) || value > max) {
      return {
        ok: false,
        error: max > 0
          ? '今天最多可记 ' + max + ' 分钟（只计已过去的计薪时间）'
          : '现在还没有可计薪的摸鱼时间'
      };
    }
    return { ok: true, value: value };
  }

  function computeSlack(state, minutes) {
    var numeric = Number(minutes);
    var stored = isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : 0;
    var maxMinutes = getMaxMinutes(state);
    var effectiveMinutes = Math.min(stored, maxMinutes);
    var hourlyRate = Number(state && state.hourlyRateValue) || 0;
    var earnedValue = hourlyRate * effectiveMinutes * 60 / 3600;
    var todayEarned = Number(state && state.todayEarnedValue) || 0;
    var percentValue = todayEarned > 0 ? earnedValue / todayEarned * 100 : 0;
    var hidden = !!(state && state.hideTotals);
    var earnedText = hidden ? '¥***' : '¥' + salary.formatMoney(earnedValue);
    var earnedSizeClass = earnedText.length > 12
      ? 'slack-value--small'
      : (earnedText.length > 9 ? 'slack-value--compact' : '');

    return {
      storedMinutes: stored,
      minutes: effectiveMinutes,
      maxMinutes: maxMinutes,
      hasRecord: effectiveMinutes > 0,
      isClamped: stored > maxMinutes,
      durationText: formatMinutesText(effectiveMinutes),
      earnedValue: earnedValue,
      earnedText: earnedText,
      earnedSizeClass: earnedSizeClass,
      percentValue: percentValue,
      percentText: hidden ? '已隐藏' : percentValue.toFixed(1) + '%'
    };
  }

  return {
    getMaxMinutes: getMaxMinutes,
    getLimitText: getLimitText,
    formatMinutesText: formatMinutesText,
    validateMinutes: validateMinutes,
    computeSlack: computeSlack
  };
}));
