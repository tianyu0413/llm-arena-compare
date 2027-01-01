import type { Board, Kind, Model } from "./arena";

export type Item = Pick<
  Model,
  | "name"
  | "id"
  | "organization"
  | "priceInput"
  | "priceOutput"
  | "priceTiers"
  | "timeRates"
  | "context"
  | "router"
  | "ambiguous"
> &
  Partial<Record<Kind, Model>>;
export type Boards = Record<Kind, Board>;
export type Pair = readonly [Kind, Kind];
export type Lang = (zh: string, en: string) => string;
export const prefix = "llm-arena-compare:";
export const defaultPair: Pair = ["text", "coding"];
export const legacyPair: Pair = ["text", "code"];

const dimensions: Record<
  Kind,
  readonly [string, string, string, string, string, string]
> = {
  text: [
    "文本",
    "Text",
    "综合文本",
    "General text",
    "各类文本对话的整体偏好，控制回答风格。",
    "All text conversations, adjusted for style.",
  ],
  coding: [
    "编程",
    "Coding",
    "编程问答",
    "Coding",
    "编程相关对话的回答偏好，不代表代码通过率。",
    "Preferences on coding prompts, independent of pass rates.",
  ],
  agent: [
    "Agent",
    "Agent",
    "Agent 能力",
    "Agent capability",
    "智能体执行任务的能力指数，不能换算为成功率。",
    "Index of agent performance across tasks, not a success rate.",
  ],
  chinese: [
    "中文",
    "Chinese",
    "中文对话",
    "Chinese",
    "中文提示下的回答偏好，题型不限。",
    "Conversations prompted in Chinese, across topics.",
  ],
  math: [
    "数学",
    "Math",
    "数学问答",
    "Math",
    "数学问题的回答偏好，分数不代表答对比例。",
    "Preferences on math questions, not a correctness rate.",
  ],
  hard: [
    "难题",
    "Hard",
    "困难提示",
    "Hard prompts",
    "高难度提示下的回答偏好，涉及的能力不限于推理。",
    "Challenging prompts covering more than reasoning.",
  ],
  vision: [
    "视觉",
    "Vision",
    "视觉理解",
    "Vision",
    "带图像输入的问答偏好，控制回答风格。",
    "Prompts with images, adjusted for style.",
  ],
  code: [
    "WebDev",
    "WebDev",
    "WebDev 网页开发",
    "WebDev",
    "网页开发任务中，用户对生成网页的偏好。",
    "Preferences between generated web experiences.",
  ],
};
export const boardOptions = Object.keys(dimensions) as Kind[];
export const boardName = (t: Lang, k: Kind) =>
  t(dimensions[k][0], dimensions[k][1]);
export const boardTitle = (t: Lang, k: Kind) =>
  t(dimensions[k][2], dimensions[k][3]);
export const boardMeaning = (t: Lang, k: Kind) =>
  t(dimensions[k][4], dimensions[k][5]);
export const isKind = (k: unknown): k is Kind =>
  typeof k === "string" && Object.hasOwn(dimensions, k);

