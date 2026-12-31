import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { comparison, difference, pointGap, sharedAxis } from "@/lib/comparison";
import {
  boardTitle,
  modelLabel,
  type Boards,
  type Item,
  type Lang,
  type Pair,
} from "@/lib/watch";
import styles from "./ScoreComparison.module.css";

type Props = {
  items: Item[];
  t: Lang;
  boards: Boards;
  pair: Pair;
  colors: Map<string, string>;
  baseline: string;
  onBaseline: (id: string) => void;
  highlight: string;
  onHighlight: (id: string) => void;
  onBoard?: (slot: 0 | 1) => void;
};

// Scroll the plot, leaving the axis and the board summary fixed.
function useChartScroll(hasRows: boolean, long: boolean) {
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useLayoutEffect(() => {
    const node = viewport.current;
    if (!node || !hasRows) return;
    const inspect = () => {
      const left = node.scrollLeft > 1;
      const right = node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
      setEdges((prev) =>
        prev.left === left && prev.right === right ? prev : { left, right },
      );
    };
    const fit = () => {
      const slot = parseFloat(
        getComputedStyle(node).getPropertyValue("--slot"),
      );
      const count = Math.max(1, Math.floor(node.clientWidth / slot));
      node.style.setProperty("--page-size", String(count));
      // A rotation can change both the viewport and the item width while
      // the old scroll offset still points into the middle of a column.
      const size = node.getBoundingClientRect().width / count;
      const target = size && Math.round(node.scrollLeft / size) * size;
      if (Math.abs(target - node.scrollLeft) > 1)
        node.scrollTo({ left: target, behavior: "instant" });
      inspect();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    node.addEventListener("scroll", inspect);
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", inspect);
    };
  }, [hasRows, long]);
  function move(direction: number) {
    const node = viewport.current;
    if (node) node.scrollBy({ left: direction * node.clientWidth });
  }
  return { viewport, edges, move };
}

function navigate(event: KeyboardEvent<HTMLDivElement>) {
  const focused = event.target;
  if (!(focused instanceof HTMLButtonElement)) return;
  const destination =
    event.key === "ArrowRight"
      ? focused.nextElementSibling
      : event.key === "ArrowLeft"
        ? focused.previousElementSibling
        : event.key === "Home"
          ? focused.parentElement?.firstElementChild
          : event.key === "End"
            ? focused.parentElement?.lastElementChild
            : null;
  if (destination instanceof HTMLButtonElement) {
    event.preventDefault();
    destination.focus();
  }
}

