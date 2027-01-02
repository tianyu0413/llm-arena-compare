# LLM Arena Compare 使用指南

[打开网站](https://llm-arena-compare.vercel.app/) · [项目首页](../README.md) · [English](README.en.md)

## 自选列表

首次打开会显示一组示例。点「示例」可换一组，清空后刷新仍是空列表。

点击「添加模型」或按 <kbd>/</kbd>、<kbd>Ctrl</kbd> + <kbd>K</kbd>、<kbd>⌘</kbd> + <kbd>K</kbd> 搜索。可以输入型号、厂商、别名或 OpenRouter 路由。完整型号或路由只对应一个结果时，按回车直接添加。其他情况下，先用方向键选中具体版本和推理档位，再按回车。

自选、置顶、手动顺序和显示列都保存在当前浏览器。禁用本地存储时，修改仅在本页有效。连续点击表头可切换排序方向或恢复手动顺序。手机上的「价格」单独排序。

## 比较模型

默认显示综合文本和编程问答。点击图表标题可换榜。选择窗口列出每张榜单的上榜模型数。

| 操作 | 结果 |
| --- | --- |
| 悬停、用键盘聚焦或只勾选一款 | 高亮该模型。若排名靠后，显示与组内第一名的分差 |
| 勾选两款或更多 | 按勾选顺序临时对比，清除勾选即可恢复 |
| 点击柱子 | 以该模型为基准，正数表示高于它，负数表示低于它 |
| 在「柱高基准」中选择「所选最低分」 | 恢复默认柱图 |
| 点击「八榜对比」 | 查看各榜分数、名次、价格和上下文 |
| 左右滑动任一张图 | 同步移动模型名和两张柱图，点带箭头的型号可定位到该列 |

柱顶默认显示得分和全榜名次。柱高表示相对基准的分差，每张榜单独计算。默认基准是这组模型在该榜的最低分。分数保留一位小数，显示同分时官方排名可能不同。

默认显示组内第一名领先第二名的分差。表格里的「距最高」按本组最高分计算。改动柱高基准不会影响这两处数字。只比较同榜、同一期的分数，小分差可能来自抽样误差。

「排名变化」同时列出全榜升降和自选模型之间的换位。上期名次减去本期名次为正时表示上升。对照日期见「数据与方法」，星号表示采用上次有效快照，可能跨越多期。

## 对比示例

以下链接会单独打开一组模型，保留已有自选。分数取自当前可用快照。

- [编程问答与 WebDev][coding] 分别统计用户对编程回答和生成网页的偏好。
- [Agent 能力与编程问答][agent] 使用 Arena 的任务能力指数和对话偏好分。两者均不能换算成任务成功率。
- [中文对话与综合文本][chinese]、[数学问答与困难提示][math]、[视觉理解与综合文本][vision]。

## 分享与导出

分享链接包含模型 ID、榜单和可选的基准模型。长列表用网址片段传递。接收者可以点击「加入自选」保存模型。

勾选后可导出 CSV、复制 Markdown 或批量移除。窄屏下点击「…」打开菜单。单项导出包含八榜，多项导出只包含当前两榜。CSV 还包括原始分数、置信区间、票数或 Agent 会话数、日期和来源。

旧收藏和 `?board=code&models=…` 链接仍可用。`code` 对应 WebDev。无法唯一匹配的旧名称不会自动转换成相近型号。已保存的型号暂时离榜后，重新上榜即可恢复。

## 更新与来源

本地开发见[项目首页](../README.md#本地运行)。网站读取仓库中的 `data/snapshot.json`，没有定时更新任务。更新数据后需要重新构建。

```sh
npm run snapshot
git diff --stat -- data/snapshot.json
npm test
npm run check
npm start
```

脚本核对数据集修订、日期、分页、总数、重复记录和价格目录，全部通过后才替换快照。已配置 HTTPS 代理及系统信任库的 Node.js 24.5+ 环境也可运行 `node --use-env-proxy --use-system-ca scripts/update.mjs`。

`/api/arena` 返回完整快照。`/api/arena/text` 和 `/api/arena/code` 分别返回综合文本和 WebDev。请求失败、数据不完整或版本倒退时，浏览器会尝试读取上次通过校验的本地缓存。榜单发布超过七天后，页面会提示数据已过期。

[Arena 数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。项目筛选类别、匹配型号，计算同榜分差和排名变化。[OpenRouter](https://openrouter.ai/api/v1/models) 的输入价、输出价按每百万文本 Token 计费，单位为美元。带星号的价格有分档或分时条件。最高上下文和最低报价可能来自不同服务商。

[数据与匹配规则](data.md) · [构建与测试](validation.md) · [源码许可](../LICENSE) · [LobeHub 图标许可](../public/brands/LICENSE) · [Geist 字体许可](../public/fonts/OFL.txt)

[chinese]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.6%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Czai%2Fglm-5.3-flash&boards=chinese%2Ctext&ref=low
[coding]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520opus%25204.7%2Cxiaomi%2Fmimo-v2.6-pro%2Czai%2Fglm-5.3-flash%2Cminimax%2Fminimax-m4&boards=coding%2Ccode&ref=low
[agent]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520fable%25205.2%2520%28max%29%2Copenai%2Fgpt-6.3%2520astra%2520%28max%29%2Cgoogle%2Fgemini%25204%2520neon%2520%28xhigh%29%2Cmoonshot%2Fkimi%2520k3.2%2520flash%2520%28max%29&boards=agent%2Ccoding&ref=low
[math]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cdeepseek%2Fdeepseek-v4-pro&boards=math%2Chard&ref=low
[vision]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cmoonshot%2Fkimi%2520k2.6&boards=vision%2Ctext&ref=low
