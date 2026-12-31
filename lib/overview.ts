import type { Kind } from "./arena";
import { displayScore, difference } from "./comparison.ts";
import { isKind, type Item } from "./watch.ts";

export type Measure = Kind | "priceInput" | "priceOutput" | "context";

const whole = new Intl.NumberFormat("en-US");
const money = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 10,
  useGrouping: false,
});

function cell(item: Item, field: Measure) {
  if (isKind(field)) {
    const m = item[field];
    return m
      ? {
          item,
          value: displayScore(m.score),
          text: displayScore(m.score).toFixed(1),
          rank: m.rank,
        }
      : { item };
  }
  const raw = item[field];
  if (raw == null) return { item };
  return {
    item,
    value: Number(raw),
    text: field === "context" ? whole.format(+raw) : "$" + raw,
  };
}

// Only compare models in one row. Preserve ties at the displayed precision,
// even when the source's higher precision led to different official ranks.
export function overviewRow(items: Item[], field: Measure) {
  const score = isKind(field);
  const cost = field === "priceInput" || field === "priceOutput";
  const entries = items.map((m) => cell(m, field));
  const ordered = entries
    .filter((e) => e.value !== undefined)
    .sort(
      (a, b) =>
        (a.value! - b.value!) * (cost ? 1 : -1) ||
        (a.rank ?? 0) - (b.rank ?? 0),
    );
  const top = ordered[0]?.value;
  const comparable = ordered.length > 1 && (score || cost);
  const leaders = ordered.filter((e) => e.value === top);
  function gap(value: number | undefined) {
    if (
      !comparable ||
      top === undefined ||
      value === undefined ||
      top === value
    )
      return;
    return score ? difference(value, top) : "+$" + money.format(value - top);
  }
  return {
    field,
    score,
    cost,
    entries,
    ordered,
    leaders,
    comparable,
    top,
    gap,
    nextGap: gap(ordered[1]?.value)?.replace(/^[+−]/, ""),
  };
}
export type OverviewRow = ReturnType<typeof overviewRow>;
