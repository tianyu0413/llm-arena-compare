import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSettings, addModels } from "../lib/preferences.ts";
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
  persistSettings(storage, { ...old, unavailable: [], colors: [a, b] }, old);
  const restored = load([a, b, c]);
  assert.deepEqual(restored.watch, [a, b]);
  assert.deepEqual(restored.pins, [b]);
  assert.equal(restored.baseline, "");
  assert.deepEqual(restored.colors, [a, b]);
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
