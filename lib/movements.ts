import sources from "../data/boards.json" with { type: "json" };
import type { Board, Kind } from "./arena";
import type { Item } from "./watch";

export type MovementRow = {
  item: Item;
  rank: number | null;
  before: number | null;
  change: number | null;
  passed: string[];
  passedBy: string[];
};

function validDate(date: string | null): date is string {
  return (
    !!date &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}

export function groupMovement(items: readonly Item[], board: Board, kind: Kind) {
  const source = sources[kind];
  const trusted =
    board.config === source.config &&
    board.category === source.category &&
    (board.historySource === "full" || board.historySource === "snapshot") &&
    validDate(board.previousDate) &&
    validDate(board.date) &&
    board.previousDate < board.date;

  const models = new Map((trusted ? board.models : []).map((m) => [m.id, m]));
  const unique = new Map(items.map((item) => [item.id, item]));
  const rows = Array.from(unique.values(), (item): MovementRow => {
    const m = item[kind];
    const rank =
      m && Number.isSafeInteger(m.rank) && m.rank > 0 ? m.rank : null;
    const current = models.get(item.id);
    const row = { item, rank, passed: [], passedBy: [] };
    // A saved item from a different release must not borrow this board's dates.
    if (
      !current ||
      !m ||
      m.id !== current.id ||
      item.ambiguous ||
      m.ambiguous ||
      current.ambiguous ||
      rank === null ||
      current.rank !== rank ||
      current.change !== m.change ||
      m.change === null ||
      !Number.isSafeInteger(m.change) ||
      !Number.isSafeInteger(rank + m.change) ||
      rank + m.change <= 0
    )
      return { ...row, before: null, change: null };
    return { ...row, before: rank + m.change, change: m.change };
  });
  rows.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  const known = rows.filter(
    (r): r is MovementRow & { rank: number; before: number; change: number } =>
      r.before !== null,
  );

  // Rows are in current rank order. A tie at either date is not a reversal.
  // Even an unchanged rank can pass one model and be passed by another.
  for (let i = 0; i < known.length; i++) {
    const a = known[i];
    for (let j = i + 1; j < known.length; j++) {
      const b = known[j];
      if (a.rank < b.rank && a.before > b.before) {
        a.passed.push(b.item.id);
        b.passedBy.push(a.item.id);
      }
    }
  }
  return {
    rows,
    compared: known.length,
    switched: known.filter((r) => r.passed.length || r.passedBy.length).length,
    up: known.filter((r) => r.change > 0).length,
    down: known.filter((r) => r.change < 0).length,
    flat: known.filter((r) => r.change === 0).length,
  };
}
