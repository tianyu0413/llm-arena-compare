import type { Item } from "./watch";
import type { Kind } from "./arena";

// Each board has its own rating scale. Fit the entire confidence interval,
// leaving space at both ends even if every selected model has the same score.
export function comparison(items: Item[], kind: Kind, baseline = "") {
  const ranked = items
    .flatMap((item) => {
      const model = item[kind];
      if (!model) return [];
      const [lo, hi] = model.ci.split("–").map(Number);
      const score = model.score;
      const range = Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi;
      return [
        {
          item,
          score,
          ci: model.ci,
          low: range ? Math.min(score, lo) : score,
          high: range ? Math.max(score, hi) : score,
        },
      ];
    })
    .sort((a, b) => b.score - a.score);
  const missing = items.filter((m) => !m[kind]);
  const reference = baseline
    ? ranked.find((r) => r.item.id === baseline)?.score
    : ranked[0]?.score;
  const min = ranked.length ? Math.min(...ranked.map((r) => r.low)) : 0;
  const max = ranked.length ? Math.max(...ranked.map((r) => r.high)) : 0;
  const span = Math.max(20, (max - min) * 1.12);
  const unit = 10 ** Math.floor(Math.log10(span / 4));
  const step =
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
      .map((n) => n * unit)
      .find((n) => n * 4 >= span) ?? 10 * unit;
  const center = (min + max) / 2;
  // Prefer rounded tick labels without cropping either end of the plot.
  const start =
    [step, Math.max(1, Math.floor(step / 2)), 5, 1]
      .map((unit) => Math.round(center / unit) * unit - 2 * step)
      .find((left) => left < min && left + 4 * step > max) ??
    Math.floor(center - 2 * step);
  const ticks = Array.from({ length: 5 }, (_, i) => start + i * step);
  const position = (x: number) => (100 * (x - start)) / (4 * step);
  return { ranked, missing, reference, position, ticks };
}

export function difference(score: number, reference: number) {
  const delta = score - reference;
  if (delta === 0) return "0";
  if (Math.abs(delta) < 0.05) return "≈0";
  return (delta > 0 ? "+" : "−") + Math.abs(delta).toFixed(1);
}
