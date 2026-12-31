import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { decodeSnapshot, kinds } from "../lib/arena.ts";
import {
  pages,
  previous,
  read,
  reference,
  refresh,
  consistentSource,
} from "../scripts/source.mjs";
import { collect, localBoard } from "../scripts/snapshot.mjs";
import sources from "../data/boards.json" with { type: "json" };

const date = "2025-01-08";
const earlier = "2025-01-02";
const revision = "a".repeat(40);
const row = {
  organization: "lab",
  model_name: "Alpha 1+",
  license: "MIT",
  rating: 1300.42,
  rating_lower: 1299,
  rating_upper: 1302,
  rank: 1,
  category: "overall",
  leaderboard_publish_date: date,
  vote_count: null,
};
const unpriced = { ...row, model_name: "Alpha 1" };
const quote = {
  id: "lab/alpha-1+",
  pricing: { prompt: "2e-6", completion: "0.000004" },
  context_length: 8192,
};

function response(rows, rev = revision) {
  return {
    revision: rev,
    num_rows_total: rows.length,
    partial: false,
    rows: rows.map((r, i) => ({
      row_idx: i + 200,
      row: r,
      truncated_cells: [],
    })),
  };
}

function makeSource(customize = () => {}) {
  return {
    load: async () => ({ data: [quote] }),
    query: async (config, p) => {
      const category = p.where.match(/"category"='([a-z_]+)'/)[1];
      const prior = p.split === "full";
      const release = prior ? earlier : date;
      const rows = [row, unpriced].map((m, i) => ({
        ...m,
        category,
        rank: prior ? 2 - i : i + 1,
        leaderboard_publish_date: release,
      }));
      const data = response(p.length === 1 ? rows.slice(0, 1) : rows);
      customize(data, config, p, category);
      return data;
    },
  };
}

test("HF requests are scoped by config, category and actual prior release", async () => {
  const calls = [];
  const { query } = makeSource((_, config, p) => calls.push([config, p]));
  const prior = await previous("text_style_control", date, query, "coding");
  assert.equal(prior.date, earlier);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], [
    "text_style_control",
    {
      split: "full",
      where:
        "\"category\"='coding' AND \"leaderboard_publish_date\"<'2025-01-08'",
      orderby: '"leaderboard_publish_date" DESC',
      length: 1,
    },
  ]);
  assert.match(calls[1][1].where, /"leaderboard_publish_date"='2025-01-02'/);
  assert.equal(calls[1][1].length, 100);
  assert.equal(prior.rows[0].vote_count, null);
  const wrong = makeSource((data) => {
    data.rows[0].row.category = "overall";
  }).query;
  await assert.rejects(previous("text_style_control", date, wrong, "coding"));
  await assert.rejects(pages("text_style_control", null, wrong, "coding"));
});

test("stalled requests abort with a bounded timeout", async () => {
  const request = (_, { signal }) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 1000);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
  await assert.rejects(read("test", { request, timeout: 10, attempts: 1 }), {
    name: "TimeoutError",
  });
});

test("missing, changed or mixed revisions abort the entire refresh", async () => {
  await assert.rejects(consistentSource(async () => ({}))("x", {}), /revision/);
  for (const stage of ["latest", "full"]) {
    const mixed = makeSource((data, config, p, category) => {
      if (category === "coding" && stage === p.split)
        data.revision = "b".repeat(40);
    });
    await assert.rejects(collect({}, mixed), /revision/);
  }
  const get = (_, { offset }) => ({
    num_rows_total: 101,
    revision: offset ? "b".repeat(40) : revision,
    rows: Array.from({ length: offset ? 1 : 100 }, (_, i) => ({
      row_idx: i + offset,
      row,
    })),
  });
  await assert.rejects(pages("webdev", null, get), /Revision/);
});

test("prices keep only explicit standard text tiers, missing prices stay null", () => {
  const overrides = [
    { min_prompt_tokens: 64000, prompt: "0.000005", completion: "0.000010" },
    { min_prompt_tokens: 32000, completion: "2e-6", audio: "9e-4" },
    { min_prompt_tokens: 16384, prompt: "-1", completion: "0", image: "200" },
    { min_prompt_tokens: 8000, prompt: "0.1", utc_start: "09:00" },
    { prompt: "0.2", utc_days: [0] },
    { min_prompt_tokens: 4000, prompt: "0.01" },
    { min_prompt_tokens: 4000, prompt: "0.02" },
  ];
  const model = { ...quote, pricing: { ...quote.pricing, overrides } };
  assert.deepEqual(reference(row, [model]).priceTiers, [
    { minPromptTokens: 32000, priceInput: null, priceOutput: "2" },
    { minPromptTokens: 64000, priceInput: "5", priceOutput: "10" },
  ]);
  assert.deepEqual(
    reference(row, [{ ...model, alias_target: "lab/beta" }]),
    {},
  );
  assert.deepEqual(
    reference(row, [{ ...model, expiration_date: "2020-01-01" }]),
    {},
  );
  assert.equal(reference(row, [{ ...model, context_length: 0 }]).context, null);
  assert.deepEqual(
    reference({ ...row, model_name: "Alpha 1+ (High)" }, [model]),
    {},
  );
});

