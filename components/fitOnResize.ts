// Fitting chart labels or model columns can change the observed height.
// Fit visible content before paint. A dialog may still be closed on mount.
// Coalesce later measurements outside the observer's delivery cycle.
export function fitOnResize(node: HTMLElement, fit: () => void) {
  let frame = 0;
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      fit();
    });
  };
  if (node.clientWidth) fit();
  else schedule();
  const observer = new ResizeObserver(schedule);
  observer.observe(node);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}
