import assert from "node:assert/strict";

// Exercise real rows from the snapshot, including combinations absent from
// the default boards. Do not rely on a fixed rank or a fixed release date.
export async function verifyCharts({ browser, base, raw, folder }) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const keys = Object.keys(raw.boards);
  const tables = Object.fromEntries(
    keys.map((k) => [
      k,
      new Map(
        raw.boards[k].rows.map(([i, rank, score]) => [
          raw.catalog[i].id,
          { rank, tenths: Math.round(score * 10) },
        ]),
      ),
    ]),
  );
  const first = page.locator("figure").first();
  const ref = page.locator(".reference select");
  const cards = page.locator("figure button[data-model]");
  const saved = (k) =>
    page.evaluate((k) => localStorage.getItem("llm-arena-compare:" + k), k);
  const ready = async () => {
    await page.locator("figure").first().waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
    });
  };
  async function open(models, boards, baseline = "low") {
    const args = new URLSearchParams({
      models: models.join(","),
      boards: boards.join(","),
    });
    if (baseline) args.set("ref", baseline);
    await page.goto(base + "/?" + args);
    await ready();
  }
  const capture = async (name) => {
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (folder)
      await page.screenshot({
        path: folder + "/" + name + ".png",
        animations: "disabled",
      });
  };
  try {
    await page.goto(base);
    await ready();
    const personal = await saved("watch.v2");
    const ids = JSON.parse(personal);
    assert.equal(await ref.inputValue(), "low");
    assert.equal(await page.locator("[data-direction=negative]").count(), 0);
    for (const k of ["text", "coding"]) {
      const figure = page.locator('figure[data-board="' + k + '"]');
      const values = ids
        .map((id) => tables[k].get(id)?.tenths)
        .filter(Number.isFinite);
      const low = Math.min(...values);
      const bars = await figure
        .locator("button[data-model]")
        .evaluateAll((els) =>
          els.map((el) => {
            const bar = el.querySelector("[data-direction]");
            return {
              id: el.dataset.model,
              name: el.innerText,
              score: bar.querySelector("b").innerText,
              label: el.getAttribute("aria-label"),
              height: bar.getBoundingClientRect().height,
            };
          }),
        );
      assert.equal(bars.length, values.length);
      assert.deepEqual(
        bars.map((b) => b.id),
        ids.filter((id) => tables[k].has(id)),
      );
      bars.sort((a, b) => Number(b.score) - Number(a.score));
      for (const [i, b] of bars.entries()) {
        const { rank, tenths } = tables[k].get(b.id);
        const diff = tenths - low;
        assert.ok(b.name.includes("#" + rank), b.name);
        assert.equal(b.score, (tenths / 10).toFixed(1));
        assert.equal(
          b.label.split(" · ").at(-1).split("，")[0],
          diff ? "+" + (diff / 10).toFixed(1) : "0",
        );
        if (i > 0) assert.ok(b.height <= bars[i - 1].height);
      }
    }
    await ref.selectOption("");
    assert.equal(await page.locator("[data-direction=positive]").count(), 0);
    const pick = first.locator("button[data-model]").nth(1);
    const id = await pick.getAttribute("data-model");
    await pick.tap();
    assert.equal(await ref.inputValue(), id);
    await page.reload();
    await ready();
    assert.equal(await ref.inputValue(), id);
    const text = [...tables.text];
    for (const [n, tag] of [
      [0, "tie"],
      [1, "one-tenth"],
    ]) {
      const index = text.findIndex(
        ([, m], i) => i > 0 && text[i - 1][1].tenths - m.tenths === n,
      );
      assert.ok(index > 0, "Missing test pair for " + tag);
      await open([text[index - 1][0], text[index][0]], ["text", "coding"]);
      await capture("gap-" + tag);
      const bar = first.locator("[data-direction]").first();
      assert.equal(
        await bar.locator("b").innerText(),
        (text[index - 1][1].tenths / 10).toFixed(1),
      );
      assert.ok(
        (
          await first.locator("[data-model]").first().getAttribute("aria-label")
        ).includes(n ? " · +0.1，" : " · 0，"),
      );
      assert.ok(
        (await bar.boundingBox()).height < 1,
        "Tiny gaps must not fill a chart",
      );
      const zeroMarker = await first
        .locator('[data-direction="zero"]')
        .last()
        .evaluate((el) => getComputedStyle(el, "::before").content);
      assert.equal(
        zeroMarker,
        "none",
        "Zero must not get a taller painted bar than a tenth of a point",
      );
      const marker = bar.locator("i");
      assert.ok(
        await marker.isVisible(),
        "Tiny differences retain the model color",
      );
      assert.equal(
        await marker.evaluate((el) => el.style.backgroundColor),
        await bar.evaluate((el) => el.style.backgroundColor),
      );
      assert.equal(await first.getAttribute("data-even"), String(!n));
      if (!n) {
        assert.equal(await first.locator("[data-direction=zero]").count(), 2);
        assert.match(
          await first.locator("[data-readout]").innerText(),
          /显示同分|tied as displayed/,
        );
      }
    }
    const unlisted = raw.catalog
      .filter((m) => !m.ambiguous)
      .map((m) => m.id)
      .filter((id) => !tables.text.has(id) && !tables.coding.has(id));
    const common = keys.filter((k) => !["text", "coding"].includes(k));
    const overlap = (a, b) =>
      common.some((k) => tables[k].has(a) && tables[k].has(b));
    const pair = (hasBoth) =>
      unlisted.flatMap((id, i) => {
        const other = unlisted
          .slice(i + 1)
          .find((other) => overlap(id, other) === hasBoth);
        return other ? [[id, other]] : [];
      })[0];
    await open(pair(true), ["text", "coding"]);
    assert.equal(await cards.count(), 0);
    const change = page.locator("button[data-switch]").first();
    const target = await change.getAttribute("data-switch");
    await capture("coverage-alternate");
    await change.tap();
    assert.equal(
      await page
        .locator('figure[data-board="' + target + '"] [data-model]')
        .count(),
      2,
    );
    // A single alternate board should replace the empty panel, preserving
    // the lone available score in the other one.
    const partial = raw.catalog
      .filter(
        (m) =>
          !m.ambiguous && tables.text.has(m.id) && !tables.coding.has(m.id),
      )
      .flatMap(({ id }) => {
        const other = unlisted.find(
          (other) =>
            common.filter((k) => tables[k].has(id) && tables[k].has(other))
              .length === 1,
        );
        return other ? [[id, other]] : [];
      })[0];
    assert.ok(
      partial,
      "Expected a pair with one text score and a shared alternative",
    );
    await open(partial, ["text", "coding"]);
    assert.equal(await first.locator("[data-result-only]").count(), 1);
    const replaceEmpty = page.locator(
      'figure[data-board="coding"] [data-switch]',
    );
    assert.equal(await replaceEmpty.count(), 1);
    const alternate = await replaceEmpty.getAttribute("data-switch");
    await replaceEmpty.tap();
    assert.equal(await first.getAttribute("data-board"), "text");
    assert.equal(await first.locator("[data-result-only]").count(), 1);
    assert.equal(
      await page
        .locator('figure[data-board="' + alternate + '"] [data-model]')
        .count(),
      2,
    );
    await capture("coverage-preserve");
    const noPair = pair(false);
    await open(noPair, ["text", "coding"]);
    await page.getByText(/暂无共同榜单/).waitFor();
    await capture("coverage-other");
    for (const id of noPair) {
      const m = raw.catalog.find((m) => m.id === id);
      const k = keys.find((k) => tables[k].has(id));
      if (!m.ambiguous) {
        const hint = page.locator('tr[data-id="' + id + '"] [data-available]');
        assert.ok(
          (await hint.innerText()).includes("#" + tables[k].get(id).rank),
        );
      }
    }
    const shown = noPair.map((id) => keys.find((k) => tables[k].has(id)));
    await open(noPair, shown);
    assert.equal(await page.locator("button[data-switch]").count(), 0);
    assert.equal(await cards.count(), 0);
    assert.equal(await page.locator("[data-result-only]").count(), 2);
    await page.getByText(/暂无共同榜单/).waitFor();
    await capture("coverage-none");
    await open(ids, ["text", "coding"], "");
    assert.equal(await ref.inputValue(), "");
    assert.equal(await saved("watch.v2"), personal);
    assert.equal(await saved("baseline"), id);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
