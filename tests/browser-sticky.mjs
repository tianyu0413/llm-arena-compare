import assert from "node:assert/strict";

export async function verifySticky({ browser, base, raw, save }) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
    colorScheme: "dark",
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const models = raw.boards.text.rows
    .map(([i]) => raw.catalog[i])
    .filter((m) => !m.ambiguous);
  const ids = [
    ...models.filter((m) => !m.router).slice(0, 6),
    ...models.filter((m) => m.router).slice(0, 15),
  ].map((m) => m.id);
  const get = (s) => page.locator(s);
  const rows = get("tr[data-id]");
  const head = get("main thead");
  const coord = (n) => n.evaluate((el) => el.getBoundingClientRect().top);
  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
      );
    });
  // A locator click can centre the sticky headers before clicking. Check
  // that a user can reach the controls in the existing scroll position.
  async function tap(control) {
    const { x, y, width, height } = await control.boundingBox();
    const at = { x: x + width / 2, y: y + height / 2 };
    assert.ok(
      await control.evaluate(
        (el, p) => el.contains(document.elementFromPoint(p.x, p.y)),
        at,
      ),
      String(control),
    );
    await page.touchscreen.tap(at.x, at.y);
    await settle();
  }
  async function bottom() {
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await settle();
    const top = await coord(head);
    assert.ok(
      top >= 43 && top <= 51,
      "Missing column labels at list end: " + top,
    );
  }
  async function firstResult() {
    const b = await head.boundingBox();
    const y = await coord(get("tr[data-id],tr[data-move]").first());
    assert.ok(
      Math.abs(y - b.y - b.height) < 2,
      "First result hidden or shifted: " + y,
    );
  }
  async function expandAtBottom(row, selector = "th button[aria-expanded]") {
    const trigger = row.locator(selector);
    await row.evaluate((e) =>
      scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + 2),
    );
    await settle();
    await tap(trigger);
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    const state = await row.evaluate((e) => {
      const header = e.closest("table").tHead.getBoundingClientRect();
      const box = e.getBoundingClientRect();
      const details = e.nextElementSibling.getBoundingClientRect();
      return {
        title: box.top - header.bottom,
        hidden: details.bottom - innerHeight,
      };
    });
    assert.ok(
      state.title >= -1 && (state.hidden < 1 || state.title < 2),
      JSON.stringify(state),
    );
    await tap(trigger);
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  }
  const input = rows.nth(10).getByRole("checkbox");
  async function edge() {
    await bottom();
    const { y, height } = await head.boundingBox();
    await input.evaluate(
      (el, target) => scrollBy(0, el.getBoundingClientRect().top - target),
      y + height + 3,
    );
    await settle();
    await tap(input);
    const labels = await head.boundingBox();
    assert.ok(
      (await coord(rows.nth(10))) >= labels.y + labels.height - 1,
      "Checked row hidden by column labels",
    );
    await tap(rows.nth(11).getByRole("checkbox"));
    assert.equal(await get("tr[data-id] input:checked").count(), 2);
    await tap(get(".clear-selection"));
  }
  try {
    await page.addInitScript((ids) => {
      for (const [key, value] of Object.entries({
        "watch.v2": JSON.stringify(ids),
        language: "en",
        baseline: "low",
        boards: JSON.stringify(["chinese", "code"]),
        columns: JSON.stringify([
          "tr",
          "ts",
          "wr",
          "ws",
          "priceInput",
          "priceOutput",
          "context",
          "tv",
          "wv",
        ]),
      }))
        localStorage.setItem("llm-arena-compare:" + key, value);
    }, ids);
    await page.goto(base);
    await rows.first().waitFor();
    await settle();
    await edge();
    await expandAtBottom(rows.nth(10));
    await rows.nth(9).evaluate((el) => {
      const b = el.getBoundingClientRect();
      scrollBy(0, b.y + b.height / 2 - innerHeight / 2);
    });
    await settle();
    const y = await coord(rows.nth(9));
    await tap(get(".views button").nth(1));
    assert.ok(
      Math.abs((await coord(rows.nth(9))) - y) < 2,
      "Model lost on switch to prices",
    );
    await save(page, "sticky-prices-320");
    const quote = 'td[data-column="priceInput"] button';
    const tiered = rows.filter({ has: get(quote) });
    if (await tiered.count()) await expandAtBottom(tiered.first(), quote);
    else await expandAtBottom(rows.nth(10));
    await bottom();
    await tap(get('thead [data-column="priceInput"] button'));
    await firstResult();
    await bottom();
    await tap(get('button[aria-label="Reverse sort"]'));
    await firstResult();
    await bottom();
    await tap(get(".views button").last());
    await firstResult();
    await save(page, "sticky-rank-changes-320");
    await expandAtBottom(get("tr[data-move]").nth(10));
    await tap(get(".views button").first());
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.emulateMedia({ colorScheme: "light" });
    await settle();
    await edge();
    await bottom();
    await save(page, "sticky-all-columns-1024");
    await tap(get('thead [data-column="ts"] button'));
    await firstResult();
    await page.evaluate(() => scrollTo(0, 0));
    await settle();
    await tap(get('thead [data-column="ts"] button'));
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.getByRole("button", { name: "中文", exact: true }).click();
    for (const width of [1024, 900]) {
      await page.setViewportSize({ width, height: 768 });
      await settle();
      await bottom();
      assert.equal(await get(".sheet[data-fits] th[data-column]").count(), 9);
      const clipped = await get(
        "thead [data-gap-column=true] button",
      ).evaluateAll((buttons) =>
        buttons.some((button) => button.scrollHeight > button.clientHeight + 1),
      );
      assert.equal(clipped, false, "Score heading clipped at " + width);
      await save(page, "sticky-all-columns-zh-" + width);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
