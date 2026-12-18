(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./date'), require('./holidays'));
  } else {
    root.MoyuSalary = factory(root.MoyuDate, root.MoyuHolidays);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (dateUtil, holidayUtil) {
  'use strict';

  var PAID_DAYS_PER_MONTH = 21.75;
  var MS_PER_DAY = 86400000;
  var DEFAULT_SETTINGS = {
    monthlySalary: 11348,
    startTime: '08:30',
    endTime: '17:30',
    lunchEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
    payday: 20,
    careerStart: '2025-08-24',
    workDays: [1, 2, 3, 4, 5],
    hideTotals: false
  };

  function copyDefaults() {
    return {
      monthlySalary: DEFAULT_SETTINGS.monthlySalary,
      startTime: DEFAULT_SETTINGS.startTime,
      endTime: DEFAULT_SETTINGS.endTime,
      lunchEnabled: DEFAULT_SETTINGS.lunchEnabled,
      lunchStart: DEFAULT_SETTINGS.lunchStart,
      lunchEnd: DEFAULT_SETTINGS.lunchEnd,
      payday: DEFAULT_SETTINGS.payday,
      careerStart: DEFAULT_SETTINGS.careerStart,
      workDays: DEFAULT_SETTINGS.workDays.slice(),
      hideTotals: DEFAULT_SETTINGS.hideTotals
    };
  }

  function isValidTimeText(text) {
    return dateUtil.timeToSeconds(text) !== null;
  }

  function normalizeWorkDays(value) {
    if (!Array.isArray(value)) return null;
    var seen = {};
    var result = [];
    value.forEach(function (item) {
      var day = Number(item);
      if (Math.floor(day) === day && day >= 0 && day <= 6 && !seen[day]) {
        seen[day] = true;
        result.push(day);
      }
    });
    result.sort(function (a, b) { return a - b; });
    return result;
  }

  function validateSettings(settings, now) {
    var errors = {};
    var source = settings || {};
    var salary = Number(source.monthlySalary);
    var startSec = dateUtil.timeToSeconds(source.startTime);
    var endSec = dateUtil.timeToSeconds(source.endTime);
    var lunchStartSec = dateUtil.timeToSeconds(source.lunchStart);
    var lunchEndSec = dateUtil.timeToSeconds(source.lunchEnd);
    var workDays = normalizeWorkDays(source.workDays);
    var payday = Number(source.payday);
    var careerStart = dateUtil.fromDateKey(source.careerStart);
    var current = now instanceof Date ? now : new Date();

    if (!isFinite(salary) || salary <= 0) {
      errors.monthlySalary = '请输入大于 0 的月薪';
    } else if (salary > 10000000) {
      errors.monthlySalary = '月薪最多支持 10,000,000 元';
    }

    if (startSec === null) errors.startTime = '请选择上班时间';
    if (endSec === null) errors.endTime = '请选择下班时间';
    if (startSec !== null && endSec !== null && endSec <= startSec) {
      errors.endTime = '下班时间需晚于上班时间';
    }

    if (source.lunchEnabled) {
      if (lunchStartSec === null) errors.lunchStart = '请选择午休开始时间';
      if (lunchEndSec === null) errors.lunchEnd = '请选择午休结束时间';
      if (lunchStartSec !== null && lunchEndSec !== null && lunchEndSec <= lunchStartSec) {
        errors.lunchEnd = '午休结束时间需晚于开始时间';
      }
      if (startSec !== null && lunchStartSec !== null && lunchStartSec < startSec) {
        errors.lunchStart = '午休开始时间不能早于上班时间';
      }
      if (endSec !== null && lunchEndSec !== null && lunchEndSec > endSec) {
        errors.lunchEnd = '午休结束时间不能晚于下班时间';
      }
      if (startSec !== null && endSec !== null && lunchStartSec !== null && lunchEndSec !== null &&
          endSec > startSec && lunchStartSec <= startSec && lunchEndSec >= endSec) {
        errors.lunchEnd = '午休时间不能覆盖整个工作时段';
      }
    }

    if (!workDays || workDays.length === 0) {
      errors.workDays = '至少选择一个工作日';
    }

    if (Math.floor(payday) !== payday || payday < 1 || payday > 31) {
      errors.payday = '请选择每月 1–31 日中的一天';
    }

    if (!careerStart) {
      errors.careerStart = '请选择入职日期';
    } else if (dateUtil.dayDiff(dateUtil.startOfDay(current), careerStart) > 0) {
      errors.careerStart = '入职日期不能晚于今天';
    }

    return { ok: Object.keys(errors).length === 0, errors: errors };
  }

  function normalizeSettings(raw) {
    if (!raw || typeof raw !== 'object') return copyDefaults();
    var candidate = copyDefaults();
    var salary = Number(raw.monthlySalary);
    var workDays = normalizeWorkDays(raw.workDays);
    var payday = Number(raw.payday);

    if (isFinite(salary) && salary > 0) candidate.monthlySalary = salary;
    if (isValidTimeText(raw.startTime)) candidate.startTime = dateUtil.secondsToTime(dateUtil.timeToSeconds(raw.startTime));
    if (isValidTimeText(raw.endTime)) candidate.endTime = dateUtil.secondsToTime(dateUtil.timeToSeconds(raw.endTime));
    if (typeof raw.lunchEnabled === 'boolean') candidate.lunchEnabled = raw.lunchEnabled;
    if (isValidTimeText(raw.lunchStart)) candidate.lunchStart = dateUtil.secondsToTime(dateUtil.timeToSeconds(raw.lunchStart));
    if (isValidTimeText(raw.lunchEnd)) candidate.lunchEnd = dateUtil.secondsToTime(dateUtil.timeToSeconds(raw.lunchEnd));
    if (Math.floor(payday) === payday && payday >= 1 && payday <= 31) candidate.payday = payday;
    if (dateUtil.fromDateKey(raw.careerStart)) candidate.careerStart = raw.careerStart;
    if (workDays && workDays.length > 0) candidate.workDays = workDays;
    if (typeof raw.hideTotals === 'boolean') candidate.hideTotals = raw.hideTotals;

    return validateSettings(candidate).ok ? candidate : copyDefaults();
  }

  function getPaidIntervals(settings) {
    var start = dateUtil.timeToSeconds(settings.startTime);
    var end = dateUtil.timeToSeconds(settings.endTime);
    if (start === null || end === null || end <= start) return [];

    if (!settings.lunchEnabled) return [[start, end]];

    var lunchStart = dateUtil.timeToSeconds(settings.lunchStart);
    var lunchEnd = dateUtil.timeToSeconds(settings.lunchEnd);
    if (lunchStart === null || lunchEnd === null || lunchEnd <= lunchStart) {
      return [[start, end]];
    }

    var intervals = [];
    if (lunchStart > start) intervals.push([start, Math.min(lunchStart, end)]);
    if (lunchEnd < end) intervals.push([Math.max(lunchEnd, start), end]);
    return intervals.filter(function (item) { return item[1] > item[0]; });
  }

  function getPaidSecondsPerDay(settings) {
    return getPaidIntervals(settings).reduce(function (total, interval) {
      return total + interval[1] - interval[0];
    }, 0);
  }

  function getHourlyRate(settings, monthWorkDays) {
    var paidSeconds = getPaidSecondsPerDay(settings);
    var salary = Number(settings.monthlySalary);
    var days = Number(monthWorkDays);
    if (!isFinite(days) || days <= 0) days = PAID_DAYS_PER_MONTH;
    if (paidSeconds <= 0 || !isFinite(salary)) return 0;
    return salary / days / (paidSeconds / 3600);
  }

  function getDailySalary(settings, monthWorkDays) {
    var salary = Number(settings.monthlySalary);
    var days = Number(monthWorkDays);
    if (!isFinite(days) || days <= 0) days = PAID_DAYS_PER_MONTH;
    return isFinite(salary) ? salary / days : 0;
  }

  function isWorkday(date, settings) {
    var days = (settings && settings.workDays) || [];
    return days.indexOf(date.getDay()) !== -1;
  }

  function countWorkdays(startDate, endDateExclusive, workDays) {
    var startUtc = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    var endUtc = Date.UTC(endDateExclusive.getFullYear(), endDateExclusive.getMonth(), endDateExclusive.getDate());
    var totalDays = Math.round((endUtc - startUtc) / MS_PER_DAY);
    if (totalDays <= 0) return 0;

    var daySet = {};
    (workDays || []).forEach(function (day) { daySet[day] = true; });
    var daysPerWeek = Object.keys(daySet).length;
    var fullWeeks = Math.floor(totalDays / 7);
    var count = fullWeeks * daysPerWeek;
    var remainder = totalDays % 7;
    var remainderStart = startUtc + fullWeeks * 7 * MS_PER_DAY;

    for (var i = 0; i < remainder; i++) {
      var weekday = new Date(remainderStart + i * MS_PER_DAY).getUTCDay();
      if (daySet[weekday]) count++;
    }
    return count;
  }

  function formatMoney(value) {
    var number = Number(value);
    if (!isFinite(number)) number = 0;
    var fixed = (Math.round((number + 1e-9) * 100) / 100).toFixed(2);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getRankText(careerDays) {
    if (careerDays < 30) return '牛马新秀';
    if (careerDays < 180) return '初级牛马';
    if (careerDays < 365) return '中级牛马';
    if (careerDays < 1000) return '高级牛马';
    return '资深牛马';
  }

  function getFishText(isWorkdayToday, restMinutes) {
    if (!isWorkdayToday) return '躺平大师';
    if (restMinutes < 1) return '摸鱼新手';
    if (restMinutes < 15) return '摸鱼学徒';
    if (restMinutes < 30) return '摸鱼熟手';
    if (restMinutes < 45) return '摸鱼高手';
    return '摸鱼达人';
  }

  function getPaydayInfo(today, paydayDay) {
    var day = clamp(Math.floor(Number(paydayDay) || 1), 1, 31);
    var year = today.getFullYear();
    var month = today.getMonth();
    var candidate = new Date(year, month, Math.min(day, dateUtil.daysInMonth(year, month)));

    if (dateUtil.dayDiff(today, candidate) < 0) {
      month += 1;
      year += Math.floor(month / 12);
      month = month % 12;
      candidate = new Date(year, month, Math.min(day, dateUtil.daysInMonth(year, month)));
    }

    var days = dateUtil.dayDiff(today, candidate);
    return {
      date: candidate,
      days: days,
      label: days === 0 ? '发薪日' : '距离发薪日',
      text: days === 0 ? '今天' : (days === 1 ? '明天' : days + '天')
    };
  }

  function computeState(settings, nowInput) {
    var now = nowInput instanceof Date ? nowInput : new Date(nowInput);
    var today = dateUtil.startOfDay(now);
    var workday = isWorkday(today, settings);
    var intervals = getPaidIntervals(settings);
    var paidSecondsPerDay = getPaidSecondsPerDay(settings);
    var nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
    var startSec = dateUtil.timeToSeconds(settings.startTime);
    var endSec = dateUtil.timeToSeconds(settings.endTime);
    var lunchStartSec = dateUtil.timeToSeconds(settings.lunchStart);
    var lunchEndSec = dateUtil.timeToSeconds(settings.lunchEnd);

    var paidSecondsToday = 0;
    if (workday) {
      intervals.forEach(function (interval) {
        paidSecondsToday += clamp(nowSeconds - interval[0], 0, interval[1] - interval[0]);
      });
    }

    var restSecondsToday = 0;
    if (workday && settings.lunchEnabled && lunchStartSec !== null && lunchEndSec !== null) {
      restSecondsToday = clamp(nowSeconds - lunchStartSec, 0, lunchEndSec - lunchStartSec);
    }
    var restMinutes = Math.floor(restSecondsToday / 60);

    var statusText = '工作中';
    var statusKey = 'working';
    if (!workday) {
      statusText = '休息日';
      statusKey = 'rest';
    } else if (nowSeconds < startSec) {
      statusText = '待上班';
      statusKey = 'before';
    } else if (settings.lunchEnabled && nowSeconds >= lunchStartSec && nowSeconds < lunchEndSec) {
      statusText = '午休中';
      statusKey = 'lunch';
    } else if (nowSeconds >= endSec) {
      statusText = '已下班';
      statusKey = 'off';
    }

    var monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    var nextMonthStart = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    var monthWorkDays = countWorkdays(monthStart, nextMonthStart, settings.workDays);
    var hourlyRate = getHourlyRate(settings, monthWorkDays);
    var averageHourlyRate = getHourlyRate(settings);
    var dailySalary = getDailySalary(settings, monthWorkDays);
    var remainingStart = workday && nowSeconds < endSec ? today : dateUtil.addDays(today, 1);
    var remainingWorkDays = countWorkdays(remainingStart, nextMonthStart, settings.workDays);

    var careerStartDate = dateUtil.fromDateKey(settings.careerStart);
    var careerDays = 0;
    var careerPaidSeconds = 0;
    if (careerStartDate && dateUtil.dayDiff(careerStartDate, today) >= 0) {
      careerDays = dateUtil.dayDiff(careerStartDate, today) + 1;
      var careerCompletedWorkdays = countWorkdays(careerStartDate, today, settings.workDays);
      careerPaidSeconds = careerCompletedWorkdays * paidSecondsPerDay + paidSecondsToday;
    }

    var monthEarnStart = monthStart;
    if (careerStartDate && dateUtil.dayDiff(monthStart, careerStartDate) > 0) {
      monthEarnStart = careerStartDate;
    }
    var completedBeforeToday = countWorkdays(monthEarnStart, today, settings.workDays);
    var completedMonthWorkdays = completedBeforeToday + (workday && nowSeconds >= endSec ? 1 : 0);
    var monthPaidSeconds = completedBeforeToday * paidSecondsPerDay + paidSecondsToday;
    var todayEarned = hourlyRate * paidSecondsToday / 3600;
    var monthEarned = hourlyRate * monthPaidSeconds / 3600;
    var careerEarned = averageHourlyRate * careerPaidSeconds / 3600;
    var todayProgressPercent = 0;
    if (workday && paidSecondsPerDay > 0) {
      todayProgressPercent = Math.round(clamp(paidSecondsToday / paidSecondsPerDay * 100, 0, 100));
    }
    var timeText = dateUtil.formatClock(now);

    var countdownLabel;
    var countdownText;
    var countdownMode;
    if (!workday) {
      countdownLabel = '今天休息日';
      countdownText = '好好放松';
      countdownMode = 'rest';
    } else if (nowSeconds < startSec) {
      countdownLabel = '距上班还有';
      countdownText = dateUtil.formatDuration(startSec - nowSeconds);
      countdownMode = 'countdown';
    } else if (nowSeconds < endSec) {
      countdownLabel = '下班倒计时';
      countdownText = dateUtil.formatDuration(endSec - nowSeconds);
      countdownMode = 'countdown';
    } else {
      var tomorrowIsWorkday = isWorkday(dateUtil.addDays(today, 1), settings);
      countdownLabel = '今日已收工';
      countdownText = tomorrowIsWorkday ? '明天见' : '周末愉快';
      countdownMode = 'done';
    }

    var tomorrow = dateUtil.addDays(today, 1);
    var tomorrowIsWorkday = isWorkday(tomorrow, settings);
    var paydayInfo = getPaydayInfo(today, settings.payday);
    var nextHoliday = holidayUtil.getNextHoliday(today);
    var holidayText = '';
    if (nextHoliday) {
      if (nextHoliday.ongoing) {
        holidayText = nextHoliday.name + '假期中，好好享受';
      } else if (nextHoliday.days === 0) {
        holidayText = '今天是' + nextHoliday.name;
      } else if (nextHoliday.days === 1) {
        holidayText = '明天是' + nextHoliday.name;
      } else {
        holidayText = '距离' + nextHoliday.name + '还有 ' + nextHoliday.days + ' 天';
      }
    }

    var earnedTodayDisplay = settings.hideTotals ? '***' : formatMoney(todayEarned);
    var hourlyRateDisplay = settings.hideTotals ? '¥***' : '¥' + formatMoney(hourlyRate);
    var monthEarnedDisplay = settings.hideTotals ? '¥***' : '¥' + formatMoney(monthEarned);
    var careerEarnedDisplay = settings.hideTotals ? '¥***' : '¥' + formatMoney(careerEarned);
    var earnedTodaySizeClass = settings.hideTotals
      ? 'hero-amount--masked'
      : (earnedTodayDisplay.length > 11 ? 'hero-amount--small' : (earnedTodayDisplay.length > 8 ? 'hero-amount--compact' : ''));
    var monthEarnedSizeClass = monthEarnedDisplay.length > 12
      ? 'ledger-value--small'
      : (monthEarnedDisplay.length > 9 ? 'ledger-value--compact' : '');
    var careerEarnedSizeClass = careerEarnedDisplay.length > 12
      ? 'ledger-value--small'
      : (careerEarnedDisplay.length > 9 ? 'ledger-value--compact' : '');

    return {
      dateText: dateUtil.formatDateCN(now),
      dateMonthDayText: (now.getMonth() + 1) + '月' + now.getDate() + '日',
      dateYearText: now.getFullYear() + '年',
      dateWeekdayText: dateUtil.WEEKDAY_NAMES[now.getDay()],
      timeText: timeText,
      timeHourMinuteText: timeText.slice(0, 5),
      timeSecondsText: timeText.slice(6),
      dateKey: dateUtil.toDateKey(now),
      workday: workday,
      statusText: statusText,
      statusKey: statusKey,
      rankText: getRankText(careerDays),
      fishText: getFishText(workday, restMinutes),
      earnedTodayText: earnedTodayDisplay,
      earnedTodaySizeClass: earnedTodaySizeClass,
      todayEarnedValue: todayEarned,
      hourlyRateText: hourlyRateDisplay,
      hourlyRateValue: hourlyRate,
      dailySalaryValue: dailySalary,
      workedTodayText: dateUtil.formatDuration(Math.floor(paidSecondsToday)),
      paidSecondsToday: paidSecondsToday,
      paidSecondsPerDay: paidSecondsPerDay,
      restText: workday ? restMinutes + '分钟' : '—',
      restMinutes: restMinutes,
      todayProgressPercent: todayProgressPercent,
      todayProgressText: todayProgressPercent + '%',
      monthWorkDays: monthWorkDays,
      monthWorkDaysText: monthWorkDays + '天',
      remainingWorkDays: remainingWorkDays,
      remainingWorkDaysText: remainingWorkDays + '天',
      completedMonthWorkdays: completedMonthWorkdays,
      monthEarnedValue: monthEarned,
      monthEarnedText: monthEarnedDisplay,
      monthEarnedSizeClass: monthEarnedSizeClass,
      careerDays: careerDays,
      careerDaysText: careerDays + '天',
      careerStartShortText: settings.careerStart ? settings.careerStart.replace(/-/g, '.') : '',
      careerEarnedValue: careerEarned,
      careerEarnedText: careerEarnedDisplay,
      careerEarnedSizeClass: careerEarnedSizeClass,
      hideTotals: settings.hideTotals,
      countdownLabel: countdownLabel,
      countdownText: countdownText,
      countdownMode: countdownMode,
      endTimeText: settings.endTime,
      tomorrowLabel: tomorrowIsWorkday ? '工作日' : '休息日',
      tomorrowEmoji: tomorrowIsWorkday ? '💼' : '😴',
      paydayLabel: paydayInfo.label,
      paydayText: paydayInfo.text,
      paydayDays: paydayInfo.days,
      holidayName: nextHoliday ? nextHoliday.name : '',
      holidayDays: nextHoliday ? nextHoliday.days : 0,
      holidayOngoing: nextHoliday ? nextHoliday.ongoing : false,
      holidayText: holidayText
    };
  }

  return {
    PAID_DAYS_PER_MONTH: PAID_DAYS_PER_MONTH,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    copyDefaults: copyDefaults,
    normalizeWorkDays: normalizeWorkDays,
    validateSettings: validateSettings,
    normalizeSettings: normalizeSettings,
    getPaidIntervals: getPaidIntervals,
    getPaidSecondsPerDay: getPaidSecondsPerDay,
    getHourlyRate: getHourlyRate,
    getDailySalary: getDailySalary,
    isWorkday: isWorkday,
    countWorkdays: countWorkdays,
    formatMoney: formatMoney,
    getRankText: getRankText,
    getFishText: getFishText,
    getPaydayInfo: getPaydayInfo,
    computeState: computeState
  };
}));
