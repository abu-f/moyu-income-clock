(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./date'));
  } else {
    root.MoyuHolidays = factory(root.MoyuDate);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (dateUtil) {
  'use strict';

  // 2026、2027 年放假安排来自国务院办公厅通知：
  // 2026: https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
  // 2027: https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm
  // 这里只用于“距离下一个假期”的展示，不会改动用户设置的工作日。
  var HOLIDAYS = [
    { name: '元旦', startDate: '2026-01-01', endDate: '2026-01-03' },
    { name: '春节', startDate: '2026-02-15', endDate: '2026-02-23' },
    { name: '清明', startDate: '2026-04-04', endDate: '2026-04-06' },
    { name: '劳动节', startDate: '2026-05-01', endDate: '2026-05-05' },
    { name: '端午', startDate: '2026-06-19', endDate: '2026-06-21' },
    { name: '中秋', startDate: '2026-09-25', endDate: '2026-09-27' },
    { name: '国庆', startDate: '2026-10-01', endDate: '2026-10-07' },
    { name: '元旦', startDate: '2027-01-01', endDate: '2027-01-03' },
    { name: '春节', startDate: '2027-02-05', endDate: '2027-02-13' },
    { name: '清明', startDate: '2027-04-03', endDate: '2027-04-05' },
    { name: '劳动节', startDate: '2027-05-01', endDate: '2027-05-05' },
    { name: '端午', startDate: '2027-06-09', endDate: '2027-06-09' },
    { name: '中秋', startDate: '2027-09-15', endDate: '2027-09-15' },
    { name: '国庆', startDate: '2027-10-01', endDate: '2027-10-07' }
  ];

  var FALLBACK_FESTIVALS = [
    { name: '元旦', month: 1, day: 1 },
    { name: '劳动节', month: 5, day: 1 },
    { name: '国庆', month: 10, day: 1 }
  ];

  function buildFallbackHolidays(year) {
    return FALLBACK_FESTIVALS.map(function (festival) {
      var key = year + '-' + dateUtil.pad2(festival.month) + '-' + dateUtil.pad2(festival.day);
      return { name: festival.name, startDate: key, endDate: key };
    });
  }

  function getUpcomingHolidays(date, limit) {
    var today = dateUtil.startOfDay(date);
    var todayKey = dateUtil.toDateKey(today);
    var max = limit || 6;
    var officialKeys = {};
    var pool = [];

    HOLIDAYS.forEach(function (holiday) {
      officialKeys[holiday.startDate] = true;
      if (holiday.endDate >= todayKey) {
        var start = dateUtil.fromDateKey(holiday.startDate);
        var end = dateUtil.fromDateKey(holiday.endDate);
        var ongoing = holiday.startDate <= todayKey && todayKey <= holiday.endDate;
        pool.push({
          name: holiday.name,
          startDate: holiday.startDate,
          endDate: holiday.endDate,
          days: ongoing ? 0 : dateUtil.dayDiff(today, start),
          ongoing: ongoing,
          official: true
        });
      }
    });

    // 2028 年及以后官方安排尚未收录时，至少保留三个固定日期节日。
    var startYear = today.getFullYear();
    for (var year = startYear; year <= startYear + 4; year++) {
      buildFallbackHolidays(year).forEach(function (holiday) {
        if (officialKeys[holiday.startDate]) return;
        if (holiday.endDate < todayKey) return;
        pool.push({
          name: holiday.name,
          startDate: holiday.startDate,
          endDate: holiday.endDate,
          days: dateUtil.dayDiff(today, dateUtil.fromDateKey(holiday.startDate)),
          ongoing: false,
          official: false
        });
      });
    }

    pool.sort(function (a, b) {
      if (a.startDate === b.startDate) return a.name.localeCompare(b.name);
      return a.startDate < b.startDate ? -1 : 1;
    });

    return pool.slice(0, max);
  }

  function getNextHoliday(date) {
    return getUpcomingHolidays(date, 1)[0] || null;
  }

  return {
    HOLIDAYS: HOLIDAYS,
    getUpcomingHolidays: getUpcomingHolidays,
    getNextHoliday: getNextHoliday
  };
}));
