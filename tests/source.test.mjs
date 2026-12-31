import { test } from "node:test";
import assert from "node:assert/strict";
import { pages, build, reference, refresh } from "../scripts/source.mjs";
import {
  catalog,
  resolveIds,
  restore,
  prefix,
  exportText,
} from "../lib/watch.ts";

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
test("catalog only joins exact identities; legacy collisions stay unresolved", () => {
  const text = build("text", current, null, []);
  const code = build(
    "code",
    { ...current, rows: [row, { ...row, model_name: "Alpha 1.1" }] },
    null,
    [],
  );
  const all = catalog({ text, code });
  assert.equal(all.size, 2);
  assert.deepEqual(resolveIds(all, ["alpha-1-1"]), []);
  const id = text.models[0].id;
  assert.deepEqual(resolveIds(all, ["gone", "alpha-1-1"], "text"), [id]);
  assert.deepEqual(
    restore(all, (k) =>
      k === prefix + "text:favorites" ? '["gone","alpha-1-1"]' : null,
    ),
    [id],
  );
  assert.deepEqual(
    restore(all, (k) => (k === prefix + "watch.v2" ? "[]" : '["alpha-1-1"]')),
    [],
  );
  assert.match(exportText([all.get(id)], false), /"Alpha 1.1\+"/);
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
