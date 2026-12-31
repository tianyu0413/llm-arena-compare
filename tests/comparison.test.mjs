import test from "node:test";
import assert from "node:assert/strict";
import { comparison, difference, modelColors } from "../lib/comparison.ts";

const items = [
  {
    id: "a",
    text: { score: 1400, ci: "1390–1410" },
    code: { score: 1450, ci: "1440–1460" },
  },
  {
    id: "b",
    text: { score: 1425.2, ci: "1410–1440" },
    code: { score: 1350, ci: "1340–1360" },
  },
  { id: "c", text: { score: 1400, ci: "1390–1410" } },
];
test("rank and calculate gaps within each board, preserving ties", () => {
  const text = comparison(items, "text");
  const web = comparison(items, "code");
  assert.deepEqual(
    text.ranked.map((r) => r.item.id),
    ["b", "a", "c"],
  );
  assert.equal(difference(text.ranked[1].score, text.reference), "−25.2");
  assert.equal(web.reference, 1450);
  assert.equal(difference(web.ranked[0].score, web.reference), "0");
  assert.deepEqual(web.missing, [items[2]]);
  assert.equal(
    difference(1425.2, comparison(items, "text", "a").reference),
    "+25.2",
  );
  assert.equal(comparison(items, "code", "c").reference, undefined);
});
test("show no invented scores when missing and fit scores in the plot", () => {
  const absent = comparison(items.slice(2), "code");
  assert.equal(absent.ranked.length, 0);
  assert.equal(absent.reference, undefined);
  for (const selection of [
    items,
    items.slice(2),
    [{ id: "z", text: { score: 1420, ci: "1420–1420" } }],
  ]) {
    const { ranked, ticks, position } = comparison(selection, "text");
    assert.equal(position(ticks[0]), 0);
    assert.equal(position(ticks.at(-1)), 100);
    for (const r of ranked) {
      assert.ok(position(r.score) > 0 && position(r.score) < 100);
    }
  }
});
test("use distinct colors across both boards regardless of display order or filtering", () => {
  const colors = modelColors([
    "a",
    "b",
    "c",
    "a",
    ...Array.from({ length: 30 }, (_, i) => "model" + i),
  ]);
  assert.equal(colors.size, 33);
  assert.equal(new Set(colors.values()).size, 33);
  const bars = (kind) =>
    comparison(items, kind).ranked.map(({ item }) => colors.get(item.id));
  assert.equal(bars("text")[0], bars("code")[1]);
  assert.notEqual(bars("text")[0], bars("code")[0]);
});
