import assert from "node:assert/strict";
import { trackPageErrors } from "./browser-errors.mjs";

// A large viewport should neither stretch a pair to opposite edges nor
// force the user to page through a normal six-model comparison.
export async function verifyComparisonLayout({ browser, base, raw }) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: "reduce",
  });
  const errors = [];
  await trackPageErrors(page, errors);
  const coding = new Set(raw.boards.coding.rows.map(([i]) => i));
  const models = raw.boards.text.rows
    .filter(([i]) => coding.has(i))
    .map(([i]) => raw.catalog[i])
    .filter((m) => !m.ambiguous);
  const ids = models
    .filter((m) => m.name.length <= 25)
    .slice(0, 6)
    .map((m) => m.id);
  assert.equal(ids.length, 6);
  const rows = page.locator("tr[data-id] input");

  async function layout(count) {
    const result = await page.locator("[data-plots]").evaluate(async (el) => {
      await document.fonts.ready;
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
      return {
        width: el.clientWidth,
        tableFits: Boolean(document.querySelector(".sheet[data-fits]")),
        overflow: document.documentElement.scrollWidth - innerWidth,
        tracks: [...el.querySelectorAll("[data-track]")].map((host) => ({
          extra: host.scrollWidth - host.clientWidth,
          slots: [...host.firstElementChild.children].map((c) => {
            const rect = c.getBoundingClientRect();
            return [Math.round(rect.x), Math.round(rect.width)];
          }),
        })),
      };
    });
    assert.ok(result.width <= 1000);
    assert.equal(result.overflow, 0);
    assert.ok(result.tableFits);
    const [names, text, code] = result.tracks;
    assert.equal(names.slots.length, count);
    assert.ok(names.extra <= 1);
    assert.deepEqual(text, names);
    assert.deepEqual(code, names);
    for (const [, width] of names.slots) assert.ok(width >= 90 && width <= 200);
  }

  try {
    await page.addInitScript(
      (ids) =>
        localStorage.setItem("llm-arena-compare:watch.v2", JSON.stringify(ids)),
      ids,
    );
    await page.goto(base);
    await rows.first().waitFor();
    await layout(6);
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await layout(6);
    }

    let previous = 0;
    await rows.first().check();
    for (let count = 2; count <= 6; count++) {
      await rows.nth(count - 1).check();
      await layout(count);
      await page.getByRole("button", { name: "八榜对比", exact: true }).click();
      const dialog = page.locator("dialog[open]");
      const matrix = dialog.locator('[data-mode="matrix"]');
      await matrix.waitFor();
      const { width } = await dialog.boundingBox();
      assert.ok(
        width > previous && width < 1000,
        `Dialog for ${count} models is ${width}px after ${previous}px`,
      );
      if (count === 2) assert.ok(width <= 600);
      previous = width;
      assert.ok(
        await matrix.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
    }

    // Keep the version suffix and the pager reachable with a long reference.
    const long = models
      .sort((a, b) => b.name.length - a.name.length)
      .slice(0, 16);
    const params = new URLSearchParams({
      models: long.map((m) => m.id).join(","),
      boards: "text,coding",
      ref: long[0].id,
    });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(base + "/?" + params);
    await page.getByRole("button", { name: "EN", exact: true }).click();
    const more = page.getByRole("button", { name: "More models" });
    await more.waitFor();
    assert.equal(
      await page.locator(".reference select").inputValue(),
      long[0].id,
    );
    assert.ok(
      await more.evaluate(async (el) => {
        await document.fonts.ready;
        const box = el.getBoundingClientRect();
        return (
          box.right <= innerWidth &&
          box.width >= 28 &&
          document.documentElement.scrollWidth <= innerWidth
        );
      }),
    );
    await page.locator("figure [data-model]").first().focus();
    const labels = await page
      .locator("[data-readout] b")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.scrollWidth <= n.clientWidth + 1),
      );
    assert.deepEqual(labels, [true, true]);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
