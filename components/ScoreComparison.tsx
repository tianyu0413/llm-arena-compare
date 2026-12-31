import { useState } from "react";
import { MessageSquareText, CodeXml } from "lucide-react";
import type { Kind } from "@/lib/arena";
import type { Item, Lang, Boards } from "@/lib/watch";
import { comparison, difference } from "@/lib/comparison";
import { Identity } from "./WatchTable";
import styles from "./ScoreComparison.module.css";

type Props = { items: Item[]; t: Lang; boards: Boards };
function Chart({
  items,
  t,
  boards,
  kind,
  baseline,
}: Props & { kind: Kind; baseline: string }) {
  const { ranked, missing, reference, position, ticks } = comparison(
    items,
    kind,
    baseline,
  );
  const text = kind === "text";
  const title = text ? t("文本", "Text") : t("WebDev · 网页开发", "WebDev");
  const Icon = text ? MessageSquareText : CodeXml;
  const base = reference === undefined ? undefined : position(reference);
  return (
    <figure aria-label={title} data-board={kind} className={styles.chart}>
      <figcaption>
        <Icon />
        {title}
        <time>{boards[kind].date}</time>
      </figcaption>
      {ranked.length > 0 && (
        <div className={styles.plot}>
          <div className={styles.ticks} aria-hidden="true">
            {ticks.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
          {ranked.map(({ item, score, low, high, ci }) => {
            const x = position(score);
            const leader = ranked[0].score === score;
            const mark = baseline ? item.id === baseline : leader;
            const gap =
              reference === undefined ? "—" : difference(score, reference);
            return (
              <div className={styles.row} key={item.id}>
                <div className={styles.label}>
                  <Identity m={item} />
                  {item.ambiguous && <small>#{item[kind]?.rank}</small>}
                  <strong>{score.toFixed(1)}</strong>
                  {ranked.length > 1 && (
                    <span className={mark ? styles.badge : styles.gap}>
                      {mark
                        ? baseline
                          ? t("基准", "Base")
                          : t("最高", "Top")
                        : gap}
                    </span>
                  )}
                </div>
                <div
                  className={styles.track}
                  role="img"
                  title={t("置信区间 ", "CI ") + ci}
                  aria-label={
                    item.name +
                    " · " +
                    score.toFixed(1) +
                    " · " +
                    t("置信区间 ", "CI ") +
                    ci
                  }
                >
                  {base !== undefined && (
                    <>
                      <span
                        className={styles.connector}
                        style={{
                          left: Math.min(x, base) + "%",
                          width: Math.abs(x - base) + "%",
                        }}
                      />
                      <span
                        className={styles.reference}
                        style={{ left: base + "%" }}
                      />
                    </>
                  )}
                  <span
                    className={styles.interval}
                    style={{
                      left: position(low) + "%",
                      width: position(high) - position(low) + "%",
                    }}
                  />
                  <span className={styles.point} style={{ left: x + "%" }} />
                </div>
              </div>
            );
          })}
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
              {missing.map((m) => m.name).join(t("、", ", "))}
            </p>
          )}
        </>
      )}
    </figure>
  );
}
export function ScoreComparison(props: Props) {
  const { items, t } = props;
  const [baseline, setBaseline] = useState("");
  return (
    <div className={styles.comparison}>
      <div className={styles.controls}>
        <div className={styles.legend}>
          <span className={styles.dot} />
          {t("得分", "Score")}
          <span className={styles.band} />
          {t("置信区间", "Confidence interval")}
          {items.length > 1 && (
            <>
              <span className={styles.rule} />
              {t("基准分", "Reference")}
            </>
          )}
        </div>
        {items.length > 1 && (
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
                  {m.name}
                  {m.ambiguous ? " · #" + (m.text ?? m.code)?.rank : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className={styles.grid}>
        <Chart {...props} kind="text" baseline={baseline} />
        <Chart {...props} kind="code" baseline={baseline} />
      </div>
      <small>
        {t(
          "越靠右得分越高。两榜刻度独立，置信区间重叠时请谨慎解读分差。",
          "Higher scores are further right. Scales differ by board. Interpret gaps cautiously when intervals overlap.",
        )}
      </small>
    </div>
  );
}
