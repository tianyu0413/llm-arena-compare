import sources from "../data/boards.json" with { type: "json" };
import { decodeSnapshot, isDate } from "../lib/arena.ts";
import {
  dataset,
  routerUrl,
  refresh,
  consistentSource,
  read,
} from "./source.mjs";

const kinds = Object.keys(sources);

function clearQuote(model) {
  model.priceInput = model.priceOutput = model.context = null;
  delete model.router;
  delete model.routerExpiry;
  delete model.priceTiers;
  delete model.timeRates;
}

// Distinct Arena models may converge after spaces become hyphens or when a
// provider remaps routes. Withhold both quotes, keeping every Arena result.
function isolateQuotes(catalog, prices) {
  const targets = new Map(prices.map((m) => [m.id, m.canonical_slug || m.id]));
  const groups = Map.groupBy(
    catalog.filter((m) => m.router),
    (m) => targets.get(m.router) ?? m.router,
  );
  for (const rows of groups.values()) {
    if (rows.length > 1) rows.forEach(clearQuote);
  }
}

// A collision on one board makes the matching singleton on another board
// unsafe to merge. Preserve an existing legacy singleton ID once, if possible.
function isolateCollisions(boards) {
  const collisions = new Set();
  for (const kind of kinds) {
    for (const model of boards[kind].models) {
      if (model.ambiguous)
        collisions.add(model.id.split("/").slice(0, 2).join("/"));
    }
  }
  const retained = new Set();
  for (const kind of [
    "text",
    "code",
    ...kinds.filter((k) => k !== "text" && k !== "code"),
  ]) {
    for (const m of boards[kind].models) {
      if (!collisions.has(m.id)) continue;
      if ((kind === "text" || kind === "code") && !retained.has(m.id))
        retained.add(m.id);
      else m.id += "/" + kind;
      m.ambiguous = true;
      m.change = null;
      clearQuote(m);
    }
  }
}

// Keep the model dictionary once. The per-board tuple order is decoded by
// lib/arena.ts and covered by a round-trip test using the bundled snapshot.
export function pack(boards, fetchedAt, prices = []) {
  isolateCollisions(boards);
  const catalog = [],
    indices = new Map();
  const packed = {};
  for (const kind of kinds) {
    const { date, previousDate, historySource, models } = boards[kind];
    const rows = models.map(
      ({ rank, score, ci, votes, change, sessions, ...identity }) => {
        const { id } = identity;
        if (!indices.has(id)) {
          indices.set(id, catalog.length);
          catalog.push(identity);
        }
        const index = indices.get(id),
          known = catalog[index];
        if (
          known.name !== identity.name ||
          known.organization !== identity.organization ||
          known.license !== identity.license
        )
          throw Error("Conflicting identity " + id);
        return [
          index,
          rank,
          score,
          ci,
          votes,
          change,
          ...(kind === "agent" ? [sessions] : []),
        ];
      },
    );
    if (
      !rows.length ||
      new Set(rows.map((row) => row[0])).size !== rows.length ||
      !rows.some((row) => row[1] === 1)
    )
      throw Error("Incomplete board " + kind);
    packed[kind] = {
      ...sources[kind],
      date,
      previousDate,
      historySource,
      count: rows.length,
      rows,
    };
  }
  isolateQuotes(catalog, prices);
  if (!catalog.some((m) => m.priceInput && m.priceOutput))
    throw Error("Missing prices");
  return {
    schema: 1,
    fetchedAt,
    dataset,
    revision: boards.text.revision,
    license: "CC BY 4.0",
    split: "latest",
    pricing: routerUrl,
    catalog,
    boards: packed,
  };
}

// Only the old two-board format predates the shared snapshot decoder.
function previousBoards(snapshot) {
  if (snapshot === undefined) return {};
  if (
    snapshot?.schema !== undefined ||
    !snapshot?.text ||
    !snapshot.code ||
    snapshot.boards
  )
    return decodeSnapshot(snapshot);
  for (const kind of ["text", "code"]) {
    const { date, previousDate, models } = snapshot[kind];
    if (
      !isDate(date) ||
      Date.parse(date) > Date.now() ||
      (previousDate != null &&
        (!isDate(previousDate) || previousDate >= date)) ||
      !Array.isArray(models) ||
      !models.some((m) => m?.rank === 1) ||
      models.some(
        (m) =>
          !m?.name?.trim() ||
          !m.organization?.trim() ||
          !Number.isSafeInteger(m.rank) ||
          m.rank < 1 ||
          m.rank > models.length,
      )
    )
      throw Error("Invalid legacy board " + kind);
  }
  return { text: snapshot.text, code: snapshot.code };
}

export async function collect(old, { load = read, query, report } = {}) {
  let cached;
  try {
    cached = previousBoards(old);
  } catch (e) {
    console.warn("Damaged snapshot, requiring full online history:", e.message);
  }
  const { data, total_count, links } = await load(routerUrl);
  if (!Array.isArray(data) || !data.length) throw Error("Empty prices");
  // This endpoint currently returns the entire public catalog. An API change
  // must not turn a valid-looking first page into the new price snapshot.
  if (total_count !== data.length || links?.next !== null)
    throw Error(
      "Incomplete OpenRouter catalog or API change: expected total_count to match and links.next to be null",
    );
  if (
    data.some((m) => typeof m?.id !== "string" || !m.id.trim()) ||
    new Set(data.map((m) => m.id)).size !== data.length
  )
    throw Error("Missing or duplicate OpenRouter model ID");
  const boards = {},
    get = consistentSource(query);
  for (const kind of kinds) {
    const b = await refresh(
      sources[kind].config,
      kind,
      data,
      cached?.[kind],
      undefined,
      undefined,
      get,
    );
    if (!cached && b.historySource !== "full")
      throw Error(
        "Cannot rebuild damaged snapshot without full history for " + kind,
      );
    boards[kind] = b;
    report?.(kind, b.date, b.previousDate, b.historySource, b.models.length);
  }
  return pack(boards, new Date().toISOString(), data);
}
