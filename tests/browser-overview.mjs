import assert from "node:assert/strict";

// All expected scores and ranks are read from the same immutable payload
// through its public API, independently of the React comparison helpers.
export async function verifyOverview({
  page,
  raw,
  click,
  shot,
  dismiss,
  saved,
  check,
  names,
}) {
  const open = () => click("八榜对比");
  const measure = (k) => page.locator('dialog [data-measure="' + k + '"]');
  const table = page.locator('dialog [data-mode="matrix"]');
  const list = page.locator('dialog [data-mode="summary"]');
  const cells = (field) => measure(field).locator("td");
  const expected = (field, id) => {
    const row = raw.boards[field].rows.find((r) => raw.catalog[r[0]].id === id);
    return row ? Math.round(row[2] * 10) / 10 : null;
  };
  async function assertData(ids) {
    // Long matrices should scroll inside their own region. Hidden labels
    // in off-screen columns must not widen the dialog itself.
    assert.ok(
      await page
        .locator("dialog[open]")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    const values = await page
      .locator("dialog table tbody tr")
      .evaluateAll((trs) =>
        Object.fromEntries(
          trs.map((tr) => [
            tr.dataset.measure,
            Array.from(tr.querySelectorAll("td"), (td) =>
              td.dataset.value === undefined ? null : Number(td.dataset.value),
            ),
          ]),
        ),
      );
    assert.equal(
      Object.keys(values).length,
      Object.keys(raw.boards).length + 3,
    );
    for (const field of Object.keys(raw.boards)) {
      assert.deepEqual(
        values[field],
        ids.map((id) => expected(field, id)),
        field,
      );
    }
    for (const field of ["priceInput", "priceOutput", "context"]) {
      assert.deepEqual(
        values[field],
        ids.map((id) => {
          const value = raw.catalog.find((m) => m.id === id)[field];
          return value == null ? null : Number(value);
        }),
        field,
      );
    }
  }
  async function visible(n, end = false) {
    await page.waitForFunction(
      ({ n, end }) => {
        const body = document.querySelector('dialog [data-mode="matrix"]');
        if (!body || Number(body.dataset.visible) !== n) return false;
        if (
          end
            ? body.scrollWidth - body.clientWidth - body.scrollLeft > 1
            : body.scrollLeft > 1
        )
          return false;
        const left = body
          .querySelector("thead th")
          .getBoundingClientRect().right;
        const right = body.getBoundingClientRect().left + body.clientWidth;
        const inside = [...body.querySelectorAll("[data-column]")].filter(
          (th) => {
            const box = th.getBoundingClientRect();
            return box.left >= left - 1 && box.right <= right + 1;
          },
        );
        return inside.length === n;
      },
      { n, end },
    );
  }

  await open();
  await table.waitFor();
  await assertData(saved);
  const missing = table.locator("td:not([data-value])").first();
  if (await missing.count())
    assert.match(await missing.ariaSnapshot(), /未上榜|未匹配|暂无数据/);
  const conditional = measure("priceInput").locator("td:has(sup)").first();
  if (await conditional.count())
    assert.match(await conditional.ariaSnapshot(), /另有分档|另有分时/);
  await shot("overview-desktop");
  await dismiss();

  for (const [width, height, n] of [
    [390, 844, 3],
    [320, 568, 2],
  ]) {
    await page.setViewportSize({ width, height });
    await open();
    await list.waitFor();
    await measure("coding").locator("button").click();
    const coded = saved
      .map((id) => expected("coding", id))
      .filter((n) => n != null)
      .sort((a, b) => b - a);
    assert.deepEqual(
      await measure("coding")
        .locator("li[data-value]")
        .evaluateAll((els) => els.map((e) => Number(e.dataset.value))),
      coded,
    );
    assert.ok(
      (await measure("coding").ariaSnapshot()).includes(raw.boards.coding.date),
    );
    await shot("overview-" + width);
    await list.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    await click("并排对比");
    await visible(n);
    assert.equal(await table.evaluate((e) => e.scrollTop), 0);
    await assertData(saved);
    await click("下一组模型");
    if (n === 2) await click("下一组模型");
    await visible(n, true);
    await shot("matrix-end-" + width);
    await click("上一组模型");
    if (n === 2) await click("上一组模型");
    await visible(n);
    await dismiss();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of saved.slice(0, 2)) await check(names.get(id));
  await open();
  await assertData(saved.slice(0, 2));
  assert.equal(await cells("text").count(), 2);
  await shot("matrix-pair");
  await dismiss();
  await click("已选 2，清除勾选");
  await page.setViewportSize({ width: 1440, height: 900 });
}
