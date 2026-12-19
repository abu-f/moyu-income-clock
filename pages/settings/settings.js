var salary = require('../../utils/salary');
var store = require('../../utils/store');
var dateUtil = require('../../utils/date');

var WEEKDAY_ORDER = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' }
];

function buildPaydayRange() {
  var range = [];
  for (var day = 1; day <= 31; day++) {
    range.push(day + '日');
  }
  return range;
}

function buildWeekdayOptions(workDays) {
  return WEEKDAY_ORDER.map(function (item) {
    return {
      value: item.value,
      label: item.label,
      selected: workDays.indexOf(item.value) !== -1
    };
  });
}

function settingsToForm(settings) {
  return {
    monthlySalary: String(settings.monthlySalary),
    startTime: settings.startTime,
    endTime: settings.endTime,
    lunchEnabled: !!settings.lunchEnabled,
    lunchStart: settings.lunchStart,
    lunchEnd: settings.lunchEnd,
    paydayIndex: settings.payday - 1,
    paydayText: settings.payday + '日',
    careerStart: settings.careerStart,
    hideTotals: !!settings.hideTotals,
    workDays: settings.workDays.slice()
  };
}

var defaultForm = settingsToForm(salary.copyDefaults());

Page({
  data: {
    form: defaultForm,
    weekdayOptions: buildWeekdayOptions(defaultForm.workDays),
    paydayRange: buildPaydayRange(),
    todayKey: dateUtil.toDateKey(new Date()),
    errors: {}
  },

  onLoad: function () {
    var form = settingsToForm(store.loadSettings());
    this._dirty = false;
    this.setData({
      form: form,
      weekdayOptions: buildWeekdayOptions(form.workDays),
      todayKey: dateUtil.toDateKey(new Date()),
      errors: {}
    });
  },

  onUnload: function () {
    if (this._backTimer) {
      clearTimeout(this._backTimer);
      this._backTimer = null;
    }
  },

  clearErrors: function (keys) {
    var updates = {};
    keys.forEach(function (key) {
      updates['errors.' + key] = '';
    });
    this.setData(updates);
  },

  markDirty: function () {
    if (this._dirty) return;
    this._dirty = true;
    if (wx.enableAlertBeforeUnload) {
      wx.enableAlertBeforeUnload({ message: '设置尚未保存，确定离开吗？' });
    }
  },

  scrollToError: function (key) {
    if (wx.pageScrollTo) {
      wx.pageScrollTo({ selector: '#field-' + key, duration: 200 });
    }
  },

  onSalaryInput: function (event) {
    this.setData({
      'form.monthlySalary': event.detail.value,
      'errors.monthlySalary': ''
    });
    this.markDirty();
  },

  onHideTotalsChange: function (event) {
    this.setData({ 'form.hideTotals': event.detail.value });
    this.markDirty();
  },

  onHideTotalsRowTap: function () {
    this.setData({ 'form.hideTotals': !this.data.form.hideTotals });
    this.markDirty();
  },

  onStartChange: function (event) {
    this.setData({ 'form.startTime': event.detail.value });
    this.clearErrors(['startTime', 'endTime', 'lunchStart', 'lunchEnd']);
    this.markDirty();
  },

  onEndChange: function (event) {
    this.setData({ 'form.endTime': event.detail.value });
    this.clearErrors(['startTime', 'endTime', 'lunchStart', 'lunchEnd']);
    this.markDirty();
  },

  onLunchToggle: function (event) {
    this.setData({ 'form.lunchEnabled': event.detail.value });
    this.clearErrors(['lunchStart', 'lunchEnd']);
    this.markDirty();
  },

  onLunchRowTap: function () {
    this.setData({ 'form.lunchEnabled': !this.data.form.lunchEnabled });
    this.clearErrors(['lunchStart', 'lunchEnd']);
    this.markDirty();
  },

  noop: function () {},

  onLunchStartChange: function (event) {
    this.setData({ 'form.lunchStart': event.detail.value });
    this.clearErrors(['lunchStart', 'lunchEnd']);
    this.markDirty();
  },

  onLunchEndChange: function (event) {
    this.setData({ 'form.lunchEnd': event.detail.value });
    this.clearErrors(['lunchStart', 'lunchEnd']);
    this.markDirty();
  },

  onPaydayChange: function (event) {
    var index = Number(event.detail.value);
    this.setData({
      'form.paydayIndex': index,
      'form.paydayText': this.data.paydayRange[index],
      'errors.payday': ''
    });
    this.markDirty();
  },

  onCareerStartChange: function (event) {
    this.setData({
      'form.careerStart': event.detail.value,
      'errors.careerStart': ''
    });
    this.markDirty();
  },

  onWorkdayTap: function (event) {
    var day = Number(event.currentTarget.dataset.day);
    var workDays = this.data.form.workDays.slice();
    var index = workDays.indexOf(day);

    if (index !== -1) {
      if (workDays.length === 1) {
        wx.showToast({ title: '至少保留一个工作日', icon: 'none' });
        return;
      }
      workDays.splice(index, 1);
    } else {
      workDays.push(day);
      workDays.sort(function (a, b) { return a - b; });
    }

    this.setData({
      'form.workDays': workDays,
      weekdayOptions: buildWeekdayOptions(workDays),
      'errors.workDays': ''
    });
    this.markDirty();
  },

  buildCandidate: function () {
    var form = this.data.form;
    return {
      monthlySalary: Number(form.monthlySalary),
      startTime: form.startTime,
      endTime: form.endTime,
      lunchEnabled: !!form.lunchEnabled,
      lunchStart: form.lunchStart,
      lunchEnd: form.lunchEnd,
      payday: Number(form.paydayIndex) + 1,
      careerStart: form.careerStart,
      workDays: form.workDays.slice(),
      hideTotals: !!form.hideTotals
    };
  },

  onSave: function () {
    if (this._saving) return;
    var candidate = this.buildCandidate();
    var check = salary.validateSettings(candidate, new Date());

    if (!check.ok) {
      this.setData({ errors: check.errors });
      var firstKey = Object.keys(check.errors)[0];
      var firstError = check.errors[firstKey] || '请检查填写内容';
      wx.showToast({ title: firstError, icon: 'none', duration: 2400 });
      this.scrollToError(firstKey);
      return;
    }

    this._saving = true;
    this._dirty = false;
    if (wx.disableAlertBeforeUnload) {
      wx.disableAlertBeforeUnload();
    }
    store.saveSettings(candidate);
    store.markConfigured();
    wx.showToast({ title: '已保存', icon: 'success', duration: 700 });
    this._backTimer = setTimeout(function () {
      wx.navigateBack({
        fail: function () {
          wx.reLaunch({ url: '/pages/index/index' });
        }
      });
    }, 650);
  },

  onReset: function () {
    var that = this;
    wx.showModal({
      title: '恢复默认设置？',
      content: '将把表单恢复为初始示例配置，点击「保存设置」后生效。',
      confirmText: '恢复',
      confirmColor: '#2f62d8',
      success: function (result) {
        if (!result.confirm) return;
        var form = settingsToForm(salary.copyDefaults());
        that.setData({
          form: form,
          weekdayOptions: buildWeekdayOptions(form.workDays),
          errors: {}
        });
        that.markDirty();
        wx.showToast({ title: '已填入默认值', icon: 'none' });
      }
    });
  }
});
