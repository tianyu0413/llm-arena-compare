// Keep the intended row in view through the React update and the chart
// resize pass. Always let a new gesture or key press take precedence.
function afterLayout(anchor: HTMLElement, distance: () => number) {
  const observer = new AbortController();
  const stop = () => observer.abort();
  for (const name of ["touchmove", "wheel", "keydown", "pointerdown"]) {
    window.addEventListener(name, stop, {
      signal: observer.signal,
      passive: true,
    });
  }
  let frames = 2;
  function align() {
    if (!anchor.isConnected || observer.signal.aborted) return stop();
    const delta = distance();
    if (Math.abs(delta) >= 0.5)
      window.scrollBy({ top: delta, behavior: "instant" });
    if (--frames) requestAnimationFrame(align);
    else stop();
  }
  requestAnimationFrame(align);
}

// A selection either sits inside the view switcher or replaces it on phones.
function barHeight(main: HTMLElement) {
  return (
    main.querySelector<HTMLElement>(":scope > .bulk, .details-heading")
      ?.offsetHeight ?? 0
  );
}

export function anchorSelection(input: HTMLInputElement) {
  const main = input.closest("main");
  const row = input.closest("tr");
  if (!main || !row) return;
  // Keep the first screen still when a selected model has a shorter label.
  if (!window.scrollY) {
    const plots = main.querySelector<HTMLElement>("[data-plots]");
    if (plots && plots.clientWidth >= 840) {
      plots.style.setProperty(
        "--selection-height",
        plots.getBoundingClientRect().height + "px",
      );
      return;
    }
  }
  const start = row.getBoundingClientRect().top;
  const head = row.closest("table")?.tHead;
  const inHeader = head?.contains(input);
  if (inHeader && start <= barHeight(main) + 1) return;
  afterLayout(row, () => {
    const rect = row.getBoundingClientRect();
    const labels =
      !inHeader && row.closest("[data-fits]") ? (head?.offsetHeight ?? 0) : 0;
    const target = Math.max(
      barHeight(main) + labels,
      Math.min(start, innerHeight - rect.height),
    );
    return rect.top - target;
  });
}

// Sorts and rank changes start at the first result. Switching between
// the two views of the same list keeps the model in the middle of the page.
export function positionList(control: HTMLElement, keepModel = false) {
  const main = control.closest("main");
  const section = main?.querySelector<HTMLElement>(".sheet, [data-movements]");
  if (
    !main ||
    !section ||
    !window.scrollY ||
    section.getBoundingClientRect().top >= barHeight(main) - 1
  )
    return;
  const row = keepModel
    ? document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest("tr")
    : null;
  const id = row?.dataset.id;
  const y = row?.getBoundingClientRect().top ?? 0;
  afterLayout(main, () => {
    const next = main.querySelector<HTMLElement>(".sheet, [data-movements]");
    if (!next) return 0;
    const model =
      id && next.querySelector('tr[data-id="' + CSS.escape(id) + '"]');
    return model
      ? model.getBoundingClientRect().top - y
      : next.getBoundingClientRect().top - barHeight(main);
  });
}

// A tap on the last visible model can otherwise expand entirely below
// the fold. Reveal the new row while keeping its trigger below both bars.
export function revealDetails(button: HTMLButtonElement) {
  const row = button.closest("tr");
  const main = row?.closest("main");
  if (!row || !main) return;
  afterLayout(row, () => {
    const details = row.nextElementSibling;
    if (!details || button.getAttribute("aria-expanded") !== "true") return 0;
    const head = row.closest("table")?.tHead;
    const labels =
      head && getComputedStyle(head).position === "sticky"
        ? head.offsetHeight
        : 0;
    const room = row.getBoundingClientRect().top - barHeight(main) - labels;
    const hidden = details.getBoundingClientRect().bottom + 6 - innerHeight;
    return Math.min(room, Math.max(0, hidden));
  });
}
