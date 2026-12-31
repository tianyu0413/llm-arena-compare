import assert from "node:assert/strict";
import { test } from "node:test";
import { modelColors } from "../lib/comparison.ts";
import {
  loadSettings,
  addModels,
  forgetUnavailable,
} from "../lib/preferences.ts";
import { kinds } from "../lib/arena.ts";
import { prefix } from "../lib/watch.ts";
import {
  persistSettings,
  regresses,
  sessionReader,
} from "../lib/persistence.ts";

const [a, b, c, d] = ["lab/a", "lab/b", "lab/c", "lab/d"];
function fixture(fields) {
  const db = new Map(
    Object.entries(fields).map(([k, value]) => [
      prefix + k,
      typeof value === "string" ? value : JSON.stringify(value),
    ]),
  );
  const writes = [];
  const storage = {
    getItem: (k) => db.get(k) ?? null,
    setItem: (k, v) => {
      writes.push(k);
      db.set(k, v);
    },
  };
  const load = (ids) =>
    loadSettings(
      new Map(ids.map((id) => [id, { id, name: id.slice(4) }])),
      storage.getItem,
    );
  return { storage, load, writes };
}
test("an older catalog does not overwrite an unavailable favorite, pin, reference or color", () => {
  const { load, writes, storage } = fixture({
    "watch.v2": [c, a, b],
    colors: [c, a, b],
    pins: [c],
    baseline: c,
  });
  const old = load([a, b, d]);
  assert.deepEqual(old.watch, [a, b]);
  assert.deepEqual(old.unavailable, [c]);
  assert.deepEqual(old.colors, [c, a, b]);
  persistSettings(storage, old);
  assert.ok(!writes.includes(prefix + "watch.v2"));
  const updated = { ...addModels(old, [d]), pins: [a], language: "en" };
  persistSettings(storage, updated, old);
  const restored = load([a, b, c, d]);
  assert.deepEqual(restored.watch, [c, a, b, d]);
  assert.deepEqual(restored.pins, [c, a]);
  assert.equal(restored.baseline, c);
  assert.deepEqual(restored.colors, [c, a, b, d]);
  assert.equal(restored.language, "en");
  const manual = { ...updated, watch: [b, a, d], baseline: b };
  persistSettings(storage, manual, updated);
  assert.deepEqual(load([a, b, c, d]).watch, [c, b, a, d]);
  assert.equal(load([a, b, c, d]).baseline, b);
});
test("forgetting unavailable records explicitly clears a dormant reference and pin", () => {
  const { load, storage } = fixture({
    "watch.v2": [a, b, c],
    colors: [a, c, b],
    pins: [b, c],
    baseline: c,
  });
  const old = load([a, b]);
  persistSettings(storage, old);
  persistSettings(storage, forgetUnavailable(old), old);
  const restored = load([a, b, c]);
  assert.deepEqual(restored.watch, [a, b]);
  assert.deepEqual(restored.pins, [b]);
  assert.equal(restored.baseline, "");
  assert.ok(!restored.colors.includes(c));
  assert.equal(
    modelColors(restored.colors).get(b),
    modelColors(old.colors).get(b),
  );
});

test("forgetting two missing models keeps existing colors and frees their slots for new models", () => {
  const { load, storage } = fixture({
    "watch.v2": [a, b, c, d],
    colors: [a, b, c, d],
  });
  const old = load([b, d]);
  const original = modelColors(old.colors);
  const updated = forgetUnavailable(old);
  persistSettings(storage, updated, old);
  const again = load([a, b, c, d]);
  assert.deepEqual(again.watch, [b, d]);
  const remaining = modelColors(again.colors);
  assert.equal(remaining.size, 2);
  for (const id of [b, d]) assert.equal(remaining.get(id), original.get(id));
  for (const id of [a, c]) assert.ok(!again.colors.includes(id));
  const shared = modelColors(again.colors, [b, c, a]);
  const next = addModels(again, [c, c, b, a]);
  assert.deepEqual(next.colors, [c, b, a, d]);
  assert.deepEqual(modelColors(next.colors), shared);
  assert.equal(
    sessionReader(updated, storage.getItem)(prefix + "colors"),
    JSON.stringify(again.colors),
  );
});

test("complete a legacy color order before moving rows even if one model is temporarily absent", () => {
  for (const colors of [undefined, [a]]) {
    const { load, storage } = fixture({
      "watch.v2": [a, b, c, d],
      ...(colors ? { colors } : {}),
    });
    const before = load([a, c, d]);
    assert.deepEqual(before.colors, [a, b, c, d]);
    persistSettings(storage, before);
    persistSettings(storage, { ...before, watch: [a, d, c] }, before);
    const after = load([a, b, c, d]);
    assert.deepEqual(after.watch, [a, b, d, c]);
    assert.deepEqual(after.colors, before.colors);
  }
});
test("complete an interrupted color write into existing vacancies before reordering", () => {
  const { storage, load } = fixture({
    "watch.v2": [a, b, c],
    colors: [a, b, c],
  });
  const old = load([a, c]);
  persistSettings(storage, forgetUnavailable(old), old);
  // The watchlist was saved but the color write failed.
  storage.setItem(prefix + "watch.v2", JSON.stringify([a, c, d, b]));
  const recovered = load([a, b, c, d]);
  assert.deepEqual(recovered.colors, [a, d, c, b]);
  persistSettings(storage, recovered);
  persistSettings(storage, { ...recovered, watch: [b, c, a, d] }, recovered);
  assert.deepEqual(load([a, b, c, d]).colors, recovered.colors);
});

