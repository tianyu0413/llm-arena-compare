import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright-core";
import { verifyLocate } from "./browser-locate.mjs";
import { verifyHighlights } from "./browser-highlight.mjs";
import { verifyCalendar } from "./browser-calendar.mjs";
import { verifyChartRotation } from "./browser-rotation.mjs";
import { verifyRates } from "./browser-rates.mjs";
import { verifySticky } from "./browser-sticky.mjs";
import { verifySelection } from "./browser-selection.mjs";
import { verifyLinks } from "./browser-links.mjs";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const folder = process.env.SHOTS;
if (folder) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const key = "llm-arena-compare:";
const errors = [];
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const ready = (page) => page.locator("main .toolbar").waitFor();
const select = (page, name) =>
  page.getByRole("checkbox", { name, exact: true }).click();
const count = async (page, n) =>
  page.waitForFunction(
    (n) => document.querySelectorAll("tr[data-id]").length === n,
    n,
  );
const read = (page, k) =>
  page.evaluate((k) => localStorage.getItem(k), key + k);
const names = (page) =>
  page
    .locator("tr[data-id]")
    .evaluateAll((rows) => rows.map((r) => r.dataset.id));
const path = "**/api/arena";
async function save(page, name) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    name,
  );
  if (folder)
    await page.screenshot({
      path: folder + "/" + name + ".png",
      animations: "disabled",
    });
}
async function start(width = 390, height = 844) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width < 600,
    isMobile: width < 600,
    reducedMotion: "reduce",
    locale: "zh-CN",
  });
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(String(e))));
  return context;
}
async function checkTransfer() {
  const api = base + "/api/arena";
  const first = await fetch(api, { headers: { "Accept-Encoding": "gzip" } });
  assert.equal(first.headers.get("content-encoding"), "gzip");
  assert.match(first.headers.get("vary"), /accept-encoding/i);
  const tag = first.headers.get("etag");
  assert.ok(tag);
  const latest = await first.json();
  const expected = JSON.parse(
    readFileSync(new URL("../data/snapshot.json", import.meta.url), "utf8"),
  );
  assert.ok(
    isDeepStrictEqual(latest, expected),
    "API diverged from the packaged snapshot, including raw score precision",
  );
  for (const kind of ["text", "code"]) {
    const legacy = await (await fetch(api + "/" + kind)).json();
    const board = expected.boards[kind];
    assert.equal(legacy.date, board.date);
    assert.deepEqual(
      legacy.models.map(({ id, rank, score, ci, votes, change }) => [
        id,
        rank,
        score,
        ci,
        votes,
        change,
      ]),
      board.rows.map(([index, ...row]) => [expected.catalog[index].id, ...row]),
    );
  }
  const checked = await fetch(api, { headers: { "If-None-Match": tag } });
  assert.equal(checked.status, 304);
  const plain = await fetch(api, {
    headers: {
      "Accept-Encoding": "gzip;q=0, identity",
      "If-None-Match": 'W/"different"',
    },
  });
  assert.equal(plain.headers.get("content-encoding"), null);
  assert.deepEqual(await plain.json(), latest);
  return latest;
}
async function tabs() {
  const context = await start(1280, 800);
  const a = await context.newPage();
  await a.goto(base);
  await ready(a);
  const b = await context.newPage();
  await b.goto(base);
  await ready(b);
  const initial = await names(a);
  const model = async (row) =>
    a
      .locator("tr[data-id]")
      .nth(row)
      .getByRole("checkbox")
      .getAttribute("aria-label");
  const first = await model(0),
    second = await model(1);
  const remove = async () => {
    await btn(b, "管理 " + first).click();
    await btn(b, "从自选移除").click();
  };
  await btn(a, "示例组合").click();
  await remove();
  await count(a, initial.length - 1);
  await a.locator("dialog[open]").waitFor({ state: "hidden" });
  await a.keyboard.press("/");
  await a.getByRole("searchbox").waitFor();
  await a.keyboard.press("Escape");
  await btn(b, "撤销").click();
  await count(a, initial.length);
  await select(a, first);
  await select(a, second);
  assert.equal(await b.locator("tr[data-id] input:checked").count(), 0);
  await btn(a, "移除所选").click();
  await remove();
  await count(a, initial.length - 1);
  await a.locator("dialog[open]").waitFor({ state: "hidden" });
  await btn(b, "撤销").click();
  await count(a, initial.length);
  assert.equal(
    await a.getByRole("checkbox", { name: first, exact: true }).isChecked(),
    false,
  );
  assert.equal(
    await a.getByRole("checkbox", { name: second, exact: true }).isChecked(),
    true,
  );
  await save(a, "other-tab-edited");
  await btn(a, "已选 1，清除勾选").click();
  // An open two-model comparison cannot silently turn into a full-list view.
  for (const [size, action] of [
    [2, "八榜对比"],
    [1, "看详情"],
  ]) {
    await select(a, first);
    if (size === 2) await select(a, second);
    await btn(a, action).click();
    await a.locator("dialog[open]").waitFor();
    await remove();
    await count(a, initial.length - 1);
    await a.locator("dialog[open]").waitFor({ state: "hidden" });
    await btn(b, "撤销").click();
    await count(a, initial.length);
    assert.equal(
      await a.locator("tr[data-id] input:checked").count(),
      size - 1,
    );
    if (size === 2) await btn(a, "已选 1，清除勾选").click();
  }
  await btn(a, "管理 " + first).click();
  await remove();
  await count(a, initial.length - 1);
  await a.locator("dialog[open]").waitFor({ state: "hidden" });
  await select(a, second);
  await select(b, "全选");
  assert.equal(await a.locator("tr[data-id] input:checked").count(), 1);
  assert.equal(
    await b.locator("tr[data-id] input:checked").count(),
    initial.length - 1,
  );
  await btn(b, "移除所选").click();
  await btn(b, "确认移除").click();
  await a.locator(".new-list").waitFor();
  await btn(b, "撤销").click();
  await count(a, initial.length - 1);
  assert.equal(await a.locator(".bulk").count(), 0);
  await btn(a, "EN").click();
  await btn(b, "Add models").waitFor();
  assert.deepEqual(await names(a), await names(b));
  await context.close();
}
async function dormant(raw) {
  // Test-only projection. Omit an end-of-board ID without modifying the real
  // snapshot on disk. Restore the complete API after changing a preference.
  const reduced = structuredClone(raw);
  const index = reduced.catalog.findIndex((_, i) =>
    Object.values(reduced.boards).every(
      (b) => !b.rows.some((r) => r[0] === i) || b.rows.at(-1)[0] === i,
    ),
  );
  assert.ok(index >= 0);
  const [omitted] = reduced.catalog.splice(index, 1);
  for (const b of Object.values(reduced.boards)) {
    b.rows = b.rows.filter((r) => r[0] !== index);
    b.count = b.rows.length;
    for (const r of b.rows) if (r[0] > index) r[0]--;
  }
  const ids = [
    omitted.id,
    ...reduced.catalog
      .filter((m) => !m.ambiguous)
      .slice(0, 2)
      .map((m) => m.id),
  ];
  const context = await start();
  const page = await context.newPage();
  await page.addInitScript(
    ({ ids, key }) => {
      if (localStorage.getItem(key + "watch.v2") !== null) return;
      localStorage.setItem(key + "watch.v2", JSON.stringify(ids));
      localStorage.setItem(key + "baseline", ids[0]);
      localStorage.setItem(key + "pins", JSON.stringify([ids[0]]));
      localStorage.setItem(key + "colors", JSON.stringify(ids));
    },
    { ids, key },
  );
  await page.route(path, (r) => r.fulfill({ json: reduced }));
  await page.goto(base);
  await ready(page);
  await page.locator(".expired").waitFor();
  assert.deepEqual(await names(page), ids.slice(1));
  await save(page, "awaiting-model");
  await btn(page, "EN").click();
  await btn(page, "Add models").waitFor();
  assert.deepEqual(JSON.parse(await read(page, "watch.v2")), ids);
  assert.equal(await read(page, "baseline"), ids[0]);
  assert.deepEqual(JSON.parse(await read(page, "pins")), [ids[0]]);
  await page.unroute(path);
  // Deliberately hold the next response. A returning user can work from
  // the saved copy while a missing model is being checked against the feed.
  const release = Promise.withResolvers();
  await page.route(path, async (route) => {
    await release.promise;
    await route.fulfill({ json: raw });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const status = page.locator("header [role=status]");
  try {
    await status.waitFor();
    assert.deepEqual(await names(page), ids.slice(1));
    assert.ok(await page.locator(".expired").isDisabled());
    await page.locator("tr[data-id]").first().getByRole("checkbox").check();
  } finally {
    release.resolve();
  }
  await status.waitFor({ state: "hidden" });
  await count(page, ids.length);
  assert.equal(await page.locator("tr[data-id] input:checked").count(), 1);
  assert.equal(
    await page
      .locator("tr[data-id]:has(input:checked)")
      .getAttribute("data-id"),
    ids[1],
  );
  assert.deepEqual(await names(page), ids);
  assert.equal(
    await page.getByLabel("Bar reference", { exact: true }).inputValue(),
    ids[0],
  );
  await save(page, "restored-model");
  await context.close();
}

async function denied() {
  const context = await start(320, 568);
  const page = await context.newPage();
  await page.addInitScript(() => {
    for (const name of ["localStorage", "caches"])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("Test denial", "SecurityError");
        },
      });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new DOMException("Test denial", "NotAllowedError");
        },
      },
    });
  });
  await page.goto(base);
  await ready(page);
  await page.getByText(/存储不可用/).waitFor();
  await save(page, "no-storage");
  await btn(page, "分享对比").click();
  const text = page.getByRole("textbox", { name: "待复制内容" });
  await text.waitFor();
  assert.ok(
    await text.evaluate(
      (e) =>
        document.activeElement === e &&
        e.selectionStart === 0 &&
        e.selectionEnd === e.value.length,
    ),
  );
  assert.match(await text.inputValue(), /models=/);
  await save(page, "manual-copy");
  await page.keyboard.press("Escape");
  await select(page, "全选");
  await btn(page, "导出或移除所选").click();
  await btn(page, "移除所选").click();
  await btn(page, "确认移除").click();
  await page.locator(".new-list").waitFor();
  await context.close();
}
async function failures(raw) {
  const context = await start();
  const page = await context.newPage();
  await page.goto(base);
  await ready(page);
  const before = await names(page);
  await page.waitForFunction(async () =>
    Boolean(await caches.match("/api/arena")),
  );
  const broken = structuredClone(raw);
  broken.boards.math.rows.pop();
  await page.route(path, (r) => r.fulfill({ json: broken }));
  await page.reload();
  await page.getByText(/更新失败/).waitFor();
  assert.deepEqual(await names(page), before);
  await save(page, "invalid-response");
  await page.unroute(path);
  // Test-only corruption: all rows and dates are present, but a score
  // contradicts its published interval. Do not replace the verified copy.
  const inconsistent = structuredClone(raw);
  const row = inconsistent.boards.text.rows[0];
  row[2] = Number(row[3].split("–")[1]) + 1000;
  await page.route(path, (r) => r.fulfill({ json: inconsistent }));
  await page.reload();
  await page.getByText(/更新失败/).waitFor();
  assert.deepEqual(await names(page), before);
  const cached = await page.evaluate(
    async () =>
      (await (await caches.match("/api/arena")).json()).boards.text.rows[0],
  );
  assert.deepEqual(cached, raw.boards.text.rows[0]);
  await save(page, "inconsistent-response");
  await page.unroute(path);
  // A simulated stale replica must not overwrite a fresher local cache.
  const stale = structuredClone(raw);
  const board = stale.boards.text;
  board.date = board.previousDate;
  board.previousDate = board.historySource = null;
  for (const row of board.rows) row[5] = null;
  await page.route(path, (r) => r.fulfill({ json: stale }));
  await btn(page, "重试").click();
  await page.getByText(/保留本机快照/).waitFor();
  assert.equal(
    await page.locator("figure time").first().getAttribute("datetime"),
    raw.boards.text.date,
  );
  await save(page, "older-response");
  await page.unroute(path);
  // Same release, older timestamp (e.g. prices fetched earlier on that day).
  const earlier = {
    ...raw,
    fetchedAt: new Date(Date.parse(raw.fetchedAt) - 1000).toISOString(),
  };
  await page.route(path, (r) => r.fulfill({ json: earlier }));
  await page.reload();
  await page.getByText(/保留本机快照/).waitFor();
  await page.unroute(path);
  // A stale snapshot is still useful during an outage. Retrying clears
  // only the connection error, not the independent age warning.
  await page.clock.setFixedTime(
    new Date(Date.parse(raw.fetchedAt) + 10 * 86_400_000),
  );
  await page.route(path, (r) => r.abort("internetdisconnected"));
  await page.reload();
  const offline = page.getByRole("status").filter({ hasText: /更新失败/ });
  const aged = page.getByText(/榜单已超过 7 天/);
  await offline.waitFor();
  await aged.waitFor();
  await save(page, "offline-stale");
  assert.equal(
    await page.locator("figure time").first().getAttribute("datetime"),
    raw.boards.text.date,
  );
  await page.unroute(path);
  await btn(page, "重试").click();
  await offline.waitFor({ state: "hidden" });
  assert.ok(await aged.isVisible());
  await save(page, "online-stale");
  assert.deepEqual(await names(page), before);
  // If the *only* local copy is inconsistent, wait for a valid response.
  await page.evaluate(async (corrupt) => {
    const cache = await caches.open("llm-arena-compare-v1");
    await cache.put("/api/arena", Response.json(corrupt));
  }, inconsistent);
  await page.route(path, (r) => r.abort("internetdisconnected"));
  await page.reload();
  await page.getByText("暂时无法读取榜单").waitFor();
  assert.deepEqual(await names(page), []);
  await save(page, "inconsistent-cache");
  await page.unroute(path);
  await btn(page, "重试").click();
  await ready(page);
  assert.deepEqual(await names(page), before);
  await save(page, "cache-restored");
  await context.close();
}
// Real scores and IDs, with test-only response versions. A successful retry
// must not reset a session when its origin has denied local preferences.
async function retrySession(raw) {
  const context = await start();
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Test denial", "SecurityError");
      },
    });
  });
  const earlier = {
    ...raw,
    fetchedAt: new Date(Date.parse(raw.fetchedAt) - 1000).toISOString(),
  };
  await page.route(path, (r) => r.fulfill({ json: earlier }));
  await page.goto(base);
  await ready(page);
  await page.unroute(path);
  await page.route(path, (r) =>
    r.fulfill({ status: 503, body: "unavailable" }),
  );
  await page.reload();
  await page.getByText(/更新失败/).waitFor();
  await btn(page, "EN").click();
  await btn(page, "Add models").click();
  await page.locator('.result[aria-pressed="false"]').first().click();
  await page.keyboard.press("Escape");
  const before = await names(page);
  const rows = page.locator("tr[data-id]");
  for (let i = 0; i < 2; i++) await rows.nth(i).getByRole("checkbox").check();
  await page.unroute(path);
  await btn(page, "Retry").click();
  await page.getByText(/Refresh failed/).waitFor({ state: "hidden" });
  await page.getByText(/Storage unavailable/).waitFor();
  assert.deepEqual(await names(page), before);
  assert.equal(await page.locator("tr[data-id] input:checked").count(), 2);
  await save(page, "retry-kept-selection");
  await context.close();
}

