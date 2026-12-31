import type { Item } from "./watch";
import type { Kind } from "./arena";

// Allocate once per watchlist, before sorting, selection or board-specific filtering.
const palette = [
  "#15998b",
  "#e47b50",
  "#5081df",
  "#8664cf",
  "#d85986",
  "#d69a32",
  "#419dc4",
  "#6aa34c",
  "#a56446",
  "#5969ae",
  "#a94eb1",
  "#47836c",
];
export function modelColors(ids: string[]) {
  return new Map(
    [...new Set(ids)].map((id, i) => [
      id,
      palette[i] ?? `hsl(${(i * 137.508) % 360} 56% ${46 + (i % 3) * 7}%)`,
    ]),
  );
}

export function comparison(items: Item[], kind: Kind, baseline = "") {
  const ranked = items
    .flatMap((item) => {
      const model = item[kind];
      return model ? [{ item, score: model.score }] : [];
    })
    .sort((a, b) => b.score - a.score);
  const missing = items.filter((m) => !m[kind]);
  const reference = baseline
    ? ranked.find((r) => r.item.id === baseline)?.score
    : ranked[0]?.score;
  const min = ranked.at(-1)?.score ?? 0;
  const max = ranked[0]?.score ?? 0;
  // Fit four labelled intervals. Keep some height under the shortest column
  // and avoid magnifying a near tie into a large visual difference.
  const target = Math.max(20, (max - min) / 2.45);
  const unit = 10 ** Math.floor(Math.log10(target));
  const step =
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
      .map((n) => n * unit)
      .find((n) => n >= target) ?? 10 * unit;
  const floor = Math.max(0, Math.floor(min / step - 0.5) * step);
  const ticks = Array.from({ length: 5 }, (_, i) => floor + i * step);
  const position = (x: number) => (100 * (x - floor)) / (4 * step);
  return { ranked, missing, reference, position, ticks };
}

export function difference(score: number, reference: number) {
  const delta = score - reference;
  if (delta === 0) return "0";
  if (Math.abs(delta) < 0.05) return "≈0";
  return (delta > 0 ? "+" : "−") + Math.abs(delta).toFixed(1);
}
