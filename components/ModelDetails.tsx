import { useHighlight } from "./LinkedModels";
import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Columns3 } from "lucide-react";
import { nextSort, sorted, type Sort } from "@/lib/preferences";
import { narrowColumns, WatchTable } from "./WatchTable";
import { positionList } from "./listPosition";
import { Movements } from "./Movements";
import { SelectionBar } from "./Controls";

type TableProps = ComponentProps<typeof WatchTable>;
type Props = TableProps & {
  showColumns?: () => void;
  actions?: Omit<ComponentProps<typeof SelectionBar>, "show"> & {
    show: (prices: boolean) => void;
  };
};
type View = "details" | "prices" | "changes";

// Keep this ordering local. Returning to details also restores the user's
// custom columns, pins and sort, including in a read-only shared comparison.
function Prices(table: TableProps) {
  const [sort, setSort] = useState<Sort>();
  return (
    <WatchTable
      {...table}
      prices
      items={sort ? sorted(table.items, [], table.pair, sort) : table.items}
      visible={["priceInput", "priceOutput"]}
      sort={sort?.column}
      direction={sort?.direction}
      onSort={(column) => setSort(nextSort(column, sort))}
      reset={() => setSort(undefined)}
      reverse={() =>
        sort && setSort({ ...sort, direction: sort.direction === 1 ? -1 : 1 })
      }
    />
  );
}

export function ModelDetails({ showColumns, actions, ...table }: Props) {
  const onHighlight = useHighlight();
  const [view, choose] = useState<View>("details");
  const [compact, setCompact] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 872,
  );
  const bar = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const prices = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const header = bar.current;
    if (!header) return;
    const observer = new ResizeObserver(([entry]) => {
      // Match the table container, including tablet rotation and zoom.
      const narrow = entry.borderBoxSize[0].inlineSize <= 820;
      if (!narrow) {
        if (prices.current === document.activeElement) first.current?.focus();
        choose((current) => (current === "prices" ? "details" : current));
      }
      setCompact(narrow);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const { t, items, selected = [], visible, boards, colors, sort } = table;
  const focus = selected.length >= 2;
  const shown = compact ? [...narrowColumns(visible, sort)] : visible;
  const priced =
    view === "prices" ||
    (view === "details" &&
      shown.some((c) => c === "priceInput" || c === "priceOutput"));
  const barActions = actions && (
    <SelectionBar {...actions} show={() => actions.show(view === "prices")} />
  );
  const cols = t("显示列", "Columns");
  const toggle = (name: View, title: string) => (
    <button
      key={name}
      ref={name === "prices" ? prices : name === "details" ? first : undefined}
      type="button"
      aria-pressed={view === name}
      onClick={(event) => {
        if (view === name) return;
        positionList(
          event.currentTarget,
          name !== "changes" && view !== "changes",
        );
        onHighlight("");
        choose(name);
      }}
    >
      {title}
    </button>
  );
  return (
    <>
      {compact && barActions}
      <div ref={bar} className="details-heading" data-view={view}>
        <div
          className="views"
          role="group"
          aria-label={t("表格视图", "Table view")}
        >
          {toggle(
            "details",
            t("模型明细", compact ? "Details" : "Model details"),
          )}
          {compact && toggle("prices", t("价格", "Prices"))}
          {toggle("changes", t("排名变化", "Rank changes"))}
        </div>
        {!compact && barActions}
        {priced && (
          <span className="hint unit">
            <span>
              {t("基础价 · 美元 / 百万 Token", "Base USD / 1M tokens")}
            </span>
            <span>
              {view === "prices"
                ? t("基础价 · 美元 / 百万", "Base USD / 1M")
                : t("美元 / 百万", "USD / 1M")}
            </span>
          </span>
        )}
        {view === "details" && showColumns && (
          <button
            className="plain customize"
            aria-label={cols}
            onClick={showColumns}
            aria-haspopup="dialog"
          >
            <Columns3 />
            <span>{cols}</span>
          </button>
        )}
        {view === "changes" && (
          <span className="hint scope">
            {focus
              ? t(
                  "已选 " + selected.length + " 项",
                  selected.length + " selected",
                )
              : t("全部 " + items.length + " 项", "All " + items.length)}
          </span>
        )}
      </div>
      {view === "changes" ? (
        <Movements
          {...{ t, boards, colors }}
          items={focus ? items.filter((m) => selected.includes(m.id)) : items}
        />
      ) : view === "prices" ? (
        <Prices {...table} />
      ) : (
        <WatchTable {...table} />
      )}
    </>
  );
}
