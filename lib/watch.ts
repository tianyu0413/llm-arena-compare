import type { Board, Kind, Model } from "./arena";
export type Item = Pick<
  Model,
  | "name"
  | "id"
  | "organization"
  | "priceInput"
  | "priceOutput"
  | "context"
  | "router"
  | "ambiguous"
> &
  Partial<Record<Kind, Model>>;
export type Boards = Record<Kind, Board>;
export type Lang = (zh: string, en: string) => string;
export const prefix = "llm-arena-compare:";
export const brands: Record<string, [string, string, string]> = {
  openai: ["OpenAI", "openai", "chatgpt"],
  anthropic: ["Anthropic", "claude-color", "克劳德"],
  google: ["Google", "gemini-color", "谷歌 双子座"],
  deepseek: ["DeepSeek", "deepseek-color", "深度求索"],
  moonshot: ["Moonshot AI", "kimi-color", "月之暗面"],
  alibaba: ["Alibaba", "qwen-color", "阿里 通义千问"],
  minimax: ["MiniMax", "minimax-color", "海螺"],
  zai: ["Z.ai", "zai", "智谱"],
  meta: ["Meta", "meta-color", "facebook"],
  mistral: ["Mistral AI", "mistral-color", ""],
  xai: ["xAI", "grok", ""],
  xiaomi: ["Xiaomi", "xiaomimimo", "小米"],
};
export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
export function catalog(boards: Boards) {
  const all = new Map<string, Item>();
  for (const kind of ["text", "code"] as const)
    for (const m of boards[kind].models) {
      all.set(m.id, { ...m, ...all.get(m.id), [kind]: m });
    }
  return all;
}
export function resolveIds(
  all: Map<string, Item>,
  values: string[],
  kind?: Kind,
) {
  const aliases = new Map<string, string | null>();
  for (const m of all.values()) {
    if (kind && !m[kind]) continue;
    const alias = slug(m.name);
    aliases.set(alias, aliases.has(alias) ? null : m.id);
  }
  return [
    ...new Set(
      values.flatMap((id) => {
        const value = all.has(id) ? id : aliases.get(id);
        return value ? [value] : [];
      }),
    ),
  ];
}
export function recommended(all: Map<string, Item>) {
  return resolveIds(all, [
    "gpt-5-4",
    "claude-opus-4-6",
    "gemini-3-1-pro-preview",
    "deepseek-v4-pro",
    "minimax-m4",
    "kimi-k2-6",
    "grok-4-5",
    "qwen3-6-plus",
  ]);
}
export function restore(
  all: Map<string, Item>,
  read: (s: string) => string | null,
) {
  function list(key: string) {
    const raw = read(key);
    if (raw !== null)
      try {
        const a = JSON.parse(raw);
        if (Array.isArray(a)) return a.filter((x) => typeof x === "string");
      } catch {}
  }
  const saved = list(prefix + "watch.v2");
  if (saved) return resolveIds(all, saved);
  const shared = list(prefix + "favorites"),
    legacy = list("arena-model-compare:favorites");
  const text = list(prefix + "text:favorites"),
    code = list(prefix + "code:favorites");
  if (!shared && !legacy && !text && !code) return recommended(all);
  return [
    ...new Set([
      ...resolveIds(all, [...(shared ?? []), ...(legacy ?? [])]),
      ...resolveIds(all, text ?? [], "text"),
      ...resolveIds(all, code ?? [], "code"),
    ]),
  ];
}
export function matches(m: Item, q: string) {
  const compact = (s: string) => s.toLowerCase().replace(/[\s_.()-]/g, "");
  const index = compact(
    [m.name, m.organization, m.router, ...(brands[m.organization] ?? [])].join(
      " ",
    ),
  );
  return q
    .trim()
    .split(/\s+/)
    .every((token) => index.includes(compact(token)));
}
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
  "tc",
  "wc",
] as const;
export type Column = (typeof columns)[number];
export function labels(t: Lang): Record<Column, string> {
  return {
    tr: t("文本排名", "Text rank"),
    ts: t("文本分数", "Text score"),
    wr: t("WebDev 排名", "WebDev rank"),
    ws: t("WebDev 分数", "WebDev score"),
    priceInput: t("输入价", "Input"),
    priceOutput: t("输出价", "Output"),
    context: t("上下文", "Context"),
    tv: t("文本票数", "Text votes"),
    wv: t("WebDev 票数", "WebDev votes"),
    tc: t("文本置信区间", "Text CI"),
    wc: t("WebDev 置信区间", "WebDev CI"),
  };
}
export function value(m: Item, c: Column) {
  const board = c[0] === "t" ? m.text : m.code;
  switch (c) {
    case "tr":
    case "wr":
      return board?.rank;
    case "ts":
    case "ws":
      return board?.score;
    case "tv":
    case "wv":
      return board?.votes;
    case "tc":
    case "wc":
      return board?.ci;
    default:
      return m[c] === null ? null : Number(m[c]);
  }
}
export function exportText(items: Item[], markdown: boolean, dates?: Boards) {
  const attribution =
    "Arena https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · overall selection and rank differences · OpenRouter reference prices";
  const matrix = [
    [
      "Model",
      "Organization",
      "Text rank",
      "Δ",
      "Text score",
      "Text CI",
      "Text votes",
      "WebDev rank",
      "Δ",
      "WebDev score",
      "WebDev CI",
      "WebDev votes",
      "Input USD/M",
      "Output USD/M",
      "Context",
      ...(markdown
        ? []
        : [
            "Text date",
            "Text previous",
            "WebDev date",
            "WebDev previous",
            "Source",
          ]),
    ],
    ...items.map((m) => [
      m.name,
      m.organization,
      ...[m.text, m.code].flatMap((b) => [
        b?.rank,
        b?.change,
        b?.score,
        b?.ci,
        b?.votes,
      ]),
      m.priceInput,
      m.priceOutput,
      m.context,
      ...(markdown
        ? []
        : [
            dates?.text.date,
            dates?.text.previousDate,
            dates?.code.date,
            dates?.code.previousDate,
            attribution,
          ]),
    ]),
  ];
  if (markdown)
    return (
      matrix
        .map(
          (row, i) =>
            "| " +
            row
              .map((v) => String(v ?? "—").replaceAll("|", "\\|"))
              .join(" | ") +
            " |" +
            (i ? "" : "\n|" + "---|".repeat(row.length)),
        )
        .join("\n") +
      "\n\n" +
      attribution +
      (dates
        ? " · Text " + dates.text.date + " · WebDev " + dates.code.date
        : "")
    );
  return matrix
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            (typeof v === "string" && /^[=+@-]/.test(v) ? "'" : "") +
            String(v ?? "").replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
}
