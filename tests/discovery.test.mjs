import { test } from "node:test";
import assert from "node:assert/strict";
import {
  indexCatalog,
  discover,
  exactMatch,
  resultMetric,
} from "../lib/discovery.ts";
import { catalog } from "../lib/watch.ts";
import { decodeSnapshot } from "../lib/arena.ts";
import raw from "../data/snapshot.json" with { type: "json" };
const pair = ["text", "coding"];
const closed = decodeSnapshot(raw);
const candidates = catalog(closed);
const index = indexCatalog(candidates);
const search = (query, filters = {}) =>
  discover(index, { order: "text", pair, query, ...filters });

test("mix Chinese aliases, punctuation and case without renaming the model", () => {
  for (const [q, org] of [
    ["通义千问3.8", "alibaba"],
    ["深度求索 V4", "deepseek"],
    ["小米MiMo", "xiaomi"],
    ["智谱", "zai"],
    ["月之暗面", "moonshot"],
    ["文心", "baidu"],
    ["混元", "tencent"],
  ]) {
    const result = search(q);
    assert.ok(
      result.some((m) => m.organization === org),
      q,
    );
    assert.ok(
      result.every((m) => m.organization === org),
      q,
    );
  }
  assert.deepEqual(search("ＧＰＴ－５．５"), search("GPT-5.5"));
  assert.equal(search("deepseek‑v4‑pro")[0].name, "DeepSeek-V4-Pro");
  assert.equal(search("Command R＋")[0].name, "Command R+");
  assert.equal(search("Command R")[0].name, "Command R");
  assert.ok(search("Command R").every((m) => m.name.includes("Command R")));
  assert.equal(search("unknown-vendor-791375").length, 0);
});
test("effort and execution variants are discoverable and priced independently", () => {
  const regular = search("GPT-5.5"),
    high = search("GPT 5.5 High"),
    xHigh = search("GPT 5.5 xHigh");
  assert.equal(regular[0].name, "GPT-5.5");
  assert.ok(high.length && xHigh.length);
  assert.ok(high.every((m) => !xHigh.includes(m)));
  assert.ok(
    search("MiMo-V2-Flash thinking").every(
      (m) => !/non-thinking/i.test(m.name),
    ),
  );
  const q = search("Qwen3.8-27B");
  assert.ok(q.length >= 2 && q.every((x) => x.ambiguous));
  assert.equal(q.length, new Set(q.map((m) => m.id)).size);
  assert.equal(search("Qwen3.8-27B", { priced: true }).length, 0);
});

test("joined family aliases find versions, without becoming exact names", () => {
  for (const [joined, spaced, first] of [
    ["ChatGPT5.5", "chatgpt 5.5", "GPT-5.5"],
    ["ＣｈａｔＧＰＴ－５．５", "ChatGPT 5.5", "GPT-5.5"],
    ["Claude4.8", "Claude 4.8", "Claude Opus 4.8"],
    ["Kimi2.6", "Kimi 2.6", "Kimi K2.6"],
    ["MiMo2.6", "MiMo 2.6", "MiMo-V2.6-Pro"],
    ["小米MiMo2.6", "小米 2.6", "MiMo-V2.6-Pro"],
  ]) {
    const items = search(joined);
    assert.deepEqual(items, search(spaced), joined);
    assert.ok(
      items.some((m) => m.name === first),
      joined,
    );
    assert.equal(exactMatch(index, joined), undefined);
  }
  assert.equal(search("ChatGPT5.5")[0].name, "GPT-5.5");
  assert.equal(search("Claude4.8")[0].name, "Claude Opus 4.8");
  const base = search("GPT-5.5")[0];
  assert.equal(exactMatch(index, " ＧＰＴ‑５．５ "), base);
  assert.notEqual(exactMatch(index, "GPT-5.5 (High)"), base);
  assert.equal(exactMatch(index, "GPT5.5"), undefined);
});

test("numbers stay separate from parameter sizes, dates and other versions", () => {
  const gemini = search("谷歌3.1");
  assert.ok(gemini.length);
  assert.ok(gemini.every((m) => m.name.includes("3.1")));
  assert.ok(search("Gemma 31B").some((m) => m.name === "Gemma 4 31B"));
  const opus = search("Claude Opus 5 High");
  assert.ok(opus.length);
  assert.ok(opus.every((m) => m.name.startsWith("Claude Opus 5")));
  assert.ok(search("Grok 4.20").length);
  assert.ok(!search("Grok 4.2").some((m) => m.name.includes("4.20")));
  assert.ok(
    search("Grok 4 Fast Reasoning").every(
      (m) => !/non-reasoning/i.test(m.name),
    ),
  );
});

