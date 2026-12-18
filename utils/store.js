var salary = require('./salary');

var STORAGE_KEY = 'moyu_clock_settings_v1';
var CONFIGURED_KEY = 'moyu_clock_configured_v1';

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

module.exports = {
  STORAGE_KEY: STORAGE_KEY,
  CONFIGURED_KEY: CONFIGURED_KEY,
  loadSettings: loadSettings,
  saveSettings: saveSettings,
  hasUserSettings: hasUserSettings,
  markConfigured: markConfigured,
  resetSettings: resetSettings
};
