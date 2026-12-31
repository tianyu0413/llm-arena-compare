import assert from "node:assert/strict";
import test from "node:test";
import { decodeSnapshot, kinds } from "../lib/arena.ts";
import { groupMovement } from "../lib/movements.ts";
import { catalog } from "../lib/watch.ts";
import snapshot from "../data/snapshot.json" with { type: "json" };

function fixture(records) {
  const items = records.map(([id, rank, change, ambiguous]) => ({
    id,
    text: rank === null ? undefined : { id, rank, change, ambiguous },
  }));
  const board = {
    config: "text_style_control",
    category: "overall",
    date: "2026-12-28",
    previousDate: "2026-12-24",
    historySource: "full",
    models: items.flatMap((item) => item.text ?? []),
  };
  return { items, board };
}

test("full-board movement and passing a peer can point in different directions", () => {
  // Chinese prompts, 2026-12-24 → 2026-12-28. Both a flat and a declining
  // model passed MiniMax-M4, even though neither moved up the whole board.
  const { items, board } = fixture([
    ["MiniMax-M4", 39, -15],
    ["MiMo-V2.6-Pro", 60, 0],
    ["GLM-5.3-Flash", 29, -1],
    ["Claude Opus 4.7", 26, 0],
  ]);
  board.category = "chinese";
  for (const item of items) item.chinese = item.text;
  const original = structuredClone(items);
  const { rows, ...counts } = groupMovement(items, board, "chinese");
  assert.deepEqual(counts, {
    compared: 4,
    switched: 3,
    up: 0,
    down: 2,
    flat: 2,
  });
  assert.deepEqual(
    rows.map((r) => [r.item.id, r.before, r.rank, r.passed, r.passedBy]),
    [
      ["Claude Opus 4.7", 26, 26, ["MiniMax-M4"], []],
      ["GLM-5.3-Flash", 28, 29, ["MiniMax-M4"], []],
      ["MiniMax-M4", 24, 39, [], ["Claude Opus 4.7", "GLM-5.3-Flash"]],
      ["MiMo-V2.6-Pro", 60, 60, [], []],
    ],
  );
  assert.deepEqual(items, original);
});

test("a stationary model can both pass and be passed, while ties never cross", () => {
  const { items, board } = fixture([
    ["a", 1, 2],
    ["b", 2, 0],
    ["c", 3, -2],
  ]);
  const group = groupMovement([...items, items[1]], board, "text");
  assert.equal(group.switched, 3);
  assert.equal(group.compared, 3);
  assert.deepEqual(group.rows[1].passed, ["c"]);
  assert.deepEqual(group.rows[1].passedBy, ["a"]);
  for (const second of [
    ["b", 1, 0], // tied now
    ["b", 2, 1], // tied before
    ["b", 2, 2], // same order despite a two-position shift
  ]) {
    const f = fixture([["a", 1, 2], second]);
    assert.equal(groupMovement(f.items, f.board, "text").switched, 0);
  }
});

test("require a trustworthy earlier date on the same board", () => {
  const { items, board } = fixture([["GPT-5.5", 40, 1]]);
  for (const bad of [
    { previousDate: null },
    { previousDate: "2026-02-30" },
    { previousDate: board.date },
    { previousDate: "2026-12-29" },
    { date: "not a date" },
    { config: "webdev" },
    { category: "coding" },
    { historySource: null },
    { historySource: "unknown" },
    { models: [] },
  ]) {
    const { rows, compared } = groupMovement(
      items,
      { ...board, ...bad },
      "text",
    );
    assert.equal(compared, 0);
    assert.equal(rows[0].rank, 40);
    assert.equal(rows[0].change, null);
    assert.equal(rows[0].before, null);
  }
  // The actual 12-23 rank was #39, but the 12-24 rank was #41.
  board.historySource = "snapshot";
  board.previousDate = "2026-12-23";
  items[0].text.change = -1;
  assert.equal(groupMovement(items, board, "text").rows[0].before, 39);
});

test("missing, ambiguous, stale and invalid observations cannot cause a switch", () => {
  const { items, board } = fixture([
    ["absent", null],
    ["new", 1, null],
    ["ambiguous", 2, 3, true],
    ["stale", 3, 4],
    ["invalid", 4, -4],
    ["fraction", 5, 0.5],
    ["only", 6, -5],
    ["another absent", null],
  ]);
  items[3].text = { ...items[3].text, change: 1 };
  const { rows, ...counts } = groupMovement(items, board, "text");
  assert.deepEqual(counts, {
    compared: 1,
    switched: 0,
    up: 0,
    down: 1,
    flat: 0,
  });
  assert.deepEqual(
    rows.slice(-2).map((r) => r.item.id),
    ["absent", "another absent"],
  );
  assert.ok(rows.every((r) => r.item.id === "only" || r.before === null));
  assert.equal(groupMovement([], board, "text").compared, 0);
});

test("all bundled rows agree with independently compared official rank pairs", () => {
  const boards = decodeSnapshot(snapshot);
  const items = [...catalog(boards).values()];
  for (const kind of kinds) {
    const board = boards[kind];
    const group = groupMovement(items, board, kind);
    const eligible = board.models.filter((m) => m.change !== null);
    assert.equal(group.compared, eligible.length);
    assert.equal(group.up + group.flat + group.down, eligible.length);
    assert.equal(group.rows.filter((r) => r.rank).length, board.models.length);
    const changed = new Set();
    for (const { item, passed, passedBy } of group.rows) {
      const m = item[kind];
      const ahead = [],
        behind = [];
      if (m?.change != null) {
        for (const peer of eligible) {
          const now = m.rank - peer.rank;
          const before = m.rank + m.change - (peer.rank + peer.change);
          if (now * before >= 0) continue;
          changed.add(item.id);
          (now < 0 ? ahead : behind).push(peer.id);
        }
      }
      assert.deepEqual(new Set(passed), new Set(ahead));
      assert.deepEqual(new Set(passedBy), new Set(behind));
    }
    assert.equal(group.switched, changed.size);
  }
});
