# 验收与回归 · Validation

[项目首页](../README.md) · [中文指南](README.zh-CN.md) · [English README](README.en.md) · [数据口径](data.md)

## 从干净的工作区复现

使用 Node.js 24 或 22.13+。运行时保留项目根目录下的 `data/snapshot.json`。正式部署前如需刷新数据，先按[更新说明](README.zh-CN.md#更新与来源)审查差异，再重新构建。本地验收可直接使用随仓库提供的快照，无需访问外部 API。

```sh
npm ci
npm test
npm run check
npm run start -- -H 127.0.0.1 -p 3000
```

在另一终端执行以下命令。浏览器测试使用项目中的 Playwright Core 和本机 Chromium。可将 `CHROMIUM` 改为可执行文件的绝对路径，或省略采用下方默认值。端口与服务端一致即可。省略 `SHOTS` 时只执行断言。

```sh
CHROMIUM=/usr/bin/chromium BASE_URL=http://127.0.0.1:3000 \
  SHOTS=../arena-checks npm run test:browser
```

推荐先确认本地接口和当前检出版本使用同一个快照。浏览器测试会逐项比对 `/api/arena` 与磁盘文件，包含未四舍五入的原始分数，同时检查 `/api/arena/text`、`/api/arena/code`、gzip 与 ETag。对其他版本运行测试可能触发有意义的差异。

## 核心检查

| 场景 | 验收标准 |
| --- | --- |
| 初访与恢复 | 明确区分示例和个人列表。清空后刷新仍为空。旧收藏、置顶、手动顺序和自选参照能恢复。缺失的精确 ID 不会变成相近型号。 |
| 同榜差距 | 用显示分数相减，检查正负号、并列、零差与 0.1 分的近似并列。缺失不画成零分。两榜的同一模型配色、列位置一致。横滑时同时检查模型名与两榜的列，点屏幕外的榜首可跳转。排序、清除暂缺型号和刷新后，仍在榜的型号保持原色。另开标签页增删自选时，已打开的分享图表也保持原色。 |
| 更换参照与榜单 | 一张图缺少参照时说明替代基准。一项上榜只显示成绩。两榜均缺少可比成绩时，有可用榜单才建议切换。 |
| 临时选择 | 勾选一项、两项和全部，清除再刷新。选择和排序不覆盖长期自选。切换榜单、价格、变化，验证实际适用范围。 |
| 对比区宽度 | 在 1024、1440 和 1920 像素的桌面视口中检查六个短型号能否同屏比较。勾选两款到六款，逐列核对模型名和两张图的对齐、柱距和八榜弹窗宽度。切到 320 像素，用最长的型号作基准，确认型号后缀和翻页按钮完整可见。 |
| 长表和窄屏 | 检查手指下的行、吸附列名、英文按钮、整柱翻页、旋转后首项保留、单项定位、静止鼠标下的键盘焦点与可滚动区域。页面不应横向滚动。 |
| 价格与历史 | 分别验证基础价、长输入阈值、UTC 时段、上下文、未知或到期报价。逐榜核实发布日期、对照日、全榜名次和组内换位。 |
| 分享和导出 | 新旧链接和同标签页的长链接只读打开。导出保留勾选顺序。用拒绝剪贴板的浏览器核对手动复制路径。 |
| 失效与并发 | 慢速加载、请求失败、响应残缺或较旧、缓存不可读、设置被禁、跨天恢复及两个标签页同时操作时，保留可用数据和仍在名单中的有效勾选。 |

建议在 1920×1080、1440×900、1280×800、1024×768、430×932、390×844、375×812、320×568 上分别检查浅色和深色。用空列表、单项、2、4、8、15 项以上、长名、不同推理档位、同名冲突、缺榜和无报价组合检查首屏。用真实浏览器查看输出文件，重点核对文字、零线、数值、手势与遮挡。

测试使用仓库快照、受控浏览器时钟和隔离的请求替身。异常响应只用于测试，脚本不会改写生产快照。更新数据后如部分测试组合消失，先与正式来源核对，再替换为仍能验证同一种情况的真实组合。

## English

Use the commands above in a clean checkout. Keep the server running and start the browser suite in a separate terminal. The default executable is `/usr/bin/chromium`. Set `CHROMIUM` or `BASE_URL` for your installation. Set `SHOTS` to an external folder if you want screenshots.

- `npm test` exercises paging, revision consistency, incomplete releases, strict identity and route matching, rankings, pricing, exports and preferences.
- `npm run check` runs ESLint and a production Next.js build with TypeScript. Run `npm start` from the project root with the matching snapshot available.
- `npm run test:browser` compares the feed to the local file, checks both compatibility routes and exercises the interface in Chromium. It includes isolated error responses, cache recovery, selection, sharing, exports, keyboard controls, touch interaction, locating one pick across long lists, resizing and changes from another tab.
- Repeat visual checks across both themes at the eight viewport sizes listed above. Include an empty list, one model, short and long comparisons, close scores, ties, ambiguous names, partial coverage and missing quotes. Verify that charts retain readable labels and complete columns. Test cases that rely on real entries may need an equivalent replacement after a new release.
