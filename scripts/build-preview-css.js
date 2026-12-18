/*
 * 浏览器预览使用与小程序相同的 WXSS 样式。
 * 以 375px 宽的手机视口为基准，将 rpx 按 1rpx = 0.5px 转成 px。
 * 用法：node scripts/build-preview-css.js
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function convertRpx(css) {
  return css.replace(/(-?\d*\.?\d+)rpx/g, (_, value) => {
    const px = Number(value) / 2;
    return (Number.isInteger(px) ? px : px.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')) + 'px';
  });
}

const targets = [
  ['pages/index/index.wxss', 'preview/index.generated.css'],
  ['pages/settings/settings.wxss', 'preview/settings.generated.css']
];

targets.forEach(([source, output]) => {
  const css = fs.readFileSync(path.join(root, source), 'utf8');
  const banner = '/* 由 scripts/build-preview-css.js 从 ' + source + ' 生成，请勿直接修改。 */\n';
  fs.writeFileSync(path.join(root, output), banner + convertRpx(css), 'utf8');
  process.stdout.write('generated ' + output + '\n');
});
