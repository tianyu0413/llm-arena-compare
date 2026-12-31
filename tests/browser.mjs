import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const folder = process.env.SHOTS;
if (folder) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  headless: true,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    colorScheme: "light",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 100));
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const check = (name) =>
    page.getByRole("checkbox", { name, exact: true }).click();
  const rows = page.locator("main tbody tr");
  const ready = () => page.locator("h1").waitFor();
  const store = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("llm-arena-compare:watch.v2")),
    );
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    if (folder)
      await page.screenshot({
        path: folder + "/" + name + ".png",
        fullPage: true,
        animations: "disabled",
      });
  }
  const gaps = [];
  for (const key of ["text", "code"]) {
    const r = await page.request.get(base + "/api/arena/" + key);
    assert.equal(r.status(), 200);
    const b = await r.json();
    console.log(
      key,
      b.date,
      b.previousDate,
      b.models.length,
      b.models.filter((m) => m.priceInput && m.priceOutput).length,
    );
    assert.ok(b.models.length > 100);
    const score = (name) => b.models.find((m) => m.name === name).score;
    gaps.push((score("Claude Opus 4.6") - score("GPT-5.4")).toFixed(1));
  }
  await page.goto(base);
  await ready();
  console.log(
    "rows",
    await rows.count(),
    await page
      .locator(".sheet")
      .evaluate((x) => [x.scrollWidth, x.clientWidth]),
  );
  const home = page.locator("main figure");
  const bars = async (area) =>
    area.locator("[data-model]").evaluateAll((nodes) =>
      nodes.map((el) => ({
        id: el.dataset.model,
        color: el.firstElementChild.firstElementChild.style.backgroundColor,
        height:
          el.firstElementChild.firstElementChild.getBoundingClientRect().height,
      })),
    );
  const textBars = await bars(home.first());
  const webBars = await bars(home.last());
  assert.equal(await home.count(), 2);
  assert.equal(textBars.length, 8);
  assert.equal(new Set(textBars.map((x) => x.color)).size, 8);
  for (const list of [textBars, webBars]) {
    assert.ok(
      list.every(
        (bar, index) =>
          bar.height > 0 && (!index || bar.height <= list[index - 1].height),
      ),
    );
    for (const bar of list)
      assert.equal(textBars.find((x) => x.id === bar.id).color, bar.color);
  }
  assert.doesNotMatch(await page.locator("main").innerText(), /置信区间/);
  await shot("desktop");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("html.dark").waitFor();
  await page.emulateMedia({ colorScheme: "light" });
  await page.locator("html:not(.dark)").waitFor();
  await click("添加模型");
  const search = page.getByRole("searchbox");
  await search.fill("claude");
  await shot("add");
  await search.fill("深度求索");
  assert.ok((await page.locator(".results button").count()) > 1);
  for (let i = 0; i < 4; i++)
    await page
      .locator(".results button")
      .filter({ hasText: "添加" })
      .first()
      .click();
  await click("完成");
  assert.ok((await rows.count()) > 10);
  await page.reload();
  await ready();
  assert.ok((await rows.count()) > 10);
  await click("文本排名");
  assert.equal(await page.locator("[aria-sort=ascending]").count(), 1);
  await click("文本排名");
  await click("文本排名");
  await click("管理 Kimi K2.6");
  await click("置顶");
  assert.match(await rows.first().innerText(), /Kimi/);
  await click("管理 Kimi K2.6");
  await click("取消置顶");
  await click("管理 Kimi K2.6");
  await click("上移");
  assert.match(await rows.nth(4).innerText(), /Kimi/);
  await click("显示列");
  await check("文本票数");
  await page.keyboard.press("Escape");
  await page.reload();
  await ready();
  await button("文本票数").waitFor();
  await check("GPT-5.4");
  await check("Claude Opus 4.6");
  const chosen = await bars(home.first());
  assert.equal(chosen.length, 2);
  for (const bar of chosen)
    assert.equal(bar.color, textBars.find((x) => x.id === bar.id).color);
  await click("对比");
  const chart = page.locator("dialog figure");
  assert.equal(await chart.count(), 2);
  assert.ok((await chart.first().innerText()).includes("−" + gaps[0]));
  assert.ok((await chart.last().innerText()).includes("−" + gaps[1]));
  assert.deepEqual(
    (await bars(chart.first())).map((x) => x.color),
    chosen.map((x) => x.color),
  );
  await shot("compare");
  const baseline = page.locator("dialog select");
  await baseline.selectOption({ label: "GPT-5.4" });
  assert.ok((await chart.first().innerText()).includes("+" + gaps[0]));
  assert.ok((await chart.last().innerText()).includes("+" + gaps[1]));
  await page.locator("dialog summary").click();
  await page.locator("dialog table").waitFor();
  assert.equal(await page.locator("dialog tbody tr").count(), 2);
  await page.keyboard.press("Escape");
  const download = page.waitForEvent("download");
  await click("CSV");
  const file = await download;
  assert.equal(file.suggestedFilename(), "arena.csv");
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await click("Markdown");
  assert.match(await clipboard(), /GPT-5.4/);
  await click("分享");
  const link = await clipboard();
  assert.match(link, /models=/);
  const before = await store();
  await page.goto(link);
  await page.locator("dialog").waitFor();
  await chart.first().waitFor();
  assert.equal(await page.locator("dialog tbody tr").count(), 2);
  assert.deepEqual(await store(), before);
  await page.keyboard.press("Escape");
  await check("全选");
  await click("移除");
  await click("确认移除");
  await page.reload();
  await ready();
  assert.equal(await rows.count(), 0);
  await click("添加推荐组合");
  await click("显示列");
  await click("恢复默认");
  await page.keyboard.press("Escape");
  await click("外观");
  await click("深色");
  await shot("dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await rows.first().locator(".row-name").click();
  await shot("mobile-dark");
  await check("GPT-5.4");
  await check("Claude Opus 4.6");
  await click("对比");
  await chart.first().waitFor();
  await shot("compare-mobile-dark");
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await page.keyboard.press("Escape");
  await click("已选 2");
  await click("外观");
  await click("浅色");
  await rows.first().locator(".row-name").click();
  await shot("mobile");
  await click("GPT-5.4");
  assert.equal(await home.locator('[data-muted="false"]').count(), 2);
  await click("GPT-5.4");
  assert.equal(await home.locator('[data-muted="true"]').count(), 0);
  await page.getByLabel("排序", { exact: true }).selectOption("tr");
  await click("反转排序");
  await page.getByLabel("排序", { exact: true }).selectOption("");
  await page.setViewportSize({ width: 320, height: 700 });
  await shot("narrow");
  await click("EN");
  await button("Add models").waitFor();
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      "arena-model-compare:favorites",
      JSON.stringify(["claude-opus-4-6", "expired-id"]),
    );
  });
  await page.goto(base + "/?board=code&models=gpt-5-4,expired");
  await page.locator("dialog").waitFor();
  await chart.first().waitFor();
  assert.equal(await rows.count(), 1);
  assert.match(await rows.innerText(), /Claude/);
  assert.match(await page.locator("dialog").innerText(), /GPT-5.4/);
  await page.route("**/api/arena/text", (r) =>
    r.fulfill({ status: 502, body: "{}" }),
  );
  await page.goto(base);
  await button("重试").waitFor();
  await page.unroute("**/api/arena/text");
  await click("重试");
  await ready();
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
