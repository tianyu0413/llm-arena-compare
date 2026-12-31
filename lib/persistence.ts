import { kinds } from "./arena.ts";
import { colorSlots } from "./comparison.ts";
import { prefix, readList, type Boards, type Read } from "./watch.ts";
import { serialize, type Settings } from "./preferences.ts";

type StorageKeys = Pick<Storage, "getItem" | "setItem">;

// A late or offline snapshot can temporarily hide a watched ID. Reinsert
// hidden slots in the saved order when editing the visible part of the list.
function preserveSlots(
  read: Read,
  key: string,
  current: string[],
  hidden: Set<string>,
) {
  const original = readList(read, key) ?? [];
  const merged = [...current];
  original.forEach((id, i) => {
    if (hidden.has(id)) merged.splice(i, 0, id);
  });
  if (key === prefix + "watch.v2") merged.push(...hidden);
  return JSON.stringify([...new Set(merged)]);
}

// Even if the browser refuses new writes, stored positions and pins can
// still fill gaps when models reappear in a fresh catalog. Session edits
// to the visible list, including a newly chosen reference, take priority.
export function sessionReader(next: Settings, read: Read): Read {
  const memory = serialize(next);
  const hidden = new Set(next.unavailable);
  if (hidden.size) {
    memory["watch.v2"] = preserveSlots(
      read,
      prefix + "watch.v2",
      next.watch,
      hidden,
    );
    memory.pins = preserveSlots(read, prefix + "pins", next.pins, hidden);
    const ref = read(prefix + "baseline");
    if (!next.baseline && ref && hidden.has(ref)) memory.baseline = ref;
  }
  return (key) =>
    key.startsWith(prefix) ? (memory[key.slice(prefix.length)] ?? null) : null;
}

// Fill absent keys on the first visit, including migration from legacy
// favorites. Never rewrite saved settings just because this release loads
// a different catalog. Later, only write fields the user actually changed.
export function persistSettings(
  storage: StorageKeys,
  next: Settings,
  previous?: Settings,
  fallback = false,
) {
  const uninitialized = storage.getItem(prefix + "watch.v2") === null;
  // Never seed a list from an offline copy. Save deliberate edits while
  // offline, then finish any pending migration against the next good feed.
  if (fallback && uninitialized && !previous) return;
  const before =
    previous && (!uninitialized || fallback) ? serialize(previous) : undefined;
  const hidden = new Set(next.unavailable);
  const forgot = Boolean(previous?.unavailable.length && !hidden.size);
  for (const [field, encoded] of Object.entries(serialize(next))) {
    const clear = forgot && (field === "baseline" || field === "pins");
    if (!clear && before?.[field] === encoded) continue;
    const key = prefix + field;
    const stored = storage.getItem(key);
    if (!before && field === "colors" && stored !== encoded) {
      // An interrupted write can leave missing assignments or free slots.
      // Repair only if the latest stored list still implies the same colors.
      const slots = readList(() => stored, key) ?? [];
      const watch = readList((k) => storage.getItem(k), prefix + "watch.v2");
      if (!watch || JSON.stringify(colorSlots(slots, watch)) !== encoded)
        continue;
    } else if (!before && stored !== null) continue;
    let value = encoded;
    if (hidden.size && (field === "watch.v2" || field === "pins")) {
      value = preserveSlots(
        (k) => storage.getItem(k),
        key,
        field === "pins" ? next.pins : next.watch,
        hidden,
      );
    }
    if (value !== stored) storage.setItem(key, value);
  }
}

// Publication dates are independent. A newer timestamp cannot compensate
// for a missing release or fewer rows on a board with the same release date.
// If every board is unchanged, fetchedAt also protects newer pricing data.
export function regresses(next: Boards, last: Boards) {
  let advanced = false;
  for (const k of kinds) {
    const current = next[k],
      saved = last[k];
    if (current.date < saved.date) return true;
    if (current.date > saved.date) {
      advanced = true;
      continue;
    }
    if (
      current.models.length < saved.models.length ||
      (current.previousDate ?? "") < (saved.previousDate ?? "")
    )
      return true;
  }
  return !advanced && next.text.fetchedAt < last.text.fetchedAt;
}
