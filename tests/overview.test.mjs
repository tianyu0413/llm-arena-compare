import test from "node:test";
import assert from "node:assert/strict";
import { overviewRow } from "../lib/overview.ts";

test("ties use visible tenths within one board and retain official ranks", () => {
  const items = [
    { id: "first", text: { rank: 2, score: 1480.84 } },
    {
      id: "second",
      text: { rank: 1, score: 1480.849 },
      math: { rank: 2, score: 1300 },
    },
    {
      id: "third",
      text: { rank: 3, score: 1480.73 },
      math: { rank: 1, score: 1330.1 },
    },
  ];
  const row = overviewRow(items, "text");
  assert.equal(row.top, 1480.8);
  assert.equal(row.nextGap, undefined);
  assert.deepEqual(
    row.leaders.map((e) => e.rank),
    [1, 2],
  );
  assert.equal(row.gap(row.entries[2].value), "−0.1");
  assert.equal(row.gap(row.top), undefined);
  const math = overviewRow(items, "math");
  assert.equal(math.nextGap, "30.1");
  assert.equal(math.gap(math.entries[0].value), undefined);
  assert.equal(math.leaders[0].item.id, "third");
  assert.deepEqual(
    items.map((m) => m.id),
    ["first", "second", "third"],
  );
});

test("nothing to compare when none or only one entry has data", () => {
  const items = [
    { id: "a", vision: { rank: 123, score: 1277 }, priceInput: "1.43" },
    { id: "b", priceInput: null },
  ];
  for (const field of ["code", "vision", "priceInput", "priceOutput"]) {
    const r = overviewRow(items, field);
    assert.equal(r.comparable, false);
    assert.equal(r.nextGap, undefined);
    assert.equal(r.gap(r.entries[0].value), undefined);
    assert.equal(r.entries[1].text, undefined);
  }
});

test("independent prices preserve small differences, missing data and exact context", () => {
  const items = [
    { id: "a", priceInput: "0.0605", priceOutput: "0.65", context: "1048576" },
    { id: "b", priceInput: "0.06", priceOutput: "1.2505", context: "1050000" },
    { id: "c", priceInput: null, priceOutput: null, context: null },
  ];
  const input = overviewRow(items, "priceInput"),
    output = overviewRow(items, "priceOutput");
  assert.equal(input.leaders[0].item.id, "b");
  assert.equal(input.nextGap, "$0.0005");
  assert.equal(input.gap(input.entries[0].value), "+$0.0005");
  assert.equal(output.leaders[0].item.id, "a");
  assert.equal(output.nextGap, "$0.6005");
  const limit = overviewRow(items, "context");
  assert.equal(limit.comparable, false);
  assert.deepEqual(
    limit.entries.map((e) => e.text),
    ["1,048,576", "1,050,000", undefined],
  );
});
