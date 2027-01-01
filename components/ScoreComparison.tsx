import { Identity } from "./Identity";
import { useActiveModel, useHighlight } from "./LinkedModels";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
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
  onBoard?: (slot: 0 | 1) => void;
  chooseBoard?: (slot: 0 | 1, kind: Kind) => void;
};

// Scroll the plot, leaving the axis and the board summary fixed.
function useChartScroll(group: string, long: boolean) {
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({
    left: false,
    right: false,
    first: 0,
    end: Infinity,
  });
  useLayoutEffect(() => {
    const node = viewport.current;
    if (!node) return;
    let first = 0,
      count = 0,
      measured = 0,
      size = 1;
    const inspect = () => {
      // The scroll-snap position may change before ResizeObserver runs.
      // Never measure a new page with the previous column width.
      if (!count || node.clientWidth !== measured) return;
      first = Math.max(0, Math.round(node.scrollLeft / size));
      const end = first + count;
      const left = node.scrollLeft > 1;
      const right = node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
      const next = { first, end, left, right };
      setEdges((prev) =>
        prev.first === next.first &&
        prev.end === end &&
        prev.left === left &&
        prev.right === right
          ? prev
          : next,
      );
    };
    const fit = () => {
      if (!node.clientWidth) return;
      const slot = parseFloat(
        getComputedStyle(node).getPropertyValue("--slot"),
      );
      const available = node.getBoundingClientRect().width;
      measured = node.clientWidth;
      count = Math.max(1, Math.floor(measured / slot));
      node.style.setProperty("--page-size", String(count));
      // All grid columns have the same width. Measure the layout once per
      // board, including the case where a short group fills a larger page.
      const length = node.firstElementChild?.childElementCount || count;
      const width = available / Math.min(count, length);
      const packing =
        width <= 56
          ? "tiny"
          : width <= 65
            ? "small"
            : width <= 78
              ? "stack"
              : undefined;
      if (node.dataset.packing !== packing) {
        if (packing) node.dataset.packing = packing;
        else delete node.dataset.packing;
      }
      // Keep the same leading model through a rotation. A changed board or
      // comparison group starts at the leaders, a new reference stays put.
      size = available / count;
      const target = first * size;
      if (Math.abs(target - node.scrollLeft) > 1)
        node.scrollTo({ left: target, behavior: "instant" });
      inspect();
    };
    const stop = fitOnResize(node, fit);
    node.addEventListener("scroll", inspect);
    return () => {
      stop();
      node.removeEventListener("scroll", inspect);
    };
  }, [group, long]);
  function move(direction: number) {
    const node = viewport.current;
    if (node)
      node.scrollBy({
        left: direction * node.clientWidth,
        behavior: "instant",
      });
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
    destination.focus({ preventScroll: true });
    destination.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });
  }
}

