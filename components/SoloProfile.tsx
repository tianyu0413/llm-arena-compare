import { ChevronDown, ChevronRight, Ellipsis } from "lucide-react";
import { kinds } from "@/lib/arena";
import { displayScore } from "@/lib/comparison";
import {
  boardName,
  boardTitle,
  brands,
  modelLabel,
  rateLabel,
  type Boards,
  type Item,
  type Lang,
  type Pair,
} from "@/lib/watch";
import { Identity } from "./Identity";
import { Pricing, price, RateLink, ProviderNote } from "./Pricing";
import { MissingValue } from "./MissingValue";
import styles from "./SoloProfile.module.css";

type Props = {
  item: Item;
  boards: Boards;
  t: Lang;
  pair: Pair;
  manage?: () => void;
  onBoard: (slot: 0 | 1) => void;
  add?: () => void;
};

const number = new Intl.NumberFormat("en-US");

function PricingSummary({ item, t }: Pick<Props, "item" | "t">) {
  if (!item.router)
    return (
      <span className={styles.unknown}>
        {t("暂无可核实的价格和上下文", "No verified prices or context length")}
      </span>
    );
  const extraRates = rateLabel(item, t);
  const input = t("输入价", "Input");
  const output = t("输出价", "Output");
  return (
    <div className={styles.billing}>
      <dl className={styles.rates}>
        <div>
          <dt>{input}</dt>
          <dd>{price(item.priceInput, t)}</dd>
        </div>
        <div>
          <dt>{output}</dt>
          <dd>{price(item.priceOutput, t)}</dd>
        </div>
        <div>
          <dt>{t("上下文上限", "Context limit")}</dt>
          <dd>
            {item.context ? (
              number.format(+item.context)
            ) : (
              <MissingValue label={t("暂无数据", "Unavailable")} />
            )}
          </dd>
        </div>
      </dl>
      <div className={styles.unit}>
        {t("基础价 · 美元 / 百万 Token", "Base USD / 1M tokens")}
        <RateLink router={item.router} short />
      </div>
      {extraRates && (
        <details className={styles.tiers}>
          <summary>
            {extraRates}
            <ChevronDown />
          </summary>
          <Pricing item={item} t={t} />
        </details>
      )}
      <ProviderNote t={t} />
    </div>
  );
}

function Change({
  change,
  date,
  t,
}: {
  change: number | null | undefined;
  date: string | null;
  t: Lang;
}) {
  if (change == null || !date)
    return (
      <MissingValue label={t("无可比排名", "No comparable previous rank")} />
    );
  const text =
    change > 0
      ? t("上升 ", "Up ") + change
      : change < 0
        ? t("下降 ", "Down ") + Math.abs(change)
        : t("持平", "Flat");
  const description = text + t("，对比 ", " since ") + date;
  return (
    <span title={description}>
      <span className="sr-only">{description}</span>
      <span
        aria-hidden="true"
        className={
          change > 0 ? styles.up : change < 0 ? styles.down : styles.flat
        }
      >
        {change === 0 ? text : (change > 0 ? "↑" : "↓") + Math.abs(change)}
      </span>
      <time aria-hidden="true" dateTime={date}>
        {date.slice(5)}
      </time>
    </span>
  );
}

export function SoloProfile({
  item,
  boards,
  t,
  pair,
  manage,
  add,
  onBoard,
}: Props) {
  const listed = kinds.filter((k) => item[k]).length;
  const provider = brands[item.organization]?.[0] ?? item.organization;
  return (
    <section
      className={styles.profile}
      data-solo={item.id}
      aria-label={modelLabel(item, t)}
    >
      <div className={styles.head}>
        <Identity
          m={item}
          t={t}
          detail={
            <>
              {provider}
              {" · "}
              {item.ambiguous
                ? t("同名，按榜单独立列出", "Same name · kept separate")
                : t(
                    "已上榜 " + listed + " / " + kinds.length,
                    "Listed on " + listed + " / " + kinds.length + " boards",
                  )}
            </>
          }
        />
        <PricingSummary item={item} t={t} />
        {manage && (
          <button
            type="button"
            className={styles.manage}
            onClick={manage}
            aria-haspopup="dialog"
            aria-label={t("管理 ", "Manage ") + modelLabel(item, t)}
          >
            <Ellipsis />
          </button>
        )}
      </div>
      <table
        className={styles.records}
        aria-label={t("各榜最新表现", "Latest results by board")}
      >
        <thead>
          <tr>
            <th scope="col">{t("榜单", "Board")}</th>
            <th scope="col">{t("全榜排名", "Rank")}</th>
            <th scope="col">{t("升降", "Change")}</th>
            <th scope="col">{t("分数", "Score")}</th>
            <th scope="col">{t("样本", "Samples")}</th>
          </tr>
        </thead>
        <tbody>
          {kinds.map((k) => {
            const board = boards[k],
              model = item[k];
            return (
              <tr key={k} data-solo-board={k} data-missing={!model}>
                <th scope="row">
                  {k === "code" ? (
                    <>
                      <span className={styles.webdev}>{t("WebDev ", "")}</span>
                      {t("网页开发", "WebDev")}
                    </>
                  ) : (
                    boardTitle(t, k)
                  )}
                  <time dateTime={board.date}>{board.date}</time>
                </th>
                <td>
                  {model ? (
                    <>
                      <b>#{model.rank}</b>
                      <span className={styles.total}>
                        {" "}
                        / {board.models.length}
                      </span>
                    </>
                  ) : item.ambiguous ? (
                    t("未匹配", "Unmatched")
                  ) : (
                    t("未上榜", "Unranked")
                  )}
                </td>
                <td>
                  <Change
                    t={t}
                    change={model?.change}
                    date={board.previousDate}
                  />
                </td>
                <td>
                  {model ? (
                    displayScore(model.score).toFixed(1)
                  ) : (
                    <MissingValue label={t("暂无分数", "Score unavailable")} />
                  )}
                </td>
                <td>
                  {model?.sessions != null ? (
                    number.format(model.sessions)
                  ) : model?.votes == null ? (
                    <MissingValue
                      label={t("暂无样本数", "Sample size unavailable")}
                    />
                  ) : (
                    number.format(model.votes)
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint">
        {t(
          "Agent 按会话数统计，其余榜单按票数统计。",
          "Samples count sessions for Agent and votes for all other boards.",
        )}
      </p>
      {(manage || add) && (
        <div className={styles.actions}>
          <span>{t("对比维度", "Compare on")}</span>
          {([0, 1] as const).map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => onBoard(slot)}
              aria-label={boardTitle(t, pair[slot])}
              aria-haspopup="dialog"
            >
              {boardName(t, pair[slot])}
              <ChevronDown />
            </button>
          ))}
          {add && (
            <button
              type="button"
              className={styles.add}
              onClick={add}
              aria-haspopup="dialog"
            >
              {t("添加模型看分差", "Add to compare")}
              <ChevronRight />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
