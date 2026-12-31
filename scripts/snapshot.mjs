import sources from "../data/boards.json" with { type: "json" };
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
      ({ rank, score, ci, votes, change, ...identity }) => {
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
        return [index, rank, score, ci, votes, change];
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

// Pre-migration snapshots already contained text and WebDev. Only rank and
// exact identity are needed when the official previous release is unavailable.
export function localBoard(snapshot, kind) {
  if (!snapshot.schema) return snapshot[kind];
  const board = snapshot.boards[kind];
  if (!board) return;
  if (
    snapshot.schema !== 1 ||
    board.config !== sources[kind].config ||
    board.category !== sources[kind].category ||
    board.count !== board.rows.length ||
    !board.count
  )
    throw Error("Invalid previous snapshot " + kind);
  const models = board.rows.map(([index, rank]) => {
    const model = snapshot.catalog[index];
    if (
      !model?.name ||
      !model.organization ||
      !Number.isSafeInteger(rank) ||
      rank < 1
    )
      throw Error("Invalid previous rank " + kind);
    return { ...model, rank };
  });
  return { date: board.date, models };
}

export async function collect(old = {}, { load = read, query, report } = {}) {
  const { data } = await load(routerUrl);
  if (!Array.isArray(data) || !data.length) throw Error("Empty prices");
  const boards = {},
    get = consistentSource(query);
  for (const kind of kinds) {
    const b = await refresh(
      sources[kind].config,
      kind,
      data,
      localBoard(old, kind),
      undefined,
      undefined,
      get,
    );
    boards[kind] = b;
    report?.(kind, b.date, b.previousDate, b.historySource, b.models.length);
  }
  return pack(boards, new Date().toISOString(), data);
}
