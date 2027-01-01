# 榜单与数据口径 · Data notes

[English summary](#english-summary)

## 如何读分数

[Arena 官方数据集](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) 按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 发布。本站筛选指定榜单，整理模型标识，计算同榜分差和名次变化，另行匹配 [OpenRouter](https://openrouter.ai/api/v1/models) 的参考价格与上下文。模型自身的许可与数据集许可分开记录。

除 Agent 外，所选榜单汇总用户成对比较的偏好。[数据卡](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/blob/8226a72a031d8136aab7123fcb36842d9796a4ca/README.md) 记载，2024 年 1 月改用 Bradley–Terry，2025 年 5 月文本、视觉默认启用风格控制，同年 7 月引入频率重加权。票数是该模型参与的对战次数，无法据此推出与某一对手的胜率。榜单样本、题型和参赛模型不同，分数只在同一榜单、同一期内比较，不做跨榜加总。小分差可能落在估计误差内。本站保留原始分数、官方排名、置信区间与票数或会话数。

## 选了哪些榜单

2026-12-31 UTC 核查 [官方配置与分区](https://datasets-server.huggingface.co/parquet?dataset=lmarena-ai%2Fleaderboard-dataset)，修订为 `8226a72a031d8136aab7123fcb36842d9796a4ca`。下表列出各自 `latest` 的真实发布日期及 `full` 中严格早于它的最近发布日期。日期均为 2026 年 12 月，次数按该月截至核查时的实际发布日去重。不同类别可能异步发布。

| 显示名称 | config | category | 最新 / 上期 | 当月发布次数 | 最新行数 | 可比名次 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 综合文本 | text_style_control | overall | 28 / 24 | 6 | 437 | 434 |
| 编程问答 | text_style_control | coding | 28 / 24 | 6 | 431 | 429 |
| 数学问答 | text_style_control | math | 28 / 24 | 6 | 418 | 414 |
| 中文对话 | text_style_control | chinese | 28 / 24 | 6 | 408 | 406 |
| 困难提示 | text_style_control | hard_prompts | 28 / 24 | 6 | 437 | 434 |
| 视觉理解 | vision_style_control | overall | 28 / 23 | 3 | 181 | 179 |
| WebDev | webdev | overall | 29 / 28 | 12 | 180 | 176 |
| Agent 能力 | agent_capability | overall | 28 / 23 | 14 | 82 | 80 |

Agent 采用 [官方整体能力指数](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/agent_capability/latest)（`index_score`），样本量为会话数（`session_count`）。指数不能换算为任务成功率，与单独发布的 `agent` IPS 估计分开。它有独立的柱图刻度。仅将厂商、完整型号与档位一致且无歧义的结果并排展示。不同任务的工具、环境和配置仍可影响结果。

默认并列综合文本和编程问答，覆盖广，适合日常对话与开发选型。编程问答衡量相关提示下的回答偏好，不能据此推出代码通过率。网页开发另用 WebDev 看作品偏好。数学、中文、困难提示分别聚焦题型、语言、难度，困难提示无法单独测量推理能力。视觉面向图像输入。子集与综合榜可能共享对战样本。

此次复核用同一修订的 Parquet 分别检查 `latest` 与 `full`，八榜共 2,574 条记录，包含 535 个独立条目。逐项核对模型、日期、排名、票数、分数、区间和上期变化。以上为核查时点记录，实际数据以页面日期和接口中的 `revision` 为准。

## 其他官方数据为什么未列入

核查范围包括下列项目和已采用的四种配置，共 26 个配置的 `latest` 与 `full`。行数取各自 `overall`，子分类另行标明。

- `text` 与 `vision` 是未经风格控制的版本，分别 437 和 181 行，避免重复呈现。文本共有 29 个类别。指令遵循 436、多轮 434、创意写作 434、专家 385 及其他语言、行业、长度和排除平票等切片先不占用常用选项。视觉另有 OCR、图表、作业等子类，WebDev 另有 HTML、React 与看图建站等任务。
- `text_factuality` 有 206 行，12 月 28 日发布。数据卡未说明该配置如何核验事实和生成标签，原始 `rating` 与 `vote_count` 不能直接解读为事实准确率。未取得可核实的补充方法文档，暂缓纳入。
- `search`、`search_style_control` 各 45 行，`search_factuality` 43 行，均停在 11 月 19 日。`document`、`document_style_control` 各 55 行，12 月 28 日发布。覆盖较窄，搜索与文档任务也有额外的工具和输入条件。
- `agent` 为 82 条配置，12 月 28 日发布，使用 IPS 估计及观察数、会话数。不同工具环境、推理档位和工作流不宜和聊天模型合并。`agent_bash_recovery_steps` 已被 `agent_bash_reliability` 替代，另有 `agent_praise_complaint`、`agent_steerability`、`agent_task_outcome_explicit`、`agent_tool_hallucination` 信号。实测 `agent_capability`、`agent_task_outcome`、`agent_tool_efficiency` 使用独立的 `index_score` 及工作、代码、对话等分类。
- `text_to_image`、`image_edit`、`text_to_video`、`image_to_video`、`video_edit` 分别 91、68、53、53、14 行，面向生成或编辑媒体。它们的输出任务与图像理解不同。

## 标识、名次和价格

- 用厂商和完整型号生成稳定 ID，只规范大小写及首尾空白。保留版本、日期、加号、推理档位和执行配置。若某榜有相同厂商与型号的多行，逐条隔离，其他榜相同名称的单行也不跨榜合并。本期涉及 Qwen3.8-27B 和 GPT-5.3-Codex (Codex Harness)，共 12 个单榜条目。冲突条目不配价、不计算变化，保留旧版同一发布日期的标识。无法确认身份延续时让旧项过期。
- 名次变化为同榜对照日的官方名次减本期官方名次，正数表示上升。只在同一配置、同一类别且双方均能唯一识别时计算。新入榜、歧义或缺少可靠历史均为 `null`，真实未变为 0。正式历史来自 `full`，不可用时可使用本地较旧有效快照，分别标为 `historySource: "full"` 和 `"snapshot"`，显示实际对照日期。采用上次有效快照时可能跨越多期。
- [OpenRouter 公开模型接口](https://openrouter.ai/api/v1/models) 与榜单同批抓取，`fetchedAt` 为整批完成时间。按厂商和型号匹配唯一标准路由。识别明确的厂商别名，保留所有型号限定，排除动态别名、过期路由、批处理与免费变体。仅取文本 `pricing.prompt`、`pricing.completion`，分别乘一百万，单位为美元 / 百万 Token。缺失、非正或异常单价记为未知。
- `context_length` 仅表示模型目录中的上下文上限。同价端点的上限可能更低。2026-12-31 UTC 核对时，DeepSeek-V3 的目录上限为 163,840 Token，输入和输出参考价分别为 0.2574 和 1.0287 美元 / 百万 Token。[该价对应的 StreamLake 标准端点](https://openrouter.ai/api/v1/models/deepseek/deepseek-chat-v3/endpoints) 标注的上限为 128,000 Token。端点和报价会随时间变化。
- [OpenRouter 官方 SDK 1.5.292](https://www.npmjs.com/package/@openrouter/sdk/v/1.5.292) 的 `esm/models/publicpricing.d.ts` 和 `pricingoverride.d.ts` 说明，顶层价格适用于默认条件。页面显示的是快照中的参考单价，实际费用还受提供商、时段、缓存和附加服务影响。
- 长输入阶梯仅适用于输入总量严格超过 `min_prompt_tokens` 的请求。若有多档，取满足条件的最高阈值。例如 GPT-5.5 输入正好 272,000 Token 时仍按基础价，272,001 Token 起才适用下一档。只列出原始响应明确给出的阶梯或时段单价，未单列的价格在接口中保留为 `null`。
- 每日分时价按 UTC 读取 `utc_start` 和 `utc_end`，均为 HHMM 整数，含起始时刻、不含结束时刻，允许跨午夜。快照保存为 `timeRates`，不推算实时费用。若时段非法、重叠、限定星期或附带其他条件，则省略整组分时信息。同阈值冲突、按单元位置计费的 `min_unit_index`、复合条件、图像和缓存等不作为独立长输入阶梯，也不改变基础价。

### 可核查的路由版本

同厂商、完整型号直接匹配时，保留日期、版本、大小与档位。另有 39 条因日期括号、标点、词序或厂商命名空间不同，按 [逐项核对的映射表](../data/router-aliases.json) 匹配。每条都要求 Arena 厂商与完整型号、OpenRouter 标准 `id` 和实际 `canonical_slug` 同时吻合。表中省略 `canonical` 表示它必须与 `id` 相同。若表中有 `hf`，还要匹配 OpenRouter 的 `hugging_face_id`。映射只补充价格和上下文，不改变自选 ID 或榜单身份。

- 例如 GPT-4o 的 2024-05-13 与 2024-08-06 两次发布分别匹配带日期的路由。Qwen3.8-Max (0902) 对应 `qwen/qwen3.8-max-0902`，并要求 `canonical_slug` 为 `qwen/qwen3.8-max-20260902`。
- 对于没有日期的路由名，日期从实际版本核对。例如 [GPT-4.1 mini](https://openrouter.ai/api/v1/models/openai/gpt-4.1-mini-2025-04-14/endpoints) 必须指向 2025-04-14 版，[Claude Sonnet 4.5](https://openrouter.ai/api/v1/models/anthropic/claude-4.5-sonnet-20250929/endpoints) 必须指向 20250929 版。仅匹配无额外推理档位的对应条目。Claude Opus 4.5 在两边的日期不同，未配价。
- [Qwen3 Coder](https://openrouter.ai/api/v1/models/qwen/qwen3-coder-480b-a35b-07-25/endpoints) 和 Qwen3 235B Instruct 以及 DeepSeek-V3、V3 (0324)、V3.1 均额外核对完整权重标识。例如 [deepseek-chat](https://openrouter.ai/api/v1/models/deepseek/deepseek-chat-v3/endpoints) 只在实际版本为 `deepseek/deepseek-chat-v3` 且权重标识为 `deepseek-ai/DeepSeek-V3` 时匹配。
- [Amazon Nova 2 Lite](https://openrouter.ai/api/v1/models/amazon/nova-2-lite-v1/endpoints) 与 Nova [Lite](https://openrouter.ai/api/v1/models/amazon/nova-lite-v1/endpoints)、[Micro](https://openrouter.ai/api/v1/models/amazon/nova-micro-v1/endpoints)、[Pro](https://openrouter.ai/api/v1/models/amazon/nova-pro-v1/endpoints) 1.0 分别核对 Amazon Bedrock 的标准路由，不匹配实验版。[Amazon Ergo](https://openrouter.ai/api/v1/models/amazon/ergo-1.0-20261201/endpoints) 与 [Mistral Large 4](https://openrouter.ai/api/v1/models/mistralai/mistral-large-4-0-20261006/endpoints) 还要求实际版本日期及权重标识一致。
- 更新时若路由已到期、别名的实际版本变动、出现多个候选、或多个 Arena 型号指向同一路由或同一实际版本，相关价格和上下文均回退为未知，榜单记录保留。新增人工映射前应核对服务方、完整型号、版本及档位，再运行回归测试。
- OpenRouter SDK 的 `esm/models/model.d.ts` 将 `expiration_date` 解释为路由可能被移除的日期。快照用 `routerExpiry` 保存该预告。为避免推荐可能失效的价格，读取快照时从当日 UTC 零时起隐藏路由、全部价格和上下文。榜单身份与名次照常保留。此规则无法预知快照生成后新增或变更的预告。

2027-01-01 复核时，535 个独立条目中有 100 个具备完整参考价和上下文，分别对应 100 条互异的标准路由及实际版本。其中 5 条含到期预告。其余条目缺报价并不代表免费。以下为同批核对的全部长输入阶梯，单位为美元 / 百万文本 Token，后续变化以实际快照为准。

| 模型 | 基础输入 / 输出 | 输入超过的阈值（Token） | 阶梯输入 / 输出 |
| --- | ---: | ---: | ---: |
| Gemini 3.1 Pro Preview | 2 / 12 | 200,000 | 4 / 18 |
| Grok 4.3 | 1.25 / 2.5 | 200,000 | 2.5 / 5 |
| Grok 4.5 | 2 / 6 | 200,000 | 4 / 12 |
| Qwen3.6-Plus | 0.325 / 1.95 | 256,000 | 1.3 / 3.9 |
| Qwen3.7-Plus | 0.32 / 1.28 | 256,000 | 0.96 / 3.84 |
| GPT-5.4 | 2.5 / 15 | 272,000 | 5 / 22.5 |
| GPT-5.5 | 5 / 30 | 272,000 | 10 / 45 |

本期另有一条[可核实的分时价](https://openrouter.ai/api/v1/models/minimax/minimax-m3.1-flash-20261019/endpoints)。MiniMax-M3.1-Flash 的基础输入 / 输出为 0.075 / 0.30。UTC 01:00 至 15:00 为 0.15 / 0.60，15:00 至次日 01:00 为 0.075 / 0.30。该标准路由的其他提供商可能有不同费率。

## 手动更新与故障回退

使用 Node 22.13+ 或 24。安装依赖后运行 `npm run snapshot`、`npm test`，重新构建后生效。项目不启用定时写入。运行中的 API 只读随构建附带的快照，无需令牌。请保留上次有效快照用于回退。

1. [配置表](../data/boards.json) 决定每榜的配置和类别。通过 [HF filter](https://huggingface.co/docs/dataset-viewer/filter) 每页读取至多 100 行，校验 `x-revision`、总数、页长、索引、日期、截断标志、类别、名次和指标。历史先按发布日期降序找上期，再按日期完整读回。请求超时为 30 秒，最多尝试三次。
2. 当期缺页、同批版本不一致、日期倒退、同日行数减少、关键指标无效或价格源失败时退出并保留旧文件。历史取数失败或落后于已知发布时，如果本地已有同日榜单则保留原文件，有较旧有效榜单则用它作对照并标出快照日期。首次同步无历史时可保留当期分数并显示未知变化。
3. OpenRouter 目前一次返回完整模型目录。本次共 489 条，`total_count` 与条数一致，`links.next` 为 `null`。如果这些字段缺失、接口改为分页、条数不符、路由 ID 缺失或重复，更新会停止并保留旧文件。请根据官方接口的最新说明核实变化再更新脚本。
4. 历史回退前先校验本地数据。旧文件损坏时只允许八榜当期及历史全部通过在线验证后重建。写入前使用与客户端相同的解码器检查数据，再用同目录临时文件原子替换。
5. `/api/arena` 返回一次性聚合数据，目录去重，各榜元组依次为目录索引、排名、分数、区间、票数、变化。Agent 的票数为 null，追加第七项会话数。`/api/arena/text` 和 `/api/arena/code` 保留旧接口，后者始终指 WebDev。按 UTC 日历计算，超过七天的榜单标为陈旧。

## English summary

Arena publishes the [leaderboard dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We select eight boards, preserve official ranks and ratings, identify models conservatively and derive gaps and rank movements. Compare scores within a single board and release. Human preference ratings do not establish code pass rates, factual accuracy or a decisive lead from a small difference.

General text and coding prompts are the defaults. Agent capability, Math, Chinese, hard prompts, vision and WebDev are optional. Hard prompts cover multiple abilities. WebDev measures web development specifically. Agent uses the overall index_score from agent_capability with its own scale. The seventh field of each Agent row counts sessions. Votes remain null. The index cannot be read as a success rate. The public data card did not establish what the factuality labels measure.

The table above records the 2026-12-31 audit. Each change equals the rank on the comparison date minus the current rank. The usual comparison is the preceding release. A dated local fallback is marked separately and may span several releases. Missing or ambiguous data remains unknown. [OpenRouter](https://openrouter.ai/api/v1/models) supplies reference USD per million text tokens, explicit long-input tiers and model context limits. The [reviewed routing table](../data/router-aliases.json) preserves dated releases and checks canonical versions. If multiple Arena identities would share a route or a canonical target, all matching quotes are withheld.

The model catalog’s `context_length` is an upper bound. On 2026-12-31 UTC, DeepSeek-V3 listed 163,840 tokens. The [StreamLake endpoint](https://openrouter.ai/api/v1/models/deepseek/deepseek-chat-v3/endpoints) matching the listed input and output rates (USD 0.2574 and 1.0287 per million tokens) reported 128,000. Endpoints and rates can change.

Base rates reflect default conditions at snapshot time. Long-input tiers apply strictly above the published threshold. Daily UTC windows include the start and exclude the end, and may cross midnight. We omit overlapping, weekday-specific or compound schedules and per-unit overrides. The site does not compute a live bill.

On 2027-01-01, 100 of 535 entries had reference input and output prices and context limits. The four Nova routes distinguish 2 Lite from the Lite, Micro and Pro 1.0 releases. Seven reviewed routes, including Amazon Ergo and Mistral Large 4, also require an exact Hugging Face model ID. Five routes carried a possible expiration date. From that UTC date, the decoder withholds those prices and limits even when reading a cached snapshot.

Run `npm run snapshot` and `npm test` manually before rebuilding. The updater checks a single dataset revision, pagination, dates, metrics and the decoded payload before atomically replacing the bundled file. OpenRouter must return the entire catalog with a matching `total_count`, unique route IDs and `links.next` set to null. A change to pagination requires review. History cannot silently skip a known release. Replacing a damaged local file requires complete current and previous releases for all eight boards. No remote writes or scheduled updates are enabled.
