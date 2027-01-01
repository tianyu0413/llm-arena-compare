<div align="center">
  <a href="https://llm-arena-compare.vercel.app/"><img src="public/favicon.svg" width="56" height="56" alt="打开 LLM Arena Compare" /></a>
  <h1>LLM Arena Compare</h1>
  <p><strong>像看自选股一样，关注常用的 AI 模型。</strong></p>
  <p>一眼看清谁领先、差几分、排名怎么变。</p>
  <h3><a href="https://llm-arena-compare.vercel.app/">立即在线体验 ↗</a></h3>
  <p>免登录 · <a href="docs/README.zh-CN.md">使用指南</a> · <a href="docs/README.en.md">English</a></p>
</div>

<a href="https://llm-arena-compare.vercel.app/">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/images/mobile-dark.png" />
    <source media="(max-width: 600px)" srcset="docs/images/mobile-light.png" />
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/watchlist-dark.png" />
    <img src="docs/images/watchlist-light.png" width="100%" alt="我的自选：六款模型的综合文本与编程问答分差、全榜排名和参考价格。点击打开在线版。" />
  </picture>
</a>

## 从自己的模型开始

1. **加入自选**　按 <kbd>/</kbd> 搜索模型、厂商或别名，核对版本和推理档位后添加。置顶、排序和显示列自动保存在当前浏览器。
2. **并排看两项能力**　点图表标题换榜。同一模型在两张图中颜色一致，点柱子就能把它设为参照。表格里的「距最高」始终显示与组内最高分的差距。
3. **只比其中几款**　勾选两款以上模型，图表随之更新。清除勾选后回到完整自选。可分享当前组合、导出 CSV 或复制 Markdown。

## 选个场景，直接看对比

每组四款模型，均有双榜成绩。打开示例不会覆盖你的自选。

| 使用场景 | 打开示例 |
| --- | --- |
| 中文写作 | [中文对话 × 综合文本][chinese] |
| 网页开发 | [编程问答 × WebDev][coding] |
| 任务执行 | [Agent 能力 × 编程问答][agent] |
| 复杂解题 | [数学问答 × 困难提示][math] |
| 看图问答 | [视觉理解 × 综合文本][vision] |

> **怎么看分差？** 柱高表示与参照模型的分差。只比较同榜、同一期的分数，微小差距未必代表稳定优势。缺失数据用「—」表示。

编程问答看回答偏好，WebDev 看生成的网页，Agent 看任务能力指数。三者都不能直接换算成任务成功率。

## 数据来源

- **[Arena 官方榜单](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)** 按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。本站筛选榜单、整理型号，计算同榜分差和排名变化。各榜独立发布，具体日期见「数据与方法」。
- **[OpenRouter](https://openrouter.ai/api/v1/models)** 提供每百万 Token 的美元参考输入价、输出价和上下文上限。版本或档位无法确认时留空。[查看匹配规则与数据口径](docs/data.md)

## 本地运行

使用 Node.js 24 或 22.13+，仓库自带数据快照，无需 API 密钥。

```sh
git clone https://github.com/tianyu0413/llm-arena-compare.git
cd llm-arena-compare
npm ci
npm run dev
```

打开 [localhost:3000](http://localhost:3000)。

[更新快照](docs/README.zh-CN.md#更新与来源) · [构建与测试](docs/validation.md) · [参与贡献](CONTRIBUTING.md)

---

[llm-arena-compare.vercel.app](https://llm-arena-compare.vercel.app/)

[MIT 许可](LICENSE) · [模型图标](public/brands/LICENSE) · [Geist 字体](public/fonts/OFL.txt)

[chinese]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.6%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Czai%2Fglm-5.3-flash&boards=chinese%2Ctext&ref=low
[coding]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520opus%25204.7%2Cxiaomi%2Fmimo-v2.6-pro%2Czai%2Fglm-5.3-flash%2Cminimax%2Fminimax-m4&boards=coding%2Ccode&ref=low
[agent]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520fable%25205.2%2520%28max%29%2Copenai%2Fgpt-6.3%2520astra%2520%28max%29%2Cgoogle%2Fgemini%25204%2520neon%2520%28xhigh%29%2Cmoonshot%2Fkimi%2520k3.2%2520flash%2520%28max%29&boards=agent%2Ccoding&ref=low
[math]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cdeepseek%2Fdeepseek-v4-pro&boards=math%2Chard&ref=low
[vision]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cmoonshot%2Fkimi%2520k2.6&boards=vision%2Ctext&ref=low
