import assert from "node:assert/strict";

export async function verifyChartRotation({ browser, base, raw, save }) {
  const coding = new Set(raw.boards.coding.rows.map(([i]) => i));
  const ids = raw.boards.text.rows
    .filter(([i]) => coding.has(i))
    .map(([i]) => raw.catalog[i])
    .filter((m) => !m.ambiguous && m.name.length <= 25)
    .slice(0, 15)
    .map((m) => m.id);
  assert.equal(ids.length, 15);
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const chart = page.locator('figure[data-board="text"]');
  const more = chart.getByRole("button", { name: "查看更多模型" });

  async function check(wanted, width, height) {
    if (width) await page.setViewportSize({ width, height });
    const plots = await page.locator("figure").evaluateAll(async (figures) => {
      await document.fonts.ready;
      // Wait for native scroll snapping, ResizeObserver and the tab stop.
      for (let i = 0; i < 5; i++)
        await new Promise((done) => requestAnimationFrame(done));
      return figures.map((fig) => {
        const cells = [...fig.querySelectorAll("button[data-model]")];
        const view =
          cells[0].parentElement.parentElement.getBoundingClientRect();
        const size = cells[0].getBoundingClientRect().width;
        const visible = cells.filter((c) => {
          const b = c.getBoundingClientRect();
          return b.right > view.left + 1 && b.left < view.right - 1;
        });
        return {
          key: fig.dataset.board,
          order: cells.map((c) => c.dataset.model),
          count: Math.round(view.width / size),
          visible: visible.map((c) => c.dataset.model),
          stops: cells.filter((c) => !c.tabIndex).map((c) => c.dataset.model),
          left: visible[0].getBoundingClientRect().left - view.left,
          right: visible.at(-1).getBoundingClientRect().right - view.right,
        };
      });
    });
    assert.deepEqual(
      plots.map((p) => p.key),
      ["text", "coding"],
    );
    assert.deepEqual(plots[0].order, ids.slice(0, plots[0].order.length));
    // The untouched board must stay on its own first page.
    const first = Math.min(wanted, plots[0].order.length - plots[0].count);
    for (const plot of plots) {
      const start = plot.key === "text" ? first : 0;
      const expected = plot.order.slice(start, start + plot.count);
      assert.deepEqual(
        plot.visible,
        expected,
        plot.key + " at " + page.viewportSize().width,
      );
      assert.ok(Math.abs(plot.left) < 1.2 && Math.abs(plot.right) < 1.2);
      assert.equal(plot.stops.length, 1);
      assert.ok(plot.visible.includes(plot.stops[0]));
    }
    return { first, count: plots[0].count };
  }

  try {
    // Chromium reports observer re-entry on window, not always as a
    // Playwright pageerror. Track it through both selection and rotation.
    await page.exposeFunction("recordResizeFailure", (message) => {
      errors.push(message);
    });
    await page.addInitScript(() => {
      window.addEventListener("error", (event) => {
        if (event.message?.includes("ResizeObserver"))
          window.recordResizeFailure(event.message);
      });
    });
    await page.addInitScript(
      (ids) =>
        localStorage.setItem("llm-arena-compare:watch.v2", JSON.stringify(ids)),
      ids,
    );
    await page.goto(base);
    await more.waitFor();
    const { count } = await check(0);
    // Going from dense columns to two models also changes the label height.
    const boxes = page.locator("tr[data-id] input[type=checkbox]");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await page.waitForFunction(
      () => document.querySelectorAll("figure [data-model]").length === 4,
    );
    await page.getByRole("button", { name: "已选 2，清除勾选" }).tap();
    await more.waitFor();
    await check(0);
    await more.tap();
    await check(count);
    await check(count, 320, 568);
    await save(page, "rotation-middle-320");
    await check(count, 430, 932);
    await check(count, 1024, 768);

    // A wider page may have to shift left to fit the final column.
    await more.tap();
    const tail = await check(ids.length);
    const near = await check(tail.first, 430, 932);
    await check(near.first, 320, 568);

    // A short shared list fits entirely after rotating back to 375px.
    const link = new URL(base);
    link.searchParams.set("models", ids.slice(0, count).join(","));
    link.searchParams.set("boards", "text,coding");
    await page.goto(link.href);
    await more.waitFor();
    await check(0);
    await more.tap();
    await check(count);
    await check(0, 375, 812);
    assert.equal(await more.count(), 0);
    await check(0, 320, 568);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
