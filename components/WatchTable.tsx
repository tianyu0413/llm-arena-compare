import { LinkedRow } from "./LinkedModels";
import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Clock3,
  Ellipsis,
  Pin,
} from "lucide-react";
import {
  boardName,
  brands,
  columns,
  labels,
  modelLabel,
  rateLabel,
  value,
  type Boards,
  type Column,
  type Item,
  type Lang,
  type Pair,
} from "@/lib/watch";
import { kinds } from "@/lib/arena";
import { difference, displayScore } from "@/lib/comparison";
import { Identity } from "./Identity";
import { Pricing, price, ProviderNote, RateLink } from "./Pricing";
import { anchorSelection, positionList, revealDetails } from "./listPosition";
import { MissingValue } from "./MissingValue";
import styles from "./WatchTable.module.css";

type Props = {
  items: Item[];
  t: Lang;
  boards: Boards;
  pair: Pair;
  colors: Map<string, string>;
  baseline: string;
  onBaseline: (id: string) => void;
  visible: readonly Column[];
  prices?: boolean;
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

const compactNumber = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const numeric = new Intl.NumberFormat("en-US");
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
const pairColumn: Partial<Record<Column, Column>> = {
  tr: "ts",
  ts: "tr",
  wr: "ws",
  ws: "wr",
};

// On narrow screens keep the active sort visible, then give each board a
// column. A score and its rank can share the same cell.
export function narrowColumns(visible: readonly Column[], sort?: Column) {
  const candidates: Column[] = [
    ...(sort ? [sort] : []),
    "ts",
    "ws",
    ...visible,
  ];
  const shown = new Set<Column>();
  for (const c of candidates) {
    if (visible.includes(c) && !shown.has(pairColumn[c] ?? c)) shown.add(c);
    if (shown.size === 2) break;
  }
  return shown;
}

// A model can appear exclusively on other boards. Show where it is
// listed, without presenting that score as a result on either active board.
function otherRanks(m: Item, pair: Pair, t: Lang) {
  if (m.ambiguous || pair.some((k) => m[k])) return;
  const available = kinds.filter((k) => m[k]);
  const shown = available.length <= 2 ? available : available.slice(0, 1);
  return (
    <span className={styles.other} data-available>
      {shown.map((k) => (
        <span key={k}>
          {boardName(t, k)} #{m[k]?.rank}
        </span>
      ))}
      {available.length > 2 && (
        <span>
          {t(
            "另 " + (available.length - 1) + " 榜",
            "+" + (available.length - 1) + " boards",
          )}
        </span>
      )}
    </span>
  );
}

function contextLabel(m: Item, t: Lang) {
  if (!m.context)
    return m.router ? t("上限 —", "Max context —") : t("暂无报价", "No price");
  return (
    <span
      className={styles.context}
      title={t("上下文上限 · Token", "Maximum context · tokens")}
    >
      <span>{t("上下文上限", "Max context")}</span>{" "}
      <span>{numeric.format(Number(m.context))}</span>
    </span>
  );
}

type MetricProps = Pick<Props, "t" | "pair" | "boards"> & {
  m: Item;
  c: Column;
  exact?: boolean;
};

function Metric({ m, c, t, pair, boards, exact }: MetricProps) {
  const n = value(m, c, pair);
  if (n == null)
    return (
      <span className={styles.missing}>
        {m.ambiguous && pairColumn[c] ? (
          t("未匹配", "No match")
        ) : (
          <MissingValue
            label={
              pairColumn[c]
                ? t("未上榜", "Unranked")
                : t("暂无数据", "Unavailable")
            }
          />
        )}
      </span>
    );
  if (c === "tr" || c === "wr") {
    const k = pair[c === "tr" ? 0 : 1];
    const d = m[k]?.change;
    const previous = boards[k].previousDate;
    const description =
      d == null || !previous
        ? t("无可比排名", "No comparable previous rank")
        : t("与 " + previous + " 相比", "Since " + previous) +
          " · " +
          (d === 0
            ? t("持平", "Unchanged")
            : d > 0
              ? t("上升 " + d + " 位", "Up " + d)
              : t("下降 " + Math.abs(d) + " 位", "Down " + Math.abs(d)));
    return (
      <span className={styles.rank}>
        #{n}
        <span
          className={d ? (d > 0 ? styles.up : styles.down) : styles.neutral}
          title={description}
        >
          <span className="sr-only">{description}</span>
          <span aria-hidden="true">
            {d == null
              ? "—"
              : d === 0
                ? "·"
                : (d > 0 ? "↑" : "↓") + Math.abs(d)}
          </span>
        </span>
      </span>
    );
  }
  if (c === "ts" || c === "ws")
    return <span className={styles.score}>{displayScore(n).toFixed(1)}</span>;
  if (c === "context")
    return (
      <span title={numeric.format(n) + " tokens"}>
        {exact ? numeric.format(n) : compactNumber.format(n)}
      </span>
    );
  if (c === "priceInput" || c === "priceOutput")
    return <span title={rateLabel(m, t) ?? m.router}>{price(m[c], t)}</span>;
  return numeric.format(n);
}

type DetailProps = Pick<
  Props,
  "boards" | "pair" | "t" | "visible" | "baseline" | "onBaseline" | "prices"
> & {
  m: Item;
  comparable: boolean;
  narrow: Set<Column>;
  gaps: Set<Column>;
};
function Details({
  boards,
  pair,
  t,
  visible,
  m,
  baseline,
  onBaseline,
  comparable,
  narrow,
  gaps,
  prices,
}: DetailProps) {
  const names = labels(t, pair);
  const hasRates = !!rateLabel(m, t);
  const here = pair.some((k) => m[k]);
  const details = columns.filter((c) => {
    if (c === "context") return !prices && (here || !!m.context);
    if (c === "priceInput" || c === "priceOutput")
      return !hasRates && !prices && (here || !!m.router);
    return here;
  });
  return (
    <div className={styles.detail}>
      <div className={styles.meta}>
        <b>{brands[m.organization]?.[0] ?? m.organization}</b>
        {m.router && <RateLink router={m.router} />}
        {m.ambiguous && (
          <span>{t("同名，按榜单独立列出", "Same name · kept separate")}</span>
        )}
        {comparable && (
          <button
            type="button"
            disabled={baseline === m.id}
            onClick={() => onBaseline(m.id)}
          >
            {baseline === m.id
              ? t("当前参照", "Current reference")
              : t("设为参照", "Set as reference")}
          </button>
        )}
      </div>
      {!here && (
        <div className={styles.available}>
          <span>
            {m.ambiguous
              ? t("当前两榜未匹配", "Unmatched here")
              : t("当前两榜暂无数据", "No scores on either board")}
          </span>
          {kinds.map(
            (k) =>
              m[k] && (
                <b key={k}>
                  {boardName(t, k)} #{m[k].rank} ·{" "}
                  {displayScore(m[k].score).toFixed(1)}
                </b>
              ),
          )}
        </div>
      )}
      {!!details.length && (
        <dl className={styles.metrics}>
          {details.map((c) => (
            <div
              key={c}
              data-shown={visible.includes(c) && c !== "context"}
              data-compact={
                c !== "context" &&
                visible.includes(c) &&
                (narrow.has(c) ||
                  (narrow.has(pairColumn[c] ?? c) &&
                    !gaps.has(pairColumn[c] ?? c)))
              }
            >
              <dt>
                {c === "context" ? t("上下文上限", "Context limit") : names[c]}
              </dt>
              <dd>
                <Metric {...{ m, c, t, pair, boards }} exact />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <Pricing item={m} t={t} withBase />
      {m.router && <ProviderNote t={t} />}
    </div>
  );
}

export function WatchTable({
  items,
  t,
  boards,
  pair,
  colors,
  visible,
  prices = false,
  selected = [],
  select,
  manage,
  pins,
  baseline,
  onBaseline,
  sort,
  direction,
  onSort,
  reset,
  reverse,
}: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const sheet = root.current!;
    const table = sheet.querySelector("table")!;
    const measure = () =>
      sheet.toggleAttribute(
        "data-fits",
        table.offsetWidth <= sheet.clientWidth,
      );
    const observer = new ResizeObserver(measure);
    observer.observe(sheet);
    observer.observe(table);
    measure();
    return () => observer.disconnect();
  }, []);
  const names = labels(t, pair);
  const narrow = narrowColumns(visible, sort);
  // Sorting by output cost can hide the input column on smaller screens.
  const inputVisible = visible.includes("priceInput");
  const sortOptions: readonly Column[] = prices
    ? [...visible, "context"]
    : visible;
  const checked = new Set(selected);
  const all = items.length > 0 && items.every((m) => checked.has(m.id));
  const focused = checked.size >= 2;
  const group = focused ? items.filter((m) => checked.has(m.id)) : items;
  const best = pair.map((k) => {
    const scores = group.flatMap((m) =>
      m[k] ? [displayScore(m[k].score)] : [],
    );
    return scores.length < 2 ? null : Math.max(...scores);
  });
  // These distances always describe the comparison group. Changing a plot's
  // reference never moves the goalpost in the watchlist.
  const gaps = new Set<Column>();
  if (best[0] !== null) gaps.add("ts");
  if (best[1] !== null) gaps.add("ws");
  const distanceLabel = focused
    ? t("距组内最高", "To group top")
    : t("距最高", "To top");
  const SortArrow = direction === 1 ? ArrowUp : ArrowDown;
  return (
    <div
      ref={root}
      className={styles.sheet + " sheet"}
      data-prices={prices}
      data-dense={visible.length >= 8 ? "" : undefined}
    >
      <div className={styles.scroller}>
        <table
          aria-label={
            prices
              ? t("模型价格", "Model prices")
              : t("模型明细", "Model details")
          }
        >
          <thead>
            <tr>
              {select && (
                <th className={styles.check} scope="col">
                  <label>
                    <input
                      aria-label={t("全选", "Select all")}
                      type="checkbox"
                      checked={all}
                      ref={(node) => {
                        if (node) node.indeterminate = !all && checked.size > 0;
                      }}
                      onChange={(e) => {
                        anchorSelection(e.currentTarget);
                        select(all ? [] : items.map((m) => m.id));
                      }}
                    />
                  </label>
                </th>
              )}
              <th className={styles.model} scope="col">
                <span className={onSort ? styles.full : ""}>
                  {t("模型", "Model")}
                </span>
                {onSort && (
                  <span className={styles.mobileSort}>
                    <label>
                      {prices && sort === "context"
                        ? names.context
                        : t("排序", "Sort")}
                      <ChevronDown />
                      <select
                        value={sort ?? ""}
                        aria-label={t("排序", "Sort")}
                        onChange={(e) => {
                          positionList(e.currentTarget);
                          if (e.target.value) onSort(e.target.value as Column);
                          else reset?.();
                        }}
                      >
                        <option value="">
                          {prices
                            ? t("按明细顺序", "Details order")
                            : t("手动排序", "Manual order")}
                        </option>
                        {sortOptions.map((c) => (
                          <option key={c} value={c}>
                            {names[c]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {sort && reverse && (
                      <button
                        type="button"
                        aria-label={t("反转排序", "Reverse sort")}
                        onClick={(e) => {
                          positionList(e.currentTarget);
                          reverse();
                        }}
                      >
                        <SortArrow />
                      </button>
                    )}
                  </span>
                )}
              </th>
              {visible.map((c) => {
                const active = sort === c;
                const Icon = active ? SortArrow : ArrowUpDown;
                const label = pairColumn[c]
                  ? boardName(t, pair[c[0] === "t" ? 0 : 1])
                  : names[c];
                const text = (
                  <>
                    <span className={styles.full}>{names[c]}</span>
                    <span className={styles.short}>{label}</span>
                    {gaps.has(c) && (
                      <span className={styles.gapHeading}>
                        {t("距最高", "To top")}
                      </span>
                    )}
                  </>
                );
                return (
                  <th
                    scope="col"
                    key={c}
                    data-narrow={narrow.has(c)}
                    data-gap-column={gaps.has(c)}
                    data-column={c}
                    aria-sort={
                      active
                        ? direction === 1
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    {onSort ? (
                      <button
                        type="button"
                        className={styles.sort}
                        aria-label={names[c]}
                        onClick={(e) => {
                          positionList(e.currentTarget);
                          onSort(c);
                        }}
                      >
                        {text}
                        <Icon />
                      </button>
                    ) : (
                      text
                    )}
                  </th>
                );
              })}
              {manage && (
                <th scope="col" className={styles.actions}>
                  <span className="sr-only">{t("管理", "Manage")}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((m) => {
              const open = expanded.includes(m.id),
                name = modelLabel(m, t),
                status = checked.has(m.id);
              const canCompare =
                (!focused || status) &&
                pair.some((k, i) => m[k] && best[i] !== null);
              const rateInfo = rateLabel(m, t);
              const toggleRow = (event: MouseEvent<HTMLButtonElement>) => {
                if (!open) revealDetails(event.currentTarget);
                setExpanded(toggle(expanded, m.id));
              };
              const shared = { boards, pair, t, m };
              return (
                <Fragment key={m.id}>
                  <LinkedRow model={m.id} data-id={m.id} data-selected={status}>
                    {select && (
                      <td className={styles.check}>
                        <label>
                          <input
                            type="checkbox"
                            aria-label={name}
                            checked={status}
                            onChange={(e) => {
                              anchorSelection(e.currentTarget);
                              select(toggle(selected, m.id));
                            }}
                          />
                        </label>
                      </td>
                    )}
                    <th scope="row" className={styles.model}>
                      <button
                        type="button"
                        className={styles.name}
                        aria-expanded={open}
                        onClick={toggleRow}
                      >
                        <i style={{ backgroundColor: colors.get(m.id) }} />
                        <Identity
                          m={m}
                          t={t}
                          compact
                          detail={
                            prices ? contextLabel(m, t) : otherRanks(m, pair, t)
                          }
                        />
                        {pins?.includes(m.id) && (
                          <Pin
                            className={styles.pin}
                            aria-label={t("已置顶", "Pinned")}
                          />
                        )}
                        <ChevronDown className={styles.expand} />
                      </button>
                    </th>
                    {visible.map((c) => {
                      const slot = c === "ts" ? 0 : c === "ws" ? 1 : null;
                      const primary = slot === null ? null : m[pair[slot]];
                      const leading = !!(
                        primary &&
                        slot !== null &&
                        (status || !focused) &&
                        displayScore(primary.score) === best[slot]
                      );
                      const top = slot === null ? null : best[slot];
                      const gap =
                        primary && top !== null && (status || !focused)
                          ? difference(primary.score, top)
                          : undefined;
                      const second = pairColumn[c];
                      const tiered =
                        (c === "priceInput" || c === "priceOutput") &&
                        !!rateInfo;
                      const metric = <Metric {...shared} c={c} />;
                      return (
                        <td
                          key={c}
                          data-narrow={narrow.has(c)}
                          data-column={c}
                          data-leading={leading}
                        >
                          {tiered ? (
                            <button
                              type="button"
                              className={styles.price}
                              data-marker-compact={
                                c === "priceOutput" && inputVisible
                              }
                              onClick={toggleRow}
                              aria-expanded={open}
                              title={rateInfo ?? undefined}
                            >
                              {(c === "priceInput" ||
                                !narrow.has("priceInput")) &&
                                (m.timeRates?.length ? (
                                  <Clock3 aria-hidden="true" />
                                ) : (
                                  <i className={styles.tier} aria-hidden="true">
                                    {t("分档", "Tiers")}
                                  </i>
                                ))}
                              {metric}
                              <span className="sr-only">{rateInfo}</span>
                            </button>
                          ) : (
                            metric
                          )}
                          {gaps.has(c) && (
                            <span
                              className={styles.gap}
                              data-gap={gap}
                              title={gap && distanceLabel}
                            >
                              {leading
                                ? focused
                                  ? t("组内最高", "Group top")
                                  : t("最高", "Top")
                                : gap && (
                                    <>
                                      <span className="sr-only">
                                        {distanceLabel}{" "}
                                      </span>
                                      {gap}
                                    </>
                                  )}
                            </span>
                          )}
                          {second &&
                            !gaps.has(c) &&
                            visible.includes(second) &&
                            value(m, second, pair) != null && (
                              <span className={styles.secondary}>
                                <Metric {...shared} c={second} />
                              </span>
                            )}
                        </td>
                      );
                    })}
                    {manage && (
                      <td className={styles.actions}>
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={t("管理 ", "Manage ") + name}
                          onClick={() => manage(m)}
                        >
                          <Ellipsis />
                        </button>
                      </td>
                    )}
                  </LinkedRow>
                  {open && (
                    <tr>
                      <td
                        className={styles.expanded}
                        colSpan={
                          visible.length +
                          1 +
                          Number(!!manage) +
                          Number(!!select)
                        }
                      >
                        <Details
                          {...shared}
                          {...{
                            visible,
                            baseline,
                            onBaseline,
                            narrow,
                            gaps,
                            prices,
                          }}
                          comparable={canCompare}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
