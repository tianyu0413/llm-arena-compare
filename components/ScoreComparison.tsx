import { useActiveModel, useHighlight } from "./LinkedModels";
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { Kind } from "@/lib/arena";
import {
  alternatives,
  comparison,
  difference,
  pointGap,
  lowest,
  sharedAxis,
} from "@/lib/comparison";
import {
  boardTitle,
  modelLabel,
  type Boards,
  type Item,
  type Lang,
  type Pair,
} from "@/lib/watch";
import { Reference } from "./Controls";
import { Identity } from "./Identity";
import { fitOnResize } from "./fitOnResize";
import styles from "./ScoreComparison.module.css";

type Props = {
  items: Item[];
  t: Lang;
  boards: Boards;
  pair: Pair;
  colors: Map<string, string>;
  baseline: string;
  onBaseline: (id: string) => void;
  onBoard: (slot: 0 | 1) => void;
  chooseBoard: (slot: 0 | 1, kind: Kind) => void;
};
type Series = ReturnType<typeof comparison>;

// Names and scores travel together even
// when one board skips a model or a touch gesture starts on the second row.
function useColumns(group: string, length: number) {
  const root = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState({ first: 0, end: length });
  useLayoutEffect(() => {
    const grid = root.current!;
    const tracks = Array.from(
      grid.querySelectorAll<HTMLElement>("[data-track]"),
    );
    const names = tracks[0];
    let size = 0,
      count = 0,
      first = 0,
      left = 0,
      measured = 0;
    const sync = (offset: number) => {
      left = offset;
      for (const el of tracks)
        if (Math.abs(el.scrollLeft - left) > 0.7) el.scrollLeft = left;
      first = Math.max(0, Math.round(left / size));
      const end = Math.min(first + count, length);
      setPage((p) => (p.first === first && p.end === end ? p : { first, end }));
    };
    const scroll = (event: Event) => {
      const current = event.target as HTMLElement;
      if (
        !size ||
        measured !== names.clientWidth ||
        Math.abs(current.scrollLeft - left) < 0.7
      )
        return;
      sync(current.scrollLeft);
    };
    const fit = () => {
      measured = names.clientWidth;
      if (!measured) return;
      const slot = parseFloat(
        getComputedStyle(names).getPropertyValue("--slot"),
      );
      count = Math.min(length, Math.max(1, Math.floor(measured / slot)));
      grid.style.setProperty("--count", String(count));
      size = names.getBoundingClientRect().width / count;
      sync(Math.round(Math.min(first, length - count) * size));
    };
    const stop = fitOnResize(names, fit);
    tracks.forEach((el) => el.addEventListener("scroll", scroll));
    return () => {
      stop();
      tracks.forEach((el) => el.removeEventListener("scroll", scroll));
    };
  }, [group, length]);
  function move(dir: number) {
    const track = root.current?.querySelector<HTMLElement>("[data-track]");
    if (track)
      track.scrollBy({ left: dir * track.clientWidth, behavior: "instant" });
  }
  return { root, page, move };
}

function navigate(event: KeyboardEvent<HTMLDivElement>) {
  if (!(event.target instanceof HTMLButtonElement)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
  const i = buttons.indexOf(event.target);
  const next =
    event.key === "ArrowRight"
      ? buttons[i + 1]
      : event.key === "ArrowLeft"
        ? buttons[i - 1]
        : event.key === "Home"
          ? buttons[0]
          : event.key === "End"
            ? buttons.at(-1)
            : null;
  if (next) {
    event.preventDefault();
    next.focus({ preventScroll: true });
    next.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });
  }
}

function Readout({
  data,
  items,
  t,
  colors,
  page,
}: Pick<Props, "items" | "t" | "colors"> & {
  data: Series;
  page: { first: number; end: number };
}) {
  const active = useActiveModel();
  const { ranked } = data;
  const [top, second] = ranked;
  const subject = ranked.find((row) => row.item.id === active) ?? top;
  const item = items.find((m) => m.id === active) ?? subject.item;
  const behind = subject.score < top.score;
  const gap = behind
    ? pointGap(top.score, subject.score)
    : pointGap(top.score, second.score);
  const tied = gap === 0;
  const index = items.indexOf(item);
  const offscreen = index < page.first || index >= page.end;
  const name = (
    <b title={modelLabel(item, t)}>
      <i style={{ backgroundColor: colors.get(item.id) }} />
      {modelLabel(item, t)}
    </b>
  );
  return (
    <div
      className={styles.readout}
      data-readout={active}
      data-ahead={!behind && !tied && item === subject.item}
    >
      {offscreen && item === subject.item ? (
        <button
          type="button"
          className={styles.locate}
          aria-label={t("定位 ", "Locate ") + modelLabel(item, t)}
          onClick={(event) => {
            const cell = event.currentTarget
              .closest("figure")
              ?.querySelector<HTMLButtonElement>(
                'button[data-model="' + CSS.escape(item.id) + '"]',
              );
            cell?.focus({ preventScroll: true });
            cell?.scrollIntoView({
              block: "nearest",
              inline: "center",
              behavior: "instant",
            });
          }}
        >
          {index < page.first && <ChevronLeft />}
          {name}
          {index >= page.end && <ChevronRight />}
        </button>
      ) : (
        name
      )}
      <span>
        {item !== subject.item ? (
          item.ambiguous ? (
            t("未匹配", "Unmatched")
          ) : (
            t("未上榜", "Unranked")
          )
        ) : tied ? (
          <>
            {t("显示同分 ", "Tied at ")}
            <strong>{top.score.toFixed(1)}</strong>
          </>
        ) : (
          <>
            {behind
              ? t("距组内第一 ", "Behind by ")
              : ranked.length === 2
                ? t("领先 ", "Ahead by ")
                : t("领先第二名 ", "Ahead by ")}
            <strong>{gap.toFixed(1)}</strong>
            {t(" 分", " pts")}
          </>
        )}
      </span>
    </div>
  );
}

