import {
  columns,
  defaultPair,
  examplesFor,
  initialColumns,
  legacyPair,
  prefix,
  readList,
  restore,
  value,
  type Catalog,
  type Column,
  type Item,
  type Pair,
  type Read,
} from "./watch.ts";
import {
  colorSlots,
  forgetColors,
  lowest,
  validReference,
} from "./comparison.ts";
import { asPair, type View } from "./share.ts";

export type Theme = "system" | "dark" | "light";
export type Sort = { column: Column; direction: 1 | -1 };
export type Settings = View & {
  watch: string[];
  example: boolean;
  pins: string[];
  unavailable: string[];
  colors: string[];
  visible: Column[];
  language: "zh" | "en";
  theme: Theme;
  sort?: Sort;
};
export function loadAppearance(
  read: Read,
): Pick<Settings, "theme" | "language"> {
  const theme = read(prefix + "theme");
  return {
    theme: theme === "light" || theme === "dark" ? theme : "system",
    language: read(prefix + "language") === "en" ? "en" : "zh",
  };
}
export function loadSettings(all: Catalog, read: Read): Settings {
  const watch = restore(all, read);
  const pins = (readList(read, prefix + "pins") ?? []).filter((id) =>
    watch.includes(id),
  );
  const savedColumns = readList(read, prefix + "columns");
  const visible = columns.filter((c) => savedColumns?.includes(c));
  // Retain canonical IDs temporarily absent from a release without
  // counting them as selected or substituting similarly named models.
  const saved = [...new Set(readList(read, prefix + "watch.v2") ?? [])].filter(
    (id) => id.includes("/") || all.has(id),
  );
  const unavailable = saved.filter((id) => !all.has(id));
  const registered = (readList(read, prefix + "colors") ?? []).filter(
    (id) => id.includes("/") || all.has(id),
  );
  const firstVisit =
    ["watch.v2", "favorites", "text:favorites", "code:favorites"].every(
      (k) => read(prefix + k) === null,
    ) && read("arena-model-compare:favorites") === null;
  const example =
    (firstVisit || read(prefix + "example") === "true") &&
    !pins.length &&
    !unavailable.length &&
    examplesFor(all).some((g) => g.ids.join() === watch.join());
  const custom = visible.length && visible.join() !== initialColumns.join();
  const pair =
    asPair(readList(read, prefix + "boards")) ??
    (custom ? legacyPair : defaultPair);
  const ref = read(prefix + "baseline");
  const baseline =
    ref === null ? lowest : validReference(ref, watch) ? ref : "";
  const [column, dir] = readList(read, prefix + "sort") ?? [];
  const sortBy = visible.find((c) => c === column);
  return {
    ...loadAppearance(read),
    watch,
    example,
    unavailable,
    pins,
    pair,
    baseline,
    visible: visible.length ? visible : initialColumns,
    sort: sortBy
      ? { column: sortBy, direction: dir === "-1" ? -1 : 1 }
      : undefined,
    // A legacy list can lack some or all assignments. Include temporarily
    // absent entries in their saved positions before adding migrated IDs.
    colors: colorSlots(registered, [...saved, ...watch]),
  };
}
export function serialize(s: Settings): Record<string, string> {
  return {
    example: String(s.example),
    "watch.v2": JSON.stringify([...s.watch, ...s.unavailable]),
    pins: JSON.stringify(s.pins),
    colors: JSON.stringify(s.colors),
    boards: JSON.stringify(s.pair),
    columns: JSON.stringify(s.visible),
    sort: JSON.stringify(
      s.sort ? [s.sort.column, String(s.sort.direction)] : [],
    ),
    theme: s.theme,
    language: s.language,
    baseline: s.baseline,
  };
}

// Keep manual order independent of transient sort order and selection.
export function sorted(items: Item[], pins: string[], pair: Pair, sort?: Sort) {
  return [...items].sort((a, b) => {
    if (!sort) return Number(pins.includes(b.id)) - Number(pins.includes(a.id));
    const x = value(a, sort.column, pair),
      y = value(b, sort.column, pair);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (x - y) * sort.direction;
  });
}
export function nextSort(column: Column, current?: Sort): Sort | undefined {
  const direction = ["ts", "ws", "tv", "wv", "context"].includes(column)
    ? -1
    : 1;
  if (current?.column !== column) return { column, direction };
  if (current.direction === direction)
    return { column, direction: direction === 1 ? -1 : 1 };
}
export function moved(s: Settings, id: string, step: 1 | -1) {
  const group = s.pins.includes(id);
  const watch = [...s.watch];
  const index = watch.indexOf(id);
  if (index === -1) return;
  for (let i = index + step; i >= 0 && i < watch.length; i += step) {
    if (s.pins.includes(watch[i]) === group) {
      [watch[index], watch[i]] = [watch[i], watch[index]];
      return watch;
    }
  }
}
export function addModels(s: Settings, ids: string[]): Settings {
  return {
    ...s,
    example: false,
    watch: [...new Set([...s.watch, ...ids])],
    colors: colorSlots(s.colors, ids),
    baseline: s.watch.length ? s.baseline : lowest,
  };
}
export function forgetUnavailable(s: Settings): Settings {
  return {
    ...s,
    colors: forgetColors(s.colors, s.unavailable),
    unavailable: [],
  };
}
export function removeModels(s: Settings, ids: string[]): Settings {
  const keep = (id: string) => !ids.includes(id);
  return {
    ...s,
    example: false,
    watch: s.watch.filter(keep),
    pins: s.pins.filter(keep),
    baseline: keep(s.baseline) ? s.baseline : lowest,
  };
}
export function replaceBoard(
  pair: Pair,
  index: 0 | 1,
  kind: Pair[number],
): Pair {
  if (pair[1 - index] === kind) return [pair[1], pair[0]];
  return index === 0 ? [kind, pair[1]] : [pair[0], kind];
}

export function startExample(s: Settings, ids: string[], pair: Pair): Settings {
  // If another tab saved a personal watchlist while the picker was open,
  // preserve it. Only empty or unchanged demo lists can be replaced.
  if (!s.example && s.watch.length) return s;
  const next = addModels({ ...s, watch: [], pins: [] }, ids);
  return { ...next, pair, sort: undefined, example: !s.unavailable.length };
}
