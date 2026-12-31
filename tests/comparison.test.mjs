import test from "node:test";
import assert from "node:assert/strict";
import {
  axis,
  alternatives,
  sharedAxis,
  lowest,
  selectionReference,
  comparison,
  difference,
  displayScore,
  modelColors,
  pointGap,
} from "../lib/comparison.ts";

const items = [
  {
    id: "a",
    text: { score: 1400, rank: 20 },
    code: { score: 1450, rank: 11 },
    coding: { score: 1200, rank: 53 },
  },
  {
    id: "b",
    text: { score: 1425.2, rank: 19 },
    code: { score: 1350, rank: 43 },
    coding: { score: 1250.2, rank: 12 },
  },
  { id: "c", text: { score: 1400, rank: 20 } },
];

test("board order, ties and score gaps use only the chosen board's scores", () => {
  const text = comparison(items, "text"),
    web = comparison(items, "code");
  assert.deepEqual(
    text.ranked.map((m) => m.item.id),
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
  assert.equal(comparison(items, "coding", "b").points(1200), -50.2);
  assert.equal(comparison(items, "code", "b").points(1450), 100);
});

test("score precision agrees with what is visible, including apparent ties", () => {
  const a = 1486.9291276702006,
    b = 1480.650918583535;
  assert.equal(displayScore(a), 1486.9);
  assert.equal(displayScore(b), 1480.7);
  assert.equal(pointGap(a, b), 6.2);
  assert.equal(pointGap(b, a), -6.2);
  assert.equal(difference(1400.01, 1399.96), "0");
  assert.equal(difference(1400.049, 1400.051), "−0.1");
  assert.equal(displayScore(1422.55), 1422.6);
  const close = comparison(
    [
      { id: "a", text: { rank: 21, score: 1399.96 } },
      { id: "b", text: { rank: 20, score: 1400.01 } },
    ],
    "text",
  );
  assert.deepEqual(
    close.ranked.map(({ rank, score }) => [rank, score]),
    [
      [20, 1400],
      [21, 1400],
    ],
  );
});

test("an absent or invalid reference never silently substitutes another model", () => {
  const missing = comparison(items, "code", "c");
  assert.equal(missing.reference, undefined);
  assert.equal(missing.raw, false);
  assert.equal(missing.fallback, true);
  assert.equal(missing.anchor, 1450);
  assert.equal(missing.points(1350), -100);
  assert.equal(missing.zero, 100);
  assert.deepEqual(missing.missing, [items[2]]);
  const none = comparison(items.slice(2), "code");
  assert.equal(none.ranked.length, 0);
  assert.equal(none.reference, undefined);
  assert.equal(none.fallback, false);
  const invalid = comparison(
    [...items, { id: "err", code: { score: NaN } }],
    "code",
    "err",
  );
  assert.deepEqual(
    invalid.missing.map((x) => x.id),
    ["c", "err"],
  );
  assert.equal(invalid.reference, undefined);
  const single = comparison(items.slice(2), "text");
  assert.equal(single.raw, true);
  assert.equal(single.fallback, false);
  assert.equal(single.points(1400), 1400);
  assert.equal(single.zero, 0);
});

test("zero is a tick and both signs use the same scale across extreme and near-tied spreads", () => {
  for (const high of [0, 0.1, 1.4, 9.9, 10, 15.7, 150, 401, 2050, 1e6]) {
    for (const low of [0, -0.2, -2.2, -15, -23.7, -78, -1201, -1e5]) {
      const { ticks, zero, position } = axis(low, high);
      const span = ticks.at(-1) - ticks[0];
      assert.ok(span >= 20);
      assert.ok(ticks.includes(0));
      assert.equal(position(0), zero);
      assert.equal(position(ticks[0]), 0);
      assert.equal(position(ticks.at(-1)), 100);
      assert.ok(position(high) <= 100);
      assert.ok(position(low) >= 0);
      assert.ok(Math.abs(position(1) + position(-1) - 2 * zero) < 1e-10);
      if (low === 0 && high > 0) assert.equal(zero, 0);
      if (high === 0 && low < 0) assert.equal(zero, 100);
    }
  }
  assert.ok(axis(0, 0.1).position(0.1) < 1);
  assert.equal(axis(-0.1, 0).zero, 100);
});

test("a shared color registry survives ordering, filtering and additional models", () => {
  const registry = [
    "a",
    "b",
    "c",
    "a",
    ...Array.from({ length: 30 }, (_, i) => "model" + i),
  ];
  const colors = modelColors(registry);
  assert.equal(colors.size, 33);
  assert.equal(new Set(colors.values()).size, 33);
  const bars = (kind) =>
    comparison(items, kind).ranked.map(({ item }) => colors.get(item.id));
  assert.equal(bars("text")[0], bars("code")[1]);
  assert.notEqual(bars("text")[0], bars("code")[0]);
  const extended = modelColors([...registry, "new", "c", "b"]);
  for (const [id, color] of colors) assert.equal(extended.get(id), color);
});
test("align comparable ranges without compressing a close race next to a distant outlier", () => {
  const trio = [
    {
      id: "a",
      text: { score: 1455 },
      coding: { score: 1510 },
      code: { score: 1340 },
    },
    {
      id: "b",
      text: { score: 1465.8 },
      coding: { score: 1538.8 },
      code: { score: 1700 },
    },
    {
      id: "c",
      text: { score: 1437.4 },
      coding: { score: 1500.5 },
      code: { score: 1190 },
    },
  ];
  const board = (k) => comparison(trio, k, "a");
  const common = sharedAxis(board("text"), board("coding"));
  assert.ok(common);
  assert.equal(common.zero, 50);
  assert.ok(common.position(-17.6) > 0 && common.position(28.8) < 100);
  assert.equal(sharedAxis(board("text"), board("code")), undefined);
  assert.equal(
    sharedAxis(board("text"), comparison(trio, "coding", "missing")),
    undefined,
  );
  assert.equal(
    sharedAxis(board("text"), comparison(trio.slice(0, 1), "coding")),
    undefined,
  );
});

test("group minima are local to that board and never count unlisted models as zero", () => {
  const data = comparison(items, "code", lowest);
  assert.equal(data.anchor, 1350);
  assert.equal(data.points(1450), 100);
  assert.equal(data.points(1350), 0);
  assert.equal(data.zero, 0);
  assert.equal(data.missing.length, 1);
  const text = comparison(items, "text", lowest);
  assert.deepEqual(
    text.ranked.map((e) => text.points(e.score)),
    [25.2, 0, 0],
  );
  assert.equal(comparison(items.slice(2), "code", lowest).anchor, undefined);
  assert.equal(comparison(items.slice(2), "text", lowest).raw, true);
  assert.equal(selectionReference(["a", "b"], "c"), lowest);
  assert.equal(selectionReference(["a", "b"], "a", lowest), lowest);
  assert.equal(selectionReference(["a", "b"], lowest, ""), "");
  assert.equal(selectionReference(["a", "b"], "a", "c"), "a");
  assert.equal(selectionReference(["a", "b"], "", "b"), "b");
});
test("comparable one-sided gaps can use one scale at adjacent step boundaries", () => {
  const pair = [
    { id: "a", text: { score: 1400 }, coding: { score: 1550 } },
    { id: "b", text: { score: 1380 }, coding: { score: 1525 } },
  ];
  const data = pair.map((_, i) =>
    comparison(pair, i ? "coding" : "text", lowest),
  );
  const scale = sharedAxis(...data);
  assert.ok(scale);
  assert.equal(scale.zero, 0);
  assert.ok(scale.position(25) > scale.position(20));
});

test("empty charts can offer only unshown boards with at least two comparable results", () => {
  assert.deepEqual(alternatives(items, ["text", "vision"]), [
    { kind: "coding", hits: 2 },
    { kind: "code", hits: 2 },
  ]);
  assert.deepEqual(alternatives(items.slice(1), ["math", "chinese"]), [
    { kind: "text", hits: 2 },
  ]);
  assert.deepEqual(alternatives(items.slice(0, 1), ["code", "text"]), []);
});
