import assert from "node:assert/strict";

const fillsIn = (page) =>
  page
    .locator("figure button[data-model]")
    .evaluateAll((all) =>
      all.map((bar) => [
        bar.dataset.model,
        bar.querySelector("[data-direction]").style.backgroundColor,
      ]),
    );

async function registryChanges(browser, base, group) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const link = (ids) =>
    base +
    "/?" +
    new URLSearchParams({ models: ids.join(","), boards: "text,coding" });
  const ready = (page) =>
    page.locator("figure button[data-model]").first().waitFor();
  try {
    const page = await ctx.newPage();
    const [a, b, c, d, e, f] = group;
    await page.addInitScript(
      (ids) => {
        const prefix = "llm-arena-compare:";
        if (localStorage.getItem(prefix + "watch.v2") !== null) return;
        for (const field of ["watch.v2", "colors"])
          localStorage.setItem(prefix + field, JSON.stringify(ids));
      },
      ["test/gone-a", a, b, "test/gone-b", c],
    );
    await page.goto(base);
    await ready(page);
    const before = await fillsIn(page);
    assert.equal(before.length, 6);
    await page.locator(".expired").tap();
    await button(page, "清除这些记录").tap();
    await page.locator(".expired").waitFor({ state: "hidden" });
    assert.deepEqual(await fillsIn(page), before);
    await page.reload();
    await ready(page);
    assert.deepEqual(await fillsIn(page), before);

    // The personal registry may change, but another tab's open comparison of
    // unsaved models must keep the same colors for the duration of that view.
    const shared = await ctx.newPage();
    await shared.goto(link([d, e]));
    await ready(shared);
    const colors = await fillsIn(shared);
    assert.equal(colors.length, 4);
    await page.goto(link([f]));
    await button(page, "加入自选").tap();
    await page.locator('tr[data-id="' + f + '"]').waitFor();
    await button(page, "EN").tap();
    await button(shared, "Add all").waitFor();
    assert.deepEqual(await fillsIn(shared), colors);
    await button(shared, "My watchlist").tap();
    await shared.locator('tr[data-id="' + f + '"]').waitFor();
    const updated = new Map(await fillsIn(shared));
    for (const [id, color] of before) assert.equal(updated.get(id), color);
    assert.equal(updated.size, 4);
    assert.equal(new Set(updated.values()).size, 4);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
}