test("compact snapshot round trips all boards and distinguishes unknown from zero", async () => {
  const snapshot = await collect({}, makeSource());
  const boards = decodeSnapshot(snapshot, Date.parse("2025-01-15T23:59:59Z"));
  assert.deepEqual(Object.keys(boards), kinds);
  assert.equal(snapshot.catalog.length, 2);
  for (const kind of kinds) {
    const board = boards[kind];
    assert.equal(board.config, sources[kind].config);
    assert.equal(board.category, sources[kind].category);
    assert.equal(board.historySource, "full");
    assert.equal(board.previousDate, earlier);
    assert.equal(board.stale, false);
    assert.equal(board.models[0].score, row.rating);
    assert.equal(board.models[0].ci, "1299.0–1302.0");
    assert.equal(board.models[0].votes, null);
    assert.equal(board.models[0].change, 1);
    assert.equal(board.models[1].change, -1);
    assert.equal(board.models[0].priceInput, "2");
    assert.equal(board.models[1].priceInput, null);
    assert.equal(localBoard(snapshot, kind).models[1].rank, 2);
  }
  assert.equal(
    decodeSnapshot(snapshot, Date.parse("2025-01-16")).text.stale,
    true,
  );
});

test("same names on any board stay isolated and retain legacy singleton IDs", async () => {
  const duplicate = makeSource((page, config, p, category) => {
    if (
      config !== "text_style_control" ||
      !["overall", "hard_prompts"].includes(category) ||
      p.length === 1
    )
      return;
    const m = page.rows[1];
    page.rows.push({ ...m, row_idx: 301, row: { ...m.row, rank: 3 } });
    page.num_rows_total++;
  });
  const data = await collect({}, duplicate);
  const boards = decodeSnapshot(data);
  const items = Object.values(boards)
    .flatMap((b) => b.models)
    .filter((m) => m.name === "Alpha 1");
  assert.equal(items.length, 9);
  assert.equal(new Set(items.map((m) => m.id)).size, 9);
  assert.ok(items.every((m) => m.ambiguous && m.change === null && !m.router));
  assert.equal(boards.code.models[1].id, "lab/alpha%201");
  assert.equal(boards.text.models[1].id, "lab/alpha%201/text/" + date + "/1");
});

test("history fallback identifies snapshot, rejects regression and never replaces with partial data", async () => {
  const old = await collect({}, makeSource());
  const prior = localBoard(old, "coding");
  const latest = async () => ({ date: "2025-01-17", rows: [row] });
  const offline = async () => {
    throw Error("offline");
  };
  const newer = await refresh(
    "text_style_control",
    "coding",
    [],
    prior,
    latest,
    offline,
  );
  assert.equal(newer.historySource, "snapshot");
  assert.equal(newer.previousDate, date);
  const first = await refresh(
    "text_style_control",
    "coding",
    [],
    undefined,
    latest,
    offline,
  );
  assert.equal(first.historySource, null);
  assert.equal(first.models[0].change, null);
  await assert.rejects(
    refresh(
      "text_style_control",
      "coding",
      [],
      prior,
      async () => ({ date: earlier, rows: [row] }),
      offline,
    ),
    /Regressed/,
  );
  const broken = makeSource((r, _, p, category) => {
    if (p.split === "latest" && category === "math") r.rows.pop();
  });
  const before = JSON.stringify(old);
  await assert.rejects(collect(old, broken), /Incomplete/);
  await assert.rejects(
    collect(old, { load: async () => ({ data: [] }) }),
    /Empty prices/,
  );
  assert.equal(JSON.stringify(old), before);
});

test("bad network or storage payloads are rejected before UI fallback storage is updated", async () => {
  const good = await collect({}, makeSource());
  const mutations = [
    (data) => delete data.boards.code,
    (data) => (data.boards.math.category = "overall"),
    (data) => data.boards.vision.rows.pop(),
    (data) => (data.boards.coding.rows[1][0] = 0),
    (data) => (data.boards.text.rows[0][2] = null),
    (data) => (data.boards.text.rows[0][5] = 0.2),
    (data) => (data.boards.text.rows[0][4] = -1),
    (data) => (data.boards.text.date = "2025-02-30"),
    (data) => (data.boards.text.previousDate = date),
    (data) => (data.boards.text.historySource = null),
    (data) => (data.catalog[0].priceInput = "0"),
    (data) =>
      (data.catalog[0].priceTiers = [
        { minPromptTokens: -5, priceInput: "1", priceOutput: "2" },
      ]),
    (data) => (data.catalog[0].name = "Alpha 1"),
  ];
  for (const change of mutations) {
    const bad = structuredClone(good);
    change(bad);
    assert.throws(() => decodeSnapshot(bad), /Invalid Arena snapshot/);
  }
});

test("bundled snapshot is complete, unambiguous per board and independently usable offline", () => {
  const snapshot = JSON.parse(
    readFileSync(new URL("../data/snapshot.json", import.meta.url), "utf8"),
  );
  const boards = decodeSnapshot(snapshot);
  for (const kind of kinds) {
    const board = boards[kind];
    assert.equal(board.models.length, snapshot.boards[kind].count);
    assert.equal(
      board.models.length,
      new Set(board.models.map((m) => m.id)).size,
    );
    assert.ok(
      board.models.every((m) => m.change === null || board.previousDate),
    );
  }
  assert.equal(boards.code.config, "webdev");
  assert.equal(boards.coding.category, "coding");
});
