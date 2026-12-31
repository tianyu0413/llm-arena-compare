import { ExternalLink } from "lucide-react";
import type { Item, Lang } from "@/lib/watch";
import { MissingValue } from "./MissingValue";
import styles from "./Pricing.module.css";

const number = new Intl.NumberFormat("en-US");

export const price = (value: string | null, t: Lang) =>
  value === null ? (
    <MissingValue label={t("暂无报价", "No price available")} />
  ) : (
    "$" + value
  );

export function RateLink({
  router,
  short,
}: {
  router: string;
  short?: boolean;
}) {
  return (
    <a
      href={"https://openrouter.ai/" + router}
      target="_blank"
      rel="noopener noreferrer"
      title={router}
      aria-label={short ? "OpenRouter · " + router : undefined}
    >
      {short ? "OpenRouter" : router} <ExternalLink />
    </a>
  );
}

export function rateLabel(item: Item, t: Lang) {
  if (item.timeRates?.length)
    return item.priceTiers?.length
      ? t("分档及时段", "Rates")
      : t("分时价格", "Time rates");
  return item.priceTiers?.length ? t("分档价格", "Price tiers") : null;
}

export function rateRows(item: Item, t: Lang, withBase: boolean) {
  return [
    ...(withBase ? [{ title: t("基础价格", "Base price"), rate: item }] : []),
    ...(item.priceTiers ?? []).map((rate) => ({
      title:
        t("输入超过 ", "Input over ") +
        number.format(rate.minPromptTokens) +
        t(" Token", " tokens"),
      rate,
    })),
    ...(item.timeRates ?? []).map((rate) => ({
      title:
        rate.utcStart +
        "–" +
        (rate.utcEnd < rate.utcStart ? t("次日 ", "next day ") : "") +
        rate.utcEnd,
      rate,
    })),
  ];
}

export function timeNote(t: Lang) {
  return t(
    "每日 UTC 时段，含开始时刻，不含结束时刻。",
    "Daily UTC · start included, end excluded.",
  );
}

type Props = { item: Item; t: Lang; withBase?: boolean };

// The profile already prints base prices in its header. The expanded watch
// row needs them here because price columns can be hidden.
export function Pricing({ item, t, withBase = false }: Props) {
  const label = rateLabel(item, t);
  if (!label) return null;
  const rows = rateRows(item, t, withBase);
  return (
    <div
      className={styles.schedule}
      data-rates={item.timeRates?.length ? "time" : "tier"}
      data-base={withBase}
    >
      {withBase && (
        <b>
          {label}
          {t(" · 美元 / 百万 Token", " · USD per 1M tokens")}
        </b>
      )}
      {rows.map(({ title, rate }) => (
        <div key={title} className={styles.entry}>
          <span>{title}</span>
          <span>
            {t("输入价", "Input")} {price(rate.priceInput, t)}
          </span>
          <span>
            {t("输出价", "Output")} {price(rate.priceOutput, t)}
          </span>
        </div>
      ))}
      {!!item.timeRates?.length && <small>{timeNote(t)}</small>}
    </div>
  );
}

export function ProviderNote({ t }: { t: Lang }) {
  return (
    <small className={styles.providerNote}>
      {t(
        "参考价和上下文上限可能来自不同提供商。",
        "Prices and context limits may come from different providers.",
      )}
    </small>
  );
}