function Chart({
  data,
  scale,
  t,
  boards,
  colors,
  pair,
  slot,
  baseline,
  onBaseline,
  highlight,
  onHighlight,
  onBoard,
}: Props & {
  slot: 0 | 1;
  data: ReturnType<typeof comparison>;
  scale: ReturnType<typeof sharedAxis>;
}) {
  const kind = pair[slot];
  const { ranked, missing, reference, anchor, fallback, raw, points } = data;
  const { ticks, position, zero } = scale ?? data;
  const title = boardTitle(t, kind);
  const long = ranked.some((m) => modelLabel(m.item, t).length > 25);
  const { viewport, edges, move } = useChartScroll(ranked.length > 0, long);
  const top = ranked[0];
  const gap = ranked.length > 1 ? pointGap(top.score, ranked[1].score) : null;
  const tied = gap === 0;
  const tiedCount = tied
    ? ranked.filter((m) => m.score === top.score).length
    : 1;
  const active = highlight && ranked.some((m) => m.item.id === highlight);
  const winner = !top ? "" : modelLabel(top.item, t);
  const missingLabel = (ambiguous: boolean) =>
    ambiguous ? t("未匹配", "Unmatched") : t("未上榜", "Unranked");
  const labels = [false, true]
    .flatMap((ambiguous) => {
      const group = missing.filter((m) => !!m.ambiguous === ambiguous);
      return group.length
        ? [
            missingLabel(ambiguous) +
              " · " +
              group.map((m) => modelLabel(m, t)).join(t("、", ", ")),
          ]
        : [];
    })
    .join("　");
  const noReference = missing.some((m) => m.ambiguous && m.id === baseline)
    ? t("参照未匹配", "Reference unmatched")
    : t("参照未上榜", "Reference unavailable");
  const rawReason =
    reference === undefined
      ? noReference + t("，仅显示原分", " · raw scores")
      : t("仅有一项成绩，显示原分", "One result · raw score");
  return (
    <figure
      className={styles.chart}
      data-board={kind}
      data-mode={raw ? "score" : "gap"}
      data-fallback={fallback}
      aria-label={title}
    >
      <figcaption>
        {onBoard ? (
          <button
            type="button"
            className={styles.title}
            aria-haspopup="dialog"
            onClick={() => onBoard(slot)}
          >
            {title}
            <ChevronDown />
          </button>
        ) : (
          <b className={styles.title}>{title}</b>
        )}
        <time dateTime={boards[kind].date}>{boards[kind].date}</time>
        {top && (edges.left || edges.right) && (
          <span className={styles.controls}>
            <button
              type="button"
              disabled={!edges.left}
              aria-label={t("查看前面的模型", "Previous models")}
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              type="button"
              disabled={!edges.right}
              aria-label={t("查看更多模型", "More models")}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </span>
        )}
      </figcaption>
      {!top ? (
        <p className={styles.empty}>
          {t("本组模型暂无此榜数据", "No results on this board")}
        </p>
      ) : (
        <>
          <div className={styles.summary}>
            {raw ? (
              <span>{rawReason}</span>
            ) : tied ? (
              <span>
                {t(
                  "组内最高 · " + tiedCount + " 项显示同分",
                  tiedCount + " share the top displayed score",
                )}
              </span>
            ) : (
              <span className={styles.winner}>
                <i style={{ backgroundColor: colors.get(top.item.id) }} />
                <b>{winner}</b>
                {t("组内最高", "Top in group")}
              </span>
            )}
            {gap !== null && !tied && (
              <span className={styles.lead}>
                {t(
                  "前两名相差 " + gap.toFixed(1) + " 分",
                  "Top two · " + gap.toFixed(1) + " pts apart",
                )}
              </span>
            )}
            {tied && <b>{top.score.toFixed(1)}</b>}
            {fallback && (
              <span className={styles.fallback}>
                {noReference +
                  t(" · 与本组最高分比较", " · gaps to the highest score here")}
              </span>
            )}
          </div>
          <div className={styles.frame} data-down={zero !== 0} data-long={long}>
            <div className={styles.scale} aria-hidden="true">
              {ticks.map((tick, i) => (
                <span
                  key={tick}
                  style={{ bottom: i * 25 + "%" }}
                  data-origin={tick === 0}
                >
                  {tick > 0 && !raw ? "+" : tick < 0 ? "−" : ""}
                  {Math.abs(tick)}
                </span>
              ))}
            </div>
            <div
              ref={viewport}
              className={styles.viewport}
              onKeyDown={navigate}
            >
              <div
                className={styles.columns}
                style={{
                  width: `calc(100% * ${ranked.length} / var(--page-size, ${ranked.length}))`,
                  gridTemplateColumns: `repeat(${ranked.length},minmax(0,1fr))`,
                }}
              >
                {ranked.map(({ item, score, rank }) => {
                  const model = modelLabel(item, t);
                  const color = colors.get(item.id);
                  const point = points(score);
                  const y = position(point);
                  const isReference = baseline === item.id;
                  const delta =
                    anchor === undefined ? "" : difference(score, anchor);
                  const label = raw
                    ? score.toFixed(1)
                    : isReference
                      ? t("参照", "Ref")
                      : (!baseline || fallback) && point === 0
                        ? t("最高", "Top")
                        : delta;
                  const description = [
                    model,
                    "#" + rank,
                    score.toFixed(1),
                    !raw && label,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={styles.column}
                      data-model={item.id}
                      data-muted={!!active && item.id !== highlight}
                      data-active={item.id === highlight}
                      data-reference={isReference}
                      aria-pressed={isReference}
                      onClick={() => onBaseline(item.id)}
                      onMouseEnter={() => onHighlight(item.id)}
                      onMouseLeave={() => onHighlight("")}
                      onFocus={() => onHighlight(item.id)}
                      onBlur={() => onHighlight("")}
                      title={description}
                      aria-label={
                        description + t("，设为参照", " · Use as reference")
                      }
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
                          <b className={styles.label}>{label}</b>
                        </span>
                        <span
                          className={styles.origin}
                          style={{ bottom: zero + "%" }}
                        />
                      </span>
                      <span className={styles.caption}>
                        <span className={styles.score}>
                          {!raw && <b>{score.toFixed(1)}</b>}
                          <span className={raw ? "" : styles.wideRank}>
                            #{rank}
                          </span>
                        </span>
                        <span>{model}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {missing.length > 0 &&
            (missing.length > 2 ? (
              <details className={styles.missing}>
                <summary>
                  {t(
                    "暂无可比成绩 · " + missing.length,
                    "No comparable score · " + missing.length,
                  )}
                </summary>
                {labels}
              </details>
            ) : (
              <p className={styles.missing}>{labels}</p>
            ))}
        </>
      )}
    </figure>
  );
}

export function ScoreComparison(props: Props) {
  const charts = props.pair.map((k) =>
    comparison(props.items, k, props.baseline),
  );
  const scale = sharedAxis(charts[0], charts[1]);
  return (
    <div className={styles.comparison}>
      <div className={styles.grid}>
        {([0, 1] as const).map((slot) => (
          <Chart
            key={slot + "-" + props.pair[slot]}
            {...props}
            slot={slot}
            data={charts[slot]}
            scale={scale}
          />
        ))}
      </div>
    </div>
  );
}
