import assert from "node:assert/strict";

// Use whole, exact IDs with punctuation. A shared fragment can be opened
// through navigation in an existing tab or loaded as a new private view.
export async function verifyLinks({ browser, base, raw, save }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const key = "llm-arena-compare:watch.v2";
  const saved = (p) => p.evaluate((key) => localStorage.getItem(key), key);
  const rows = (p) =>
    p
      .locator("tr[data-id]")
      .evaluateAll((els) => els.map((el) => el.dataset.id));
  const waitForCount = (p, n) =>
    p.waitForFunction(
      (n) => document.querySelectorAll("tr[data-id]").length === n,
      n,
    );
  const page = await context.newPage();
  try {
    const from = base + "/?keep=yes";
    await page.goto(from);
    await page.locator("figure").first().waitFor();
    const initial = await saved(page);
    const all = raw.catalog.slice(-65).map((m) => m.id);
    const sender = await browser.newPage({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await sender.addInitScript(
      ([key, list]) => localStorage.setItem(key, JSON.stringify(list)),
      [key, all],
    );
    await sender.goto(base + "/?private=stay#anchor");
    await waitForCount(sender, all.length);
    await button(sender, "分享对比").click();
    await sender.getByText("已复制对比链接").waitFor();
    const url = new URL(
      await sender.evaluate(() => navigator.clipboard.readText()),
    );
    assert.ok(url.hash.startsWith("#models="));
    assert.equal(url.search, "");
    assert.equal(url.hash.includes("private"), false);
    const shared = new URLSearchParams(url.hash.slice(1));
    assert.deepEqual(shared.get("models").split(","), all);
    await sender.close();
    const fresh = await context.newPage();
    const result = await fresh.goto(url.href);
    assert.equal(result.status(), 200);
    await waitForCount(fresh, all.length);
    assert.deepEqual(await rows(fresh), all);
    assert.equal(await saved(fresh), initial);
    await fresh.close();

    // An existing personal tab should not keep a stale dialog or selected
    // models when the user pastes a comparison into the same tab.
    await page.locator("tr[data-id] input").first().check();
    await button(page, "添加模型").tap();
    await page.locator("dialog[open]").waitFor();
    await page.goto(from + url.hash);
    await waitForCount(page, all.length);
    assert.equal(await page.locator("dialog[open],.bulk").count(), 0);
    assert.equal(await saved(page), initial);
    assert.deepEqual(await rows(page), all);
    await button(page, "综合文本").tap();
    await page.locator('[data-board-option="chinese"]').tap();
    const keys = () =>
      page
        .locator("figure")
        .evaluateAll((els) => els.map((e) => e.dataset.board));
    assert.deepEqual(await keys(), ["chinese", "coding"]);
    await save(page, "long-link");
    shared.set("models", all.slice(0, 3).join(","));
    shared.set("boards", "math,hard");
    await page.goto(from + "#" + shared);
    await waitForCount(page, 3);
    assert.deepEqual(await keys(), ["math", "hard"]);
    await page.goBack();
    await waitForCount(page, all.length);
    assert.deepEqual(await keys(), ["text", "coding"]);
    await button(page, "我的自选").tap();
    await waitForCount(page, JSON.parse(initial).length);
    assert.equal(page.url(), from);
    assert.equal(await saved(page), initial);
    assert.equal(await page.locator("tr[data-id] input:checked").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
