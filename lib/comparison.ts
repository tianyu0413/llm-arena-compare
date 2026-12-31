import type { Item } from "./watch";
import { kinds, type Kind } from "./arena.ts";

// The caller retains the assignment order separately from the watchlist itself.
const palette = [
  "#129585",
  "#d87240",
  "#5079df",
  "#885fc7",
  "#b95581",
  "#278eaf",
  "#b8811c",
  "#628f46",
  "#ad5845",
  "#5969b2",
  "#aa4db8",
  "#38836b",
];
// HSL lightness varies visibly with hue. These OKLCH bands keep the
// generated fills legible on both chart backgrounds and their hover states.
function extraColor(i: number) {
  const lightness = [56.5, 61, 58][i % 3];
  const chroma = [0.14, 0.11, 0.093, 0.155, 0.123][i % 5];
  const hue = ((i * 137.508) % 360).toFixed(3);
  return "oklch(" + lightness + "% " + chroma + " " + hue + ")";
}

// IDs always have a nonempty provider before the slash. A unique, anonymous
// placeholder survives serialization without retaining a forgotten model ID.
const vacancy = (index: number) => "/vacant/" + index;
export function forgetColors(slots: string[], ids: string[]) {
  const forgotten = new Set(ids);
  return slots.map((id, i) => (forgotten.has(id) ? vacancy(i) : id));
}

export function colorSlots(previous: string[], additions: string[]) {
  const used = new Set(previous);
  const slots = [...used];
  let i = 0;
  for (const id of additions) {
    if (used.has(id)) continue;
    while (i < slots.length && slots[i] !== vacancy(i)) i++;
    slots[i++] = id;
    used.add(id);
  }
  return slots;
}

export function modelColors(saved: string[], additions: string[] = []) {
  const colors = new Map<string, string>();
  colorSlots(saved, additions).forEach((id, i) => {
    if (id !== vacancy(i)) colors.set(id, palette[i] ?? extraColor(i));
  });
  return colors;
}

// Canonical model IDs always contain a slash. Empty is the original
// "highest on each board" mode and must keep its meaning for older links.
export const lowest = "low";
export function validReference(ref: string, ids: string[]) {
  return ref === lowest || ref === "" || ids.includes(ref);
}
export function selectionReference(
  selected: string[],
  saved: string,
  temporary?: string,
) {
  if (temporary !== undefined && validReference(temporary, selected))
    return temporary;
  return validReference(saved, selected) ? saved : lowest;
}

// Subtract the same tenths the user can see, with no hidden precision.
const tenths = (score: number) => Math.round(score * 10);
export const displayScore = (score: number) => tenths(score) / 10;
export function pointGap(score: number, reference: number) {
  return (tenths(score) - tenths(reference)) / 10;
}
export function difference(score: number, reference: number) {
  const delta = pointGap(score, reference);
  return delta === 0
    ? "0"
    : (delta > 0 ? "+" : "−") + Math.abs(delta).toFixed(1);
}

// Four equal intervals, with zero always on a tick. A 20-point minimum span
// keeps small gaps small instead of stretching a near tie to fill the plot.
export function axis(low: number, high: number) {
  const positive = Math.max(0, high);
  const negative = Math.max(0, -low);
  const span = positive + negative;
  let step = 5;
  for (let magnitude = 1; ; magnitude *= 10) {
    const fit = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
      .map((factor) => factor * magnitude)
      .find(
        (s) =>
          s >= 5 &&
          Number.isInteger(s) &&
          Math.ceil(negative / s) + Math.ceil(positive / s) <= 4,
      );
    if (fit) {
      step = fit;
      break;
    }
  }
  const below = span
    ? Math.max(
        Math.ceil(negative / step),
        Math.min(
          4 - Math.ceil(positive / step),
          Math.round((4 * negative) / span),
        ),
      )
    : 2;
  const ticks = Array.from({ length: 5 }, (_, i) => (i - below) * step);
  const position = (point: number) => ((point - ticks[0]) / (4 * step)) * 100;
  return { ticks, position, zero: below * 25, step };
}

export function comparison(items: Item[], kind: Kind, baseline = "") {
  const ranked = items
    .flatMap((item) => {
      const model = item[kind];
      return model && Number.isFinite(model.score)
        ? [{ item, score: displayScore(model.score), rank: model.rank }]
        : [];
    })
    .sort((a, b) => b.score - a.score || a.rank - b.rank);
  const missing = items.filter((item) => !Number.isFinite(item[kind]?.score));
  const reference =
    baseline === lowest
      ? ranked.at(-1)?.score
      : baseline
        ? ranked.find((r) => r.item.id === baseline)?.score
        : ranked[0]?.score;
  // Keep the requested reference separate from a visibly labelled fallback.
  const raw = ranked.length < 2;
  const fallback = !raw && reference === undefined;
  const anchor = fallback ? ranked[0].score : reference;
  const points = (score: number) =>
    raw || anchor === undefined ? score : pointGap(score, anchor);
  const low = points(ranked.at(-1)?.score ?? 0);
  const high = points(ranked[0]?.score ?? 0);
  return {
    ranked,
    missing,
    reference,
    anchor,
    fallback,
    raw,
    points,
    low,
    high,
    ...axis(low, high),
  };
}

type Comparison = ReturnType<typeof comparison>;

// A common origin helps scan two related score deltas. Keep separate scales
// if it would flatten one board, or either board has a different reference.
export function sharedAxis(a: Comparison, b: Comparison) {
  if (a.raw || b.raw || a.fallback !== b.fallback) return;
  const combined = axis(Math.min(a.low, b.low), Math.max(a.high, b.high));
  if (combined.step <= Math.min(a.step, b.step) * 1.8) return combined;
}

// Offer unused dimensions with actual overlap, never change a board silently.
export function alternatives(items: Item[], visible: readonly Kind[]) {
  return kinds
    .filter((kind) => !visible.includes(kind))
    .map((kind) => ({
      kind,
      hits: items.filter((item) => Number.isFinite(item[kind]?.score)).length,
    }))
    .filter((choice) => choice.hits >= 2)
    .sort((a, b) => b.hits - a.hits);
}