export const brands: Record<string, [string, string, string]> = {
  openai: ["OpenAI", "openai", "chatgpt"],
  anthropic: ["Anthropic", "claude-color", "克劳德"],
  google: ["Google", "gemini-color", "谷歌 双子座"],
  deepseek: ["DeepSeek", "deepseek-color", "深度求索"],
  moonshot: ["Moonshot AI", "kimi-color", "月之暗面"],
  alibaba: ["Alibaba", "qwen-color", "阿里巴巴 通义 千问 通义千问"],
  minimax: ["MiniMax", "minimax-color", "海螺"],
  zai: ["Z.ai", "zai", "智谱"],
  meta: ["Meta", "meta-color", "facebook"],
  mistral: ["Mistral AI", "mistral-color", ""],
  xai: ["xAI", "grok", "马斯克"],
  xiaomi: ["Xiaomi", "xiaomimimo", "小米"],
  baidu: ["Baidu", "baidu-color", "百度 文心一言 文心"],
  bytedance: ["ByteDance", "bytedance-color", "字节跳动 豆包"],
  tencent: ["Tencent", "tencent-color", "腾讯 混元"],
  stepfun: ["StepFun", "stepfun-color", "阶跃星辰"],
  nvidia: ["NVIDIA", "nvidia-color", "英伟达"],
  amazon: ["Amazon", "nova-color", "亚马逊 AWS"],
  cohere: ["Cohere", "cohere-color", ""],
  microsoft: ["Microsoft", "microsoft-color", "微软"],
  "microsoft-ai": ["Microsoft AI", "microsoft-color", "微软"],
  ibm: ["IBM", "ibm", ""],
  allenai: ["Allen Institute for AI", "ai2-color", "AI2"],
  huggingface: ["Hugging Face", "huggingface-color", ""],
  "zeroone-ai": ["01.AI", "yi-color", "零一万物 01AI"],
  upstage: ["Upstage", "upstage-color", ""],
};
export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Snapshot generation is the only place that can decide whether two rows
// describe the same release. Never infer an identity from display text here.
export function catalog(boards: Boards) {
  const all = new Map<string, Item>();
  for (const kind of Object.keys(boards) as Kind[]) {
    for (const m of boards[kind].models) {
      let item = all.get(m.id);
      if (!item) {
        const {
          id,
          name,
          organization,
          ambiguous,
          priceInput,
          priceOutput,
          priceTiers,
          timeRates,
          context,
          router,
        } = m;
        item = {
          id,
          name,
          organization,
          ambiguous,
          priceInput,
          priceOutput,
          priceTiers,
          timeRates,
          context,
          router,
        };
        all.set(id, item);
      }
      item[kind] = m;
    }
  }
  return all;
}
export type Catalog = ReturnType<typeof catalog>;

export function modelLabel(m: Item, t: Lang) {
  if (!m.ambiguous) return m.name;
  const kind = (Object.keys(dimensions) as Kind[]).find((k) => m[k]);
  return kind
    ? m.name + " · " + boardName(t, kind) + " #" + m[kind]?.rank
    : m.name;
}

export function rateLabel(item: Item, t: Lang) {
  if (item.timeRates?.length)
    return item.priceTiers?.length
      ? t("分档与分时价格", "Tiered and time-based rates")
      : t("分时价格", "Time rates");
  return item.priceTiers?.length ? t("分档价格", "Price tiers") : null;
}

// Only old bookmarks use punctuation-lossy slugs. Ambiguities never pick
// the first match, even if one of the candidates has a higher rank.
export function resolveIds(
  all: Catalog,
  values: readonly string[],
  kind?: Kind,
) {
  let aliases: Map<string, string | null> | undefined;
  const result = new Set<string>();
  for (const id of values) {
    if (all.has(id)) {
      result.add(id);
      continue;
    }
    if (!id || id.includes("/")) continue;
    if (!aliases) {
      aliases = new Map();
      for (const m of all.values()) {
        if (kind && !m[kind]) continue;
        const alias = slug(m.name);
        aliases.set(alias, aliases.has(alias) || m.ambiguous ? null : m.id);
      }
    }
    const mapped = aliases.get(id);
    if (mapped) result.add(mapped);
  }
  return [...result];
}