export async function verifyHighlights({ browser, base, raw, save }) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const coding = new Set(raw.boards.coding.rows.map((r) => r[0]));
  const group = raw.boards.text.rows
    .filter(([i]) => coding.has(i) && !raw.catalog[i].ambiguous)
    .slice(0, 6)
    .map(([i]) => raw.catalog[i].id);
  assert.equal(group.length, 6);
  await registryChanges(browser, base, group);
  const bars = page.locator("figure button[data-model]");
  const board = page.locator('figure[data-board="text"] button[data-model]');
  const row = (id) => page.locator('tr[data-id="' + id + '"]');
  const positions = () =>
    page
      .locator("[data-plot-window]")
      .evaluateAll((plots) =>
        plots.map((el) => el.getBoundingClientRect().y + window.scrollY),
      );
  async function verifyGaps(ids) {
    for (const [board, column] of [
      ["text", "ts"],
      ["coding", "ws"],
    ]) {
      const scores = new Map(
        raw.boards[board].rows.map(([i, , v]) => [
          raw.catalog[i].id,
          Math.round(v * 10),
        ]),
      );
      const highest = Math.max(...ids.map((id) => scores.get(id)));
      const cells = await page
        .locator('tr[data-id] td[data-column="' + column + '"]')
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            id: node.closest("tr").dataset.id,
            gap: node.querySelector("[data-gap]")?.dataset.gap,
            text: node.innerText,
          })),
        );
      assert.equal(cells.length, group.length);
      for (const { id, gap, text } of cells) {
        const d = highest - scores.get(id);
        assert.equal(
          gap,
          !ids.includes(id) ? undefined : d ? "−" + (d / 10).toFixed(1) : "0",
        );
        if (gap && d) assert.ok(text.includes(gap));
        if (!gap)
          assert.ok(
            !text.includes("#"),
            "A rank appeared under the gap heading",
          );
      }
    }
  }
  let initialPositions;
  async function inspect(id) {
    await page.waitForFunction(
      (id) => {
        const active = [
          ...document.querySelectorAll("figure [data-model][data-active=true]"),
        ];
        const rows = [...document.querySelectorAll("tr[data-active=true]")];
        return id
          ? active.length === 2 &&
              active.every((e) => e.dataset.model === id) &&
              rows.length === 1 &&
              (rows[0].dataset.id || rows[0].dataset.move) === id
          : !active.length && !rows.length;
      },
      id,
      { timeout: 15000 },
    );
    assert.deepEqual(
      await positions(),
      initialPositions,
      "Highlight moved the plots",
    );
    for (const key of ["text", "coding"]) {
      const readout = page.locator(
        'figure[data-board="' + key + '"] [data-readout]',
      );
      assert.equal(await readout.getAttribute("data-readout"), id);
      const scores = raw.boards[key].rows
        .map(([i, , score]) => ({
          id: raw.catalog[i].id,
          value: Math.round(score * 10),
        }))
        .filter((m) => group.includes(m.id))
        .sort((a, b) => b.value - a.value);
      const [best, next] = scores;
      const focus = scores.find((m) => m.id === id);
      const peer = focus && focus.value < best.value ? focus : next;
      const expected =
        peer.value === best.value ? best.value : best.value - peer.value;
      assert.equal(
        await readout.locator("strong").innerText(),
        (expected / 10).toFixed(1),
      );
    }
  }
  try {
    await page.addInitScript(
      (ids) =>
        localStorage.setItem("llm-arena-compare:watch.v2", JSON.stringify(ids)),
      group,
    );
    await page.goto(base);
    await bars.first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const colors = () => fillsIn(page);
    await verifyGaps(group);
    initialPositions = await positions();
    const original = await colors();
    assert.equal(original.length, 12);
    assert.equal(new Set(original.map(([, c]) => c)).size, 6);
    const byId = new Map(original);
    for (const [id, c] of original) assert.equal(byId.get(id), c);
    await row(group[1]).hover();
    await inspect(group[1]);
    await board.nth(3).hover();
    await inspect(group[3]);
    await save(page, "highlight-hover");
    await page.mouse.move(2, 2);
    await inspect("");
    await board.first().focus();
    await page.keyboard.press("ArrowRight");
    await inspect(group[1]);
    await save(page, "highlight-keyboard");
    await page.keyboard.press("End");
    await inspect(group.at(-1));
    await page.keyboard.press("Tab");
    await row(group[0]).getByRole("checkbox").check();
    await page.mouse.move(2, 2);
    await inspect(group[0]);
    await row(group[2]).hover();
    await inspect(group[2]);
    await page.mouse.move(2, 2);
    await inspect(group[0]);
    assert.deepEqual(await colors(), original);
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ forcedColors: "active", colorScheme });
      const fills = await bars.evaluateAll((buttons) =>
        buttons.map((el) => {
          const bar = el.querySelector("[data-direction]");
          return [
            getComputedStyle(bar).backgroundColor,
            getComputedStyle(el).backgroundColor,
            el.dataset.active === "true",
          ];
        }),
      );
      for (const [fill, paper] of fills) assert.notEqual(fill, paper);
      const active = fills.filter(([, , current]) => current);
      assert.equal(active.length, 2);
      assert.equal(active[0][0], active[1][0]);
      for (const [fill, , current] of fills)
        assert.equal(fill === active[0][0], current);
      await save(page, "contrast-" + colorScheme);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    const date = page.locator('figure[data-board="text"] time');
    assert.ok((await date.ariaSnapshot()).includes(raw.boards.text.date));
    await page.emulateMedia({ forcedColors: "none" });
    await row(group[1]).getByRole("checkbox").check();
    await verifyGaps(group.slice(0, 2));
    await page.locator(".reference select").selectOption(group[1]);
    await verifyGaps(group.slice(0, 2));
    await save(page, "group-gaps");
    await page.setViewportSize({ width: 880, height: 760 });
    await page
      .getByRole("button", { name: "价格", exact: true })
      .waitFor({ state: "hidden" });
    assert.ok(await page.locator(".details-heading .unit").isVisible());
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
