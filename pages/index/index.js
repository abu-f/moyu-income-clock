var salary = require('../../utils/salary');
var store = require('../../utils/store');
var holidayUtil = require('../../utils/holidays');
var dateUtil = require('../../utils/date');
var slackUtil = require('../../utils/slack');

var QUOTES = [
  '打工就像喝咖啡，苦中带甜。',
  '上班是为了生活，摸鱼是为了快乐。',
  '认真生活，也认真摸鱼。',
  '每一秒的努力，都在悄悄变成底气。',
  '工作是做不完的，快乐是摸得到的。'
];

function getDailyIndex(list, date) {
  var seed = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return seed % list.length;
}

function trimNumber(value) {
  var text = Number(value).toFixed(2);
  return text.replace(/\.?0+$/, '');
}

function getSlackPreviewText(state, input) {
  var text = String(input === null || input === undefined ? '' : input).trim();
  if (text === '') return '—';
  var checked = slackUtil.validateMinutes(text, slackUtil.getMaxMinutes(state));
  if (!checked.ok) return '—';
  return slackUtil.computeSlack(state, checked.value).earnedText;
}

var initialState = salary.computeState(salary.DEFAULT_SETTINGS, new Date());

Page({
  data: Object.assign({}, initialState, {
    quoteText: QUOTES[0],
    isSampleData: true,
    privacyAriaLabel: '隐藏所有金额',
    slack: slackUtil.computeSlack(initialState, 0),
    slackSheetVisible: false,
    slackInput: '',
    slackInputError: '',
    slackPreviewText: '—',
    slackLimitText: slackUtil.getLimitText(initialState),
    slackQuickOptions: [5, 10, 15, 30],
    sheet: {
      visible: false,
      type: '',
      title: '',
      subtitle: '',
      rows: [],
      footer: ''
    }
  }),

  onLoad: function () {
    this.settings = store.loadSettings();
    this._isSampleData = !store.hasUserSettings();
    this._quoteIndex = getDailyIndex(QUOTES, new Date());
    this._lastDateKey = '';
    this.setData({
      quoteText: QUOTES[this._quoteIndex]
    });
    this.refresh();
  },

  onShow: function () {
    this.settings = store.loadSettings();
    this._isSampleData = !store.hasUserSettings();
    this.refresh();
    this.startTicker();
  },

  onHide: function () {
    this.stopTicker();
  },

  onUnload: function () {
    this.stopTicker();
  },

  startTicker: function () {
    var that = this;
    this.stopTicker();
    this._ticker = setInterval(function () {
      that.refresh();
    }, 1000);
  },

  stopTicker: function () {
    if (this._ticker) {
      clearInterval(this._ticker);
      this._ticker = null;
    }
  },

  refresh: function () {
    if (!this.settings) this.settings = store.loadSettings();
    var state = salary.computeState(this.settings, new Date());
    var slack = slackUtil.computeSlack(state, store.loadSlackMinutes(state.dateKey));

    if (this._lastDateKey && this._lastDateKey !== state.dateKey) {
      this._quoteIndex = getDailyIndex(QUOTES, new Date());
      this.setData({ quoteText: QUOTES[this._quoteIndex] });
    }
    this._lastDateKey = state.dateKey;

    this.setData(Object.assign({}, state, {
      isSampleData: !!this._isSampleData,
      privacyAriaLabel: state.hideTotals ? '显示所有金额' : '隐藏所有金额',
      slack: slack,
      slackLimitText: slackUtil.getLimitText(state),
      slackPreviewText: this.data.slackSheetVisible
        ? getSlackPreviewText(state, this.data.slackInput)
        : '—'
    }));
  },

  onQuoteTap: function () {
    this._quoteIndex = (this._quoteIndex + 1) % QUOTES.length;
    this.setData({ quoteText: QUOTES[this._quoteIndex] });
  },

  onToolTap: function (event) {
    var tool = event.currentTarget.dataset.tool;
    if (tool === 'settings') {
      this.goSettings();
      return;
    }
    if (tool === 'privacy') {
      this.togglePrivacy();
      return;
    }
    this.openSheet(tool);
  },

  goSettings: function () {
    wx.navigateTo({ url: '/pages/settings/settings' });
  },

  togglePrivacy: function () {
    var next = Object.assign({}, this.settings, {
      hideTotals: !this.settings.hideTotals
    });
    this.settings = store.saveSettings(next);
    this.refresh();
    wx.showToast({
      title: this.settings.hideTotals ? '已隐藏全部金额' : '已显示全部金额',
      icon: 'none',
      duration: 900
    });
  },

  openSlackSheet: function () {
    var state = salary.computeState(this.settings, new Date());
    if (!state.workday) return;
    var slack = slackUtil.computeSlack(state, store.loadSlackMinutes(state.dateKey));
    var input = slack.storedMinutes > 0 ? String(slack.storedMinutes) : '';
    var inputError = slack.isClamped
      ? '今天最多可记 ' + slack.maxMinutes + ' 分钟，请调整后保存'
      : '';
    this.setData({
      slack: slack,
      slackSheetVisible: true,
      slackInput: input,
      slackInputError: inputError,
      slackPreviewText: getSlackPreviewText(state, input),
      slackLimitText: slackUtil.getLimitText(state)
    });
  },

  closeSlackSheet: function () {
    this.setData({
      slackSheetVisible: false,
      slackInputError: '',
      slackPreviewText: '—'
    });
  },

  updateSlackInput: function (value, error) {
    var state = salary.computeState(this.settings, new Date());
    this.setData({
      slackInput: value,
      slackInputError: error || '',
      slackPreviewText: getSlackPreviewText(state, value),
      slackLimitText: slackUtil.getLimitText(state)
    });
  },

  onSlackInput: function (event) {
    this.updateSlackInput(event.detail.value, '');
  },

  onSlackQuickAdd: function (event) {
    var delta = Number(event.currentTarget.dataset.minutes);
    if (!isFinite(delta) || delta <= 0) return;
    var state = salary.computeState(this.settings, new Date());
    var max = slackUtil.getMaxMinutes(state);
    var current = Number(this.data.slackInput);
    if (!isFinite(current) || current < 0 || Math.floor(current) !== current) current = 0;
    var rawNext = current + delta;
    var next = Math.min(rawNext, max);
    var error = '';
    if (rawNext > max) {
      error = max > 0
        ? '今天最多可记 ' + max + ' 分钟，已填入上限'
        : '现在还没有可计薪的摸鱼时间';
    }
    this.updateSlackInput(String(next), error);
  },

  onSlackSave: function () {
    var state = salary.computeState(this.settings, new Date());
    var checked = slackUtil.validateMinutes(this.data.slackInput, slackUtil.getMaxMinutes(state));
    if (!checked.ok) {
      this.setData({ slackInputError: checked.error });
      return;
    }
    try {
      store.saveSlackMinutes(state.dateKey, checked.value);
    } catch (error) {
      wx.showToast({ title: '保存失败，请重试', icon: 'none' });
      return;
    }
    this.setData({
      slackSheetVisible: false,
      slackInputError: '',
      slackPreviewText: '—'
    });
    this.refresh();
    wx.showToast({
      title: checked.value > 0 ? '已记录 ' + slackUtil.formatMinutesText(checked.value) + '摸鱼' : '已清空今日摸鱼',
      icon: 'none',
      duration: 1200
    });
  },

  onSlackClear: function () {
    if (!this.data.slack || !this.data.slack.hasRecord) return;
    var that = this;
    wx.showModal({
      title: '清空今日摸鱼？',
      content: '只清除今天的记录，不会影响其他日期。',
      confirmText: '清空',
      confirmColor: '#2f62d8',
      success: function (result) {
        if (!result.confirm) return;
        var state = salary.computeState(that.settings, new Date());
        try {
          store.saveSlackMinutes(state.dateKey, 0);
        } catch (error) {
          wx.showToast({ title: '清空失败，请重试', icon: 'none' });
          return;
        }
        that.setData({
          slackSheetVisible: false,
          slackInput: '',
          slackInputError: '',
          slackPreviewText: '—'
        });
        that.refresh();
        wx.showToast({ title: '已清空今日摸鱼', icon: 'none', duration: 1200 });
      }
    });
  },

  openSheet: function (type) {
    var state = salary.computeState(this.settings, new Date());
    var slack = slackUtil.computeSlack(state, store.loadSlackMinutes(state.dateKey));
    var now = new Date();
    var sheet = {
      visible: true,
      type: type,
      title: '',
      subtitle: '',
      rows: [],
      footer: ''
    };

    if (type === 'detail') {
      sheet.title = '今日收入明细';
      sheet.subtitle = state.dateText + ' · ' + state.statusText + ' · ' + state.fishText;
      sheet.rows = [
        { label: '今日已赚', value: '¥' + state.earnedTodayText, accent: true },
        {
          label: '其中：带薪摸鱼',
          value: slack.hasRecord ? slack.durationText + ' · ' + slack.earnedText : '未记录'
        },
        { label: '今日工作时长', value: state.workedTodayText },
        { label: '本月折算时薪', value: state.hourlyRateText },
        { label: '午休已休', value: state.restText }
      ];
      sheet.footer = '本月折算时薪 = 月薪 ÷ 本月工作日 ÷ 每日计薪 ' +
        trimNumber(state.paidSecondsPerDay / 3600) +
        ' 小时；今日已赚 = 今日已计薪秒数 ÷ 3600 × 时薪。带薪摸鱼收入 = 摸鱼时长 ÷ 3600 × 时薪，已包含在今日已赚中；午休、下班后与休息日不计薪。';
    } else if (type === 'summary') {
      sheet.title = '本月小结';
      sheet.subtitle = now.getFullYear() + '年' + (now.getMonth() + 1) + '月 · 工作日与收入';
      sheet.rows = [
        { label: '本月工作日', value: state.monthWorkDaysText },
        { label: '已完成工作日', value: state.completedMonthWorkdays + '天' },
        { label: '剩余工作日', value: state.remainingWorkDaysText },
        { label: '本月已赚', value: state.monthEarnedText, accent: true }
      ];
      sheet.footer = '本月已赚 = 本月已计薪秒数 ÷ 3600 × 本月折算时薪；累计牛马费 = 入职以来已计薪秒数 ÷ 3600 × 平均时薪（按 21.75 天/月估算）。按当前设置估算，未扣个税与社保；工作日按所选星期统计，未扣法定节假日。';
    } else if (type === 'holidays') {
      var holidays = holidayUtil.getUpcomingHolidays(now, 8);
      sheet.title = '接下来的假期';
      sheet.subtitle = '放轻松，日子有盼头';
      sheet.rows = holidays.map(function (holiday) {
        var start = dateUtil.fromDateKey(holiday.startDate);
        var end = dateUtil.fromDateKey(holiday.endDate);
        var range = dateUtil.formatShortDateCN(start);
        if (holiday.endDate !== holiday.startDate) {
          range += '–' + dateUtil.formatShortDateCN(end);
        }
        var value = holiday.ongoing ? '假期中' : (holiday.days === 0 ? '今天' : holiday.days + '天');
        return {
          label: holiday.name + ' · ' + range,
          value: value,
          accent: holiday.ongoing || holiday.days <= 7
        };
      });
      sheet.footer = '2026–2027 年日期来自国务院办公厅放假通知；2028 年起仅展示固定日期节日。假期仅用于倒计时，不改变工作日设置。';
    } else {
      return;
    }

    this.setData({ sheet: sheet });
  },

  closeSheet: function () {
    this.setData({ 'sheet.visible': false });
  },

  noop: function () {},

  onShareAppMessage: function () {
    return {
      title: '摸鱼收入时钟｜大肥鱼陪你算钱钱',
      path: '/pages/index/index'
    };
  }
});
