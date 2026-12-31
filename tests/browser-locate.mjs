import assert from "node:assert/strict";

// A single check keeps the full comparison. Locate it on both (independently
// ordered) pages without re-sorting, changing reference or toggling charts.
export async function verifyLocate({ browser, base, raw, save }) {
  const coding = new Set(raw.boards.coding.rows.map(([i]) => i));
  const group = raw.boards.text.rows
    .filter(
      ([i]) =>
        coding.has(i) &&
        !raw.catalog[i].ambiguous &&
        raw.catalog[i].name.length <= 25,
    )
    .slice(0, 24)
    .map(([i]) => raw.catalog[i].id);
  const order = raw.boards.coding.rows
    .map(([i]) => raw.catalog[i].id)
    .filter((id) => group.includes(id));
  const target = group.slice(12).findLast((id) => order.indexOf(id) >= 10);
  assert.ok(target);
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const key = "llm-arena-compare:";
  const checkbox = page.locator('tr[data-id="' + target + '"] input');
  const locate = page.getByRole("button", { name: "在柱图中定位所选模型" });
  const visible = () =>
    page.locator("figure [data-model]").evaluateAll(
      (buttons, id) =>
        buttons
          .filter((b) => b.dataset.model === id)
          .map((b) => {
            const r = b.getBoundingClientRect(),
              view = b.closest("[data-plot-window]").getBoundingClientRect();
            return {
              x: view.left <= r.left + 1 && view.right >= r.right - 1,
              y: r.top >= -1 && r.bottom < innerHeight + 1,
              selected: b.dataset.active === "true",
              focused: document.activeElement === b,
            };
          }),
      target,
    );
  const saved = () =>
    page.evaluate(
      (key) => [
        localStorage.getItem(key + "watch.v2"),
        localStorage.getItem(key + "baseline"),
        localStorage.getItem(key + "boards"),
      ],
      key,
    );
  const settle = () =>
    page.evaluate(async () => {
      for (let i = 0; i < 4; i++)
        await new Promise((done) => requestAnimationFrame(done));
    });
  try {
    await page.addInitScript(
      ({ key, group }) =>
        localStorage.setItem(key + "watch.v2", JSON.stringify(group)),
      { key, group },
    );
    await page.goto(base);
    await checkbox.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const start = await saved();
    await checkbox.tap();
    await locate.waitFor();
    const cells = await visible();
    assert.equal(cells.length, 2);
    assert.ok(cells.every((c) => !c.x));
    await save(page, "locate-action-390");
    await locate.tap();
    await settle();
    const shown = await visible();
    assert.ok(
      shown.every((c) => c.x && c.y && c.selected),
      JSON.stringify(shown),
    );
    assert.ok(shown[0].focused);
    const fit = await page
      .locator("figure")
      .last()
      .evaluate(
        (f) => f.getBoundingClientRect().bottom + scrollY + 8 <= innerHeight,
      );
    assert.ok(fit);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.ok(await checkbox.isChecked());
    await save(page, "locate-result-390");

    // Browsing away is allowed. Only an explicit second jump can move
    // the first plot back, and it must not change the already visible one.
    const plots = page.locator("[data-plot-window]");
    const other = () => plots.last().evaluate((v) => v.scrollLeft);
    const previous = await other();
    await plots
      .first()
      .evaluate((el) => el.scrollTo({ left: 0, behavior: "instant" }));
    await locate.waitFor();
    await settle();
    assert.equal((await visible())[0].x, false);
    await locate.focus();
    await page.keyboard.press("Enter");
    await settle();
    assert.ok((await visible()).every((c) => c.x && c.y && c.selected));
    assert.equal(await other(), previous);
    assert.deepEqual(await saved(), start);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }

  // A stationary mouse ends up above a different row after a keyboard
  // jump. It must not override the model that just received focus.
  const desktop = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  desktop.on("pageerror", (e) => errors.push(e.message));
  try {
    await desktop.addInitScript(
      ({ key, group }) =>
        localStorage.setItem(key + "watch.v2", JSON.stringify(group)),
      { key, group },
    );
    await desktop.goto(base);
    const topRow = desktop.locator("tr[data-id]").first();
    await topRow.waitFor();
    await desktop.evaluate(() => document.fonts.ready);
    const point = await topRow.evaluate((node) => {
      const { left, top, height } = node.getBoundingClientRect();
      return { x: left + 20, y: top + height / 2 };
    });
    const picked = desktop.locator('tr[data-id="' + target + '"]');
    await picked.getByRole("checkbox").check();
    const jump = desktop.getByRole("button", { name: "在柱图中定位所选模型" });
    await jump.waitFor();
    await desktop.mouse.move(point.x, point.y);
    await jump.focus();
    await desktop.keyboard.press("Enter");
    await desktop.waitForFunction(() => scrollY === 0);
    await desktop.evaluate(async () => {
      for (let i = 0; i < 4; i++)
        await new Promise((done) => requestAnimationFrame(done));
    });
    const lit = desktop.locator('figure [data-model][data-active="true"]');
    const current = () =>
      lit.evaluateAll((bars) => bars.map((b) => b.dataset.model));
    await save(desktop, "locate-stationary-pointer");
    assert.deepEqual(await current(), [target, target]);
    assert.equal(await picked.getAttribute("data-active"), "true");
    // Actual movement must still activate a row, even within its bounds.
    await desktop.mouse.move(point.x + 20, point.y);
    await desktop.waitForFunction(
      () =>
        document.querySelector("tr[data-id]")?.getAttribute("data-active") ===
        "true",
    );
    await desktop.mouse.move(1, 1);
    await desktop.waitForFunction(
      (id) =>
        document.querySelector('figure [data-model][data-active="true"]')
          ?.dataset.model === id,
      target,
    );
    assert.deepEqual(await current(), [target, target]);
    assert.deepEqual(errors, []);
  } finally {
    await desktop.close();
  }
}
