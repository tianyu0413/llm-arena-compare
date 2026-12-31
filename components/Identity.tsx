import { brands, modelLabel, type Item, type Lang } from "@/lib/watch";

export function Identity({
  m,
  t,
  compact = false,
}: {
  m: Item;
  t: Lang;
  compact?: boolean;
}) {
  const [name, icon] = brands[m.organization] ?? [m.organization];
  const mono = icon && !icon.includes("color");
  return (
    <span className={"identity" + (compact ? " compact" : "")}>
      <span
        className={"logo" + (mono ? " mono" : "")}
        aria-hidden="true"
        style={
          icon
            ? { backgroundImage: "url(/brands/" + icon + ".svg)" }
            : undefined
        }
      >
        {!icon && name[0]?.toUpperCase()}
      </span>
      <span>
        <b>{modelLabel(m, t)}</b>
        {!compact && <small>{name}</small>}
      </span>
    </span>
  );
}
