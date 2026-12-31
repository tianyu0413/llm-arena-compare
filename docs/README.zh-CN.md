# LLM Arena Compare v0.2 自选基础版

[English](../README.md)

打开即可并排查看 Arena 文本榜（风格控制）和 WebDev 榜。**WebDev 只衡量网页开发表现，不代表通用编程能力。** 默认中文，顶部可切换英文和浅色、深色、跟随系统。

## 使用

- 首次提供八个示例模型。点「添加模型」按名称、厂商或别名搜索，连续添加或移除。自选、置顶和显示列保存在当前浏览器的本地存储中。清空后不会自动恢复。
- 每行右侧菜单可置顶、在同组中上移或下移。连续点击表头依次排序、反向、恢复手动顺序。手机用排序菜单，点模型名展开详情。票数和置信区间可在「显示列」开启。
- 点击「对比」查看文本和 WebDev 得分图。圆点表示得分，横带表示置信区间。默认以各榜所选最高分为基准，也可切换到指定模型。两张图刻度独立。
- 勾选只用于本次对比、分享指定组合、导出 CSV、复制 Markdown 或批量移除。分享链接携带模型 ID，数值以访问时的快照为准。访问者需主动点击「加入我的自选」才会合入。
- 首次读取旧收藏。兼容旧式 `?board=code&models=...` 链接，可唯一定位的旧 ID 会转换，过期和有歧义的项目会跳过。没有十项限制。无需账户、数据库或凭据。

## 开发和验证

推荐 Node.js 24，也可使用 22.13+。运行 `npm ci`、`npm run dev`，打开 http://localhost:3000。

运行 `npm test` 验证数据与迁移，`npm run check` 运行 ESLint、类型检查和生产构建。运行 `npm start` 后，在另一个终端执行 `npm run test:browser`。浏览器测试依赖本机 Chromium 和当前快照示例，可用 CHROMIUM 指定可执行文件，BASE_URL 指定服务地址，SHOTS 指定仓库外的截图目录。

## 数据来源与手动更新

执行 `npm run snapshot`，复核差异，重新检查、构建并重启本机服务。已配置环境代理和系统证书的 Node 24 环境可执行 `node --use-env-proxy --use-system-ca scripts/update.mjs`。建议按需每日检查，本项目没有启用定时任务。

- 数据来自 [Arena 官方数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。按 text_style_control 和 webdev 的 latest 分区筛选 overall，每次最多 100 行。检查总数、重复索引、日期、截断和指标后，原子替换 data/snapshot.json。更新失败返回非零退出码，继续保留上次成功文件。/api/arena/text 和 /api/arena/code 读取构建内快照，榜单日期超过七天标记陈旧。
- 从 full 查找各榜早于当前日期的最近一期，历史服务不可用时可采用本地保存的上一份有效快照。上期排名减当前排名，▲ 上升，▼ 下降，· 持平，— 缺失。点「数据说明」查看各期实际日期。表中分数取整，置信区间上下界保留一位小数。
- 以厂商和完整模型名匹配，忽略大小写并保留版本、标点、推理档位。同榜重名保留各行，用当期专属 ID，不推断价格和历史。改名后可能需要重新添加。
- [OpenRouter 公开模型](https://openrouter.ai/api/v1/models) 提供输入和输出参考价（美元 / 百万 Token）与上下文（Token）。仅转换明确的厂商别名和名称空格，要求唯一匹配标准 ID，排除变体路由、免费、批处理和非正数报价。仅作参考，实际费用以服务商为准。
- 模型图标来自 [LobeHub Icons](https://github.com/lobehub/lobe-icons)，遵循 [MIT](../public/brands/LICENSE)。项目源码采用 [MIT](../LICENSE)。