test("initial color completion cannot undo another tab’s assignment or removal", () => {
  for (const [colors, watch] of [
    [
      [b, a],
      [b, a, c],
    ],
    [[a], [a, c]],
  ]) {
    const { load, storage } = fixture({ "watch.v2": [a, b, c], colors: [a] });
    const before = load([a, b, c]);
    storage.setItem(prefix + "colors", JSON.stringify(colors));
    storage.setItem(prefix + "watch.v2", JSON.stringify(watch));
    persistSettings(storage, before);
    assert.equal(storage.getItem(prefix + "colors"), JSON.stringify(colors));
  }
});
test("a language change never rolls back another tab's new watchlist", () => {
  const { load, storage, writes } = fixture({ favorites: ["a", "b"] });
  const s = load([a, b, c]);
  persistSettings(storage, s);
  assert.equal(storage.getItem(prefix + "watch.v2"), JSON.stringify([a, b]));
  storage.setItem(prefix + "watch.v2", JSON.stringify([a, b, c]));
  writes.length = 0;
  persistSettings(storage, { ...s, language: "en" }, s);
  assert.deepEqual(writes, [prefix + "language"]);
  assert.deepEqual(load([a, b, c]).watch, [a, b, c]);
});

test("a valid but lagging response cannot replace newer prices, history or rows", () => {
  const current = Object.fromEntries(
    kinds.map((k) => [
      k,
      {
        date: "2026-12-28",
        previousDate: "2026-12-24",
        fetchedAt: "2026-12-31T19:16:17.016Z",
        models: [{}, {}],
      },
    ]),
  );
  const patch = (k, values) => ({
    ...current,
    [k]: { ...current[k], ...values },
  });
  assert.equal(regresses(current, current), false);
  assert.equal(
    regresses(
      patch("text", { fetchedAt: "2026-12-31T18:22:50.091Z" }),
      current,
    ),
    true,
  );
  assert.equal(regresses(patch("math", { models: [{}] }), current), true);
  assert.equal(
    regresses(patch("vision", { previousDate: null }), current),
    true,
  );
  assert.equal(
    regresses(patch("chinese", { previousDate: "2026-12-23" }), current),
    true,
  );
  assert.equal(
    regresses(patch("coding", { date: "2026-12-27" }), current),
    true,
  );
  assert.equal(
    regresses(patch("code", { date: "2026-12-29", models: [{}] }), current),
    false,
  );
});

test("read-only storage preserves pins, order and unsaved session edits on retry", () => {
  const { load, storage, writes } = fixture({
    "watch.v2": [b, c, a],
    pins: [c],
    baseline: c,
  });
  const old = load([a, b, d]);
  const updated = {
    ...addModels(old, [d]),
    watch: [a, b, d],
    language: "en",
    pins: [b],
  };
  const all = new Map(
    [a, b, c, d].map((id) => [id, { id, name: id.slice(4) }]),
  );
  const restore = (next) =>
    loadSettings(all, sessionReader(next, storage.getItem));
  const fresh = restore(updated);
  assert.deepEqual(fresh.watch, [a, c, b, d]);
  assert.deepEqual(fresh.pins, [c, b]);
  assert.equal(fresh.baseline, c);
  assert.equal(fresh.language, "en");
  assert.equal(restore({ ...updated, baseline: d }).baseline, d);
  assert.deepEqual(restore({ ...updated, unavailable: [] }).watch, [a, b, d]);
  assert.deepEqual(writes, []);
});

test("a failed first load cannot commit a partial migration of old bookmarks", () => {
  const { load, storage, writes } = fixture({ favorites: ["b", "a"] });
  const old = load([a, c]);
  assert.deepEqual(old.watch, [a]);
  persistSettings(storage, old, undefined, true);
  assert.deepEqual(writes, []);
  const edited = { ...old, language: "en" };
  persistSettings(storage, edited, old, true);
  assert.deepEqual(writes, [prefix + "language"]);
  const current = load([a, b, c]);
  assert.equal(current.language, "en");
  assert.deepEqual(current.watch, [b, a]);
  persistSettings(storage, current, edited);
  assert.deepEqual(JSON.parse(storage.getItem(prefix + "watch.v2")), [b, a]);
});

test("clearing a provisional watchlist offline deliberately saves an empty list", () => {
  const { load, storage } = fixture({ favorites: ["b", "a"] });
  const old = load([a, c]);
  persistSettings(storage, old, undefined, true);
  persistSettings(storage, { ...old, watch: [] }, old, true);
  assert.equal(storage.getItem(prefix + "watch.v2"), "[]");
  assert.deepEqual(load([a, b, c]).watch, []);
});
