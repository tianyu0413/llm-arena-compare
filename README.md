# LLM Arena Compare

对比模型的 Arena 得分、排名变化和调用价格。自选列表保存在浏览器中。

**[打开在线版](https://llm-arena-compare.vercel.app/ "llm-arena-compare.vercel.app")** · [示例][coding] · [使用指南](docs/README.zh-CN.md) · [English](docs/README.en.md)

<a href="https://llm-arena-compare.vercel.app/">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/images/mobile-dark.png" />
    <source media="(max-width: 600px)" srcset="docs/images/mobile-light.png" />
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/watchlist-dark.png" />
    <img src="docs/images/watchlist-light.png" width="100%" alt="六款模型在综合文本和编程问答榜上的得分与名次" />
  </picture>
</a>

按 <kbd>/</kbd> 搜索模型。勾选至少两款，图表只显示所选模型。点击柱子，查看其他模型与它的分差。

## 本地运行

需要 Node.js 22.13 或更高版本。仓库自带[数据快照](data/snapshot.json)，无需配置密钥。

```sh
git clone https://github.com/tianyu0413/llm-arena-compare.git
cd llm-arena-compare
npm ci
npm run dev
```

打开终端显示的地址，默认为 [localhost:3000](http://localhost:3000)。

## 数据来源

榜单和价格不会自动更新。要更新数据，运行 `npm run snapshot` 后[重新构建](docs/README.zh-CN.md#更新与来源)。

- 榜单来自 [Arena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。本项目选取 8 个榜单，按型号匹配记录，计算同榜分差和排名变化。
- 参考价和上下文上限来自 [OpenRouter](https://openrouter.ai/api/v1/models)。无法确认版本或推理档位时，价格显示为 `—`。

[数据说明](docs/data.md) · [构建与测试](docs/validation.md) · [参与贡献](CONTRIBUTING.md) · [MIT 许可](LICENSE)

[coding]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520opus%25204.7%2Cxiaomi%2Fmimo-v2.6-pro%2Czai%2Fglm-5.3-flash%2Cminimax%2Fminimax-m4&boards=coding%2Ccode&ref=low