function BoardRow({
  data,
  scale,
  slot,
  suggestion,
  page,
  ...props
}: Props & {
  data: Series;
  scale: ReturnType<typeof sharedAxis>;
  slot: 0 | 1;
  suggestion?: { kind: Kind; hits: number };
  page: { first: number; end: number };
}) {
  const {
    items,
    pair,
    boards,
    t,
    baseline,
    colors,
    onBaseline,
    onBoard,
    chooseBoard,
  } = props;
  const active = useActiveModel(),
    highlight = useHighlight();
  const kind = pair[slot],
    date = boards[kind].date,
    title = boardTitle(t, kind);
  const heading = useRef<HTMLButtonElement>(null);
  const { ranked, raw, anchor, points, fallback } = data;
  const { ticks, zero, position } = scale ?? data;
  const top = ranked[0],
    even = !raw && top.score === ranked.at(-1)?.score;
  const rows = new Map(ranked.map((row) => [row.item.id, row]));
  const visible = items
    .slice(page.first, page.end)
    .filter((m) => rows.has(m.id));
  const tabStop =
    visible.find((m) => m.id === active) ?? visible[0] ?? top?.item;
  const normal = baseline === lowest && !fallback;
  const origin = (
    <span className={styles.origin} style={{ bottom: zero + "%" }} />
  );
  return (
    <figure
      className={styles.chart}
      data-board={kind}
      data-mode={raw ? "score" : "gap"}
      data-even={even}
      data-fallback={fallback}
      data-relative={!normal}
      aria-label={title}
    >
      <figcaption>
        <div className={styles.heading}>
          <button
            className={styles.title}
            ref={heading}
            type="button"
            onClick={() => onBoard(slot)}
            aria-haspopup="dialog"
          >
            {title}
            <ChevronDown />
          </button>
          <time dateTime={date} title={date}>
            <span className="sr-only">{date}</span>
            <span aria-hidden="true">{date.slice(5).replace("-", "/")}</span>
          </time>
          {fallback && (
            <small>
              {t("基准缺榜，改用最高分", "No baseline, using top score")}
            </small>
          )}
        </div>
        {!raw && <Readout {...{ items, t, data, colors, page }} />}
      </figcaption>
      {raw ? (
        <div className={styles.empty}>
          {top ? (
            <span data-result-only={top.item.id}>
              {modelLabel(top.item, t)} <b>{top.score.toFixed(1)}</b> #
              {top.rank} · {t("仅这款上榜", "Only score")}
            </span>
          ) : (
            t("所选模型都未上榜", "None of these models are ranked")
          )}
          {suggestion && (
            <button
              className="plain"
              onClick={() => {
                chooseBoard(slot, suggestion.kind);
                heading.current?.focus({ preventScroll: true });
              }}
              data-switch={suggestion.kind}
            >
              {t("改看", "Try")} {boardTitle(t, suggestion.kind)} (
              {suggestion.hits}/{items.length}) <ChevronRight />
            </button>
          )}
        </div>
      ) : (
        <div className={styles.frame} data-down={zero !== 0}>
          <div className={styles.scale} aria-hidden="true">
            {ticks.map((tick, i) => (
              <span
                key={tick}
                data-origin={tick === 0}
                style={{ bottom: i * 25 + "%" }}
              >
                {tick > 0 ? "+" : tick < 0 ? "−" : ""}
                {Math.abs(tick)}
              </span>
            ))}
          </div>
          <div
            className={styles.track}
            data-track=""
            data-plot-window=""
            onKeyDown={navigate}
          >
            <div className={styles.columns}>
              {items.map((item) => {
                const row = rows.get(item.id);
                const name = modelLabel(item, t);
                if (!row)
                  return (
                    <span
                      className={styles.absent}
                      key={item.id}
                      data-missing={item.id}
                      data-active={item.id === active}
                      title={name}
                    >
                      <span className={styles.plot}>
                        <span>
                          {item.ambiguous
                            ? t("未匹配", "Unmatched")
                            : t("未上榜", "Unranked")}
                        </span>
                        {origin}
                      </span>
                    </span>
                  );
                const { score, rank } = row;
                const point = points(score),
                  y = position(point),
                  color = colors.get(item.id),
                  reference = baseline === item.id;
                const delta =
                  anchor === undefined ? "" : difference(score, anchor);
                const label = reference ? t("基准", "Ref") : delta;
                const description = [
                  name,
                  "#" + rank,
                  score.toFixed(1),
                  label,
                ].join(" · ");
                return (
                  <button
                    key={item.id}
                    className={styles.column}
                    type="button"
                    data-model={item.id}
                    data-active={item.id === active}
                    data-anchor={point === 0}
                    data-reference={reference}
                    aria-pressed={reference}
                    tabIndex={item === tabStop ? 0 : -1}
                    aria-keyshortcuts="ArrowLeft ArrowRight Home End"
                    aria-label={
                      description + t("，设为比较基准", ", set as reference")
                    }
                    title={
                      description +
                      t("，点击设为基准", ", click to set reference")
                    }
                    onClick={(e) => {
                      if (e.detail) highlight("");
                      onBaseline(item.id);
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType === "mouse") highlight(item.id);
                    }}
                    onPointerLeave={(e) => {
                      if (
                        e.pointerType === "mouse" &&
                        !e.currentTarget.matches(":focus-visible")
                      )
                        highlight("");
                    }}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(":focus-visible"))
                        highlight(item.id);
                    }}
                    onBlur={() => highlight("")}
                  >
                    <span className={styles.plot}>
                      <span
                        className={styles.bar}
                        data-direction={
                          point < 0
                            ? "negative"
                            : point > 0
                              ? "positive"
                              : "zero"
                        }
                        style={{
                          bottom: Math.min(y, zero) + "%",
                          height: Math.abs(y - zero) + "%",
                          backgroundColor: color,
                        }}
                      >
                        <span className={styles.label}>
                          {Math.abs(y - zero) < 4 && (
                            <i aria-hidden style={{ backgroundColor: color }} />
                          )}
                          <b>{normal ? score.toFixed(1) : label}</b>
                          <span>
                            {!normal && score.toFixed(1) + " "}#{rank}
                          </span>
                        </span>
                      </span>
                      {origin}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}

export function ScoreComparison(props: Props) {
  const { items, pair, t } = props;
  const charts = pair.map((kind) => comparison(items, kind, props.baseline));
  const scale = pair.includes("agent")
    ? undefined
    : sharedAxis(charts[0], charts[1]);
  const options = charts.some((c) => c.raw) ? alternatives(items, pair) : [];
  const priority = charts[0].ranked.length <= charts[1].ranked.length ? 0 : 1;
  const active = useActiveModel(),
    highlight = useHighlight();
  const group = items.map((m) => m.id).join(",") + ":" + pair.join();
  const { root, page, move } = useColumns(group, items.length);
  const scroll = page.first > 0 || page.end < items.length;
  return (
    <section
      className={styles.comparison}
      aria-label={t("分数对比", "Score comparison")}
    >
      <div
        ref={root}
        className={styles.grid}
        style={{ "--items": items.length } as CSSProperties}
        data-plots=""
        data-long={items.some((m) => m.name.length > 25)}
      >
        <div className={styles.legend}>
          <div className={styles.settings}>
            <Reference {...props} />
            {!scroll && charts.some((c) => !c.raw) && (
              <span className={styles.key}>{t("组内分差", "Score gap")}</span>
            )}
            {scroll && (
              <div className={styles.pager}>
                <button
                  type="button"
                  aria-label={t("查看前面的模型", "Previous models")}
                  disabled={!page.first}
                  onClick={() => move(-1)}
                >
                  <ChevronLeft />
                </button>
                <span>
                  {page.first + 1}–{page.end} / {items.length}
                </span>
                <button
                  type="button"
                  aria-label={t("查看更多模型", "More models")}
                  disabled={page.end === items.length}
                  onClick={() => move(1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
          <div className={styles.track} data-track="">
            <div className={styles.columns}>
              {items.map((m) => (
                <div
                  className={styles.name}
                  key={m.id}
                  data-name={m.id}
                  data-active={m.id === active}
                  onPointerMove={(e) => {
                    if (e.pointerType === "mouse") highlight(m.id);
                  }}
                  onPointerLeave={() => highlight("")}
                >
                  <Identity m={m} t={t} compact />
                </div>
              ))}
            </div>
          </div>
        </div>
        {([0, 1] as const).map((slot) => (
          <BoardRow
            key={slot}
            {...props}
            {...{ slot, page, scale }}
            data={charts[slot]}
            suggestion={options[slot === priority ? 0 : 1]}
          />
        ))}
      </div>
    </section>
  );
}
