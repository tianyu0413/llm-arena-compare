export async function trackPageErrors(page, errors) {
  page.on("pageerror", (e) => errors.push(e.message));
  // Chromium reports observer re-entry on window, not always as a
  // Playwright pageerror.
  await page.exposeFunction("recordResizeFailure", (message) => {
    errors.push(message);
  });
  await page.addInitScript(() => {
    window.addEventListener("error", (event) => {
      if (event.message?.includes("ResizeObserver"))
        window.recordResizeFailure(event.message);
    });
  });
}