const examples = [
  "openai/gpt-5.5",
  "anthropic/claude%20opus%204.8",
  "google/gemini%203.1%20pro%20preview",
  "deepseek/deepseek-v4-pro",
  "moonshot/kimi%20k2.6",
  "xiaomi/mimo-v2.6-pro",
];
// Curated starting points, never a recommendation based on aggregate scores.
// A release can lose coverage. Offer only the exact IDs still on both boards.
const groups: { pair: Pair; ids: string[] }[] = [
  { pair: defaultPair, ids: examples },
  {
    pair: ["coding", "code"],
    ids: [
      "anthropic/claude%20opus%204.7",
      "xiaomi/mimo-v2.6-pro",
      "zai/glm-5.3-flash",
      "minimax/minimax-m4",
    ],
  },
  {
    pair: ["agent", "coding"],
    ids: [
      "anthropic/claude%20fable%205.2%20(max)",
      "openai/gpt-6.3%20astra%20(max)",
      "google/gemini%204%20neon%20(xhigh)",
      "moonshot/kimi%20k3.2%20flash%20(max)",
    ],
  },
  {
    pair: ["chinese", "text"],
    ids: [
      "openai/gpt-5.5",
      "anthropic/claude%20opus%204.6",
      "google/gemini%203.1%20pro%20preview",
      "zai/glm-5.3-flash",
      "moonshot/kimi%20k2.6",
    ],
  },
];

export function examplesFor(all: Catalog) {
  return groups
    .map(({ pair, ids }) => ({
      pair,
      ids: ids.filter((id) => pair.every((k) => all.get(id)?.[k])),
    }))
    .filter((g) => g.ids.length >= 2);
}
export function recommended(all: Catalog) {
  return examplesFor(all).find((g) => g.pair === defaultPair)?.ids ?? [];
}

export type Read = (key: string) => string | null;
export function readList(read: Read, key: string): string[] | undefined {
  try {
    const values = JSON.parse(read(key) ?? "null");
    if (Array.isArray(values))
      return values.filter((v): v is string => typeof v === "string" && !!v);
  } catch {}
}

export function restore(all: Catalog, read: Read) {
  const saved = readList(read, prefix + "watch.v2");
  if (saved) return resolveIds(all, saved);
  const shared = readList(read, prefix + "favorites"),
    legacy = readList(read, "arena-model-compare:favorites");
  const text = readList(read, prefix + "text:favorites"),
    code = readList(read, prefix + "code:favorites");
  if (!shared && !legacy && !text && !code) return recommended(all);
  return [
    ...new Set([
      ...resolveIds(all, [...(shared ?? []), ...(legacy ?? [])]),
      ...resolveIds(all, text ?? [], "text"),
      ...resolveIds(all, code ?? [], "code"),
    ]),
  ];
}

// Keep existing column keys in storage. t and w now refer to the first and
// second displayed dimensions. The legacy URL value "code" always means WebDev.
export const columns = [
  "tr",
  "ts",
  "wr",
  "ws",
  "priceInput",
  "priceOutput",
  "context",
  "tv",
  "wv",
] as const;
export type Column = (typeof columns)[number];
export const initialColumns = columns.slice(0, 7);
export function labels(
  t: Lang,
  pair: Pair = defaultPair,
): Record<Column, string> {
  const [a, b] = pair.map((k) => boardName(t, k));
  return {
    tr: a + t("排名", " rank"),
    ts: a + t("分数", " score"),
    wr: b + t("排名", " rank"),
    ws: b + t("分数", " score"),
    priceInput: t("输入价", "Input"),
    priceOutput: t("输出价", "Output"),
    context: t("上下文", "Context"),
    tv:
      pair[0] === "agent"
        ? t("Agent 会话数", "Agent sessions")
        : a + t("票数", " votes"),
    wv:
      pair[1] === "agent"
        ? t("Agent 会话数", "Agent sessions")
        : b + t("票数", " votes"),
  };
}
export function value(m: Item, c: Column, pair: Pair = defaultPair) {
  const board = m[pair[c[0] === "t" ? 0 : 1]];
  switch (c) {
    case "tr":
    case "wr":
      return board?.rank;
    case "ts":
    case "ws":
      return board?.score;
    case "tv":
    case "wv":
      return board?.sessions ?? board?.votes;
    default:
      return m[c] === null ? null : Number(m[c]);
  }
}
