import assert from "node:assert/strict";

export async function verifyMovements({
  page,
  base,
  raw,
  saved,
  click,
  check,
  shot,
  names,
  watch,
}) {
  const kinds = Object.keys(raw.boards);
  const prior = Object.fromEntries(
    kinds.map((k) => [
      k,
      new Map(
        raw.boards[k].rows.map(([index, rank, , , , change]) => [
          raw.catalog[index].id,
          {
            rank,
            change,
            before: change === null ? null : rank + change,
          },
        ]),
      ),
    ]),
  );
  const neutral = { rank: null, before: null, change: null };
  const shown = page.locator("[data-move]");
  const changes = () => click("排名变化");
  async function verify(ids) {
    await page.locator("[data-movements]").waitFor();
    const visible = await shown.evaluateAll((rows) =>
      rows.map((e) => ({
        id: e.dataset.move,
        cells: Array.from(e.querySelectorAll("[data-kind]"), (c) => ({
          board: c.dataset.kind,
          rank: c.dataset.rank ? Number(c.dataset.rank) : null,
          before: c.dataset.before ? Number(c.dataset.before) : null,
          change:
            c.dataset.change === undefined ? null : Number(c.dataset.change),
          switched: c.dataset.switched === "true",
        })),
      })),
    );
    assert.deepEqual(visible.map((v) => v.id).sort(), [...ids].sort());
    for (const { id, cells } of visible) {
      assert.equal(cells.length, kinds.length);
      for (const k of kinds) {
        const byId = prior[k],
          a = byId.get(id) ?? neutral;
        const swapped = ids.some((mid) => {
          const b = byId.get(mid);
          return (
            a.before != null &&
            b?.before != null &&
            (b.before - a.before) * (b.rank - a.rank) < 0
          );
        });
        assert.deepEqual(
          cells.find((c) => c.board === k),
          { board: k, ...a, switched: swapped },
          k + " " + id,
        );
      }
    }
  }
  await changes();
  await verify(saved);
  for (const [k, b] of Object.entries(raw.boards)) {
    const dates = await page
      .locator('[data-board-name="' + k + '"] time')
      .evaluateAll((times) => times.map((el) => el.dateTime));
    assert.deepEqual(dates, [b.previousDate, b.date].filter(Boolean));
  }
  await shot("rank-desktop");
  await click("模型明细");
  for (const id of saved.slice(0, 2)) await check(names.get(id));
  await changes();
  await verify(saved.slice(0, 2));
  await click("已选 2，清除勾选");
  await verify(saved);
  await click("模型明细");
  await page.setViewportSize({ width: 390, height: 844 });
  await changes();
  // Short labels leave the full rank, board name and release dates available.
  const textBoard = raw.boards.text;
  const header = page.locator('th[data-board-name="text"]');
  const title = await header.ariaSnapshot();
  assert.ok(
    title.includes("综合文本") && title.includes(textBoard.date),
    title,
  );
  if (textBoard.previousDate)
    assert.ok(title.includes(textBoard.previousDate), title);
  // Only the visible abbreviated heading should be in the native selection.
  const copied = await header.evaluate((node) => {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
    const text = selection.toString();
    selection.removeAllRanges();
    return text.trim();
  });
  assert.equal(copied, "文本");
  const cell = shown.first().locator('td[data-kind="text"]');
  const rank = await cell.getAttribute("data-rank");
  if (rank) assert.ok((await cell.ariaSnapshot()).includes("#" + rank));
  const open = shown.first().getByRole("button");
  await open.click();
  assert.equal(await open.getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator("tr [data-detail]").count(), kinds.length);
  await shot("rank-390");
  await click("模型明细");
  await page.setViewportSize({ width: 1440, height: 900 });
  // Find an actual reversal in the snapshot. Future releases can legitimately
  // contain none, so do not depend on a specific model being in the feed.
  const board = prior.chinese;
  const pair = [...board].flatMap(([x, a]) => {
    if (a.before === null) return [];
    const rival = [...board].find(
      ([, b]) => b.before !== null && a.before > b.before && a.rank < b.rank,
    );
    return rival ? [[x, rival[0]]] : [];
  })[0];
  if (pair) {
    const url = new URL(base);
    url.searchParams.set("models", pair.join(","));
    await page.goto(url.href);
    await changes();
    await verify(pair);
    const row = page.locator('[data-move="' + pair[0] + '"]');
    await row.getByRole("button").click();
    const details = page.locator('[data-detail="chinese"]');
    assert.ok((await details.innerText()).includes(names.get(pair[1])));
    await shot("rank-cross");
    await page.setViewportSize({ width: 320, height: 568 });
    await shot("rank-cross-320");
    await click("我的自选");
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.deepEqual(await watch(), saved);
    await page.locator(".sheet").waitFor();
    assert.equal(
      await shown.count(),
      0,
      "home goes back to the personal table",
    );
    await page.reload();
    await page.locator(".sheet").waitFor();
  }
}
