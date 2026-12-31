import { trackPageErrors } from "./browser-errors.mjs";
import assert from "node:assert/strict";

export async function verifyRates({ browser, base, raw, save }) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
    locale: "zh-CN",
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    colorScheme: "dark",
  });
  const p = await context.newPage();
  const errors = [];
  await trackPageErrors(p, errors);
  const q = (s) => p.locator(s);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const body = q("dialog [data-mode]");
  const shown = q("dialog [data-rate-model]");
  const trigger = q("dialog button").filter({
    hasText: /查看分档|查看分时|Price tiers|Tiered|Time-based/,
  });
  const hasRates = (m) => m.priceTiers?.length || m.timeRates?.length;
  const mixed = raw.catalog.filter(hasRates).reverse();
  const simple = raw.catalog
    .filter((m) => m.router && !hasRates(m) && !m.routerExpiry)
    .slice(0, 2);
  const open = async (models) => {
    const url = new URL(base);
    url.searchParams.set("models", models.map((m) => m.id).join(","));
    await p.goto(url.href);
    await button("七榜对比").click();
    await body.waitFor();
  };
  const frame = () =>
    p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      );
    });
  const scroll = () => body.evaluate((el) => [el.scrollLeft, el.scrollTop]);
  const check = async (models) => {
    await trigger.focus();
    await p.keyboard.press("Enter");
    await shown.first().waitFor();
    await frame();
    assert.equal(await body.isVisible(), false);
    assert.equal(
      await button("返回七榜对比").evaluate(
        (b) => b === document.activeElement,
      ),
      true,
    );
    const cards = await shown.evaluateAll((nodes) =>
      nodes.map((n) => ({
        id: n.dataset.rateModel,
        text: n.innerText,
        route: n.querySelector("a")?.href,
        over: n.scrollWidth > n.clientWidth + 1,
        headings: [...n.querySelectorAll("td[headers]")].map((td) =>
          td.headers.split(" ").map((key) => {
            const h = document.getElementById(key);
            if (h.scope === "row")
              return [h.scope, h === td.parentElement.cells[0]];
            return [
              h.scope,
              h.closest("tbody")?.dataset.rateModel ?? h.textContent,
            ];
          }),
        ),
      })),
    );
    assert.deepEqual(
      cards.map((c) => c.id),
      models.map((m) => m.id),
    );
    cards.forEach(({ text, route, over, headings }, i) => {
      const m = models[i];
      assert.equal(route, "https://openrouter.ai/" + m.router);
      assert.equal(over, false);
      const rates = [m, ...(m.priceTiers ?? []), ...(m.timeRates ?? [])];
      assert.equal(headings.length, rates.length * 2);
      for (const [index, headers] of headings.entries()) {
        assert.deepEqual(headers, [
          ["rowgroup", m.id],
          ["row", true],
          ["col", index % 2 ? "输出价" : "输入价"],
        ]);
      }
      for (const r of rates) {
        for (const v of [r.priceInput, r.priceOutput])
          if (v) assert.ok(text.includes("$" + v));
        if (r.minPromptTokens)
          assert.ok(
            text.includes(
              "输入超过 " + r.minPromptTokens.toLocaleString("en-US"),
            ),
          );
        if (r.utcStart) {
          assert.ok(
            text.includes(r.utcStart) &&
              text.includes(r.utcEnd) &&
              text.includes("UTC"),
          );
        }
      }
    });
  };
  try {
    await open(simple);
    assert.equal(await trigger.count(), 0);
    // Route removals or price changes can leave no conditional examples.
    if (!mixed.length) return;
    await open([simple[0], ...mixed, simple[1]]);
    const price = q('dialog [data-measure="priceInput"] > button');
    if (await price.count()) {
      // Expanding a measure at the lower edge must expose its results
      // without moving the page behind the modal or losing focus.
      const last = q('dialog [data-measure="context"] > button');
      await body.evaluate((e) => (e.scrollTop = e.scrollHeight));
      await last.focus();
      const behind = await p.evaluate(() => scrollY);
      await p.keyboard.press("Enter");
      await frame();
      assert.equal(await p.evaluate(() => scrollY), behind);
      assert.ok(
        await last.evaluate((button) => {
          const region = button.closest("[data-mode]").getBoundingClientRect();
          const first = button.nextElementSibling
            .querySelector("li")
            .getBoundingClientRect();
          return (
            button === document.activeElement &&
            button.getBoundingClientRect().top >= region.top - 1 &&
            first.bottom <= region.bottom + 1
          );
        }),
        "First result hidden below expanded heading",
      );
      await p.keyboard.press("Enter");
      await price.tap();
      await check(mixed);
      await save(p, "tiered-prices-320");
      await p.keyboard.press("Escape");
      await body.waitFor();
      await frame();
      assert.equal(await price.getAttribute("aria-expanded"), "true");
      assert.equal(
        await trigger.evaluate((b) => b === document.activeElement),
        true,
      );
      await button("并排对比").tap();
    }
    await q("dialog thead").waitFor();
    await body.evaluate((el) =>
      el.scrollTo({
        left: el.scrollWidth,
        top: el.scrollHeight,
        behavior: "instant",
      }),
    );
    await frame();
    const end = await scroll();
    await save(p, "tiered-last-page");
    await check(mixed);
    await button("返回七榜对比").tap();
    await body.waitFor();
    await frame();
    const here = await scroll();
    assert.ok(
      here.every((v, i) => Math.abs(v - end[i]) < 2),
      "Lost matrix position " + end + " → " + here,
    );
    await save(p, "tiered-returned");
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.emulateMedia({ colorScheme: "light" });
    await open([
      mixed.at(-1),
      simple[0],
      ...(mixed.length > 1 ? [mixed[0]] : []),
    ]);
    await check(mixed.length > 1 ? [mixed.at(-1), mixed[0]] : mixed);
    await save(p, "tiered-prices-desktop");
    await button("关闭").click();
    await q("dialog").waitFor({ state: "detached" });
    // In a personal list another tab can remove the last conditional
    // model and then undo. A return to the matrix must be permanent.
    const watch = [simple[0].id, mixed[0].id, simple[1].id];
    await p.evaluate(
      (ids) =>
        localStorage.setItem("llm-arena-compare:watch.v2", JSON.stringify(ids)),
      watch,
    );
    await p.goto(base);
    await button("七榜对比").click();
    await check([mixed[0]]);
    const peer = await context.newPage();
    await peer.goto(base);
    const target = peer.locator('tr[data-id="' + mixed[0].id + '"]');
    await target.locator("button[aria-label^=管理]").click();
    await peer.getByRole("button", { name: "从自选移除", exact: true }).click();
    await body.waitFor();
    assert.equal(
      await body.evaluate((el) => el === document.activeElement),
      true,
    );
    await peer.getByRole("button", { name: "撤销", exact: true }).click();
    await trigger.waitFor();
    assert.equal(await shown.count(), 0);
    assert.equal(await body.isVisible(), true);
    await peer.close();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
