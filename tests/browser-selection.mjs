import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Tap in viewport coordinates. Auto-scrolling a sticky action into the
// middle of the viewport would hide regressions in row anchoring.
export async function verifySelection({ browser, base, raw, save }) {
  const prefs = "llm-arena-compare:";
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
    colorScheme: "dark",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const models = raw.boards.text.rows
    .map(([i]) => raw.catalog[i])
    .filter((m) => !m.ambiguous)
    .slice(0, 20);
  const ids = models.map((m) => m.id);
  const picks = ids.slice(-3).reverse();
  const locator = (s) => page.locator(s);
  const action = (name) => page.getByRole("button", { name, exact: true });
  const row = (id) => locator('tr[data-id="' + id + '"]');
  const check = (id) => row(id).getByRole("checkbox");
  async function settle() {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
      );
    });
  }
  async function tap(control) {
    await control.waitFor();
    await settle();
    const { x, y, width, height } = await control.boundingBox();
    const cx = x + width / 2,
      cy = y + height / 2;
    assert.ok(
      await control.evaluate(
        (el, [cx, cy]) => el.contains(document.elementFromPoint(cx, cy)),
        [cx, cy],
      ),
      "Control not in reach: " + control,
    );
    await page.touchscreen.tap(cx, cy);
    await settle();
  }
  const y = async () => (await check(picks[0]).boundingBox()).y;
  async function bar() {
    const fits = await locator(".bulk").evaluate(
      (e) =>
        e.scrollWidth <= e.clientWidth + 1 &&
        e.getBoundingClientRect().right <= innerWidth,
    );
    assert.ok(fits, "Selection controls clipped");
  }
  try {
    await page.addInitScript(
      ([key, ids]) => localStorage.setItem(key, JSON.stringify(ids)),
      [prefs + "watch.v2", ids],
    );
    await page.goto(base);
    await action("价格").click();
    await row(picks[0]).waitFor();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await settle();
    const last = await y();
    await tap(check(picks[0]));
    await bar();
    await tap(action("看详情"));
    await locator("dialog [data-solo]").waitFor();
    assert.equal(
      await locator("dialog [data-solo]").getAttribute("data-solo"),
      picks[0],
    );
    assert.equal(
      await locator("dialog [data-solo-board]").count(),
      Object.keys(raw.boards).length,
    );
    await save(page, "selected-last-profile");
    await tap(action("关闭"));
    assert.ok(
      Math.abs((await y()) - last) < 6,
      "Checking the final model changed reading position",
    );
    for (const id of picks.slice(1)) await tap(check(id));
    await bar();
    await action("已选 3，清除勾选").waitFor();
    assert.match(await locator("h1").innerText(), /临时对比\s*3 \/ 20/);
    await save(page, "selected-price-toolbar");
    await tap(action("八榜对比"));
    await locator("dialog [data-mode]").waitFor();
    // Three long model names start in the compact leaders view on phones.
    if (await action("并排对比").isVisible()) {
      await save(page, "selected-price-leaders");
      await tap(action("并排对比"));
    }
    await locator("dialog th[data-column]").first().waitFor();
    const order = await locator("dialog th[data-column]").evaluateAll((nodes) =>
      nodes.map((n) => n.dataset.column),
    );
    assert.deepEqual(order, picks);
    assert.equal(
      await locator("dialog [data-measure]")
        .first()
        .getAttribute("data-measure"),
      "priceInput",
    );
    await save(page, "selected-price-matrix");
    await tap(action("关闭"));
    assert.ok(
      Math.abs((await y()) - last) < 6,
      "Closing the selected matrix changed reading position",
    );
    await tap(action("复制所选链接"));
    await page.waitForFunction(async () =>
      (await navigator.clipboard.readText()).includes("models="),
    );
    const url = new URL(
      await page.evaluate(() => navigator.clipboard.readText()),
    );
    assert.deepEqual(url.searchParams.get("models").split(","), picks);
    await tap(action("导出或移除所选"));
    const dl = page.waitForEvent("download");
    await tap(action("导出 CSV"));
    const csv = readFileSync(await (await dl).path(), "utf8").split("\r\n");
    assert.equal(csv.length, 4);
    picks.forEach((id, i) => assert.ok(csv[i + 1].includes('"' + id + '"')));
    await tap(action("看柱图"));
    await page.waitForFunction(() => scrollY === 0);
    assert.equal(
      await page.evaluate(
        () => document.activeElement?.closest("figure")?.dataset.board,
      ),
      "text",
    );
    await page.setViewportSize({ width: 320, height: 568 });
    await action("EN").tap();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await action("Back to charts").waitFor();
    await action("3 selected, clear selection").waitFor();
    await action("Copy selection link").waitFor();
    await bar();
    await save(page, "selected-actions-en-320");
    await tap(action("Export or remove"));
    await tap(action("Remove selected"));
    await action("Cancel").click();
    await locator("dialog").waitFor({ state: "detached" });
    assert.equal(await locator("tr[data-id] input:checked").count(), 3);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
