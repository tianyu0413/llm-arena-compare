import { useId, useLayoutEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Rows3,
} from "lucide-react";
import { kinds } from "@/lib/arena";
import { overviewRow, type Measure, type OverviewRow } from "@/lib/overview";
import {
  boardTitle,
  isKind,
  modelLabel,
  type Boards,
  type Item,
  type Lang,
} from "@/lib/watch";
import { Modal } from "./Modal";
import { price, rateRows, RateLink, timeNote } from "./Pricing";
import { MissingValue } from "./MissingValue";
import { fitOnResize } from "./fitOnResize";
import styles from "./Overview.module.css";

type Props = {
  items: Item[];
  boards: Boards;
  colors: Map<string, string>;
  t: Lang;
  close: () => void;
  priceFirst?: boolean;
};
type Group = Pick<Props, "boards" | "colors" | "t">;
type Entry = OverviewRow["entries"][number];
const fields: Measure[] = [...kinds, "priceInput", "priceOutput", "context"];

function label(field: Measure, t: Lang) {
  if (isKind(field)) return field === "code" ? "WebDev" : boardTitle(t, field);
  return field === "priceInput"
    ? t("输入价", "Input")
    : field === "priceOutput"
      ? t("输出价", "Output")
      : t("上下文", "Context");
}

function Name({
  item,
  t,
  colors,
}: Pick<Group, "t" | "colors"> & { item: Item }) {
  return (
    <span className={styles.identity}>
      <i style={{ background: colors.get(item.id) }} />
      {modelLabel(item, t)}
    </span>
  );
}

function Heading({ row, boards, t }: Group & { row: OverviewRow }) {
  const { field } = row;
  const board = isKind(field) && boards[field];
  return (
    <span className={styles.measure}>
      <b>{label(field, t)}</b>
      {board ? (
        <time
          dateTime={board.date}
          title={board.date}
          className={board.stale ? "warning" : ""}
        >
          <span aria-hidden="true">{board.date.slice(5)}</span>
          <span className="sr-only">{board.date}</span>
          {board.stale ? t(" 旧", " old") : ""}
        </time>
      ) : (
        <small>
          {row.cost ? t("美元 / 百万", "USD / 1M") : t("Token", "tokens")}
        </small>
      )}
    </span>
  );
}

function hint(row: OverviewRow, entry: Entry, t: Lang) {
  if (entry.value === undefined || row.field === "context") return;
  if (!row.comparable)
    return row.cost
      ? t("仅这款有报价", "Only price")
      : t("仅这款上榜", "Only score");
  const delta = row.gap(entry.value);
  if (delta) return delta;
  if (row.leaders.length > 1)
    return row.cost ? t("并列最低", "Tied low") : t("同分最高", "Top (tie)");
  return row.cost ? t("最低", "Lowest") : t("最高", "Highest");
}

const conditional = (item: Item) =>
  !!(item.priceTiers?.length || item.timeRates?.length);

function rateTitle(items: Item[], t: Lang) {
  const time = items.some((item) => item.timeRates?.length);
  if (!time) return t("分档价", "Price tiers");
  return items.some((item) => item.priceTiers?.length)
    ? t("分档与分时价", "Tiered & time-based rates")
    : t("分时价", "Time-based rates");
}

function PriceMark({ items, t }: Pick<Props, "items" | "t">) {
  if (!items.some(conditional)) return null;
  return (
    <>
      <sup aria-hidden="true">*</sup>
      <span className="sr-only">
        {t("另有", "Also available · ") + rateTitle(items, t)}
      </span>
    </>
  );
}

function Reading({
  row,
  entry,
  t,
}: {
  row: OverviewRow;
  entry: Entry;
  t: Lang;
}) {
  if (entry.text === undefined) {
    const label = !row.score
      ? t("暂无数据", "Unavailable")
      : entry.item.ambiguous
        ? t("未匹配", "Unmatched")
        : t("未上榜", "Unranked");
    return <MissingValue label={label} />;
  }
  return (
    <>
      {entry.text}
      {row.cost && <PriceMark items={[entry.item]} t={t} />}
    </>
  );
}

