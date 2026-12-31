import { test } from "node:test";
import assert from "node:assert/strict";
import { exportText } from "../lib/share.ts";
import { build } from "../scripts/source.mjs";
import { catalog, resolveIds, restore, prefix } from "../lib/watch.ts";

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
