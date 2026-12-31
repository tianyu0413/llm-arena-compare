import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Exercise a continuously-open watchlist across a real route expiration,
// then a backgrounded tab that resumes on a later UTC day.
export async function verifyCalendar({ browser, base, raw, save }) {
  const daily = 86400000;
  const expiring = raw.catalog.find((m) => m.routerExpiry && m.priceInput);
  const second = raw.catalog.find((m) => m.router && !m.routerExpiry);
  const t = Date.parse(raw.boards.text.date) + 8 * daily;
  const key = "llm-arena-compare:watch.v2";
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: "Asia/Shanghai",
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let requests = 0;
  page.on("request", (r) => {
    if (r.url() === base + "/api/arena") requests++;
  });
  const ready = () => page.locator("main .toolbar").waitFor();
  const changed = page.getByText(/榜单已超过 7 天/);
  try {
    await page.clock.setFixedTime(new Date(t - 1000));
    await page.goto(base);
    await ready();
    assert.equal(await changed.count(), 0);
    await page.clock.setFixedTime(new Date(t + 1000));
    await page.evaluate(() =>
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      ),
    );
    await changed.waitFor({ timeout: 5000 });
    assert.equal(requests, 1);
    if (expiring && second) {
      const ids = [expiring.id, second.id];
      await page.evaluate(
        ([k, v]) => localStorage.setItem(k, JSON.stringify(v)),
        [key, ids],
      );
      const clock = await context.newPage();
      clock.on("pageerror", (e) => errors.push(e.message));
      let reloads = 0;
      clock.on("request", (r) => {
        if (r.url() === base + "/api/arena") reloads++;
      });
      await clock.clock.install({
        time: new Date(Date.parse(expiring.routerExpiry) - 3600000),
      });
      await clock.goto(base);
      const row = clock.locator('tr[data-id="' + expiring.id + '"]');
      const price = row.locator('td[data-column="priceInput"]');
      await price.waitFor();
      assert.equal((await price.innerText()).trim(), "$" + expiring.priceInput);
      await clock.getByRole("checkbox", { name: "全选", exact: true }).check();
      await save(clock, "expiry-before");
      await clock.clock.fastForward(3600100);
      await price.getByText("—", { exact: true }).waitFor({ timeout: 5000 });
      assert.equal(await clock.locator("tr[data-id] input:checked").count(), 2);
      assert.deepEqual(
        await clock.evaluate((k) => JSON.parse(localStorage.getItem(k)), key),
        ids,
      );
      const download = clock.waitForEvent("download");
      await clock
        .getByRole("button", { name: "导出 CSV", exact: true })
        .click();
      const csv = readFileSync(await (await download).path(), "utf8");
      assert.ok(csv.includes(expiring.id));
      assert.ok(!csv.includes('"' + expiring.router + '"'));
      assert.ok(csv.includes('"' + second.router + '"'));
      await save(clock, "expiry-after");
      assert.equal(reloads, 1);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
