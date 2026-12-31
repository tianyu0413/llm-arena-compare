import { test } from "node:test";
import assert from "node:assert/strict";
import { pages, build, reference, refresh } from "../scripts/source.mjs";
const row = {
  model_name: "Alpha 1.1+",
  organization: "lab",
  rank: 3,
  category: "overall",
  leaderboard_publish_date: "2025-01-02",
  vote_count: 321,
  rating: 1200,
  rating_lower: 1198,
  rating_upper: 1202,
};
const current = { date: row.leaderboard_publish_date, rows: [row] };
const page = (_, p) => ({
  num_rows_total: 101,
  rows: Array.from({ length: p.offset ? 1 : 100 }, (_, i) => ({
    row_idx: p.offset + i,
    row: { ...row, model_name: "item" + (p.offset + i) },
  })),
});
test("latest pages use offset, correct config, category and a hard limit", async () => {
  const result = await pages("webdev", null, (c, p) => {
    assert.equal(c, "webdev");
    assert.equal(p.length, 100);
    assert.equal(p.split, "latest");
    assert.equal(p.where, "\"category\"='overall'");
    return page(c, p);
  });
  assert.equal(result.rows.length, 101);
});
for (const [name, mutate] of Object.entries({
  missing: (p) => p.rows.pop(),
  duplicate: (p) => (p.rows[0].row_idx = 1),
  changed: (p) => p.num_rows_total++,
  mixed: (p) => (p.rows[0].row.leaderboard_publish_date = "2025-01-01"),
  partial: (p) => (p.partial = true),
  invalid: (p) => (p.rows[0].row.rating = null),
})) {
  test("reject " + name + " page", async () => {
    await assert.rejects(
      pages("text_style_control", null, (c, p) => {
        const r = page(c, p);
        if (p.offset) mutate(r);
        return r;
      }),
    );
  });
}
test("same-board ranks, tie, missing and ambiguous", () => {
  for (const [rank, expected] of [
    [1, -2],
    [6, 3],
    [3, 0],
  ]) {
    const prior = { date: "2024-12-30", rows: [{ ...row, rank }] };
    assert.equal(build("text", current, prior, []).models[0].change, expected);
  }
  const dup = build("text", { ...current, rows: [row, row] }, current, []);
  assert.notEqual(dup.models[0].id, dup.models[1].id);
  assert.equal(dup.models[0].change, null);
  assert.equal(build("text", current, null, []).models[0].change, null);
});
test("exact provider, version, plus sign and tier required for standard pricing", () => {
  const m = {
    id: "lab/alpha-1.1+",
    pricing: { prompt: "0.0000015", completion: "0.000002" },
    context_length: 8192,
  };
  assert.deepEqual(reference(row, [m]), {
    router: m.id,
    priceInput: "1.5",
    priceOutput: "2",
    context: "8192",
  });
  for (const id of [
    "lab/alpha-1.1",
    "lab/alpha-1.1+:batch",
    "lab/alpha-1.1+:free",
    "other/alpha-1.1+",
    "lab/alpha-1.1+-high",
    "lab/alpha-1.2+",
  ])
    assert.deepEqual(reference(row, [{ ...m, id }]), {});
  assert.deepEqual(reference(row, [m, m]), {});
  assert.equal(
    reference(row, [{ ...m, pricing: { prompt: "-1" } }]).priceInput,
    null,
  );
});

const quoteWith = (...overrides) =>
  reference(row, [
    {
      id: "lab/alpha-1.1+",
      pricing: { prompt: "2e-6", completion: "4e-6", overrides },
    },
  ]);

test("route expiry is an explicit UTC calendar date, never a loose timestamp", () => {
  const m = {
    id: "lab/alpha-1.1+",
    pricing: { prompt: "2e-6", completion: "4e-6" },
  };
  const check = (expiration_date) => reference(row, [{ ...m, expiration_date }]);
  assert.deepEqual(check(null), reference(row, [m]));
  assert.equal(check("2099-02-28").routerExpiry, "2099-02-28");
  for (const value of [
    "2020-01-01",
    "2099-02-29",
    "2099-03-01T00:00:00Z",
    "2099-1-1",
    "",
    "invalid",
    20500101,
  ])
    assert.deepEqual(check(value), {});
});

