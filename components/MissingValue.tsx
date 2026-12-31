// A dash can be skipped by a reader's punctuation settings. Keep its
// meaning in the accessibility tree without changing copied table text.
export function MissingValue({ label }: { label: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{label}</span>
    </>
  );
}
