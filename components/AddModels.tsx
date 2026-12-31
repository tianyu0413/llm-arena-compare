import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  Plus,
  Search,
  X,
} from "lucide-react";
import { kinds } from "@/lib/arena";
import {
  boardName,
  brands,
  labels,
  modelLabel,
  type Catalog,
  type Lang,
  type Pair,
} from "@/lib/watch";
import {
  discover,
  indexCatalog,
  nameMatches,
  type Order,
} from "@/lib/discovery";
import { Modal } from "./Modal";
import { Identity } from "./Identity";

const batch = 30;
const price = (n: string | null) => (n == null ? "—" : "$" + n);
const extras = ["priceInput", "priceOutput", "context"] as const;

export function AddModels({
  t,
  close,
  all,
  watch,
  toggle: updateWatch,
  selected,
  compare,
  pair,
}: {
  t: Lang;
  close: () => void;
  all: Catalog;
  watch: string[];
  toggle: (id: string) => void;
  selected: string[];
  compare: (ids: string[]) => void;
  pair: Pair;
}) {
  const [query, setQuery] = useState("");
  const [order, by] = useState<Order>(pair[0]);
  const [both, requireBoth] = useState(false);
  const [priced, requirePrice] = useState(false);
  const [limit, setLimit] = useState(batch);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const index = useMemo(() => indexCatalog(all), [all]);
  const priceOrder = order === "priceInput" || order === "priceOutput";
  const visible = useMemo<Pair>(
    () =>
      pair.includes(order as Pair[number]) || priceOrder || order === "context"
        ? pair
        : [order, pair[0]],
    [order, pair, priceOrder],
  );
  const results = useMemo(
    () => discover(index, { query, order, both, priced, pair: visible }),
    [index, query, order, both, priced, visible],
  );
  const rankNames = labels(t, pair);
  const watched = new Set(watch);
  // Only offer to compare models added in this dialog. A second tab can
  // edit the same watchlist without joining the current comparison.
  const [added, setAdded] = useState<string[]>([]);
  const additions = added.filter(
    (id) => watched.has(id) && !selected.includes(id),
  );
  const group = [...selected, ...additions];
  const offer =
    additions.length > 0 &&
    group.length >= 2 &&
    (selected.length > 0 || group.length < watch.length);
  function toggle(id: string) {
    const adding = !watched.has(id);
    setAdded((prev) =>
      adding
        ? [...new Set([...prev, id])]
        : prev.filter((other) => other !== id),
    );
    updateWatch(id);
  }
  const reset = () => {
    setLimit(batch);
    list.current?.scrollTo(0, 0);
  };
  function next(e: KeyboardEvent, from = -1) {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const first = results[0];
    if (!first) return;
    if (e.key === "Enter" && e.repeat) {
      e.preventDefault();
      return;
    }
    if (e.key === "Enter" && from === -1) {
      e.preventDefault();
      // A broad family search can match multiple versions or effort levels.
      // Focus the first result for confirmation unless the choice is clear.
      const precise = results.length === 1 || nameMatches(first, query);
      if (
        query.trim() &&
        precise &&
        !first.ambiguous &&
        !watched.has(first.id)
      ) {
        toggle(first.id);
        input.current?.select();
      } else list.current?.querySelector<HTMLButtonElement>(".result")?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const to = from + (e.key === "ArrowDown" ? 1 : -1);
      if (to < 0) input.current?.focus();
      else
        list.current
          ?.querySelectorAll<HTMLButtonElement>("button")
          [to]?.focus();
    }
  }
  return (
    <Modal
      {...{ t, close }}
      className="add-dialog"
      title={t("添加模型", "Add models")}
    >
      <label className="search">
        <Search />
        <input
          type="search"
          value={query}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={t("搜索模型", "Search models")}
          placeholder={t(
            "搜索型号、厂商或别名",
            "Search model, provider or alias",
          )}
          ref={input}
          onKeyDown={(e) => next(e)}
          onChange={(e) => {
            setQuery(e.target.value);
            reset();
          }}
        />
      </label>
      <div className="discovery">
        <label className="discovery-order">
          <ArrowDownWideNarrow />
          <select
            aria-label={t("结果排序", "Sort results")}
            value={order}
            onChange={(e) => {
              by(e.target.value as Order);
              reset();
            }}
          >
            {[...new Set([...pair, ...kinds])].map((k) => (
              <option key={k} value={k}>
                {boardName(t, k) + t("排名", " rank")}
              </option>
            ))}
            {extras.map((k) => (
              <option key={k} value={k}>
                {rankNames[k]} {k === "context" ? "↓" : "↑"}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <label title={visible.map((k) => boardName(t, k)).join(" + ")}>
          <input
            type="checkbox"
            checked={both}
            onChange={(e) => {
              requireBoth(e.target.checked);
              reset();
            }}
          />
          {t("双榜都有", "Both boards")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={priced}
            onChange={(e) => {
              requirePrice(e.target.checked);
              reset();
            }}
          />
          {t("有报价", "Priced")}
        </label>
      </div>
      <div className="search-count">
        <span role="status">
          {t(
            results.length + " 个结果",
            results.length === 1 ? "1 match" : results.length + " matches",
          )}
        </span>
        <span>
          {order === "context"
            ? t("上下文 · Token", "Context · tokens")
            : t("输入 / 输出基础价 · 美元每百万", "Base in / out · USD per 1M")}
        </span>
      </div>
      <div className="results" ref={list}>
        {results.slice(0, limit).map((m, i) => {
          const has = watched.has(m.id);
          const available = visible.some((k) => m[k])
            ? visible
            : kinds.filter((k) => m[k]);
          const facts = m.ambiguous
            ? t("同名条目，按榜单区分", "Same name · separate entry")
            : available
                .map((k) => boardName(t, k) + (m[k] ? " #" + m[k]?.rank : " —"))
                .join(" · ");
          const pricing = price(m.priceInput) + " / " + price(m.priceOutput);
          const value =
            order === "context"
              ? m.context
                ? Number(m.context).toLocaleString("en-US")
                : "—"
              : m.priceInput || m.priceOutput
                ? pricing
                : "—";
          const desc = "facts-" + i;
          return (
            <button
              className="result"
              key={m.id}
              aria-pressed={has}
              onClick={() => toggle(m.id)}
              onKeyDown={(e) => next(e, i)}
              data-result={m.id}
              aria-label={
                (has ? t("移除 ", "Remove ") : t("添加 ", "Add ")) +
                modelLabel(m, t)
              }
              aria-describedby={desc}
            >
              <Identity
                m={m}
                t={t}
                detail={
                  <span id={desc}>
                    {brands[m.organization]?.[0] ?? m.organization} · {facts}
                    <span className="sr-only"> · {value}</span>
                  </span>
                }
              />
              <span
                className="result-value"
                data-empty={value === "—"}
                aria-hidden="true"
              >
                {value}
              </span>
              <span
                className="result-action"
                title={
                  has
                    ? t("从自选移除", "Remove from watchlist")
                    : t("加入自选", "Add to watchlist")
                }
              >
                {has ? (
                  <>
                    <Check />
                    <X />
                  </>
                ) : (
                  <Plus />
                )}
              </span>
            </button>
          );
        })}
        {!results.length && (
          <div className="empty-search">
            <p>{t("没有符合条件的模型", "No matching models")}</p>
            {both || priced ? (
              <button
                className="plain"
                onClick={() => {
                  requireBoth(false);
                  requirePrice(false);
                  reset();
                }}
              >
                {t("清除筛选条件", "Clear filters")}
              </button>
            ) : (
              <small>
                {t(
                  "试试只输入厂商或系列名称",
                  "Try a provider or model family",
                )}
              </small>
            )}
          </div>
        )}
        {results.length > limit && (
          <button
            className="plain load-more"
            onKeyDown={(e) => next(e, limit)}
            onClick={(event) => {
              setLimit((n) => n + batch);
              if (event.detail === 0)
                requestAnimationFrame(() => {
                  list.current
                    ?.querySelectorAll<HTMLButtonElement>(".result")
                    [limit]?.focus();
                });
            }}
          >
            {t("显示更多", "Show more")}
          </button>
        )}
      </div>
      <div className="dialog-actions" data-compare={offer}>
        {offer ? (
          <>
            <small role="status">
              {selected.length
                ? t(
                    "已选 " + selected.length + " + ",
                    selected.length + " selected + ",
                  )
                : ""}
              {t("新增 " + additions.length, additions.length + " new")}
            </small>
            <button className="secondary" onClick={() => compare(group)}>
              {t("对比 " + group.length + " 项", "Compare " + group.length)}
            </button>
          </>
        ) : (
          <small role="status">
            {t("已自选 " + watch.length + " 个", "Watching " + watch.length)}
            {watch.length > 0 && (
              <span className="remove-hint">
                {t(" · 再点可移除", " · Tap again to remove")}
              </span>
            )}
          </small>
        )}
        <button className="primary" onClick={close}>
          {t("完成", "Done")}
        </button>
      </div>
    </Modal>
  );
}
