import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const folder = process.env.SHOTS;
if (folder) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: "reduce",
  colorScheme: "light",
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const rows = page.locator("tr[data-id]");
const button = (name) => page.getByRole("button", { name, exact: true });
const key = "llm-arena-compare:";
const ids = () => rows.evaluateAll((els) => els.map((el) => el.dataset.id));
const selected = () => rows.filter({ has: page.locator("input:checked") });
const settle = () =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      ),
    );
  });
async function capture(name, fullPage = false) {
  await settle();
  const excess = await page.evaluate(() => {
    const width = innerWidth;
    return [
      document.documentElement,
      ...document.querySelectorAll(
        "dialog[open],.details-heading,.sheet,.bulk,dialog .dialog-actions",
      ),
    ]
      .filter(
        (e) => e.scrollWidth > width + 1 || e.scrollWidth > e.clientWidth + 1,
      )
      .map((el) => el.tagName + "." + el.className);
  });
  assert.deepEqual(excess, [], name + " overflow");
  if (folder)
    await page.screenshot({
      path: folder + "/" + name + ".png",
      fullPage,
      animations: "disabled",
    });
}
async function checkRow(row) {
  const input = row.getByRole("checkbox");
  await input.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await settle();
  const before = (await input.boundingBox()).y;
  await input.tap();
  await settle();
  const after = (await input.boundingBox()).y;
  assert.ok(
    Math.abs(before - after) < 6,
    "The row moved during selection: " + before + " → " + after,
  );
}
async function addAndCompare(raw) {
  const current = await ids();
  const others = raw.catalog.filter(
    (m) => !current.includes(m.id) && !m.ambiguous && m.name && m.router,
  );
  const models = others.filter((m) =>
    raw.boards.text.rows.some(([i]) => m.id === raw.catalog[i].id),
  );
  const search = page.getByRole("searchbox");
  const toggle = async (m) => {
    await search.fill(m.name);
    await page.locator('[data-result="' + m.id + '"]').tap();
  };
  await checkRow(rows.first());
  await button("添加模型").tap();
  await toggle(models[0]);
  await capture("compare-new-390");
  await button("对比 2 项").tap();
  assert.equal(await selected().count(), 2);
  const rendered = () =>
    page
      .locator('[data-board="text"] button[data-model]')
      .evaluateAll((els) => els.map((el) => el.dataset.model));
  assert.deepEqual(
    (await rendered()).sort(),
    [current[0], models[0].id].sort(),
  );
  await button("EN").tap();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ colorScheme: "dark" });
  await button("Add models").tap();
  await capture("search-320-en");
  const label = await search.getAttribute("placeholder");
  assert.equal(await search.getAttribute("aria-label"), label);
  // Even at 320px leave space for the native search cancel button.
  assert.ok(
    await search.evaluate((field) => {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = getComputedStyle(field).font;
      return ctx.measureText(field.placeholder).width + 24 <= field.clientWidth;
    }),
  );
  await toggle(models[1]);
  await capture("compare-new-320-en");
  await toggle(models[1]);
  assert.equal(await button("Compare 3").count(), 0);
  await toggle(models[1]);
  await button("Done").tap();
  assert.equal(await selected().count(), 2);
  assert.ok((await ids()).includes(models[1].id));
  assert.ok(!(await rendered()).includes(models[1].id));
  await page.reload();
  await rows.first().waitFor();
  assert.equal(await selected().count(), 0);
  await button("Add models").tap();
  await toggle(models[2]);
  await toggle(models[3]);
  await button("Compare 2").tap();
  assert.deepEqual(
    (await rendered()).sort(),
    [models[2].id, models[3].id].sort(),
  );
  await capture("just-added-320-en");
}
async function verifyPrices(raw) {
  const catalog = new Map(raw.catalog.map((m) => [m.id, m]));
  const sample = [
    "zai/glm-4.7-flash",
    "deepseek/deepseek-v3",
    "tencent/hy4",
    "minimax/minimax-m3.1-flash",
    "zai/glm-5.3-flash",
    "openai/gpt-5.5",
    "openai/gpt-5.5%20(high)",
    "zai/glm-5.3%20(max)",
  ];
  assert.ok(
    sample.every((id) => catalog.has(id)),
    "check price fixtures against the current release",
  );
  const prefs = {
    "watch.v2": JSON.stringify(sample),
    language: "en",
    columns: JSON.stringify(["ts", "ws", "tr"]),
    sort: JSON.stringify(["ts", "-1"]),
    boards: JSON.stringify(["text", "coding"]),
  };
  const storage = () =>
    page.evaluate(
      ({ key, prefs }) =>
        Object.fromEntries(
          Object.keys(prefs).map((name) => [
            name,
            localStorage.getItem(key + name),
          ]),
        ),
      { key, prefs },
    );
  await page.evaluate(
    ({ key, prefs }) => {
      for (const [name, val] of Object.entries(prefs))
        localStorage.setItem(key + name, val);
    },
    { key, prefs },
  );
  await page.reload();
  await rows.first().waitFor();
  const before = await ids();
  const header = page.locator(".details-heading");
  const prices = page.locator('.sheet[data-prices="true"]');
  const sort = (c) =>
    prices.locator('th[data-column="' + c + '"] button').tap();
  const top = () =>
    header.evaluate((el) =>
      el.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  const order = (initial, column, dir) =>
    [...initial].sort((a, b) => {
      const x = catalog.get(a)[column],
        y = catalog.get(b)[column];
      if (x === null || y === null)
        return Number(x === null) - Number(y === null);
      return dir * (Number(x) - Number(y));
    });
  await top();
  await button("Prices").tap();
  await prices.waitFor();
  await top();
  assert.deepEqual(await ids(), before);
  assert.match(await header.innerText(), /USD/);
  const shown = await rows.evaluateAll((els) =>
    els.map((el) => {
      const cell = (key) => {
        const metric = el.querySelector(
          'td[data-column="' + key + '"] span:not(.sr-only)',
        );
        // The missing-price dash has a separate screen reader equivalent.
        return [
          (
            metric.querySelector("[aria-hidden=true]") ?? metric
          ).innerText.trim(),
          metric.querySelector(".sr-only")?.textContent ?? null,
        ];
      };
      return [
        el.dataset.id,
        cell("priceInput"),
        cell("priceOutput"),
        el.querySelector(".identity").innerText,
      ];
    }),
  );
  for (const [id, input, output, name] of shown) {
    const m = catalog.get(id);
    const expected = (n) =>
      n == null ? ["—", "Unavailable"] : ["$" + n, null];
    assert.deepEqual(input, expected(m.priceInput));
    assert.deepEqual(output, expected(m.priceOutput));
    if (m.context)
      assert.ok(name.includes(Number(m.context).toLocaleString("en-US")));
  }
  const unknown = sample.find((id) => catalog.get(id).priceInput == null);
  assert.ok(unknown, "the price sample must include an unquoted model");
  const missing = prices.locator(
    'tr[data-id="' + unknown + '"] td[data-column="priceInput"]',
  );
  assert.match(await missing.ariaSnapshot(), /Unavailable/);
  await capture("prices-en-320");
  for (const column of ["priceInput", "priceOutput"]) {
    for (const dir of [1, -1]) {
      await sort(column);
      assert.deepEqual(await ids(), order(before, column, dir));
    }
  }
  await prices.locator("select").selectOption("context");
  assert.deepEqual(await ids(), order(before, "context", -1));
  await button("Details").tap();
  assert.deepEqual(await ids(), before);
  await page.setViewportSize({ width: 430, height: 932 });
  await page.emulateMedia({ colorScheme: "light" });
  await button("中文").tap();
  await button("价格").tap();
  await sort("priceInput");
  await top();
  await capture("prices-zh-430");
  await checkRow(rows.nth(1));
  await checkRow(rows.nth(2));
  await button("排名变化").tap();
  assert.equal(await page.locator("[data-move]").count(), 2);
  await button("价格").tap();
  assert.deepEqual(await ids(), before);
  assert.equal(await selected().count(), 2);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.locator('.details-heading[data-view="details"]').waitFor();
  assert.equal(await button("价格").count(), 0);
  assert.deepEqual(await ids(), before);
  assert.deepEqual(await storage(), { ...prefs, language: "zh" });
  const params = new URLSearchParams({
    models: sample.join(","),
    boards: "text,code",
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base + "/?" + params);
  await button("价格").tap();
  await sort("priceOutput");
  assert.deepEqual(await ids(), order(sample, "priceOutput", 1));
  await top();
  await capture("prices-shared-375");
  assert.deepEqual(await storage(), { ...prefs, language: "zh" });

  // The details view can display the sorted output price without the input price.
  await page.evaluate((key) => {
    localStorage.setItem(
      key + "columns",
      JSON.stringify(["ts", "ws", "priceInput", "priceOutput"]),
    );
    localStorage.setItem(key + "sort", JSON.stringify(["priceOutput", "1"]));
  }, key);
  await page.goto(base);
  const quoted = page.locator('tr[data-id="openai/gpt-5.5"]');
  await quoted.waitFor();
  for (const width of [390, 1024, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await settle();
    const markers = quoted.locator("td[data-column] button > i:visible");
    assert.equal(await markers.count(), 1);
    assert.equal(await markers.first().innerText(), "分档");
    assert.equal(
      await markers.evaluate((el) => el.closest("td").dataset.column),
      width === 1024 ? "priceInput" : "priceOutput",
    );
  }
}
try {
  const raw = await (await page.request.get(base + "/api/arena")).json();
  await page.goto(base);
  await rows.first().waitFor();
  await button("EN").tap();
  for (const width of [320, 375, 390, 440]) {
    await page.setViewportSize({ width, height: 844 });
    await settle();
    const title = await page.locator(".toolbar h1").boundingBox();
    const add = await button("Add models").boundingBox();
    assert.ok(
      Math.abs(title.y + title.height / 2 - add.y - add.height / 2) < 3,
      "Toolbar wraps at " + width,
    );
    assert.ok(add.x + add.width <= width);
    assert.ok(await button("All boards").isVisible());
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await button("中文").tap();
  await addAndCompare(raw);
  console.log("Mobile add, opt-in compare and selection isolation passed");
  await verifyPrices(raw);
  console.log(
    "Mobile precision, price sorting, selected changes, rotation and share passed",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
