# 设计评审记录

## 2026-12-19 大肥鱼可爱风改版

改版起因：用户不再喜欢 2026-12-18 的苹果官网式极简风，希望加入本机 DSH 插件 `dsh-whale-widget` 的「大肥鱼」（蓝发鲸鱼女仆）元素，整体 UI 要可爱。

### 评审方式

独立只读子代理 `whale-design-review`，以真实源码（`pages/index/*`、`pages/settings/*`、`app.wxss`、`preview/*.html`）和 6 张新截图（`docs/preview.png`、`docs/preview-detail.png`、`docs/preview-slack.png`、`docs/preview-holidays.png`、`docs/settings-preview.png`、`docs/settings-preview-lower.png`）为依据，按 可爱度 / 大肥鱼主题契合 / 易读性 / 双页一致性 / 好用度 五项 10 分制评分，并给出 P0 / P1 / P2。

### 首轮评分

| 维度 | 分数（10 分制） |
| --- | ---: |
| 可爱度 | 8.5 |
| 大肥鱼主题契合度 | 8.5 |
| 易读性 | 7.0 |
| 双页一致性 | 7.5 |
| 好用度 | 7.0 |
| **总分** | **38.5 / 50** |

首轮主要问题（摘要）：

- **P0**：三处鲸鱼头像（首页主卡 / 悄悄话 / 设置导语）露方形硬切边（素材 alpha 包围盒右边、下边贴边），像被切坏而不是探头。
- **P1**：21 处字号 <24rpx（14 处 22rpx）；导语「算得可可爱爱」偏硬凑，且「每一秒」与只计薪时段冲突；所有卡片同款硬阴影导致可点 / 不可点分不清，账本 3 横 3 竖分隔过密，奶油黄同时用于示例提示与倒计时；weekday chip 约 42.6px、薪资输入框 34px 高、恢复默认约 35px 高；switch-row 只有开关本体可点；换语录没有提示，设置入口只有图标。
- **P2**：首页左右留白 36rpx vs 设置 28rpx，`preview.css` 又把首页 padding 覆盖成 12px 20px（WXSS 是 10px 18px），截图留白不是真实值；导语占首屏偏重。

### 本轮已修复

- 三处头像统一为「圆形贴纸」：白环 + 浅蓝底 + `border-radius:50%` 裁切，鲸鱼按 145% 放大并偏移（`margin-top:-18%; margin-left:-27%`），不再露方切边；首页主卡头像略探出卡顶（`margin-top:-30rpx`）。
- 功能说明字号统一 ≥24rpx；只保留 eyebrow、brand-pill、quote-kicker 等装饰字 20–22rpx；极端金额动态缩小类（`slack-value--small`）保留原逻辑。
- 导语改为「把上班的每一秒，都算得明明白白。」（标题 40rpx、头像 148rpx，整体减重）。
- 示例数据条改蜜桃色（`#fff0e1` / `#ffd4a8`）与奶油黄分开；倒计时改浅蓝 `#eaf5ff`、无阴影、2rpx 边；账本删 3 条竖分隔，改右列留白 24rpx；公式卡改虚线边、无阴影。
- 触控：weekday chip 实测 44.6×44px（卡片 padding 24rpx、weekday-row 负边距 -8rpx、chip gap 4rpx），薪资输入框 88rpx，恢复默认 88rpx，弹层关闭 / 快捷 chip / 保存按钮保持 88rpx；switch-row 整行可点（WXML `bindtap` + `catchtap="noop"` 避免和原生 switch 的 change 事件打架，preview 同步 data-switch 点击）；设置按钮加可见「设置」文字；quote-kicker 改「大肥鱼悄悄话 · 点一下换一句」。
- 双页左右留白统一 32rpx；删除 `preview.css` 对首页 padding 的覆盖；首页 / 设置截图按 WXSS 真实留白重拍。
- 回归：新增 `tests/theme.test.js` 对比度与主题断言；`tests/pages.test.js` 新增 switch 行点击用例；smoke 增加 44px 与 switch 行点击断言。

### 复评

复评子代理（同一只读角色）调用因配额不足（HTTP 429 / QUOTA）失败，未返回复评结论。因此下面只列主代理基于最新源码、截图与测量脚本的自查结果，不冒充独立复评：

- 头像：三处均为圆形贴纸框，截图无方形硬切边；主卡头像略探出卡顶。
- 字号：375px 视口下，页面正文最小 12px（24rpx）；仅品牌胶囊与 `quote-kicker` 装饰字 11px，设置页 eyebrow 10px。首页 / 设置页 `scrollWidth` 均 375，无横向溢出。
- 触控：工具按钮 44×44；设置按钮 69×44；weekday chip 44.7×44；薪资输入框 130×44；恢复默认 343×44；switch 行 317×61.5 整行可点。
- 双页留白：`.page` / `.content` 左右均 32rpx（16px），预览不再覆盖。

### 量化验收（本轮）

- `node --test tests/`：39 / 39 通过
- `node scripts/smoke-preview.js`：通过
- 对比度：主文字 `#203170` on `#eef7ff` = 11.17；辅助文字 `#586a99` on `#eef7ff` = 4.92；主色 `#2f62d8` on `#ffffff` = 5.44；白字 on `#2f62d8` = 5.44；错误 `#c93a52` on `#ffffff` = 4.99；placeholder `#5e6f95` on `#f0f8ff` = 4.68；switch 选中 `#3b6fe0` 白字 = 4.63；示例条 `#2f62d8` on `#fff0e1` = 4.87。
- 触控：主要按钮 / chip / 输入框 / 关闭按钮 88rpx = 44px；weekday chip 在 375px 视口实测 44.6px 宽。
- 截图：375×812 @2x，`docs/` 下 6 张已重拍。

### 验证边界

本机没有微信开发者工具：未做开发者工具编译与真机验证。原生 switch 的 `catchtap`、picker、弹层滚动、圆体字体回退（Yuanti SC / YouYuan）仍待真机确认。预览为浏览器模拟（375px 视口 + CDP），不是真机。独立复评因配额失败未完成，只有首轮独立评审 + 主代理自查。
