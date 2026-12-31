import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanLink,
  exportText,
  linkFor,
  parseShared,
  shareQuery,
} from "../lib/share.ts";

const page = "https://example.test/compare";
const pair = ["coding", "vision"];
const plus = "cohere/command%20r%2B";
const effort = "openai/gpt-5.5%20(xhigh%2C%20codex%20harness)";
const ids = [
  plus,
  effort,
  ...Array.from({ length: 60 }, (_, i) => "lab/model%20" + i + "%20(thinking)"),
];
const all = new Map(ids.map((id) => [id, { id }]));

test("the complete address determines when a share moves to the fragment", () => {
  const view = { pair, baseline: "low" };
  const short = linkFor(page, [plus], view);
  const limit = page + "x".repeat(1800 - short.length);
  const at = new URL(linkFor(limit, [plus], view));
  const after = new URL(linkFor(limit + "x", [plus], view));
  assert.equal(at.href.length, 1800);
  assert.equal(at.hash, "");
  assert.equal(after.search, "");
  assert.equal(after.hash, "#" + at.search.slice(1));
  assert.equal(shareQuery(after.href), at.search);
});

test("large shares preserve model IDs, reference and boards without leaking page state", () => {
  for (const baseline of ["low", "", effort]) {
    const view = { pair, baseline };
    const href = linkFor(page + "?private=yes#secret", ids, view);
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, page);
    assert.equal(url.search, "");
    assert.ok(url.hash.startsWith("#models="));
    assert.doesNotMatch(href, /private|secret/);
    assert.deepEqual(parseShared(shareQuery(href), all), {
      ids,
      ...view,
      missing: 0,
    });
    assert.equal(cleanLink(href), page);
  }
  const expired = linkFor(page, ids, { pair, baseline: effort });
  const remaining = new Map(all);
  remaining.delete(effort);
  const parsed = parseShared(shareQuery(expired), remaining);
  assert.deepEqual(parsed.ids, ids.filter((id) => id !== effort));
  assert.equal(parsed.missing, 1);
  assert.equal(parsed.baseline, "");
});

test("legacy queries win and leaving a share preserves unrelated page fields", () => {
  const hash = "#models=lab%2Ftwo&boards=text%2Cmath&ref=low";
  const old = "?models=lab%2Fone&board=code";
  assert.equal(shareQuery(page + old + hash), old);
  assert.equal(shareQuery(page + "?board=code" + hash), "?board=code");
  assert.equal(shareQuery(page + "?lang=en" + hash), "?" + hash.slice(1));
  assert.equal(shareQuery(page + "?x=1#help"), "?x=1");
  assert.equal(shareQuery(page + "#help&models=ignored"), "");
  assert.equal(cleanLink(page + old + hash), page);
  assert.equal(cleanLink(page + "?x=1" + hash + "&tab=a"), page + "?x=1#tab=a");
  assert.equal(
    cleanLink(page + old + "&ref=low&x=1&x=2#help"),
    page + "?x=1&x=2#help",
  );
});

test("same-name entries stay distinct when neither exported board covers them", () => {
  const items = [126, 140].map((rank) => ({
    id: "lab/model/code/2026-12-29/" + rank,
    name: "Model (Harness)",
    organization: "lab",
    ambiguous: true,
    code: { rank },
  }));
  const md = exportText(items, true, undefined, pair);
  const csv = exportText(items, false, undefined, pair);
  for (const m of items) {
    const label = m.name + " · WebDev #" + m.code.rank;
    assert.ok(md.includes(label));
    assert.ok(csv.includes(label));
    assert.ok(csv.includes(m.id));
  }
  assert.doesNotMatch(md, /WebDev score/);
});
