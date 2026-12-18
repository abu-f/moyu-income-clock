(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MoyuDate = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  var SHORT_WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function pad2(value) {
    var n = Number(value);
    return n < 10 ? '0' + n : String(n);
  }

  function isValidDate(date) {
    return date instanceof Date && !isNaN(date.getTime());
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function toDateKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function fromDateKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return null;
    }
    return date;
  }

  function addDays(date, amount) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
  }

  function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  function dayDiff(from, to) {
    var fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    var toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((toUtc - fromUtc) / 86400000);
  }

  function formatDateCN(date) {
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' +
      WEEKDAY_NAMES[date.getDay()];
  }

  function formatShortDateCN(date) {
    return (date.getMonth() + 1) + '月' + date.getDate() + '日';
  }

  function formatClock(date) {
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
  }

  function formatDuration(totalSeconds) {
    var value = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var hours = Math.floor(value / 3600);
    var minutes = Math.floor((value % 3600) / 60);
    var seconds = value % 60;
    return pad2(hours) + ':' + pad2(minutes) + ':' + pad2(seconds);
  }

  function timeToSeconds(text) {
    var match = /^(\d{1,2}):(\d{2})$/.exec(String(text || '').trim());
    if (!match) return null;
    var hours = Number(match[1]);
    var minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 3600 + minutes * 60;
  }

  function secondsToTime(totalSeconds) {
    var value = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var hours = Math.floor(value / 3600) % 24;
    var minutes = Math.floor((value % 3600) / 60);
    return pad2(hours) + ':' + pad2(minutes);
  }

  return {
    WEEKDAY_NAMES: WEEKDAY_NAMES,
    SHORT_WEEKDAY_NAMES: SHORT_WEEKDAY_NAMES,
    pad2: pad2,
    isValidDate: isValidDate,
    startOfDay: startOfDay,
    toDateKey: toDateKey,
    fromDateKey: fromDateKey,
    addDays: addDays,
    daysInMonth: daysInMonth,
    dayDiff: dayDiff,
    formatDateCN: formatDateCN,
    formatShortDateCN: formatShortDateCN,
    formatClock: formatClock,
    formatDuration: formatDuration,
    timeToSeconds: timeToSeconds,
    secondsToTime: secondsToTime
  };
}));
