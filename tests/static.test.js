const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('所有 JSON 配置可解析，页面文件齐全', () => {
  const files = [
    'app.json',
    'project.config.json',
    'sitemap.json',
    'package.json',
    'pages/index/index.json',
    'pages/settings/settings.json'
  ];
  files.forEach((file) => {
    assert.doesNotThrow(() => JSON.parse(read(file)), file);
  });

  const app = JSON.parse(read('app.json'));
  assert.deepEqual(app.pages, ['pages/index/index', 'pages/settings/settings']);
  app.pages.forEach((page) => {
    ['.js', '.json', '.wxml', '.wxss'].forEach((ext) => {
      assert.equal(fs.existsSync(path.join(root, page + ext)), true, page + ext);
    });
  });
});

test('首页不包含退休时间相关文案', () => {
  const files = [
    'pages/index/index.wxml',
    'pages/index/index.js',
    'pages/index/index.wxss',
    'pages/settings/settings.wxml',
    'pages/settings/settings.js',
    'pages/settings/settings.wxss'
  ];
  files.forEach((file) => {
    assert.equal(read(file).includes('退休'), false, file + ' 不应出现退休倒计时');
  });
});

test('首页五个功能入口与底部弹层都已接线', () => {
  const wxml = read('pages/index/index.wxml');
  const js = read('pages/index/index.js');

  ['detail', 'summary', 'holidays', 'privacy', 'settings'].forEach((tool) => {
    assert.ok(wxml.includes('data-tool="' + tool + '"'), tool);
  });
  ['onToolTap', 'onQuoteTap', 'closeSheet'].forEach((handler) => {
    assert.ok(wxml.includes(handler), handler);
  });
  ['togglePrivacy', 'openSheet', 'goSettings'].forEach((handler) => {
    assert.ok(js.includes(handler), handler);
  });
});

test('首页今日摸鱼入口与记录弹层已接线', () => {
  const wxml = read('pages/index/index.wxml');
  const js = read('pages/index/index.js');

  ['openSlackSheet', 'onSlackInput', 'onSlackQuickAdd', 'onSlackSave', 'onSlackClear', 'closeSlackSheet'].forEach((handler) => {
    assert.ok(wxml.includes(handler) || js.includes(handler), handler);
  });
  assert.ok(wxml.includes('class="slack-card"'));
  assert.ok(wxml.includes('wx:if="{{slackSheetVisible}}"'));
  assert.ok(js.includes('其中：带薪摸鱼'));
  assert.ok(js.includes("require('../../utils/slack')"));
});

test('首页引用的本地图标资源都存在', () => {
  const wxml = read('pages/index/index.wxml');
  const paths = new Set();

  wxml.replace(/src="([^"]+)"/g, (_, value) => {
    if (value.indexOf('{{') === -1) {
      paths.add(value);
    } else {
      value.replace(/'([^']+\.png)'/g, (__, literal) => {
        paths.add(literal);
        return literal;
      });
    }
    return value;
  });

  assert.ok(paths.size >= 4);
  paths.forEach((assetPath) => {
    assert.equal(fs.existsSync(path.join(root, assetPath.replace(/^\//, ''))), true, assetPath);
  });
});
