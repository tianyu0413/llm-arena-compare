import { test } from "node:test";
import assert from "node:assert/strict";
import {
  loadSettings,
  startExample,
  moved,
  removeModels,
  addModels,
  sorted,
  serialize,
  nextSort,
  replaceBoard,
} from "../lib/preferences.ts";
import { linkFor, parseShared, exportText, asPair } from "../lib/share.ts";
import {
  prefix,
  defaultPair,
  examplesFor,
  legacyPair,
  labels,
  value,
  modelLabel,
  resolveIds,
} from "../lib/watch.ts";
import { modelColors } from "../lib/comparison.ts";
const zh = (s) => s;
const [a, b, c, d] = ["lab/a", "lab/b%20%2B", "lab/c", "lab/d"];
const all = new Map([
  [
    a,
    {
      id: a,
      name: "A",
      text: { rank: 4, score: 1470.24, change: 2 },
      priceInput: "0.5",
      priceOutput: "1",
    },
  ],
  [
    b,
    {
      id: b,
      name: "B +",
      text: { rank: 2, score: 1490.07, change: -1 },
      coding: { score: 1430, rank: 3 },
      priceInput: null,
      priceOutput: null,
    },
  ],
  [
    c,
    {
      id: c,
      name: "C",
      coding: { rank: 2, score: 1450.44 },
      priceInput: "3.1",
      priceOutput: "4",
    },
  ],
  [
    d,
    {
      id: d,
      name: "D",
      text: { rank: 1, score: 1527.83 },
      priceInput: "2",
      priceOutput: "5",
    },
  ],
]);
const load = (entries = {}) =>
  loadSettings(all, (k) => entries[k.substr(prefix.length)] ?? null);
