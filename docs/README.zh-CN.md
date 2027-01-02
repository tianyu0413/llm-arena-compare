# LLM Arena Compare 使用指南

**[打开在线版](https://llm-arena-compare.vercel.app/)** · [项目首页](../README.md) · [English](README.en.md)

## 自选列表

首次打开会显示一组示例模型。点“示例”可以换一组或清空列表。增删模型后，浏览器会自动保存自选。清空后再打开，列表仍为空。

点“添加模型”或按 <kbd>/</kbd> 打开搜索框。可以搜索型号、厂商、别名或 OpenRouter 路由。想同时比较得分和价格，可以勾选“双榜都有”和“有报价”。

输入完整型号或路由时，若只有一款模型匹配，按回车就能添加。搜索整个系列时，用方向键选好版本和推理档位，再按回车。<kbd>Ctrl</kbd> + <kbd>K</kbd> 和 <kbd>⌘</kbd> + <kbd>K</kbd> 也能打开搜索框。

点表头排序，再点一次反向排序，第三次恢复手动顺序。行末菜单可以置顶或移动模型。手机上的“价格”可以单独排序。

自选、置顶、手动顺序和显示列只保存在当前浏览器。禁用本地存储后，刷新页面会丢失改动。

## 比较模型

默认显示“综合文本”和“编程问答”。点图表标题切换榜单。“上榜数”显示 `2 / 6` 时，当前比较的 6 款模型中有 2 款上榜。

只勾选一款时，两张图都会突出显示它。勾选至少两款后，图表只显示所选模型，按勾选顺序排列。点“已选”旁的叉号，恢复整组对比。

手机上左右滑动任一张图，两张图和模型名称会同步滚动。点带箭头的型号可跳到对应的列。

## 分差和排名

同一款模型在两张图里用同一种颜色。柱顶默认显示得分和全榜名次。得分保留一位小数，显示同分时名次可能不同。

| 位置 | 分差怎么算 |
| --- | --- |
| 柱高 | 默认与组内最低分比较。点柱子可改用这款模型作基准 |
| 组内分差 | 默认看第一名领先第二名多少分。鼠标移到其他模型上，可看它落后第一名多少分 |
| 距最高 | 明细表始终按组内最高分计算 |

选定基准模型后，柱顶的正数表示比它高，负数表示比它低。如果基准模型未上榜，这张图改用组内最高分。要恢复默认设置，在“柱高基准”中选“所选最低分”。

“排名变化”列出全榜名次升降和组内换位。从第 10 名升到第 8 名，显示 ↑2。对照日期见“数据与方法”。日期旁有星号时，名次与上次有效快照比较，可能跨越多期。

## 对比示例

以下链接单独打开一组模型，保留你的自选。分数只适合在同一榜单的同一期内比较。小分差可能来自抽样误差。

- [编程问答与 WebDev][coding]。用户分别为编程回答和生成的网页投票。两榜都不统计代码通过率。
- [Agent 能力与编程问答][agent]。Agent 榜采用任务能力指数，无法据此推算成功率。
- [中文对话与综合文本][chinese]。中文榜按提问语言筛选，综合榜包含多种语言。
- [数学问答与困难提示][math]。困难提示还包括数学以外的难题。
- [视觉理解与综合文本][vision]。视觉榜只统计带图的提问。

## 价格和上下文

点“八榜对比”，可同时查看各榜得分、排名、价格和上下文上限。输入价和输出价按每百万文本 Token 计，单位为美元。参考价和上下文上限可能来自不同服务商。

在明细表中，点标有“分档”或时钟图标的价格，可查看不同输入长度或时段的报价。“八榜对比”用星号标出这类价格。

## 分享与导出

点“分享”复制整组对比的链接。只想分享其中几款，先勾选再分享。接收者点“加入自选”即可保存。

链接保留模型、榜单和比较基准。分享长列表时，请保留网址中 `#` 及其后面的内容。

勾选后可下载表格、复制 Markdown 或批量移除模型。手机上点“已选”一栏的三个点打开菜单。选一款时导出全部 8 个榜单，选多款时只导出当前两个榜单。

下载的 `arena.csv` 还包含原始分数、置信区间、日期和来源。Agent 榜记录会话数，其他榜单记录票数。

旧收藏和 `?board=code&models=…` 链接仍可用。`code` 对应 WebDev。旧名称匹配多个型号时，需要手动选择。自选模型暂时离榜后，重新上榜即可恢复。

## 更新与来源

[本地运行](../README.md#本地运行)和在线版都读取 `data/snapshot.json`。榜单和价格需要手动更新。在项目目录运行以下命令。

```sh
npm run snapshot
git diff --stat -- data/snapshot.json
npm test
npm run check
npm start
```

脚本会核对版本、日期、分页和总数，检查重复记录和价格目录。校验失败时保留原快照。`npm run check` 会重新构建网站。

如果需要代理和系统证书，先设置代理环境变量。使用 Node.js 24.5 或更高版本时，可用以下命令替代 `npm run snapshot`。

```sh
node --use-env-proxy --use-system-ca scripts/update.mjs
```

[`/api/arena`](https://llm-arena-compare.vercel.app/api/arena) 返回完整快照。[`/api/arena/text`](https://llm-arena-compare.vercel.app/api/arena/text) 返回综合文本榜，[`/api/arena/code`](https://llm-arena-compare.vercel.app/api/arena/code) 返回 WebDev 榜。

请求失败、数据不全或版本回退时，浏览器会尝试读取上次通过校验的缓存。榜单发布超过 7 天后，页面会显示提醒。

[Arena 数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本项目按类别筛选记录，匹配型号后计算同榜分差和排名变化。价格和上下文上限来自 [OpenRouter](https://openrouter.ai/api/v1/models)。

[数据与匹配规则](data.md) · [构建与测试](validation.md) · [源码许可](../LICENSE) · [LobeHub 图标许可](../public/brands/LICENSE) · [Geist 字体许可](../public/fonts/OFL.txt)

[chinese]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.6%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Czai%2Fglm-5.3-flash&boards=chinese%2Ctext&ref=low
[coding]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520opus%25204.7%2Cxiaomi%2Fmimo-v2.6-pro%2Czai%2Fglm-5.3-flash%2Cminimax%2Fminimax-m4&boards=coding%2Ccode&ref=low
[agent]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520fable%25205.2%2520%28max%29%2Copenai%2Fgpt-6.3%2520astra%2520%28max%29%2Cgoogle%2Fgemini%25204%2520neon%2520%28xhigh%29%2Cmoonshot%2Fkimi%2520k3.2%2520flash%2520%28max%29&boards=agent%2Ccoding&ref=low
[math]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cdeepseek%2Fdeepseek-v4-pro&boards=math%2Chard&ref=low
[vision]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cmoonshot%2Fkimi%2520k2.6&boards=vision%2Ctext&ref=low
