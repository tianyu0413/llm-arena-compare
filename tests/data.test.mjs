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
import { collect } from "../scripts/snapshot.mjs";
import sources from "../data/boards.json" with { type: "json" };
import aliases from "../data/router-aliases.json" with { type: "json" };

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

function priceList(...data) {
  return { data, total_count: data.length, links: { next: null } };
}

function makeSource(customize = () => {}) {
  return {
    load: async () => priceList(quote),
    query: async (config, p) => {
      const category = p.where.match(/"category"='([a-z_]+)'/)[1];
      const prior = p.split === "full";
      const release = prior ? earlier : date;
      const rows = [row, unpriced].map((m, i) => ({
        ...m,
        ...(config === "agent_capability"
          ? {
              index_score: 1100.23,
              index_score_ci_lower: 1094,
              index_score_ci_upper: 1110,
              session_count: 5678,
            }
          : {}),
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
    await assert.rejects(collect(undefined, mixed), /revision/);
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

test("incomplete or paginated OpenRouter responses cannot replace good prices", async () => {
  const old = await collect(undefined, makeSource());
  const before = structuredClone(old);
  const page = priceList(quote);
  for (const payload of [
    { data: page.data },
    { data: page.data, links: page.links },
    { data: page.data, total_count: 1 },
    { ...page, links: {} },
    { ...page, links: { next: "?offset=1" } },
    { ...page, total_count: 2 },
    { ...page, total_count: 0 },
    { ...page, total_count: "1" },
    priceList(quote, quote),
    priceList(quote, null),
    priceList(quote, { id: " " }),
  ]) {
    await assert.rejects(
      collect(old, { ...makeSource(), load: async () => payload }),
      /OpenRouter/,
    );
  }
  assert.deepEqual(old, before);
});

test("compact snapshot round trips all boards and distinguishes unknown from zero", async () => {
  const snapshot = await collect(undefined, makeSource());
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
    assert.equal(
      board.models[0].score,
      kind === "agent" ? 1100.23 : row.rating,
    );
    assert.equal(board.models[0].sessions, kind === "agent" ? 5678 : undefined);
    assert.equal(
      board.models[0].ci,
      kind === "agent" ? "1094.0–1110.0" : "1299.0–1302.0",
    );
    assert.equal(board.models[0].votes, null);
    assert.equal(board.models[0].change, 1);
    assert.equal(board.models[1].change, -1);
    assert.equal(board.models[0].priceInput, "2");
    assert.equal(board.models[1].priceInput, null);
    assert.equal(board.models[1].rank, 2);
  }
  assert.equal(
    decodeSnapshot(snapshot, Date.parse("2025-01-16")).text.stale,
    true,
  );
});

test("Agent index cannot fall back to a rating or substitute votes for sessions", async () => {
  for (const invalid of [
    { index_score: null },
    { index_score_ci_lower: 1500 },
    { session_count: null },
    { session_count: 0 },
    { session_count: 2.5 },
  ]) {
    const src = makeSource((page, config) => {
      if (config === "agent_capability")
        Object.assign(page.rows[0].row, invalid);
    });
    await assert.rejects(collect(undefined, src), /Invalid agent_capability/);
  }
  const snapshot = await collect(undefined, makeSource());
  for (const [index, value] of [
    [4, 5678],
    [6, null],
    [6, -1],
  ]) {
    const invalid = structuredClone(snapshot);
    invalid.boards.agent.rows[0][index] = value;
    assert.throws(() => decodeSnapshot(invalid), /Invalid Arena snapshot/);
  }
});

test("daily UTC rates survive packing, invalid or ambiguous schedules fail closed", async () => {
  const src = makeSource();
  src.load = async () =>
    priceList({
      ...quote,
      pricing: {
        ...quote.pricing,
        overrides: [
          { utc_start: 2130, utc_end: 100, prompt: "5e-6" },
          { utc_start: 100, utc_end: 2130, completion: "3e-6" },
        ],
      },
    });
  const snapshot = await collect(undefined, src);
  const boards = decodeSnapshot(snapshot);
  const morning = {
    utcStart: "01:00",
    utcEnd: "21:30",
    priceInput: null,
    priceOutput: "3",
  };
  const night = {
    utcStart: "21:30",
    utcEnd: "01:00",
    priceInput: "5",
    priceOutput: null,
  };
  for (const { models } of Object.values(boards)) {
    assert.deepEqual(models[0].timeRates, [morning, night]);
    assert.equal(models[0].priceInput, "2");
    assert.equal(models[0].priceOutput, "4");
    assert.equal(models[1].timeRates, undefined);
  }
  for (const malformed of [
    null,
    [],
    [null],
    [night, morning],
    [morning, morning],
    [{ ...morning, utcStart: "1:00" }],
    [{ ...morning, utcStart: "12:60" }],
    [{ ...morning, utcStart: "24:00" }],
    [{ ...morning, utcEnd: morning.utcStart }],
    [{ ...morning, priceOutput: null }],
    [{ ...morning, priceInput: "0" }],
    [{ ...morning, minPromptTokens: 300 }],
    [morning, { ...night, utcStart: "21:29" }],
    [morning, { ...night, utcEnd: "01:01" }],
  ]) {
    const bad = structuredClone(snapshot);
    bad.catalog[0].timeRates = malformed;
    assert.throws(() => decodeSnapshot(bad), /Invalid Arena snapshot/);
  }
  snapshot.catalog[1].timeRates = [night];
  assert.throws(() => decodeSnapshot(snapshot), /Invalid Arena snapshot/);
});

test("expired cached routes lose all pricing and context without changing identity or ranks", async () => {
  const src = makeSource();
  src.load = async () =>
    priceList({
      ...quote,
      expiration_date: "2099-03-01",
      pricing: {
        ...quote.pricing,
        overrides: [
          { min_prompt_tokens: 100, prompt: "0.01" },
          { utc_start: 700, utc_end: 900, completion: "0.02" },
        ],
      },
    });
  const snapshot = await collect(undefined, src);
  const initial = structuredClone(snapshot);
  const cutoff = Date.parse("2099-03-01T00:00:00Z");
  const before = decodeSnapshot(snapshot, cutoff - 1);
  const after = decodeSnapshot(snapshot, cutoff);
  for (const kind of kinds) {
    const active = before[kind].models[0];
    assert.equal(active.router, quote.id);
    assert.equal(active.routerExpiry, "2099-03-01");
    assert.equal(active.priceTiers.length, 1);
    assert.equal(active.timeRates.length, 1);
    const expected = {
      ...active,
      context: null,
      priceInput: null,
      priceOutput: null,
    };
    for (const field of ["router", "routerExpiry", "priceTiers", "timeRates"])
      delete expected[field];
    assert.deepEqual(after[kind].models[0], expected);
    assert.deepEqual(after[kind].models[1], before[kind].models[1]);
  }
  assert.deepEqual(snapshot, initial);
  snapshot.catalog[0].routerExpiry = "2099-02-29";
  assert.throws(() => decodeSnapshot(snapshot), /Invalid Arena snapshot/);
  delete snapshot.catalog[0].routerExpiry;
  assert.equal(
    decodeSnapshot(snapshot, cutoff).text.models[0].router,
    quote.id,
  );
  snapshot.catalog[1].routerExpiry = "2099-03-01";
  assert.throws(() => decodeSnapshot(snapshot), /Invalid Arena snapshot/);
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
  const data = await collect(undefined, duplicate);
  const boards = decodeSnapshot(data);
  const items = Object.values(boards)
    .flatMap((b) => b.models)
    .filter((m) => m.name === "Alpha 1");
  assert.equal(items.length, kinds.length + 2);
  assert.equal(new Set(items.map((m) => m.id)).size, items.length);
  assert.ok(items.every((m) => m.ambiguous && m.change === null && !m.router));
  assert.equal(boards.code.models[1].id, "lab/alpha%201");
  assert.equal(boards.text.models[1].id, "lab/alpha%201/text/" + date + "/1");
});

test("history fallback identifies snapshot, rejects regression and never replaces with partial data", async () => {
  const old = await collect(undefined, makeSource());
  const prior = decodeSnapshot(old).coding;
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

test("history cannot silently skip a known release on retries or on a new date", async () => {
  const old = await collect(undefined, makeSource());
  const latest = "2025-01-17";
  const next = makeSource((page, _, p) => {
    if (p.split === "latest")
      for (const { row } of page.rows) row.leaderboard_publish_date = latest;
  });
  const stale = makeSource((page, _, p) => {
    if (p.split === "full")
      for (const { row } of page.rows) row.leaderboard_publish_date = "2025-01-01";
  });
  const offline = makeSource((_, config, p) => {
    if (p.split === "full" && config === "webdev") throw Error("offline");
  });
  await assert.rejects(collect(old, stale), /regressed history/);
  await assert.rejects(collect(old, offline), /offline/);
  const recovered = decodeSnapshot(await collect(old, next));
  for (const b of Object.values(recovered)) {
    assert.equal(b.historySource, "snapshot");
    assert.equal(b.previousDate, date);
    assert.equal(b.date, latest);
    assert.deepEqual(
      b.models.map((m) => m.change),
      [0, 0],
    );
  }
  const { text, code } = decodeSnapshot(old);
  const migrated = decodeSnapshot(await collect({ text, code }, next));
  assert.equal(migrated.text.previousDate, date);
  assert.equal(migrated.code.previousDate, date);
  assert.equal(migrated.math.historySource, "full");
  assert.equal(migrated.math.previousDate, earlier);
});

test("damaged files require complete online data to rebuild, never a guessed comparison", async () => {
  const old = await collect(undefined, makeSource());
  const broken = structuredClone(old);
  broken.boards.text.rows[0][1] = 9999;
  const { text, code } = decodeSnapshot(old);
  text.models[0].rank = 9999;
  const offline = makeSource((page, config, p) => {
    if (p.split === "latest") {
      for (const { row } of page.rows) row.leaderboard_publish_date = "2025-01-17";
    } else if (config === "webdev") throw Error("offline");
  });
  for (const bad of [null, {}, broken, { text, code }]) {
    const copy = structuredClone(bad);
    await assert.rejects(collect(bad, offline), /damaged snapshot.*code/);
    const rebuilt = await collect(bad, makeSource());
    assert.deepEqual(rebuilt.boards, old.boards);
    assert.deepEqual(rebuilt.catalog, old.catalog);
    assert.deepEqual(bad, copy);
  }
  const firstSync = decodeSnapshot(await collect(undefined, offline));
  assert.equal(firstSync.code.previousDate, null);
  assert.equal(firstSync.code.models[0].change, null);
});

test("a cached score must fit the same rounded interval saved by the producer", async () => {
  const snapshot = await collect(undefined, makeSource());
  const tuple = snapshot.boards.text.rows[0];
  for (const score of [1300.42, 1300.45, 1300.46, -0.04, -1.55, 1.15, 0]) {
    const rounded = score.toFixed(1);
    tuple[2] = score;
    tuple[3] = rounded + "–" + rounded;
    assert.equal(decodeSnapshot(snapshot).text.models[0].score, score);
  }
  for (const [score, interval] of [
    [13004.2, "1299.0–1302.0"],
    [1300.42, "1302.0–1299.0"],
    [1300.42, "1300.5–1302.0"],
    [1300.46, "1299.0–1300.4"],
    [-10, "-9.0–-8.0"],
    [1e308, "0.0–1.0"],
    [1300.42, "1299.0–9007199254740992.0"],
  ]) {
    tuple[2] = score;
    tuple[3] = interval;
    assert.throws(() => decodeSnapshot(snapshot), /Invalid Arena snapshot/);
  }
});

test("an ambiguous identity cannot reappear on another board in the cache", async () => {
  const snapshot = await collect(undefined, makeSource());
  const index = snapshot.catalog.findIndex((model) => !model.router);
  assert.ok(index >= 0);
  snapshot.catalog[index].ambiguous = true;
  for (const board of Object.values(snapshot.boards)) {
    const entry = board.rows.find(([i]) => i === index);
    entry[5] = null;
  }
  assert.throws(() => decodeSnapshot(snapshot), /Invalid Arena snapshot/);
});

test("bad network or storage payloads are rejected before UI fallback storage is updated", async () => {
  const good = await collect(undefined, makeSource());
  const mutations = [
    (data) => delete data.boards.code,
    (data) => (data.boards.math.category = "overall"),
    (data) => data.boards.vision.rows.pop(),
    (data) => (data.boards.coding.rows[1][0] = 0),
    (data) => (data.boards.text.rows[0][2] = null),
    (data) => (data.boards.text.rows[0][5] = 0.2),
    (data) => (data.boards.text.rows[0][5] = Number.MAX_SAFE_INTEGER),
    (data) => (data.boards.text.rows[0][4] = -1),
    (data) => (data.boards.text.date = "2025-02-30"),
    (data) => (data.boards.text.previousDate = date),
    (data) => (data.boards.text.historySource = null),
    (data) => (data.catalog[0].priceInput = "0"),
    (data) => {
      for (const m of data.catalog) {
        m.priceInput = m.priceOutput = m.context = null;
        delete m.router;
      }
    },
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

test("reviewed paid routes require the full dated name, provider and canonical version", () => {
  const seen = new Set();
  for (const [label, route] of Object.entries(aliases)) {
    const [organization, model_name] = label.split("/");
    const m = { organization, model_name };
    const exact = {
      ...quote,
      id: route.id,
      canonical_slug: route.canonical ?? route.id,
      hugging_face_id: route.hf,
    };
    assert.ok(!seen.has(exact.canonical_slug));
    seen.add(exact.canonical_slug);
    assert.equal(reference(m, [exact]).router, route.id);
    if (route.hf) {
      for (const hugging_face_id of [null, route.hf + "-next"]) {
        assert.deepEqual(reference(m, [{ ...exact, hugging_face_id }]), {});
      }
    }
    assert.deepEqual(
      reference(m, [
        { ...exact, canonical_slug: exact.canonical_slug + "-next" },
      ]),
      {},
    );
    assert.deepEqual(reference(m, [{ ...exact, id: route.id + ":batch" }]), {});
    assert.deepEqual(reference(m, [{ ...exact, id: route.id + ":free" }]), {});
    assert.deepEqual(
      reference({ ...m, model_name: model_name + " (High)" }, [exact]),
      {},
    );
    assert.deepEqual(reference({ ...m, organization: "other" }, [exact]), {});
  }
  const gpt = { organization: "openai", model_name: "GPT-4o (2024-05-13)" };
  const old = {
    ...quote,
    id: "openai/gpt-4o-2024-05-13",
    canonical_slug: "openai/gpt-4o-2024-05-13",
  };
  const other = {
    ...quote,
    id: "openai/gpt-4o-2024-08-06",
    canonical_slug: "openai/gpt-4o-2024-08-06",
  };
  assert.deepEqual(reference(gpt, [other]), {});
  assert.deepEqual(
    reference(gpt, [old, { ...quote, id: "openai/gpt-4o-(2024-05-13)" }]),
    {},
  );
  assert.deepEqual(
    reference(gpt, [
      { ...old, architecture: { output_modalities: ["image"] } },
    ]),
    {},
  );
});

test("Nova variants and exact Ergo and Mistral weight IDs stay distinct", () => {
  const nova = [
    ["Amazon Nova 2 Lite", "amazon/nova-2-lite-v1"],
    ["Amazon Nova Lite 1.0", "amazon/nova-lite-v1"],
    ["Amazon Nova Micro 1.0", "amazon/nova-micro-v1"],
    ["Amazon Nova Pro 1.0", "amazon/nova-pro-v1"],
  ];
  const routes = nova.map(([, id]) => ({ ...quote, id, canonical_slug: id }));
  for (const [model_name, id] of nova) {
    const model = { organization: "amazon", model_name };
    assert.equal(reference(model, routes).router, id);
    assert.deepEqual(
      reference(
        model,
        routes.filter((r) => r.id !== id),
      ),
      {},
    );
  }
  for (const model_name of [
    "Amazon Nova Lite 2.0",
    "Amazon Nova 2 Lite (High)",
    "amazon-nova-experimental-chat (26-02-10)",
  ]) {
    const model = { organization: "amazon", model_name };
    assert.deepEqual(reference(model, routes), {});
  }
  for (const [organization, model_name, id, date, hugging_face_id] of [
    ["amazon", "Ergo", "amazon/ergo-1.0", "20261201", "Amazon-FMR/Ergo"],
    [
      "mistral",
      "Mistral Large 4",
      "mistralai/mistral-large-4-0",
      "20261006",
      "mistralai/Mistral-Large-4-1T-A52B",
    ],
  ]) {
    const model = { organization, model_name };
    const route = {
      ...quote,
      id,
      canonical_slug: id + "-" + date,
      hugging_face_id,
    };
    assert.equal(reference(model, [route]).router, id);
    assert.deepEqual(reference(model, [{ ...route, id: id + ":tee" }]), {});
    assert.deepEqual(reference(model, [{ ...route, hugging_face_id: "" }]), {});
    assert.deepEqual(reference(model, [{ ...route, canonical_slug: id }]), {});
  }
});

test("mutable bare routes keep prices only for the reviewed dated or weight release", async () => {
  const cases = [
    {
      organization: "openai",
      model_name: "GPT-4.1 mini (2025-04-14)",
      id: "openai/gpt-4.1-mini",
      canonical_slug: "openai/gpt-4.1-mini-2025-04-14",
    },
    {
      organization: "deepseek",
      model_name: "DeepSeek-V3",
      id: "deepseek/deepseek-chat",
      canonical_slug: "deepseek/deepseek-chat-v3",
      hugging_face_id: "deepseek-ai/DeepSeek-V3",
    },
  ];
  for (const { organization, model_name, ...route } of cases) {
    const src = makeSource((page) => {
      const target = page.rows[1]?.row;
      if (target) Object.assign(target, { organization, model_name });
    });
    for (const override of [
      {},
      { canonical_slug: null },
      { canonical_slug: route.canonical_slug + "-latest" },
      { alias_target: "newer" },
      ...(route.hugging_face_id
        ? [{ hugging_face_id: "deepseek-ai/DeepSeek-V3.1" }]
        : []),
    ]) {
      src.load = async () => priceList(quote, { ...quote, ...route, ...override });
      const packed = await collect(undefined, src);
      const verified = !Object.keys(override).length;
      for (const b of Object.values(decodeSnapshot(packed))) {
        const target = b.models[1];
        assert.equal(target.name, model_name);
        assert.equal(target.rank, 2);
        assert.equal(target.router, verified ? route.id : undefined);
        assert.equal(target.priceInput, verified ? "2" : null);
        assert.equal(target.context, verified ? "8192" : null);
      }
    }
  }
});

test("distinct Arena IDs sharing a standard route or canonical target all lose prices, never scores", async () => {
  for (const collision of ["same route", "same canonical"]) {
    const sources = makeSource((page, _, params) => {
      if (params.length === 1) return;
      const first = page.rows[0];
      page.rows.push({
        ...first,
        row_idx: 202,
        row: {
          ...first.row,
          rank: 3,
          model_name: collision === "same route" ? "Alpha-1+" : "Beta",
        },
      });
      page.num_rows_total++;
    });
    const common = {
      ...quote,
      canonical_slug: "lab/alpha",
      expiration_date: "2099-01-01",
      pricing: {
        ...quote.pricing,
        overrides: [
          { min_prompt_tokens: 100, prompt: "0.01" },
          { utc_start: 700, utc_end: 900, completion: "0.02" },
        ],
      },
    };
    sources.load = async () =>
      priceList(
        common,
        { ...common, id: "lab/beta" },
        { ...quote, id: "lab/alpha-1" },
      );
    const snapshot = await collect(undefined, sources);
    const { models } = decodeSnapshot(snapshot).text;
    assert.equal(models.length, 3);
    assert.equal(models[1].router, "lab/alpha-1");
    for (const m of [models[0], models[2]]) {
      assert.equal(m.router, undefined);
      assert.equal(m.routerExpiry, undefined);
      assert.equal(m.context, null);
      assert.equal(m.priceInput, null);
      assert.equal(m.priceOutput, null);
      assert.equal(m.priceTiers, undefined);
      assert.equal(m.timeRates, undefined);
      assert.equal(m.score, row.rating);
    }
    snapshot.catalog[0].router = "lab/alpha-1";
    assert.throws(() => decodeSnapshot(snapshot), /Invalid Arena snapshot/);
  }
});