test("UTC windows use HHMM, allow touching endpoints and wrap past midnight", () => {
  const rate = quoteWith(
    { utc_start: 1500, utc_end: 100, prompt: "2e-6", completion: "4e-6" },
    { utc_start: 100, utc_end: 1500, prompt: "3e-6", completion: "5e-6" },
  );
  assert.equal(rate.priceInput, "2");
  assert.equal(rate.priceOutput, "4");
  assert.equal(rate.priceTiers, undefined);
  assert.deepEqual(rate.timeRates, [
    { utcStart: "01:00", utcEnd: "15:00", priceInput: "3", priceOutput: "5" },
    { utcStart: "15:00", utcEnd: "01:00", priceInput: "2", priceOutput: "4" },
  ]);
  const minutes = quoteWith(
    { utc_start: 0, utc_end: 5, completion: "7e-6" },
    { utc_start: 5, utc_end: 1030, prompt: "1e-6", input_cache_read: "2e-8" },
    { utc_start: 2359, utc_end: 0, prompt: "1e-6" },
  );
  assert.deepEqual(minutes.timeRates, [
    { utcStart: "00:00", utcEnd: "00:05", priceInput: null, priceOutput: "7" },
    { utcStart: "00:05", utcEnd: "10:30", priceInput: "1", priceOutput: null },
    { utcStart: "23:59", utcEnd: "00:00", priceInput: "1", priceOutput: null },
  ]);
});

test("invalid, overlapping or compound daily windows never change base prices", () => {
  const daytime = { utc_start: 100, utc_end: 1500, completion: "9e-6" };
  const night = { utc_start: 1500, utc_end: 100, prompt: "8e-6" };
  for (const bad of [
    { utc_start: 1460 },
    { utc_start: -1 },
    { utc_start: "15:00" },
    { utc_end: 2400 },
    { utc_end: 0.5 },
    { utc_end: undefined },
    { utc_end: 1500 },
    { utc_end: 101 },
    { utc_start: 1459 },
    { utc_start: 100, utc_end: 1400 },
    { utc_days: ["monday"] },
    { min_prompt_tokens: 100 },
    { min_unit_index: 500 },
    { future_condition: true },
    { prompt: "-1", input_cache_read: "0.1" },
  ]) {
    assert.deepEqual(quoteWith(daytime, { ...night, ...bad }), quoteWith());
  }
  assert.deepEqual(
    quoteWith({ utc_days: ["sunday"], prompt: "0.25" }),
    quoteWith(),
  );
});

test("keep the exclusive prompt threshold unchanged and ignore per-unit rules", () => {
  const rate = quoteWith(
    { min_prompt_tokens: 272000, prompt: "1e-5", completion: "4.5e-5" },
    { min_prompt_tokens: 500, min_unit_index: 100, prompt: "0.1" },
    { min_prompt_tokens: 800, utc_days: ["friday"], prompt: "0.1" },
    { min_prompt_tokens: 600, unknown_flag: true, prompt: "0.1" },
    { min_unit_index: 5000, prompt: "0.3" },
  );
  assert.equal(rate.timeRates, undefined);
  assert.deepEqual(rate.priceTiers, [
    { minPromptTokens: 272000, priceInput: "10", priceOutput: "45" },
  ]);
  assert.equal(rate.priceInput, "2");
  assert.equal(rate.priceOutput, "4");
});

test("failed history uses older valid snapshot, broken latest cannot replace it", async () => {
  const old = {
    date: "2025-01-01",
    models: [{ name: row.model_name, organization: "lab", rank: 5 }],
  };
  const load = async () => current;
  const fail = async () => {
    throw Error("offline");
  };
  assert.equal(
    (await refresh("webdev", "code", [], old, load, fail)).models[0].change,
    2,
  );
  await assert.rejects(refresh("webdev", "code", [], old, fail, fail));
  await assert.rejects(
    refresh("webdev", "code", [], { ...old, date: current.date }, load, fail),
  );
  assert.equal(old.models[0].rank, 5);
});
