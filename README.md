# LLM Arena Compare

在同一页对比常用模型的 Arena 得分、排名变化和 API 价格。自选列表保存在浏览器本地。

**[打开在线版](https://llm-arena-compare.vercel.app/ "llm-arena-compare.vercel.app")** · [使用指南](docs/README.zh-CN.md) · [English](docs/README.en.md)

<a href="https://llm-arena-compare.vercel.app/">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/images/mobile-dark.png" />
    <source media="(max-width: 600px)" srcset="docs/images/mobile-light.png" />
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/watchlist-dark.png" />
    <img src="docs/images/watchlist-light.png" width="100%" alt="六款自选模型的综合文本和编程问答得分、排名变化及 API 价格" />
  </picture>
</a>

按 <kbd>/</kbd> 搜索模型，勾选多行可临时对比。点击柱子可将对应的模型设为比较基准。

## 本地运行

需要 Node.js 22.13 或更高版本。仓库包含[数据快照](data/snapshot.json)，无需 API 密钥。

```sh
git clone https://github.com/tianyu0413/llm-arena-compare.git
cd llm-arena-compare
npm ci
npm run dev
```

访问 [localhost:3000](http://localhost:3000)。

更新数据时，运行 `npm run snapshot` 后[重新构建](docs/README.zh-CN.md#更新与来源)。

## 数据来源

- [Arena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）提供八张榜单。项目按类别筛选数据、匹配型号，计算同榜分差和排名变化。
- [OpenRouter](https://openrouter.ai/api/v1/models) 提供 API 参考价和上下文长度。无法确认版本或推理档位的模型不标价。

[数据说明](docs/data.md) · [构建与测试](docs/validation.md) · [参与贡献](CONTRIBUTING.md) · [MIT 许可](LICENSE)
