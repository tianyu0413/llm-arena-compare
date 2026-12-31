import { useState } from "react";
import { CodeXml, MessageSquareText, Trophy } from "lucide-react";
import type { Kind } from "@/lib/arena";
import type { Item, Lang } from "@/lib/watch";
import { brands } from "@/lib/watch";
import { comparison, difference } from "@/lib/comparison";
import styles from "./ScoreComparison.module.css";

type Props = {
  items: Item[];
  t: Lang;
  colors: Map<string, string>;
  expanded?: boolean;
};
function modelLabel(m: Item) {
  return m.name + (m.ambiguous ? " #" + (m.text ?? m.code)?.rank : "");
}

function Chart({
  items,
  t,
  colors,
  kind,
  baseline,
  highlight,
  setHighlight,
}: Props & {
  kind: Kind;
  baseline: string;
  highlight: string;
  setHighlight: (id: string) => void;
}) {
  const { ranked, missing, reference, position, ticks } = comparison(
    items,
    kind,
    baseline,
  );
  const text = kind === "text";
  const title = text ? t("文本", "Text") : t("WebDev · 网页开发", "WebDev");
  const Icon = text ? MessageSquareText : CodeXml;
  const top = ranked[0];
  const lead = ranked.length > 1 ? top.score - ranked[1].score : null;
  const summary =
    lead === null
      ? ""
      : lead < 0.05
        ? t("前两名分数接近", "Top two nearly tied")
        : t(
            "领先第二名 " + lead.toFixed(1) + " 分",
            "Leads by " + lead.toFixed(1) + " pts",
          );
  return (
    <figure className={styles.card} data-board={kind} aria-label={title}>
      <figcaption>
        <Icon />
        {title}
        {summary && (
          <span>
            <Trophy />
            {summary}
          </span>
        )}
      </figcaption>
      {ranked.length > 0 && (
        <div className={styles.chart}>
          <div className={styles.scale} aria-hidden="true">
            {ticks.map((tick, i) => (
              <span key={tick} style={{ bottom: i * 25 + "%" }}>
                {tick}
              </span>
            ))}
          </div>
          <div className={styles.scroll}>
            <div
              className={styles.columns}
              style={{
                gridTemplateColumns:
                  "repeat(" + ranked.length + ",minmax(var(--slot),1fr))",
              }}
            >
              {ranked.map(({ item, score }) => {
                const mark = baseline
                  ? item.id === baseline
                  : score === top.score;
                const gap =
                  reference === undefined ? "—" : difference(score, reference);
                const name = modelLabel(item);
                const icon = brands[item.organization]?.[1];
                const badge = mark
                  ? baseline
                    ? t("基准", "Base")
                    : t("最高", "Top")
                  : gap;
                return (
                  <div
                    key={item.id}
                    className={styles.column}
                    data-model={item.id}
                    data-muted={highlight !== "" && highlight !== item.id}
                    onMouseEnter={() => setHighlight(item.id)}
                    onMouseLeave={() => setHighlight("")}
                    onFocus={() => setHighlight(item.id)}
                    onBlur={() => setHighlight("")}
                    tabIndex={0}
                    aria-label={name + " · " + score.toFixed(1) + " · " + badge}
                    title={name + " · " + score.toFixed(1)}
                  >
                    <div className={styles.plot}>
                      <div
                        className={styles.bar}
                        style={{
                          height: position(score) + "%",
                          backgroundColor: colors.get(item.id),
                        }}
                      >
                        <div className={styles.value}>
                          <b>{score.toFixed(1)}</b>
                          {ranked.length > 1 && (
                            <span className={mark ? styles.best : undefined}>
                              {badge}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className={styles.name}>{name}</div>
                    <div className={styles.symbol} aria-hidden="true">
                      {icon ? (
                        <span
                          style={{
                            backgroundImage: "url(/brands/" + icon + ".svg)",
                          }}
                        />
                      ) : (
                        name[0]
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {ranked.length === 0 ? (
        <p>{t("所选模型暂无此榜数据", "No scores on this board")}</p>
      ) : (
        <>
          {reference === undefined && (
            <p>
              {t(
                "基准模型未上榜，无法计算分差。",
                "Baseline unavailable on this board.",
              )}
            </p>
          )}
          {missing.length > 0 && (
            <p>
              {t("未上榜 · ", "Unranked · ")}
              {missing.map(modelLabel).join(t("、", ", "))}
            </p>
          )}
        </>
      )}
    </figure>
  );
}
export function ScoreComparison(props: Props) {
  const { items, t, expanded } = props;
  const [baseline, setBaseline] = useState("");
  const [highlight, setHighlight] = useState("");
  return (
    <div className={styles.comparison} data-compact={items.length > 5}>
      {expanded && items.length > 1 && (
        <label>
          {t("分差基准", "Compare with")}
          <select
            value={baseline}
            onChange={(e) => setBaseline(e.target.value)}
          >
            <option value="">
              {t("各榜所选最高分", "Highest selected score")}
            </option>
            {items.map((m) => (
              <option key={m.id} value={m.id}>
                {modelLabel(m)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={styles.grid}>
        {(["text", "code"] as const).map((kind) => (
          <Chart
            key={kind}
            {...props}
            kind={kind}
            baseline={baseline}
            highlight={
              items.some((item) => item.id === highlight && item[kind])
                ? highlight
                : ""
            }
            setHighlight={setHighlight}
          />
        ))}
      </div>
      {items.length > 5 && (
        <div className={styles.keyList}>
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => setHighlight(highlight === item.id ? "" : item.id)}
              aria-pressed={highlight === item.id}
            >
              <span style={{ backgroundColor: props.colors.get(item.id) }} />
              {modelLabel(item)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
