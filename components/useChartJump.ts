import { useEffect, useRef, useState } from "react";

function modelBars(root: HTMLElement, id: string) {
  return Array.from(
    root.querySelectorAll<HTMLButtonElement>(
      'figure button[data-model="' + CSS.escape(id) + '"]',
    ),
  );
}

// Move only a chart that does not already show the chosen model. Native
// scrolling on the button would also move the document and the other chart.
function locate(cells: HTMLButtonElement[]) {
  for (const cell of cells) {
    const viewport = cell.closest<HTMLElement>("[data-plot-window]");
    if (!viewport) continue;
    const view = viewport.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    if (box.left >= view.left - 1 && box.right <= view.right + 1) continue;
    const delta = (box.left + box.right - view.left - view.right) / 2;
    viewport.scrollBy({
      left: Math.round(delta / box.width) * box.width,
      behavior: "instant",
    });
  }

  const first = cells[0]?.closest("figure");
  const last = cells.at(-1)?.closest("figure");
  if (!first || !last) return;
  cells[0].focus({ preventScroll: true });
  // Show the heading as well as the scores. On a short phone a sole
  // match in the second chart should not end up below the fold.
  const start = first.getBoundingClientRect().top - 8;
  const end = last.getBoundingClientRect().bottom + 8 - innerHeight;
  // Keep the reference visible when the entire comparison fits.
  if (scrollY + end <= 0) return 0;
  return Math.max(0, scrollY + Math.min(start, Math.max(0, end)));
}

export function useChartJump(selection: string[]) {
  const bar = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const target = selection.length === 1 ? selection[0] : undefined;
  // The same selection can refer to a different pair of charts after a
  // board switch. Observe the current buttons, including horizontal clips.
  useEffect(() => {
    const root = bar.current?.closest("main");
    const first = root?.querySelector("figure");
    if (!root || !first) return;
    const cells = target ? modelBars(root, target) : [];
    const hidden = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        if (!target) {
          const [entry] = entries;
          setAway(
            entry.boundingClientRect.top < -8 && entry.intersectionRatio < 0.8,
          );
          return;
        }
        for (const entry of entries) {
          if (entry.intersectionRatio < 0.98) hidden.add(entry.target);
          else hidden.delete(entry.target);
        }
        setAway(cells.length > 0 && hidden.size > 0);
      },
      { threshold: [0, 0.8, 0.98, 1] },
    );
    if (cells.length) cells.forEach((cell) => observer.observe(cell));
    else observer.observe(first);
    return () => observer.disconnect();
  }, [selection, target]);

  function jump() {
    const root = bar.current?.closest("main");
    if (!root) return;
    let top: number | undefined = 0;
    if (target) top = locate(modelBars(root, target));
    else
      root
        .querySelector<HTMLButtonElement>("figure figcaption button")
        ?.focus({ preventScroll: true });
    if (top !== undefined)
      window.scrollTo({
        top,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  return { bar, away, jump };
}
