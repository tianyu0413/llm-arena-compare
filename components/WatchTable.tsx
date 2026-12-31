import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Ellipsis,
  Pin,
} from "lucide-react";
import { useState } from "react";
import {
  brands,
  columns,
  labels,
  value,
  type Item,
  type Lang,
  type Column,
} from "@/lib/watch";
export function Identity({ m }: { m: Item }) {
  const [name, icon] = brands[m.organization] ?? [m.organization];
  return (
    <span className="identity">
      <span className="logo">
        {icon ? (
          <span
            className={
              icon === "kimi-color"
                ? "kimi"
                : icon.includes("color")
                  ? ""
                  : "mono"
            }
            style={{ backgroundImage: "url(/brands/" + icon + ".svg)" }}
          />
        ) : (
          name[0].toUpperCase()
        )}
      </span>
      <span>
        <b>{m.name}</b>
        <small>
          {name}
          {m.ambiguous
            ? " · " +
              (m.text ? "Text" : "WebDev") +
              " #" +
              (m.text ?? m.code)?.rank
            : ""}
        </small>
      </span>
    </span>
  );
}
function Metric({ m, c }: { m: Item; c: Column }) {
  const n = value(m, c);
  if (n == null) return <span className="miss">—</span>;
  if (typeof n === "string") return n;
  const b = c[0] === "t" ? m.text : m.code;
  if (c === "tr" || c === "wr") {
    const d = b?.change;
    return (
      <span className="rank">
        {n}
        <span className={d ? (d > 0 ? "up" : "down") : "miss"}>
          {d == null ? "—" : d === 0 ? "·" : (d > 0 ? "▲" : "▼") + Math.abs(d)}
        </span>
      </span>
    );
  }
  if (c === "ts" || c === "ws")
    return (
      <span title={"CI " + b?.ci} className="score">
        {Math.round(n)}
      </span>
    );
  if (c === "context")
    return (
      <span title={n.toLocaleString("en-US")}>
        {Intl.NumberFormat("en-US", {
          notation: "compact",
          maximumFractionDigits: 2,
        }).format(n)}
      </span>
    );
  if (c.startsWith("price")) return <span title={m.router}>${n}</span>;
  return n.toLocaleString("en-US");
}
type Props = {
  items: Item[];
  t: Lang;
  visible: readonly Column[];
  selected?: string[];
  select?: (ids: string[]) => void;
  manage?: (m: Item) => void;
  pins?: string[];
  sort?: Column;
  direction?: number;
  reset?: () => void;
  reverse?: () => void;
  onSort?: (c: Column) => void;
};
export function WatchTable({
  items,
  t,
  visible,
  selected = [],
  select,
  manage,
  pins,
  sort,
  direction,
  onSort,
  reset,
  reverse,
}: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const names = labels(t);
  const all = items.length === selected.length;
  const toggle = (ids: string[], id: string) =>
    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  return (
    <div className="sheet">
      <table>
        <thead>
          <tr>
            {select && (
              <th className="check">
                <input
                  aria-label={t("全选", "Select all")}
                  type="checkbox"
                  checked={all}
                  ref={(el) => {
                    if (el) el.indeterminate = !all && selected.length > 0;
                  }}
                  onChange={() => select(all ? [] : items.map((m) => m.id))}
                />
              </th>
            )}
            <th className="model">
              {t("模型", "Model")}
              {onSort && (
                <span className="mobile-sort">
                  <select
                    aria-label={t("排序", "Sort")}
                    value={sort ?? ""}
                    onChange={(e) =>
                      e.target.value
                        ? onSort(e.target.value as Column)
                        : reset?.()
                    }
                  >
                    <option value="">{t("手动排序", "Manual order")}</option>
                    {visible.map((c) => (
                      <option key={c} value={c}>
                        {names[c]}
                      </option>
                    ))}
                  </select>
                  {sort && (
                    <button
                      aria-label={t("反转排序", "Reverse sort")}
                      onClick={reverse}
                    >
                      {direction === 1 ? <ArrowUp /> : <ArrowDown />}
                    </button>
                  )}
                </span>
              )}
            </th>
            {visible.map((c) => (
              <th
                key={c}
                aria-sort={
                  sort === c
                    ? direction === 1
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                {onSort ? (
                  <button
                    onClick={() => onSort(c)}
                    className={sort === c ? "accent" : ""}
                  >
                    {names[c]}
                    {sort !== c ? (
                      <ArrowUpDown />
                    ) : direction === 1 ? (
                      <ArrowUp />
                    ) : (
                      <ArrowDown />
                    )}
                  </button>
                ) : (
                  names[c]
                )}
              </th>
            ))}
            {manage && <th className="actions" />}
          </tr>
        </thead>
        <tbody>
          {items.map((m) => {
            const open = expanded.includes(m.id);
            return (
              <tr
                key={m.id}
                className={selected.includes(m.id) ? "selected" : ""}
              >
                {select && (
                  <td className="check">
                    <input
                      type="checkbox"
                      aria-label={m.name}
                      checked={selected.includes(m.id)}
                      onChange={() => select(toggle(selected, m.id))}
                    />
                  </td>
                )}
                <td className="model">
                  <button
                    className="row-name"
                    aria-expanded={open}
                    onClick={() => setExpanded(toggle(expanded, m.id))}
                  >
                    <Identity m={m} />
                    {pins?.includes(m.id) && <Pin size={14} />}
                    <ChevronDown className="expand" />
                  </button>
                  <div className="mobilemetrics">
                    {(open
                      ? visible
                      : visible
                          .filter((c): boolean => c === "tr" || c === "wr")
                          .concat(
                            visible.filter((c) => c !== "tr" && c !== "wr"),
                          )
                          .slice(0, 2)
                    ).map((c) => (
                      <span key={c}>
                        <small>{names[c]}</small>
                        <Metric m={m} c={c} />
                      </span>
                    ))}
                  </div>
                  {open && (
                    <div className="detail">
                      {columns
                        .filter((c) => !visible.includes(c))
                        .map((c) => (
                          <span key={c}>
                            {names[c]} <Metric m={m} c={c} />
                          </span>
                        ))}
                      {m.router && (
                        <a
                          href={"https://openrouter.ai/" + m.router}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {m.router}
                        </a>
                      )}
                    </div>
                  )}
                </td>
                {visible.map((c) => (
                  <td key={c}>
                    <Metric m={m} c={c} />
                  </td>
                ))}
                {manage && (
                  <td className="actions">
                    <button
                      aria-label={t("管理 ", "Manage ") + m.name}
                      onClick={() => manage(m)}
                    >
                      <Ellipsis />
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
