import assert from "node:assert/strict";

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
  const bars = page.locator("figure button[data-model]");
  const board = page.locator('figure[data-board="text"] button[data-model]');
  const row = (id) => page.locator('tr[data-id="' + id + '"]');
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
    const colors = () =>
      bars.evaluateAll((all) =>
        all.map((bar) => [
          bar.dataset.model,
          bar.querySelector("[data-direction]").style.backgroundColor,
        ]),
      );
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
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
