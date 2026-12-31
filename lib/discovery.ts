import type { Kind } from "./arena";
import {
  brands,
  isKind,
  rateLabel,
  type Lang,
  type Catalog,
  type Item,
  type Pair,
} from "./watch.ts";

export type Order = Kind | "priceInput" | "priceOutput" | "context";
type Filter = {
  query: string;
  order: Order;
  pair: Pair;
  both: boolean;
  priced: boolean;
};

// Used only to find candidates. The returned ID always comes from Arena.
// Keep the plus in R+, and distinguish xHigh from High in targeted queries.
const fold = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‐‑‒–—−]/g, "-");
const compact = (s: string) => fold(s).replace(/[\s_,()/-]/g, "");
// In "AI2 3.1", only 3.1 is a version. A full numeric brand token
// must match a whole catalog term so AI2 cannot select AI21 Labs.
const numberedBrands = new Set(
  Object.values(brands)
    .flatMap(([name, , aliases]) => [name, ...aliases.split(/\s+/)])
    .filter((word) => /\d/.test(word))
    .map(compact),
);
const numbers = (s: string): string[] => s.match(/\d+(?:\.\d+)*/g) ?? [];
// A major version can find its family, but "5" never matches "4.5",
// "3.1" never matches "31B", and "4.2" never means "4.20".
const matchesNumber = (part: string, number: string) =>
  number === part || (!part.includes(".") && number.startsWith(part + "."));

export function indexCatalog(all: Catalog) {
  return Array.from(all.values(), (m) => {
    const brand = brands[m.organization],
      full = fold(m.name);
    const terms = [
      m.name,
      m.organization,
      m.router,
      brand?.[0],
      ...(brand?.[2].split(/\s+/) ?? []),
    ].flatMap((v) => (v ? [compact(v)] : []));
    return {
      m,
      full,
      terms,
      route: m.router && fold(m.router),
      digits: numbers(full + " " + m.organization),
    };
  });
}

// Resolve against the full catalog. A filter can leave just one result for
// a family even though the user did not specify a tier or a preview build.
export function exactMatch(
  index: ReturnType<typeof indexCatalog>,
  query: string,
) {
  const q = fold(query.trim());
  if (!q) return;
  const matches = index.filter(({ full, route }) => full === q || route === q);
  if (matches.length === 1 && !matches[0].m.ambiguous) return matches[0].m;
}

function priority(m: Item, order: Order) {
  if (isKind(order)) return m[order]?.rank ?? Infinity;
  const n = m[order];
  if (n == null) return Infinity;
  return order === "context" ? -Number(n) : Number(n);
}

export function discover(
  index: ReturnType<typeof indexCatalog>,
  { query, order, pair, both, priced }: Filter,
) {
  const q = fold(query.trim());
  const key = compact(q);
  const words = q
    .replace(
      /([\u3400-\u9FFF])([a-z0-9])|([a-z0-9])([\u3400-\u9FFF])/g,
      "$1$3 $2$4",
    )
    .split(/\s+/);
  const tokens = words
    .map((word) => {
      const text = compact(word);
      const brand = numberedBrands.has(text);
      return {
        text,
        brand,
        versions: brand ? [] : numbers(word),
        // Allow e.g. Claude4.8, Kimi2.6 or ChatGPT-5.5. Require a real
        // family/alias and the model's first number, never a date or tier.
        joined: text.match(/^([a-z]{3,})(\d+(?:\.\d+)*)([a-z]*)$/),
      };
    })
    .filter(({ text }) => text);
  const digits = tokens.flatMap(({ versions }) => versions);
  const explicitHigh = /\bhigh\b/.test(q);
  const positive = /\b(thinking|reasoning)\b/.test(q) && !/\bnon[ -]/.test(q);
  const matches = [];
  for (const { m, terms, full, route, digits: available } of index) {
    if (both && !pair.every((k) => m[k])) continue;
    if (priced && (m.priceInput == null || m.priceOutput == null)) continue;
    // An exact route can use a different version separator, e.g. 3-5 vs 3.5.
    if (
      q !== route &&
      !digits.every((n) => available.some((v) => matchesNumber(n, v)))
    )
      continue;
    if (explicitHigh && !/\bhigh\b/.test(full)) continue;
    if (positive && /\bnon[ -](thinking|reasoning)\b/.test(full)) continue;
    if (key && terms[0].startsWith(key + "+")) continue;
    if (
      !tokens.every(({ text, joined, brand }) => {
        if (brand) return terms.includes(text);
        // Short codes such as o3 and R1 cannot cross a word boundary
        // (Nano-30B and Ember 1.0 would otherwise be false hits).
        if (/^[a-z]\d+$/.test(text) || (text === "r" && tokens.length > 1))
          return full
            .split(/[\s(),-]+/)
            .some((word) => word === text || word.startsWith(text + "."));
        if (text.length === 1 && tokens.length > 1)
          return terms[0].includes(text);
        if (terms.some((s) => s.includes(text))) return true;
        if (!joined || !available.length) return false;
        const [, family, version, suffix] = joined;
        return (
          (terms[0].startsWith(family) || terms.includes(family)) &&
          matchesNumber(version, available[0]) &&
          terms[0].includes(version + suffix)
        );
      })
    )
      continue;
    // For a family and version, list the plain release before effort variants.
    let exact = 0;
    if (q === route || full === q) exact = 3;
    else if (terms[0] === key) exact = 2;
    else if (
      digits.length === 1 &&
      digits[0] === available[0] &&
      key.length > digits[0].length &&
      key.endsWith(digits[0]) &&
      terms[0].endsWith(digits[0])
    )
      exact = 1;
    matches.push({ m, exact, order: priority(m, order) });
  }
  return matches
    .sort((a, b) => b.exact - a.exact || a.order - b.order)
    .map((r) => r.m);
}

// A keyboard user can focus a search result without visiting the column
// legend. Keep the visual value compact and describe its units separately.
export function resultMetric(m: Item, order: Order, t: Lang) {
  if (order === "context") {
    const value = m.context ? Number(m.context).toLocaleString("en-US") : "—";
    return {
      value,
      description: m.context
        ? t("上下文上限 ", "Context limit ") + value + t(" Token", " tokens")
        : t("暂无可核实的上下文上限", "No verified context limit"),
    };
  }
  const extra = rateLabel(m, t);
  const note = extra ? t("，另有", ". ") + extra : "";
  if (!m.priceInput && !m.priceOutput) {
    return {
      value: "—",
      description: extra
        ? t("暂无基础价", "Base price unavailable") + note
        : t("暂无报价", "No price available"),
    };
  }
  const quote = (n: string | null, missing: string) => (n ? "$" + n : missing);
  const unknown = t("未知", "unavailable");
  return {
    value: quote(m.priceInput, "—") + " / " + quote(m.priceOutput, "—"),
    description:
      t("基础输入价 ", "Base input ") +
      quote(m.priceInput, unknown) +
      t("，输出价 ", ", output ") +
      quote(m.priceOutput, unknown) +
      t("，美元 / 百万 Token", ", USD per million tokens") +
      note,
  };
}
