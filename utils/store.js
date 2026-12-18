var salary = require('./salary');

var STORAGE_KEY = 'moyu_clock_settings_v1';
var CONFIGURED_KEY = 'moyu_clock_configured_v1';
var SLACK_KEY = 'moyu_clock_slack_v1';

function loadSettings() {
  try {
    var raw = wx.getStorageSync(STORAGE_KEY);
    if (!raw) return salary.copyDefaults();
    if (typeof raw === 'string') raw = JSON.parse(raw);
    return salary.normalizeSettings(raw);
  } catch (error) {
    return salary.copyDefaults();
  }
}

function saveSettings(settings) {
  var normalized = salary.normalizeSettings(settings);
  wx.setStorageSync(STORAGE_KEY, normalized);
  return normalized;
}

function hasUserSettings() {
  try {
    return !!wx.getStorageSync(CONFIGURED_KEY);
  } catch (error) {
    return false;
  }
}

function markConfigured() {
  try {
    wx.setStorageSync(CONFIGURED_KEY, true);
  } catch (error) {
    // 忽略存储写入异常，示例数据提示仍会保留。
  }
}

function resetSettings() {
  try {
    wx.removeStorageSync(STORAGE_KEY);
    wx.removeStorageSync(CONFIGURED_KEY);
  } catch (error) {
    // 忽略存储清理异常，返回默认值即可。
  }
  return salary.copyDefaults();
}

function normalizeSlackRecords(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  var records = {};
  Object.keys(raw).forEach(function (dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    var item = raw[dateKey];
    var minutes = item && typeof item === 'object' ? item.minutes : item;
    minutes = Number(minutes);
    if (isFinite(minutes) && Math.floor(minutes) === minutes && minutes > 0) {
      records[dateKey] = { minutes: minutes };
    }
  });
  return records;
}

function loadSlackRecords() {
  try {
    var raw = wx.getStorageSync(SLACK_KEY);
    if (!raw) return {};
    if (typeof raw === 'string') raw = JSON.parse(raw);
    return normalizeSlackRecords(raw);
  } catch (error) {
    return {};
  }
}

function loadSlackMinutes(dateKey) {
  var records = loadSlackRecords();
  return records[dateKey] ? records[dateKey].minutes : 0;
}

function saveSlackMinutes(dateKey, minutes) {
  var value = Number(minutes);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || '')) ||
      !isFinite(value) || Math.floor(value) !== value || value < 0) {
    throw new Error('Invalid slack record');
  }
  var records = loadSlackRecords();
  if (value === 0) delete records[dateKey];
  else records[dateKey] = { minutes: value };
  wx.setStorageSync(SLACK_KEY, records);
  return value;
}

module.exports = {
  STORAGE_KEY: STORAGE_KEY,
  CONFIGURED_KEY: CONFIGURED_KEY,
  SLACK_KEY: SLACK_KEY,
  loadSettings: loadSettings,
  saveSettings: saveSettings,
  hasUserSettings: hasUserSettings,
  markConfigured: markConfigured,
  resetSettings: resetSettings,
  loadSlackRecords: loadSlackRecords,
  loadSlackMinutes: loadSlackMinutes,
  saveSlackMinutes: saveSlackMinutes
};