const start = () => load({ "watch.v2": JSON.stringify([a, b, c, d]) });
test("empty, temporarily missing and corrupt storage are distinct", () => {
  assert.deepEqual(load({ "watch.v2": "[]", favorites: '["a"]' }).watch, []);
  const old = load({
    "watch.v2": '["lab/a","lab/old","old-slug"]',
    pins: '["lab/old"]',
    baseline: "lab/old",
  });
  assert.deepEqual(old.watch, [a]);
  assert.deepEqual(old.pins, []);
  assert.equal(old.baseline, "");
  assert.deepEqual(JSON.parse(serialize(old)["watch.v2"]), [a, "lab/old"]);
  const broken = load({
    "watch.v2": "---",
    favorites: '["a",false,3]',
    boards: '["text","text"]',
    language: "?",
    columns: "null",
  });
  assert.deepEqual(broken.watch, [a]);
  assert.equal(broken.language, "zh");
  assert.deepEqual(broken.pair, defaultPair);
});
test("preserve a legacy custom WebDev column and reject unknown board keys", () => {
  const s = load({ columns: '["wv","ts","wrong"]' });
  assert.deepEqual(s.pair, legacyPair);
  assert.equal(labels(zh, s.pair).wv, "WebDev票数");
  assert.deepEqual(s.visible, ["ts", "wv"]);
  assert.equal(asPair(["text", "__proto__"]), undefined);
  assert.deepEqual(replaceBoard(defaultPair, 0, "coding"), ["coding", "text"]);
  assert.deepEqual(replaceBoard(defaultPair, 1, "code"), ["text", "code"]);
});
test("manual movement respects pinned groups and keeps historical color slots", () => {
  const s = { ...start(), pins: [a, c] };
  assert.deepEqual(moved(s, a, 1), [c, b, a, d]);
  assert.equal(moved(s, a, -1), undefined);
  assert.equal(moved(s, b, -1), undefined);
  assert.deepEqual(
    sorted([...all.values()], s.pins, s.pair).map((m) => m.id),
    [a, c, b, d],
  );
  const before = modelColors(s.colors);
  const changed = removeModels(s, [a, b]);
  assert.equal(changed.baseline, "low");
  assert.deepEqual(changed.pins, [c]);
  const after = load(serialize(addModels(changed, [b, b])));
  assert.deepEqual(after.watch, [c, d, b]);
  assert.deepEqual(modelColors(after.colors), before);
});
test("sort in both directions with missing values last, then restore manual order", () => {
  const items = [...all.values()];
  const price = nextSort("priceInput");
  assert.deepEqual(
    sorted(items, [], defaultPair, price).map((m) => m.id),
    [a, d, c, b],
  );
  const reverse = nextSort("priceInput", price);
  assert.deepEqual(
    sorted(items, [], defaultPair, reverse).map((m) => m.id),
    [c, d, a, b],
  );
  assert.equal(nextSort("priceInput", reverse), undefined);
  assert.deepEqual(
    sorted(items, [], defaultPair, nextSort("ws")).map((m) => m.id),
    [c, b, a, d],
  );
  assert.deepEqual(
    sorted(items, [], defaultPair, nextSort("tr")).map((m) => m.id),
    [d, b, a, c],
  );
});
test("share only requested IDs and their view, preserving encoded punctuation and excluding private URL fields", () => {
  const view = { pair: ["coding", "math"], baseline: b };
  const url = new URL(
    linkFor(
      "https://example.test/compare?private=secret#private",
      [a, b],
      view,
    ),
  );
  assert.ok(!url.href.includes("private"));
  assert.equal(url.pathname, "/compare");
  assert.deepEqual(parseShared(url.search, all), {
    ids: [a, b],
    missing: 0,
    ...view,
  });
  const old = parseShared("?board=code&models=expired," + a, all);
  assert.deepEqual(old.pair, legacyPair);
  assert.equal(old.missing, 1);
  assert.equal(
    parseShared("?models=lab/a&boards=text,text&ref=lab/d", all).baseline,
    "",
  );
  assert.equal(parseShared("?board=text", all), undefined);
});
test("a catalog conflict can be shared by exact ID but cannot silently match a legacy slug", () => {
  const special = {
    id: "org/test/code",
    name: "Test",
    ambiguous: true,
    code: { rank: 43 },
  };
  const cats = new Map([[special.id, special]]);
  assert.equal(modelLabel(special, zh), "Test · WebDev #43");
  assert.deepEqual(resolveIds(cats, ["test"]), []);
  assert.deepEqual(resolveIds(cats, [special.id]), [special.id]);
});
test("CSV quotes formula-like text while preserving numeric movement, Markdown delimits only requested boards", () => {
  const model = {
    ...all.get(b),
    name: ' =X("a")|\\Y',
    organization: "@provider",
  };
  const csv = exportText([model], false, undefined, defaultPair);
  assert.match(csv, /"' =X\(""a""\)/);
  assert.match(csv, /"'@provider"/);
  assert.ok(csv.includes('"-1"'));
  assert.match(csv, /Coding score/);
  assert.doesNotMatch(csv, /WebDev score/);
  const md = exportText([model], true, undefined, defaultPair);
  assert.match(md, /\\\|\\\\Y/);
  assert.match(md, /CC BY 4.0/);
  assert.match(md, /—/);
});

test("sample lists require coverage and cannot replace personal or legacy watchlists", () => {
  const ids = [
    "openai/gpt-5.5",
    "anthropic/claude%20opus%204.8",
    "google/gemini%203.1%20pro%20preview",
    "anthropic/claude%20opus%204.7",
    "zai/glm-5.3-flash",
    "minimax/minimax-m4",
  ];
  const demo = new Map(
    ids.map((id, i) => [
      id,
      {
        id,
        name: "model" + i,
        text: {},
        coding: i === 2 ? undefined : {},
        code: i < 3 ? undefined : {},
      },
    ]),
  );
  const load = (entries = {}) =>
    loadSettings(demo, (k) =>
      k.startsWith(prefix) ? (entries[k.slice(prefix.length)] ?? null) : null,
    );
  const [first, dev] = examplesFor(demo);
  assert.deepEqual(first.ids, ids.slice(0, 2));
  assert.deepEqual(dev.ids, ids.slice(3));
  assert.equal(load().example, true);
  const next = startExample(load(), dev.ids, dev.pair);
  assert.deepEqual(next.watch, dev.ids);
  assert.deepEqual(next.pair, ["coding", "code"]);
  assert.equal(load(serialize(next)).example, true);
  assert.equal(next.baseline, "low");
  const cleared = removeModels(next, next.watch);
  assert.deepEqual(load(serialize(cleared)).watch, []);
  assert.equal(load(serialize(cleared)).example, false);
  for (const saved of [
    load({ "watch.v2": JSON.stringify(first.ids) }),
    load({ favorites: '["model0"]' }),
    load({ "watch.v2": JSON.stringify(ids), example: "true" }),
    addModels(next, [ids[0]]),
    removeModels(next, [ids[4]]),
  ]) {
    assert.equal(saved.example, false);
    assert.deepEqual(startExample(saved, dev.ids, dev.pair), saved);
  }
});

test("CSV distinguishes base rates, strict thresholds and overnight UTC overrides", () => {
  const csv = exportText(
    [
      {
        ...all.get(a),
        priceTiers: [
          { minPromptTokens: 100, priceInput: "1", priceOutput: "2" },
        ],
      },
      {
        ...all.get(b),
        timeRates: [
          {
            utcStart: "15:00",
            utcEnd: "01:00",
            priceInput: "0.075",
            priceOutput: "0.3",
          },
        ],
      },
    ],
    false,
  );
  assert.match(csv, /Base input USD/);
  assert.match(csv, /Route context tokens/);
  assert.ok(csv.includes("Prompt > 100 tokens 1 / 2"));
  assert.ok(csv.includes("UTC [15:00, 01:00) 0.075 / 0.3"));
});

test("Markdown rounds the same way as the chart, CSV keeps original precision", () => {
  const m = { ...all.get(a), text: { rank: 1, score: 1470.05, change: 1 } };
  assert.match(exportText([m], true), /1470\.1/);
  assert.match(exportText([m], false), /1470\.05/);
});

test("new local defaults and shares keep low, high and explicit references distinct", () => {
  assert.equal(start().baseline, "low");
  assert.equal(load(serialize({ ...start(), baseline: "" })).baseline, "");
  assert.equal(load(serialize({ ...start(), baseline: a })).baseline, a);
  assert.equal(removeModels({ ...start(), baseline: b }, [b]).baseline, "low");
  const page = "https://example.com/";
  for (const baseline of ["low", "", b]) {
    const url = new URL(linkFor(page, [a, b], { pair: defaultPair, baseline }));
    assert.equal(parseShared(url.search, all).baseline, baseline);
  }
  assert.equal(parseShared("?board=code&models=lab/a,lab/b", all).baseline, "");
});

test("Agent sessions follow the active board in columns, links and exports", () => {
  const model = {
    ...all.get(a),
    agent: { rank: 1, score: 1250.22, votes: null, sessions: 5678 },
  };
  for (const pair of [["agent", "coding"], ["text", "agent"]]) {
    const column = pair[0] === "agent" ? "tv" : "wv";
    assert.equal(labels(zh, pair)[column], "Agent 会话数");
    assert.equal(value(model, column, pair), 5678);
    const link = linkFor("https://example.org/", [a, b], { pair, baseline: a });
    assert.deepEqual(parseShared(new URL(link).search, all).pair, pair);
    const csv = exportText([model], false, undefined, pair);
    assert.match(csv, /Agent capability sessions/);
    assert.doesNotMatch(csv, /Agent capability votes/);
    assert.match(csv, /"5678"/);
    assert.match(exportText([model], true, undefined, pair), /1250\.2/);
  }
});