test("short codes and plus signs stay attached to the right model", () => {
  for (const q of ["o3", "R1"]) {
    const rows = search(q);
    assert.ok(rows.length);
    assert.ok(
      rows.every((m) => m.name.toLowerCase().includes(q.toLowerCase())),
    );
  }
  assert.ok(search("Command R 08-2024").every((m) => !m.name.includes("+")));
  assert.ok(search("Command R+").every((m) => m.name.includes("+")));
  // Test-only names, including a deliberately higher-ranked suffix variant.
  const entries = ["o3-pro", "o3", "o30", "Nano-30B"].map((name, rank) => [
    name,
    { id: name, name, organization: "test", text: { rank: rank + 1 } },
  ]);
  const fixture = indexCatalog(new Map(entries));
  const names = (query) =>
    discover(fixture, { query, order: "text", pair }).map((m) => m.name);
  assert.deepEqual(names("o3"), ["o3", "o3-pro"]);
  assert.deepEqual(names("o3-pro"), ["o3-pro"]);
  assert.deepEqual(names("o3 pro"), ["o3-pro"]);
});
test("coverage and price filters intersect without hiding records from the catalog", () => {
  for (const pair of [
    ["text", "coding"],
    ["coding", "code"],
    ["chinese", "vision"],
  ]) {
    const matches = search("", {
      pair,
      both: true,
      priced: true,
      order: "priceInput",
    });
    const expected = [...candidates.values()].filter(
      (m) => m.priceInput && m.priceOutput && pair.every((k) => m[k]),
    );
    assert.deepEqual(new Set(matches), new Set(expected));
    for (let i = 1; i < matches.length; i++)
      assert.ok(
        Number(matches[i - 1].priceInput) <= Number(matches[i].priceInput),
      );
  }
  const list = search("", { order: "context" });
  assert.equal(list.length, candidates.size);
  assert.equal(
    Number(list[0].context),
    Math.max(...list.map((m) => Number(m.context))),
  );
  assert.equal(list.at(-1).context, null);
});

test("all distinct complete names resolve first and every duplicate stays available", () => {
  for (const item of candidates.values()) {
    const list = search(item.name);
    assert.equal(
      exactMatch(index, item.name),
      item.ambiguous ? undefined : item,
      item.name,
    );
    if (!item.ambiguous) assert.equal(list[0]?.id, item.id, item.name);
    else
      assert.ok(
        list.some((m) => m.id === item.id),
        item.name,
      );
    if (item.router) {
      assert.equal(exactMatch(index, item.router.toUpperCase()), item);
      assert.equal(search(item.router)[0]?.id, item.id, item.router);
    }
  }
});

test("quick add needs an exact unique edition even when filters hide alternatives", () => {
  // Fixtures intentionally include a same-name collision across providers.
  const high = {
    id: "a/high",
    name: "Test 7 Mini (High)",
    organization: "a",
    router: "a/test-7-high",
  };
  const preview = {
    id: "a/preview",
    name: "Test 7 Preview",
    organization: "a",
  };
  const other = { ...high, id: "b/high", organization: "b", router: null };
  const alone = indexCatalog(
    new Map([
      [high.id, high],
      [preview.id, preview],
    ]),
  );
  assert.equal(exactMatch(alone, "Test 7 Mini"), undefined);
  assert.equal(exactMatch(alone, "Test 7"), undefined);
  assert.equal(exactMatch(alone, high.name), high);
  const withCollision = indexCatalog(
    new Map([
      [high.id, high],
      [other.id, other],
    ]),
  );
  assert.equal(exactMatch(withCollision, high.name), undefined);
  assert.equal(exactMatch(withCollision, high.router), high);
  assert.equal(exactMatch(withCollision, "   "), undefined);
  assert.equal(
    exactMatch(
      indexCatalog(new Map([[high.id, { ...high, ambiguous: true }]])),
      high.name,
    ),
    undefined,
  );
});

test("digits in a provider label do not select versions or neighboring brands", () => {
  for (const [label, provider] of [
    ["AI2", "allenai"],
    ["01.AI", "zeroone-ai"],
  ]) {
    const expected = [...candidates.values()].filter(
      (m) => m.organization === provider,
    );
    assert.ok(expected.length);
    assert.deepEqual(new Set(search(label)), new Set(expected));
    assert.equal(exactMatch(index, label), undefined);
  }
  assert.deepEqual(search("01AI"), search("01.AI"));
  assert.deepEqual(search("AI-2"), search("AI2"));
  assert.deepEqual(search("ＡＩ２ 3.1"), search("AllenAI 3.1"));
  assert.deepEqual(search("01.ai 1.5"), search("零一万物 1.5"));
  for (const q of ["AI21", "AI2 3.1", "01.AI 1.5"])
    assert.ok(search(q).length, q);
  assert.ok(search("AI21").every((m) => m.organization === "ai21-labs"));
  assert.ok(search("AI2 3.1").every((m) => m.name.includes("3.1")));
  assert.ok(search("01.AI 1.5").every((m) => m.name.includes("1.5")));
  assert.equal(search("AI2 9.98765").length, 0);
});

test("search distinguishes missing fields, base prices and separate conditions", () => {
  const zh = (s) => s,
    en = (_, s) => s;
  const item = {
    priceInput: null,
    priceOutput: null,
    context: "12345",
    timeRates: [
      { utcStart: "01:00", utcEnd: "06:00", priceInput: "1", priceOutput: "2" },
    ],
  };
  assert.deepEqual(resultMetric(item, "priceInput", zh), {
    value: "—",
    description: "暂无基础价，另有分时价格",
  });
  assert.deepEqual(resultMetric(item, "context", en), {
    value: "12,345",
    description: "Context limit 12,345 tokens",
  });
  for (const output of [true, false]) {
    const side = output ? { priceOutput: "3" } : { priceInput: "1" };
    const result = resultMetric({ ...item, ...side }, "coding", en);
    assert.equal(result.value, output ? "— / $3" : "$1 / —");
    assert.match(
      result.description,
      output ? /input unavailable/ : /output unavailable/,
    );
    assert.match(result.description, /USD per million tokens/);
  }
  const mixed = {
    ...item,
    priceTiers: [{ minPromptTokens: 100, priceInput: "1", priceOutput: "3" }],
  };
  assert.match(
    resultMetric(mixed, "text", en).description,
    /Tiered and time-based/,
  );
});
