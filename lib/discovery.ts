import type { Kind } from "./arena";
import { brands, isKind, type Catalog, type Item, type Pair } from "./watch.ts";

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
const compact = (s: string) => fold(s).replace(/[\s_,.()/-]/g, "");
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
    return { m, full, terms };
  });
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
  const tokens = q
    .replace(
      /([\u3400-\u9FFF])([a-z0-9])|([a-z0-9])([\u3400-\u9FFF])/g,
      "$1$3 $2$4",
    )
    .split(/\s+/)
    .map(compact)
    .filter(Boolean);
  const explicitHigh = /(?:^|[ (,\-])high(?:$|[ ),])/.test(q);
  const thinking = tokens.includes("thinking") && !tokens.includes("non");
  const matches = [];
  for (const { m, terms, full } of index) {
    if (both && !pair.every((k) => m[k])) continue;
    if (priced && (m.priceInput == null || m.priceOutput == null)) continue;
    if (explicitHigh && !/\bhigh\b/.test(full)) continue;
    if (thinking && /\bnon[ -]thinking\b/.test(full)) continue;
    if (
      !tokens.every((t) =>
        t.length === 1 && tokens.length > 1
          ? terms[0].includes(t)
          : terms.some((s) => s.includes(t)),
      )
    )
      continue;
    const exact = key && full === q ? 2 : key && terms[0] === key ? 1 : 0;
    matches.push({ m, exact, order: priority(m, order) });
  }
  return matches
    .sort((a, b) => b.exact - a.exact || a.order - b.order)
    .map((r) => r.m);
}
