# LLM Arena Compare

**[打开在线版 ↗](https://llm-arena-compare.vercel.app/)**　 [使用指南](docs/README.zh-CN.md)　 [English](docs/README.en.md)

Arena 上有几百款模型，我平时来回用的就那么几款。从文本榜切到编程榜，又得把这几个名字搜一遍。

所以做了个自选。把常用的模型放在一起，每款占一列，往下看就知道换个任务之后，谁排在了前面。

<a href="https://llm-arena-compare.vercel.app/">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/images/mobile-dark.png" />
    <source media="(max-width: 600px)" srcset="docs/images/mobile-light.png" />
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/watchlist-dark.png" />
    <img src="docs/images/watchlist-light.png" width="100%" alt="自选里的六款模型在综合文本和编程问答两张榜上的得分、名次和分差。点图打开网站。" />
  </picture>
</a>

看图里的 Claude Opus 4.8 和 Gemini 3.1 Pro Preview。综合文本，Gemini 高 13.2 分。编程问答，Claude 高 7.6 分。

这两个数不用心算。**点一下 Claude 的柱子**，Gemini 那一列就会显示 +13.2 和 −7.6。

## 试试这几组

- [写代码和做网页，排名会差多少？][coding] 编程问答看用户更喜欢哪个回答，WebDev 看生成的网页。
- [会答编程问题，做起任务来呢？][agent] Agent 榜用的是官方能力指数，不能换算成任务成功率。
- 还可以看 [中文对话][chinese]、[数学解题][math] 和 [看图问答][vision]。

打开这些链接不会改动你的自选。按 <kbd>/</kbd> 搜索型号或厂商，勾选两款就能单独比。列表保存在当前浏览器里，不用注册。

## 数字从哪来

[Arena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 发布榜单。这里筛选类别、核对型号，计算同榜分差和名次变化。柱高默认从这组模型在各榜的最低分算起。不同榜的分数不能直接比，同榜差几分也未必有稳定优势。

价格和上下文来自 [OpenRouter](https://openrouter.ai/api/v1/models)。输入、输出分别按每百万 Token 的美元价格列出。对不上具体版本或推理档位，就留空。[查看数据和匹配规则](docs/data.md)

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
