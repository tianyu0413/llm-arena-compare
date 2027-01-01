import { displayScore, validReference } from "./comparison.ts";
import {
  boardTitle,
  isKind,
  legacyPair,
  modelLabel,
  resolveIds,
  type Boards,
  type Catalog,
  type Item,
  type Pair,
} from "./watch.ts";

export type View = { pair: Pair; baseline: string };
export type SharedView = View & { ids: string[]; missing: number };

export function asPair(value: unknown): Pair | undefined {
  if (!Array.isArray(value) || value.length !== 2) return;
  const [a, b] = value;
  if (isKind(a) && isKind(b) && a !== b) return [a, b];
}

const queryLimit = 1800;
const shareFields = ["models", "boards", "board", "ref"];

// Earlier versions shared a query string. Only a fragment beginning with
// "models=" belongs to this view. Ordinary anchors are local page state.
export function shareQuery(page: string) {
  const { search, searchParams, hash } = new URL(page);
  const board = searchParams.get("board");
  if (
    searchParams.has("models") ||
    board === "text" ||
    board === "code" ||
    !hash.startsWith("#models=")
  )
    return search;
  return "?" + hash.slice(1);
}

export function cleanLink(page: string) {
  const url = new URL(page);
  for (const key of shareFields) {
    if (url.searchParams.has(key)) url.searchParams.delete(key);
  }
  if (url.hash.startsWith("#models=")) {
    const params = new URLSearchParams(url.hash.slice(1));
    for (const key of shareFields) params.delete(key);
    url.hash = params.toString();
  }
  return url.href;
}

// Share only intentional choices. Never carry the page's other query
// parameters, hashes, private preferences or the rest of a watchlist.
export function linkFor(page: string, ids: string[], { pair, baseline }: View) {
  const url = new URL(page);
  url.search = "";
  url.hash = "";
  url.searchParams.set("models", ids.join(","));
  url.searchParams.set("boards", pair.join(","));
  if (baseline && validReference(baseline, ids))
    url.searchParams.set("ref", baseline);
  // Keep short links intact. A large watchlist can exceed server request
  // limits. The browser keeps the fragment locally, with identical encoding.
  if (url.href.length > queryLimit) {
    url.hash = url.search.slice(1);
    url.search = "";
  }
  return url.href;
}

export function parseShared(
  search: string,
  all: Catalog,
): SharedView | undefined {
  const params = new URLSearchParams(search);
  const raw = params.get("models");
  if (raw === null) return;
  const board = params.get("board");
  const pair = asPair(params.get("boards")?.split(",")) ?? legacyPair;
  const requested = [...new Set(raw.split(",").filter(Boolean))];
  const legacy = board === "text" || board === "code" ? board : undefined;
  const ids = resolveIds(all, requested, legacy);
  const baseline = params.get("ref") ?? "";
  return {
    ids,
    pair,
    baseline: validReference(baseline, ids) ? baseline : "",
    missing: requested.length - ids.length,
  };
}

const attribution =
  "Arena https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · selected categories and comparison date rank minus current rank · OpenRouter base rates https://openrouter.ai/api/v1/models · provider, time and prompt length can affect prices · listed context may be lower at the quoted price";
const en = (_: string, english: string) => english;

function field(v: unknown, markdown: boolean) {
  if (markdown)
    return String(v ?? "—")
      .replaceAll("\\", "\\\\")
      .replaceAll("|", "\\|")
      .replace(/[\r\n]+/g, " ")
      .replaceAll("<", "&lt;");
  // Spreadsheet readers may evaluate text beginning with a formula operator.
  const guard =
    typeof v === "string" && /^[\s\uFEFF]*[=+@-]/.test(v) ? "'" : "";
  return '"' + guard + String(v ?? "").replaceAll('"', '""') + '"';
}

export function exportText(
  items: Item[],
  markdown: boolean,
  dates?: Boards,
  pair: readonly Pair[number][] = legacyPair,
) {
  const label = (k: Pair[number]) => boardTitle(en, k);
  const head = [
    "Model",
    "Organization",
    ...pair.flatMap((k) =>
      [
        "rank",
        "rank Δ",
        "score",
        ...(markdown ? [] : ["CI", k === "agent" ? "sessions" : "votes"]),
      ].map((s) => label(k) + " " + s),
    ),
    "Base input USD/M",
    "Base output USD/M",
    "Route context tokens",
    ...(markdown
      ? []
      : [
          "ID",
          "OpenRouter",
          "Conditional input / output USD/M",
          ...pair.flatMap((k) => [
            label(k) + " date",
            label(k) + " comparison date",
          ]),
          "Source",
        ]),
  ];
  const rows = items.map((m) => [
    modelLabel(m, en),
    m.organization,
    ...pair.flatMap((k) => {
      const b = m[k];
      return [
        b?.rank,
        b?.change,
        markdown && b ? displayScore(b.score).toFixed(1) : b?.score,
        ...(markdown ? [] : [b?.ci, b?.sessions ?? b?.votes]),
      ];
    }),
    m.priceInput,
    m.priceOutput,
    m.context,
    ...(markdown
      ? []
      : [
          m.id,
          m.router,
          [
            ...(m.priceTiers ?? []).map(
              (r) =>
                "Prompt > " +
                r.minPromptTokens +
                " tokens " +
                (r.priceInput ?? "—") +
                " / " +
                (r.priceOutput ?? "—"),
            ),
            ...(m.timeRates ?? []).map(
              (r) =>
                "UTC [" +
                r.utcStart +
                ", " +
                r.utcEnd +
                ") " +
                (r.priceInput ?? "—") +
                " / " +
                (r.priceOutput ?? "—"),
            ),
          ].join(" · ") || null,
          ...pair.flatMap((k) => [dates?.[k].date, dates?.[k].previousDate]),
          attribution,
        ]),
  ]);
  const lines = [head, ...rows].map((row) =>
    row.map((v) => field(v, markdown)).join(markdown ? " | " : ","),
  );
  if (!markdown) return lines.join("\r\n");
  const datesLine = dates
    ? pair
        .map(
          (k) =>
            label(k) +
            " " +
            dates[k].date +
            " vs " +
            (dates[k].previousDate ?? "—"),
        )
        .join(" · ")
    : "";
  lines.splice(1, 0, head.map(() => "---").join(" | "));
  return (
    lines.map((s) => "| " + s + " |").join("\n") +
    "\n\n" +
    datesLine +
    "\n\n" +
    attribution
  );
}
