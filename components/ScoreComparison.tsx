import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { comparison, difference, pointGap } from "@/lib/comparison";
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
  expanded?: boolean;
};

// Scroll the plot, leaving the axis and the board summary fixed.
function useChartScroll(hasRows: boolean) {
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const node = viewport.current;
    if (!node || !hasRows) return;
    const inspect = () => {
      const left = node.scrollLeft > 1;
      const right = node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
      setEdges((prev) =>
        prev.left === left && prev.right === right ? prev : { left, right },
      );
    };
    const observer = new ResizeObserver(inspect);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    node.addEventListener("scroll", inspect);
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", inspect);
    };
  }, [hasRows]);
  function move(direction: number) {
    const node = viewport.current;
    if (node) node.scrollBy({ left: direction * node.clientWidth * 0.82 });
  }
  return { viewport, edges, move };
}

function Chart({
  items,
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
}: Props & { slot: 0 | 1 }) {
  const kind = pair[slot];
  const { ranked, missing, reference, raw, points, ticks, position, zero } =
    comparison(items, kind, baseline);
  const title = boardTitle(t, kind);
  const { viewport, edges, move } = useChartScroll(ranked.length > 0);
  const top = ranked[0];
  const gap = ranked.length > 1 ? pointGap(top.score, ranked[1].score) : null;
  const tied = gap === 0;
  const tiedCount = tied
    ? ranked.filter((m) => m.score === top.score).length
    : 1;
  const active = highlight && ranked.some((m) => m.item.id === highlight);
  const winner = !top ? "" : modelLabel(top.item, t);
  const labels = missing.map((m) => modelLabel(m, t)).join(t("、", ", "));
  const rawReason =
    reference === undefined
      ? t("参照模型未上榜，仅显示原分", "No reference score · raw scores")
      : t("仅有一项成绩，显示原分", "One result · raw score");
  return (
    <figure
      className={styles.chart}
      data-board={kind}
      data-mode={raw ? "score" : "gap"}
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
                  tiedCount + " 个模型并列组内最高分",
                  tiedCount + " tied for top score",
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
          </div>
          <div
            className={styles.frame}
            data-down={zero !== 0}
            data-long={ranked.some((m) => modelLabel(m.item, t).length > 25)}
          >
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
            <div ref={viewport} className={styles.viewport}>
              <div
                className={styles.columns}
                style={{
                  minWidth: `calc(${ranked.length} * var(--slot))`,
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
                    reference === undefined ? "" : difference(score, reference);
                  const label = raw
                    ? score.toFixed(1)
                    : isReference
                      ? t("参照", "Ref")
                      : !baseline && point === 0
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
                    "未上榜 · " + missing.length,
                    "Unranked · " + missing.length,
                  )}
                </summary>
                {labels}
              </details>
            ) : (
              <p className={styles.missing}>
                {t("未上榜 · ", "Unranked · ")}
                {labels}
              </p>
            ))}
        </>
      )}
    </figure>
  );
}

export function ScoreComparison(props: Props) {
  return (
    <div className={styles.comparison}>
      <div className={styles.grid}>
        {([0, 1] as const).map((slot) => (
          <Chart key={slot + "-" + props.pair[slot]} {...props} slot={slot} />
        ))}
      </div>
    </div>
  );
}