function ComparisonRates({
  items,
  t,
  colors,
}: Pick<Props, "items" | "t" | "colors">) {
  const prefix = useId();
  const input = prefix + "-in";
  const output = prefix + "-out";
  return (
    <div className={styles.schedules}>
      <table
        aria-label={t(
          "不同计费条件下的参考价，美元 / 百万 Token",
          "Prices by billing condition, USD per million tokens",
        )}
      >
        <thead>
          <tr>
            <th scope="col">{t("美元 / 百万 Token", "USD / 1M tokens")}</th>
            <th scope="col" id={input}>
              {t("输入价", "Input")}
            </th>
            <th scope="col" id={output}>
              {t("输出价", "Output")}
            </th>
          </tr>
        </thead>
        {items.map((item, index) => {
          const model = prefix + "-" + index;
          return (
            <tbody key={item.id} data-rate-model={item.id}>
              <tr>
                <th colSpan={3} scope="rowgroup" id={model}>
                  <div className={styles.rateName}>
                    <b>
                      <Name item={item} t={t} colors={colors} />
                    </b>
                    {item.router && <RateLink short router={item.router} />}
                  </div>
                </th>
              </tr>
              {rateRows(item, t, true).map(({ title, rate }, row) => {
                // Conditions repeat across models. Name both row headers
                // and the price column, including after a spanning heading.
                const condition = model + "-" + row;
                const group = model + " " + condition + " ";
                return (
                  <tr key={title}>
                    <th scope="row" id={condition}>
                      {title}
                    </th>
                    <td headers={group + input}>{price(rate.priceInput, t)}</td>
                    <td headers={group + output}>
                      {price(rate.priceOutput, t)}
                    </td>
                  </tr>
                );
              })}
              {!!item.timeRates?.length && (
                <tr>
                  <td colSpan={3}>
                    <small>{timeNote(t)}</small>
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

// The first column stays visible. Page by whole model columns and leave
// horizontal scrolling native for touch and trackpad users.
function Pager({ count, t, long }: { count: number; t: Lang; long: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ first: 0, places: count });
  const { places, first } = view;
  useLayoutEffect(() => {
    const host = holder.current!.closest("table")!.parentElement!;
    let slots = count,
      step = 0;
    function track() {
      const first = step ? Math.round(host.scrollLeft / step) : 0;
      setView((prev) =>
        prev.first === first && prev.places === slots
          ? prev
          : { first, places: slots },
      );
    }
    const stop = fitOnResize(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const frozen = width >= 580 ? 118 : width < 335 ? 70 : 80;
      const slot = width >= 580 ? (long ? 135 : 116) : long ? 114 : 81;
      slots = Math.min(count, Math.max(2, Math.floor((width - frozen) / slot)));
      step = (width - frozen) / slots;
      host.style.setProperty("--frozen", frozen + "px");
      host.style.setProperty("--ratio", String(count / slots));
      host.dataset.visible = String(slots);
      host.scrollTo({
        left: Math.round(host.scrollLeft / step) * step,
        behavior: "instant",
      });
      track();
    });
    host.addEventListener("scroll", track, { passive: true });
    return () => {
      stop();
      host.removeEventListener("scroll", track);
    };
  }, [count, long]);
  function move(direction: number) {
    const host = holder.current!.closest("table")!.parentElement!;
    const width = host
      .querySelector("[data-column]")!
      .getBoundingClientRect().width;
    const next = Math.max(
      0,
      Math.min(count - places, first + direction * places),
    );
    host.scrollTo({ left: next * width, behavior: "instant" });
  }
  return (
    <div className={styles.pager} ref={holder}>
      {places === count ? (
        t("指标", "Measure")
      ) : (
        <>
          <span aria-live="polite">
            {first + 1}–{Math.min(count, first + places)} / {count}
          </span>
          <button
            disabled={first <= 0}
            onClick={() => move(-1)}
            aria-label={t("上一组模型", "Previous models")}
          >
            <ChevronLeft />
          </button>
          <button
            disabled={first + places >= count}
            onClick={() => move(1)}
            aria-label={t("下一组模型", "More models")}
          >
            <ChevronRight />
          </button>
        </>
      )}
    </div>
  );
}

function Matrix({
  items,
  rows,
  ...group
}: Omit<Props, "close"> & { rows: OverviewRow[] }) {
  const { t } = group;
  return (
    <table
      className={styles.matrix}
      aria-label={t("各榜分数与基础价格", "Board scores and base prices")}
    >
      <thead>
        <tr>
          <th scope="col">
            <Pager
              count={items.length}
              t={t}
              long={items.some((m) => modelLabel(m, t).length > 25)}
            />
          </th>
          {items.map((item) => (
            <th key={item.id} scope="col" data-column={item.id}>
              <Name {...group} item={item} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.field} data-measure={row.field}>
            <th scope="row">
              <Heading {...group} row={row} />
            </th>
            {row.entries.map((e) => {
              const note = hint(row, e, t);
              return (
                <td
                  key={e.item.id}
                  data-value={e.value}
                  data-best={row.comparable && e.value === row.top}
                >
                  <span className={styles.reading}>
                    {e.rank && <span className={styles.rank}>#{e.rank}</span>}
                    <Reading row={row} entry={e} t={t} />
                  </span>
                  {note && <small>{note}</small>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Summary({ row, ...group }: Group & { row: OverviewRow }) {
  const { t } = group;
  const [expanded, setExpanded] = useState(false);
  const section = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (expanded)
      section.current?.scrollIntoView({
        block: "nearest",
        behavior: "instant",
      });
  }, [expanded]);
  const { field, entries, leaders, ordered, comparable, cost, nextGap } = row;
  const count = ordered.length;
  const context = field === "context";
  const lead = leaders[0];
  const more = leaders.length > 1;
  return (
    <div ref={section} className={styles.summary} data-measure={field}>
      <button
        aria-expanded={expanded}
        disabled={!count}
        onClick={() => setExpanded(!expanded)}
      >
        <Heading row={row} {...group} />
        <span>
          {!lead ? (
            t("暂无数据", "No data")
          ) : context ? (
            <b>
              {ordered.at(-1)?.text}
              {lead.value !== ordered.at(-1)?.value && " – " + lead.text}
            </b>
          ) : (
            <b>
              <Name {...group} item={lead.item} />
              {more &&
                t(
                  " 等 " + leaders.length + " 项",
                  " + " + (leaders.length - 1),
                )}
            </b>
          )}
          {!!count && (
            <small>
              {count + " / " + entries.length}
              {context || cost
                ? t(" 项有数据", " available")
                : t(" 项上榜", " ranked")}
            </small>
          )}
        </span>
        <span className={styles.top} data-best={comparable}>
          {lead && !context && (
            <>
              <b>
                {lead.text}
                {cost && <PriceMark items={leaders.map((e) => e.item)} t={t} />}
              </b>
              <small>
                {!comparable
                  ? cost
                    ? t("仅这款有报价", "Only price")
                    : t("仅这款上榜", "Only score")
                  : more
                    ? cost
                      ? t("同价", "Tie")
                      : t("同分", "Tie")
                    : cost
                      ? t("低 " + nextGap, nextGap + " less")
                      : t("差 " + nextGap, nextGap + " apart")}
              </small>
            </>
          )}
        </span>
        <ChevronDown />
      </button>
      {expanded && (
        <ul>
          {!context && comparable && (
            <li aria-hidden="true" className={styles.subhead}>
              <span>{t("模型", "Model")}</span>
              <span>
                {cost
                  ? t("比最低价多", "Above lowest")
                  : t("距最高分", "Gap to top")}
              </span>
            </li>
          )}
          {[...ordered, ...entries.filter((e) => e.value === undefined)].map(
            (e) => (
              <li
                key={e.item.id}
                data-value={e.value}
                data-best={comparable && row.top === e.value}
              >
                <Name item={e.item} {...group} />
                {e.rank && <span className={styles.place}>#{e.rank}</span>}
                <b>
                  <Reading row={row} entry={e} t={t} />
                </b>
                {!context && (
                  <span className={styles.delta}>{hint(row, e, t)}</span>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

// Room for the sticky measure column and the dialog padding, then size
// the table to the models it contains. Respect the same cap on resize.
function matrixWidth(count: number, long: boolean) {
  return Math.min(984, Math.max(536, 216 + count * (long ? 144 : 120)));
}

function preferSummary(count: number, long: boolean, viewport: number) {
  const width =
    Math.min(matrixWidth(count, long), viewport * 0.96) -
    (viewport <= 700 ? 28 : 46);
  const need = count === 3 && !long ? 304 : 118 + count * (long ? 135 : 116);
  return count > 2 && width < need;
}

export function Overview({
  items,
  boards,
  colors,
  t,
  close,
  priceFirst,
}: Props) {
  const count = items.length;
  const long = items.some((m) => modelLabel(m, t).length > 25);
  const [tight, setTight] = useState(() =>
    preferSummary(count, long, window.innerWidth),
  );
  const [override, setOverride] = useState<boolean>();
  const summary = count > 2 && (override ?? tight);
  useLayoutEffect(() => {
    const element = document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      setTight(preferSummary(count, long, entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [count, long]);
  // In the price view, keep the input and output trade-off above the fold.
  const order = priceFirst ? [...fields.slice(kinds.length), ...kinds] : fields;
  const rows = order.map((field) => overviewRow(items, field));
  const group = { boards, colors, t };
  const conditionalItems = items.filter(conditional);
  const [pricing, setPricing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const inRates = useRef(false);
  const title = rateTitle(conditionalItems, t);
  // If another tab removes the last conditional rate, go back once.
  // Undoing there must not reopen this subview or steal focus here.
  if (pricing && !conditionalItems.length) setPricing(false);
  useLayoutEffect(() => {
    if (pricing === inRates.current) return;
    inRates.current = pricing;
    const focus = pricing ? back.current : (trigger.current ?? region.current);
    focus?.focus({ preventScroll: true });
  }, [pricing]);
  // Keep the comparison mounted so returning preserves expanded rows,
  // horizontal page and vertical scroll.
  function toggleRates() {
    setPricing(!pricing);
  }
  return (
    <Modal
      t={t}
      close={close}
      back={pricing ? toggleRates : undefined}
      title={
        pricing
          ? title +
            " · " +
            conditionalItems.length +
            t(" 个模型", conditionalItems.length === 1 ? " model" : " models")
          : t("八榜对比", "Board comparison") +
            " · " +
            count +
            t(" 个模型", " models")
      }
      className={styles.panel}
      width={pricing || summary ? 660 : matrixWidth(count, long)}
    >
      {pricing ? (
        <>
          <div className={styles.rateHeader}>
            <button
              ref={back}
              className="plain"
              type="button"
              onClick={toggleRates}
            >
              <ArrowLeft />
              {t("返回八榜对比", "Back to comparison")}
            </button>
          </div>
          <ComparisonRates items={conditionalItems} {...{ t, colors }} />
          <p className={styles.notes}>
            {t(
              "对比中的价差按基础价计算。输入长度或时段变化时，价格高低顺序可能改变。",
              "Price gaps use base rates. A different input length or time of day can change which model costs less.",
            )}
          </p>
        </>
      ) : (
        <div className={styles.controls}>
          <p>
            {summary
              ? t(
                  "展开榜单查看各模型的分差。",
                  "Top scores, lowest base prices and gaps to second place.",
                )
              : t(
                  "分差相对组内最高分，价差相对最低价。",
                  "Gaps to each row’s top score or lowest base price.",
                )}
          </p>
          {count > 2 && (
            <button
              className="plain"
              title={
                summary
                  ? t("按模型并排查看", "Show full table")
                  : t("查看各项领先者", "Show leaders")
              }
              onClick={() => setOverride(!summary)}
            >
              {summary ? <Columns3 /> : <Rows3 />}
              {summary ? t("并排对比", "Table") : t("各项概览", "Leaders")}
            </button>
          )}
        </div>
      )}
      <div
        ref={region}
        hidden={pricing}
        className={styles.body}
        key={summary ? "leader" : "table"}
        data-mode={summary ? "summary" : "matrix"}
        data-count={count}
        role="region"
        tabIndex={0}
        aria-label={t("对比数据", "Comparison data")}
      >
        {summary ? (
          rows.map((row) => <Summary key={row.field} {...group} row={row} />)
        ) : (
          <Matrix items={items} rows={rows} {...group} />
        )}
      </div>
      <p className={styles.notes} hidden={pricing}>
        {rows.some((r) => r.score && r.leaders.length > 1)
          ? t(
              "同分指显示到一位小数时相同，名次取自 Arena。",
              "Scores tied at one decimal can have different Arena ranks.",
            )
          : t("微小分差未必代表稳定优势。", "Small gaps may be noise.")}{" "}
        {t(
          "基础价按每百万 Token 计，与上下文上限可能来自不同提供商。",
          "Base USD per million tokens. Context limits can vary by provider.",
        )}
        {!!conditionalItems.length && (
          <>
            {" "}
            <button
              ref={trigger}
              type="button"
              onClick={toggleRates}
              className={styles.rateTrigger}
            >
              <span aria-hidden="true">*</span> {t("查看", "")}
              {title} ({conditionalItems.length}) <ChevronRight />
            </button>
          </>
        )}
      </p>
    </Modal>
  );
}