// The headline compares against the top score, independently of the
// reference chosen for bar heights. Never infer a winner from official rank.
function ChartHeadline({
  ranked,
  selected,
  unlisted,
  colors,
  t,
}: Pick<Props, "colors" | "t"> & {
  ranked: ReturnType<typeof comparison>["ranked"];
  selected?: ReturnType<typeof comparison>["ranked"][number];
  unlisted?: Item;
}) {
  const [first, second] = ranked;
  if (unlisted) {
    return (
      <Identity
        m={unlisted}
        t={t}
        detail={
          unlisted.ambiguous
            ? t("未匹配", "Unmatched")
            : t("未上榜", "Unranked")
        }
      />
    );
  }

  const subject = selected ?? first;
  const behind = subject.score < first.score;
  const peer = behind ? first : second;
  const tied = first.score === second.score;
  if (tied && !behind) {
    const count = ranked.filter((m) => m.score === first.score).length;
    return (
      <>
        {selected ? (
          <Identity
            m={selected.item}
            t={t}
            detail={t("显示同分", "Tied as displayed")}
          />
        ) : (
          <span className={styles.tie}>
            <b>{t(count + " 个模型显示同分", count + " tied as displayed")}</b>
            <small>
              {t("名次以 Arena 为准", "Ranks as published by Arena")}
            </small>
          </span>
        )}
        <span className={styles.lead}>
          <span>
            <strong>{first.score.toFixed(1)}</strong> {t("分", "pts")}
          </span>
          <small>{t("组内最高", "Group high")}</small>
        </span>
      </>
    );
  }

  const gap = Math.abs(pointGap(subject.score, peer.score)).toFixed(1);
  const peerName = modelLabel(peer.item, t);
  // Do not single out one of several models with the same displayed score.
  const unique = behind ? !tied : ranked[2]?.score !== peer.score;
  const showPeer =
    unique &&
    peerName.length <= 23 &&
    peerName.length + modelLabel(subject.item, t).length <= 40;
  const relation = behind
    ? t("距组内最高", "Behind top")
    : t("比第二名高", "Ahead of 2nd");
  const detail = (
    <>
      <i
        aria-hidden="true"
        style={{ backgroundColor: colors.get(subject.item.id) }}
      />
      {behind ? t("得分", "Score") : t("组内最高", "Group high")}{" "}
      {subject.score.toFixed(1)}
      <span className={styles.official}>
        {t("全榜", "Arena")} #{subject.rank}
      </span>
    </>
  );
  return (
    <>
      <Identity m={subject.item} t={t} detail={detail} />
      <span className={styles.lead} data-behind={behind}>
        <span>
          <strong>{gap}</strong> {t("分", "pts")}
        </span>
        {showPeer && (
          <small className={styles.peer}>
            {behind ? t("落后于 ", "Behind ") : t("比 ", "Ahead of ")}
            {peerName}
            {!behind && t(" 高", "")}
          </small>
        )}
        <small className={showPeer ? styles.compactPeer : undefined}>
          {relation}
        </small>
      </span>
    </>
  );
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
  onBoard,
  chooseBoard,
  suggestion,
  emptyPair,
  items,
}: Props & {
  emptyPair: boolean;
  suggestion?: { kind: Kind; hits: number };
  slot: 0 | 1;
  data: ReturnType<typeof comparison>;
  scale: ReturnType<typeof sharedAxis>;
}) {
  const highlight = useActiveModel();
  const onHighlight = useHighlight();
  const kind = pair[slot];
  const { ranked, missing, anchor, fallback, raw, points } = data;
  const { ticks, position, zero } = scale ?? data;
  const title = boardTitle(t, kind);
  const date = boards[kind].date;
  const heading = useRef<HTMLButtonElement>(null);
  const long = ranked.some((m) => m.item.name.length > 25);
  const group = kind + ":" + ranked.map((r) => r.item.id).join(",");
  const { viewport, edges, move } = useChartScroll(group, long);
  const top = ranked[0];
  const allTied = ranked.length > 1 && top.score === ranked.at(-1)?.score;
  const highlighted = ranked.findIndex((m) => m.item.id === highlight);
  const active = highlighted >= edges.first && highlighted < edges.end;
  const tabStop = active
    ? highlighted
    : Math.min(edges.first, ranked.length - 1);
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
  const selected = ranked[highlighted];
  const unlisted =
    highlight && !selected
      ? missing.find((m) => m.id === highlight)
      : undefined;
  const longReadout = items.some((m) => modelLabel(m, t).length > 23);
  const usingLow = baseline === lowest;
  return (
    <figure
      className={styles.chart}
      data-board={kind}
      data-even={allTied}
      data-mode={raw ? "score" : "gap"}
      data-fallback={fallback}
      data-empty-pair={emptyPair}
      aria-label={title}
    >
      <figcaption>
        {onBoard ? (
          <button
            ref={heading}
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
        {emptyPair && (
          <span className={styles.anchorHint}>
            0/{items.length} {t("上榜", "listed")}
          </span>
        )}
        {!raw &&
          usingLow &&
          anchor !== undefined &&
          !allTied &&
          (edges.right || edges.left) && (
            <span
              className={styles.anchorHint}
              title={t(
                "分差参照本组最低分",
                "Gaps above the lowest score in this group",
              )}
            >
              {t("最低 ", "Low ")}
              {anchor.toFixed(1)}
            </span>
          )}
        <time dateTime={date} title={date}>
          <span className="sr-only">{date}</span>
          <span aria-hidden="true">
            <span>{date.slice(0, 5)}</span>
            {date.slice(5)}
          </span>
        </time>
        {!raw && (edges.left || edges.right) && (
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
      {raw ? (
        <div className={styles.empty}>
          {top && (
            <div className={styles.winner} data-result-only={top.item.id}>
              <i style={{ backgroundColor: colors.get(top.item.id) }} />
              <b title={winner}>{top.item.name}</b>
              <span>#{top.rank}</span>
              <b>{top.score.toFixed(1)}</b>
            </div>
          )}
          {!emptyPair && (
            <span>
              {top
                ? t("仅 1 项有成绩，暂无可比分差", "Only one score available")
                : t("本组模型暂无此榜数据", "No results on this board")}
            </span>
          )}
          {chooseBoard && suggestion && (
            <button
              type="button"
              className="plain"
              onClick={() => {
                chooseBoard(slot, suggestion.kind);
                heading.current?.focus({ preventScroll: true });
              }}
              data-switch={suggestion.kind}
            >
              {t("改看", "See")} {boardTitle(t, suggestion.kind)} ·{" "}
              {suggestion.hits}/{items.length}
              <ChevronRight />
            </button>
          )}
        </div>
      ) : (
        <>
          <div className={styles.summary}>
            <div
              className={styles.headline}
              data-readout={selected?.item.id ?? unlisted?.id ?? ""}
              data-long={longReadout}
            >
              <ChartHeadline {...{ ranked, selected, unlisted, t, colors }} />
            </div>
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
                  {tick > 0 ? "+" : tick < 0 ? "−" : ""}
                  {Math.abs(tick)}
                </span>
              ))}
            </div>
            <div
              ref={viewport}
              data-plot-window=""
              className={styles.viewport}
              onKeyDown={navigate}
            >
              <div
                className={styles.columns}
                data-active={active}
                style={{
                  width: `calc(100% * ${ranked.length} / var(--page-size, ${ranked.length}))`,
                  gridTemplateColumns: `repeat(${ranked.length},minmax(0,1fr))`,
                }}
              >
                {ranked.map(({ item, score, rank }, index) => {
                  const model = modelLabel(item, t);
                  const color = colors.get(item.id);
                  const point = points(score);
                  const y = position(point);
                  const isReference = baseline === item.id;
                  const delta =
                    anchor === undefined ? "" : difference(score, anchor);
                  const label = isReference
                    ? t("参照", "Ref")
                    : point !== 0 || allTied
                      ? delta
                      : usingLow
                        ? t("最低", "Low")
                        : !baseline || fallback
                          ? t("最高", "Top")
                          : delta;
                  const description = [
                    model,
                    !item.ambiguous && "#" + rank,
                    score.toFixed(1),
                    label,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={styles.column}
                      data-model={item.id}
                      data-active={active && item.id === highlight}
                      data-reference={isReference}
                      data-anchor={point === 0}
                      aria-pressed={isReference}
                      tabIndex={index === tabStop ? 0 : -1}
                      aria-keyshortcuts="ArrowLeft ArrowRight Home End"
                      onClick={(e) => {
                        if (e.detail) onHighlight("");
                        onBaseline(item.id);
                      }}
                      onPointerMove={(e) => {
                        if (e.pointerType === "mouse" && highlight !== item.id)
                          onHighlight(item.id);
                      }}
                      onPointerLeave={(e) => {
                        if (
                          e.pointerType === "mouse" &&
                          highlight === item.id &&
                          !e.currentTarget.matches(":focus-visible")
                        )
                          onHighlight("");
                      }}
                      onFocus={(e) => {
                        if (e.currentTarget.matches(":focus-visible"))
                          onHighlight(item.id);
                      }}
                      onBlur={() => onHighlight("")}
                      title={
                        description +
                        (isReference
                          ? ""
                          : t(" · 设为分差参照", " · Use as reference"))
                      }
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
                          <b className={styles.label}>
                            {Math.abs(y - zero) < 4 && (
                              <i
                                aria-hidden="true"
                                style={{ backgroundColor: color }}
                              />
                            )}
                            {label}
                          </b>
                        </span>
                        <span
                          className={styles.origin}
                          style={{ bottom: zero + "%" }}
                        />
                      </span>
                      <span className={styles.caption}>
                        <span className={styles.modelName}>{item.name}</span>
                        <span className={styles.score}>
                          <b>{score.toFixed(1)}</b>
                          <span className={styles.wideRank}>#{rank}</span>
                        </span>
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
  // Agent index points and preference score points have different units.
  const scale = props.pair.includes("agent")
    ? undefined
    : sharedAxis(charts[0], charts[1]);
  const emptyPair = charts.every((chart) => !chart.ranked.length);
  const options = charts.some((c) => c.raw)
    ? alternatives(props.items, props.pair)
    : [];
  // Put the best alternative on the emptier side, preserving a lone score.
  const priority = charts[0].ranked.length <= charts[1].ranked.length ? 0 : 1;
  return (
    <div className={styles.comparison}>
      <div className={styles.grid} data-plots>
        {([0, 1] as const).map((slot) => (
          <Chart
            key={slot}
            {...props}
            slot={slot}
            emptyPair={emptyPair}
            data={charts[slot]}
            suggestion={options[slot === priority ? 0 : 1]}
            scale={scale}
          />
        ))}
      </div>
    </div>
  );
}
