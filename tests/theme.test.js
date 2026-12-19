const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function luminance(hex) {
  const channels = hex.replace('#', '').match(/../g).map((value) => parseInt(value, 16) / 255).map((value) => (
    value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
  ));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('大肥鱼主题：文字与背景对比度达到 4.5（主文字 7）', () => {
  const pairs = [
    ['#203170', '#eef7ff', 7],
    ['#203170', '#ffffff', 7],
    ['#586a99', '#eef7ff', 4.5],
    ['#586a99', '#ffffff', 4.5],
    ['#586a99', '#fff9df', 4.5],
    ['#586a99', '#eaf5ff', 4.5],
    ['#2f62d8', '#ffffff', 4.5],
    ['#2f62d8', '#eef7ff', 4.5],
    ['#2f62d8', '#fff0e1', 4.5],
    ['#ffffff', '#2f62d8', 4.5],
    ['#c93a52', '#ffffff', 4.5],
    ['#c93a52', '#fff4f5', 4.5],
    ['#5e6f95', '#f0f8ff', 4.5]
  ];
  pairs.forEach(([foreground, background, minimum]) => {
    const ratio = contrast(foreground, background);
    assert.ok(ratio >= minimum, foreground + ' on ' + background + ' = ' + ratio.toFixed(2));
  });
});

test('大肥鱼主题：首页、设置页与预览共用鲸鱼头像和浅海蓝画布', () => {
  assert.equal(fs.existsSync(path.join(root, 'assets/whale/dsniang.png')), true);
  assert.ok(read('pages/index/index.wxml').includes('/assets/whale/dsniang.png'));
  assert.ok(read('pages/settings/settings.wxml').includes('/assets/whale/dsniang.png'));
  assert.ok(read('preview/index.html').includes('../assets/whale/dsniang.png'));
  assert.ok(read('preview/settings.html').includes('../assets/whale/dsniang.png'));
  assert.ok(read('app.wxss').includes('#eef7ff'));
  assert.ok(read('pages/index/index.wxss').includes('#eef7ff'));
  assert.ok(read('pages/settings/settings.wxss').includes('#eef7ff'));
  assert.ok(read('preview/preview.css').includes('#eef7ff'));
});

test('主题改版不残留旧苹果风主色', () => {
  const files = [
    'app.wxss',
    'app.json',
    'pages/index/index.wxss',
    'pages/settings/settings.wxss',
    'pages/index/index.js',
    'pages/settings/settings.js',
    'preview/preview.css',
    'preview/settings-preview.css'
  ];
  files.forEach((file) => {
    assert.equal(read(file).includes('#0071e3'), false, file);
    assert.equal(read(file).includes('#f5f5f7'), false, file);
  });
});