try {
  const raw = await checkTransfer();
  console.log("HTTP validators and encoding passed");
  await dormant(raw);
  console.log("Missing favorites and restoration passed");
  await denied();
  console.log("Denied storage and clipboard passed");
  await failures(raw);
  console.log("Invalid, older, and disconnected response recovery passed");
  await retrySession(raw);
  console.log("Retry preserves in-memory settings and selection");
  await verifyCalendar({ browser, base, raw, save });
  console.log("UTC day changes on active and resumed tabs passed");
  await verifyLinks({ browser, base, raw, save });
  console.log("Long shared links and in-tab navigation passed");
  await verifySelection({ browser, base, raw, save });
  console.log(
    "Selection order, fixed actions, long-list profiles and price matrix passed",
  );
  await verifyHighlights({ browser, base, raw, save });
  console.log("Pointer, keyboard and selection highlights passed");
  await verifyLocate({ browser, base, raw, save });
  console.log("On-demand location in independently ordered charts passed");
  await verifyChartRotation({ browser, base, raw, save });
  console.log("Chart rotation and middle-page anchors passed");
  await verifySticky({ browser, base, raw, save });
  console.log("Long-list headers and sorting passed");
  await verifyRates({ browser, base, raw, save });
  console.log("Rate conditions and matrix position passed");
  await tabs();
  console.log("Two-tab edit and selection isolation passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
