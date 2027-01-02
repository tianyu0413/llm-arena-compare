import { trackPageErrors } from "./browser-errors.mjs";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { verifyOverview } from "./browser-overview.mjs";
import { verifyCharts } from "./browser-charts.mjs";
import { verifyComparisonLayout } from "./browser-layout.mjs";
import { verifyMovements } from "./browser-movements.mjs";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const folder = process.env.SHOTS;
if (folder) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  headless: true,
});
const key = "llm-arena-compare:";
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  await trackPageErrors(page, errors);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const check = (name) =>
    page.getByRole("checkbox", { name, exact: true }).click();
  const rows = page.locator("tbody tr[data-id]");
  const row = (id) => page.locator('tr[data-id="' + id + '"]');
  const ready = () => page.locator("main .toolbar").waitFor();
  const figures = page.locator("main figure");
  const stored = (k) => page.evaluate((k) => localStorage.getItem(k), key + k);
  const watch = async () => JSON.parse(await stored("watch.v2"));
  const ids = () => rows.evaluateAll((els) => els.map((el) => el.dataset.id));
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const dismiss = () => page.keyboard.press("Escape");
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " document overflow",
    );
    if (folder)
      await page.screenshot({
        path: folder + "/" + name + ".png",
        // Chromium can transiently resize to 1px to capture a full page.
        // A native modal only exists inside the viewport.
        fullPage: !(await page.locator("dialog[open]").count()),
        animations: "disabled",
      });
  }
  const response = await page.request.get(base + "/api/arena");
  assert.equal(response.status(), 200);
  const raw = await response.json();
  const names = new Map(raw.catalog.map((m) => [m.id, m.name]));
  for (const k of ["text", "code"]) {
    const r = await page.request.get(base + "/api/arena/" + k);
    const b = await r.json();
    assert.equal(b.models.length, raw.boards[k].count);
    assert.equal(b.config, k === "text" ? "text_style_control" : "webdev");
    assert.equal(b.date, raw.boards[k].date);
  }
  async function series() {
    return figures.evaluateAll((els) =>
      els.map((e) => ({
        board: e.dataset.board,
        bars: [...e.querySelectorAll("[data-model]")].map((b) => {
          const rect = b
            .querySelector("[data-direction]")
            .getBoundingClientRect();
          return {
            id: b.dataset.model,
            color: b.querySelector("[data-direction]").style.backgroundColor,
            origin: b
              .querySelector("[data-direction]")
              .nextElementSibling.getBoundingClientRect().top,
            height: rect.height,
            anchor: b.dataset.anchor === "true",
            name: b.ariaLabel,
          };
        }),
      })),
    );
  }
  await page.goto(base);
  await ready();
  const saved = await watch();
  assert.ok(saved.length >= 4);
  assert.deepEqual(saved, await ids());
  const initial = await series();
  assert.deepEqual(
    initial.map((s) => s.board),
    ["text", "coding"],
  );
  const colors = new Map(initial[0].bars.map((b) => [b.id, b.color]));
  assert.equal(new Set(colors.values()).size, initial[0].bars.length);
  for (const { board, bars } of initial) {
    assert.ok(bars.length >= 2);
    const published = new Map(
      raw.boards[board].rows.map(([i, , score]) => [
        raw.catalog[i].id,
        Math.round(score * 10),
      ]),
    );
    const baseline = bars.find((b) => b.anchor).id;
    for (const b of bars) {
      assert.equal(b.color, colors.get(b.id));
      assert.ok(Math.abs(b.origin - bars[0].origin) < 1, "bars share an axis");
      const gap = published.get(b.id) - published.get(baseline);
      if (gap) {
        assert.ok(
          b.name.includes(
            (gap < 0 ? "−" : "+") + (Math.abs(gap) / 10).toFixed(1),
          ),
          b.name,
        );
        assert.ok(b.height > 0);
      }
    }
  }
  assert.doesNotMatch(await page.locator("main").innerText(), /置信区间/);
  await shot("desktop");
  await verifyMovements({
    page,
    base,
    raw,
    saved,
    click,
    check,
    shot,
    names,
    watch,
  });
  await verifyOverview({
    page,
    raw,
    click,
    shot,
    dismiss,
    saved,
    check,
    names,
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("html.dark").waitFor();
  await shot("dark");
  await page.emulateMedia({ colorScheme: "light" });
  const baseRef = page.getByLabel("柱高基准", { exact: true });
  await baseRef.selectOption(saved[2]);
  await page.reload();
  await ready();
  assert.equal(await baseRef.inputValue(), saved[2]);
  await click("编程问答");
  const agent = page.locator('[data-board-option="agent"]');
  const listed = raw.boards.agent.rows.filter(([i]) =>
    saved.includes(raw.catalog[i].id),
  );
  assert.ok(
    (await agent.innerText()).includes(listed.length + " / " + saved.length),
  );
  await agent.click();
  await page.reload();
  await ready();
  assert.equal(await figures.last().getAttribute("data-board"), "agent");
  await shot("agent");
  await click("Agent 能力");
  await page.locator('[data-board-option="chinese"]').click();
  assert.equal(await figures.last().getAttribute("data-board"), "chinese");
  await click("示例组合");
  assert.equal(
    await page.locator("dialog [data-sample][aria-pressed=true]").count(),
    0,
  );
  await dismiss();
  await page.reload();
  await ready();
  assert.equal(await figures.last().getAttribute("data-board"), "chinese");
  await click("中文对话");
  await page.locator('[data-board-option="coding"]').click();
  await page.keyboard.press("/");
  const search = page.getByRole("searchbox");
  await search.waitFor();
  assert.equal(
    await search.evaluate((e) => document.activeElement === e),
    true,
  );
  const results = page.locator(".results .result");
  await results.last().focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(
    await button("显示更多").evaluate((e) => e === document.activeElement),
    true,
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.activeElement === document.querySelectorAll(".result")[30],
  );
  for (const [alias, vendor] of [
    ["AI2", "allenai"],
    ["01.AI", "zeroone-ai"],
  ]) {
    await search.fill(alias);
    const expected = raw.catalog
      .filter((m) => m.organization === vendor)
      .map((m) => m.id);
    const shown = await results.evaluateAll((rows) =>
      rows.map((row) => row.dataset.result),
    );
    assert.deepEqual(new Set(shown), new Set(expected));
    if (alias === "AI2") await shot("numeric-vendor");
  }
  // A partial name may refer to only one available effort or preview.
  // Inspect the candidate before saving it, even when there is only one.
  for (const query of ["ChatGPT5.5", "GPT-5.4 Mini", "Qwen3.8-27B"]) {
    await search.fill(query);
    if (query === "GPT-5.4 Mini") {
      assert.equal(await results.count(), 1);
      assert.match(await results.first().innerText(), /\(High\)/i);
    } else assert.ok((await results.count()) > 1);
    await search.press("Enter");
    assert.ok(
      await results.first().evaluate((b) => b === document.activeElement),
    );
    assert.deepEqual(await watch(), saved);
    if (query === "GPT-5.4 Mini") {
      await shot("confirm-edition");
      const id = await results.first().getAttribute("data-result");
      await page.keyboard.press("Enter");
      await page.locator('.result[aria-pressed="true"]').first().waitFor();
      assert.ok((await watch()).includes(id));
      await page.keyboard.press("Enter");
      await page.locator('.result[aria-pressed="false"]').first().waitFor();
      assert.deepEqual(await watch(), saved);
    }
    await page.keyboard.press("ArrowUp");
    assert.ok(await search.evaluate((b) => b === document.activeElement));
  }
  const precise = raw.catalog.find(
    (m) =>
      !m.ambiguous && !saved.includes(m.id) && /GLM-5\.3-Flash$/i.test(m.name),
  );
  assert.ok(precise);
  await search.fill(precise.name);
  await search.press("Enter");
  await page
    .locator('[data-result="' + precise.id + '"][aria-pressed="true"]')
    .waitFor();
  await page.locator('[data-result="' + precise.id + '"]').click();
  assert.deepEqual(await watch(), saved);
  await search.fill("GPT-5.5");
  assert.equal(
    await results.first().getAttribute("data-result"),
    "openai/gpt-5.5",
  );
  const resultDescription = async (id) =>
    page
      .locator('[data-result="' + id + '"]')
      .evaluate(
        (button) =>
          document.getElementById(button.getAttribute("aria-describedby"))
            .textContent,
      );
  const basic = "openai/gpt-5.5";
  const high = "openai/gpt-5.5%20(high)";
  assert.match(
    await resultDescription(basic),
    /基础输入价 .*输出价 .*美元 .*百万 Token.*另有分档/,
  );
  assert.match(await resultDescription(high), /暂无报价/);
  const by = page.getByRole("combobox", { name: "结果排序" });
  await by.selectOption("context");
  assert.match(await resultDescription(basic), /上下文上限 [\d,]+ Token/);
  assert.match(await resultDescription(high), /暂无可核实的上下文/);
  await by.selectOption("code");
  assert.match(await resultDescription(basic), /WebDev 未上榜/);
  await by.selectOption("text");
  await check("有报价");
  await check("双榜都有");
  assert.ok((await results.count()) >= 1);
  await search.fill("does-not-match-990121");
  await click("清除筛选条件");
  assert.equal(await search.inputValue(), "does-not-match-990121");
  await search.fill("深度求索");
  await shot("add");
  assert.ok((await page.locator(".results .result").count()) > 1);
  for (let i = 0; i < 6; i++)
    await page.locator('.result[aria-pressed="false"]').first().click();
  await click("完成");
  assert.ok((await rows.count()) > 10);
  await page.reload();
  await ready();
  assert.ok((await rows.count()) > 10);
  await click("文本排名");
  assert.equal(await page.locator('[aria-sort="ascending"]').count(), 1);
  await click("文本排名");
  await click("文本排名");
  const manager = "管理 " + names.get(saved[3]);
  await click(manager);
  await click("置顶");
  assert.equal((await ids())[0], saved[3]);
  await click(manager);
  await click("取消置顶");
  await click(manager);
  await click("上移");
  assert.equal((await ids())[2], saved[3]);
  await click("显示列");
  await check("文本票数");
  await dismiss();
  await page.reload();
  await ready();
  await button("文本票数").waitFor();
  for (const id of saved.slice(0, 2)) await check(names.get(id));
  for (const { bars } of await series()) {
    assert.equal(bars.length, 2);
    for (const b of bars) assert.equal(b.color, colors.get(b.id));
  }
  await click("八榜对比");
  await page.getByRole("dialog", { name: "八榜对比 · 2 个模型" }).waitFor();
  await dismiss();
  await shot("selection");
  const downloaded = page.waitForEvent("download");
  await click("导出 CSV");
  const file = await downloaded;
  assert.equal(file.suggestedFilename(), "arena.csv");
  const csv = readFileSync(await file.path(), "utf8");
  assert.equal(csv.split("\r\n").length, 3);
  assert.ok(csv.includes("Coding score") && csv.includes("CC BY 4.0"));
  await click("复制 Markdown");
  await page.waitForFunction(async () =>
    (await navigator.clipboard.readText()).includes("CC BY"),
  );
  await click("分享所选");
  await page.waitForFunction(async () =>
    (await navigator.clipboard.readText()).includes("models="),
  );
  const link = await clipboard();
  const local = await watch();
  await page.goto(link);
  await ready();
  assert.equal(await rows.count(), 2);
  assert.deepEqual(await watch(), local);
  await shot("shared");
  await click("我的自选");
  assert.deepEqual(await watch(), local);
  await check("全选");
  await click("移除所选");
  await click("确认移除");
  await page.reload();
  await ready();
  assert.equal(await rows.count(), 0);
  await shot("empty");
  const preset = (pair) => page.locator('[data-sample="' + pair + '"]').click();
  await preset("agent,coding");
  const [capability, coding] = await series();
  assert.equal(capability.board, "agent");
  assert.equal(coding.board, "coding");
  assert.ok(capability.bars.length >= 2);
  assert.equal(capability.bars.length, (await watch()).length);
  for (const bar of capability.bars) {
    const record = raw.boards.agent.rows.find(
      ([i]) => raw.catalog[i].id === bar.id,
    );
    assert.equal(bar.color, coding.bars.find((b) => b.id === bar.id).color);
    assert.ok(bar.name.includes(record[2].toFixed(1)));
  }
  await shot("agent-sample");
  await click("示例组合");
  await preset("coding,code");
  assert.deepEqual(
    await figures.evaluateAll((els) => els.map((e) => e.dataset.board)),
    ["coding", "code"],
  );
  await click("示例组合");
  await shot("samples");
  await click("清空示例");
  await click("撤销");
  await click("示例组合");
  await click("清空示例");
  await preset("text,coding");
  assert.equal(await button("撤销").count(), 0);
  assert.deepEqual(await watch(), saved);
  await click("示例组合");
  await click("保留当前自选");
  assert.equal(await button("示例组合").count(), 0);
  await click("显示列");
  await click("恢复默认");
  await dismiss();
  await click("外观");
  await click("深色");
  await page.locator("html.dark").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await row(saved[0]).locator("th button").click();
  await shot("mobile-detail");
  await click("外观");
  await click("浅色");
  await page.reload();
  await ready();
  await shot("mobile");
  await page.getByLabel("排序", { exact: true }).selectOption("tr");
  await click("反转排序");
  await page.getByLabel("排序", { exact: true }).selectOption("");
  await page.setViewportSize({ width: 320, height: 568 });
  await shot("narrow");
  await click("EN");
  await button("Add models").waitFor();
  await shot("english");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      "arena-model-compare:favorites",
      '["claude-opus-4-6","expired-id"]',
    );
  });
  await page.goto(base + "/?board=code&models=gpt-5-4,expired");
  await ready();
  const solo = page.locator("[data-solo]");
  assert.match(await solo.innerText(), /GPT-5.4/);
  assert.equal(
    await solo.locator("[data-solo-board]").count(),
    Object.keys(raw.boards).length,
  );
  await shot("solo-shared");
  await page.goto(base + "/?board=code&models=gpt-5-4,claude-opus-4-6,expired");
  await ready();
  assert.equal(await rows.count(), 2);
  assert.equal(await figures.last().getAttribute("data-board"), "code");
  assert.equal((await watch()).length, 1);
  await click("我的自选");
  assert.match(await solo.innerText(), /Claude/);
  await click("管理 Claude Opus 4.6");
  const exported = page.waitForEvent("download");
  await click("导出八榜 CSV");
  const soloCsv = readFileSync(await (await exported).path(), "utf8");
  assert.ok(
    soloCsv.includes("Math score") &&
      soloCsv.includes("Vision score") &&
      soloCsv.includes("WebDev score") &&
      soloCsv.includes("Agent capability sessions"),
  );
  await page.waitForFunction(async () =>
    Boolean(await caches.match("/api/arena")),
  );
  await page.route("**/api/arena", (r) =>
    r.fulfill({ status: 502, body: "{}" }),
  );
  await page.reload();
  await ready();
  const fallback = page
    .getByRole("status")
    .filter({ hasText: /更新失败.*本机快照/ });
  await fallback.getByRole("button", { name: "重试" }).waitFor();
  assert.equal(await solo.count(), 1);
  assert.match(await solo.innerText(), /Claude Opus 4\.6/);
  await shot("cached");
  await page.evaluate(async () => {
    for (const k of await caches.keys()) await caches.delete(k);
  });
  await page.reload();
  await button("重试").waitFor();
  await shot("failed");
  await page.unroute("**/api/arena");
  await click("重试");
  await ready();
  assert.deepEqual(errors, []);
  await context.close();
  await verifyCharts({ browser, base, raw, folder });
  await verifyComparisonLayout({ browser, base, raw });
  console.log("Browser checks passed", raw.revision);
} finally {
  await browser.close();
}
