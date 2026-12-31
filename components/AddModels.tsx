import { useMemo, useState, useRef } from "react";
import { Check, Plus, Search } from "lucide-react";
import { matches, modelLabel, type Catalog, type Lang } from "@/lib/watch";
import { Modal } from "./Modal";
import { Identity } from "./Identity";

export function AddModels({
  t,
  close,
  all,
  watch,
  toggle,
}: {
  t: Lang;
  close: () => void;
  all: Catalog;
  watch: string[];
  toggle: (id: string) => void;
}) {
  const [q, query] = useState("");
  const [limit, setLimit] = useState(30);
  const list = useRef<HTMLDivElement>(null);
  const results = useMemo(
    () => [...all.values()].filter((m) => matches(m, q)),
    [all, q],
  );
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
          value={q}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={t("搜索模型", "Search models")}
          placeholder={t(
            "搜索型号、厂商或别名",
            "Search model, provider or alias",
          )}
          onChange={(e) => {
            query(e.target.value);
            setLimit(30);
            list.current?.scrollTo(0, 0);
          }}
        />
      </label>
      <div className="search-count" role="status">
        {t("找到 " + results.length + " 个模型", results.length + " models")} ·{" "}
        {t("已自选 ", "Watching ")}
        {watch.length}
      </div>
      <div className="results" ref={list}>
        {results.slice(0, limit).map((m) => {
          const has = watch.includes(m.id);
          return (
            <button
              className="result"
              key={m.id}
              aria-pressed={has}
              onClick={() => toggle(m.id)}
              aria-label={
                (has ? t("移除 ", "Remove ") : t("添加 ", "Add ")) +
                modelLabel(m, t)
              }
            >
              <Identity m={m} t={t} />
              <span>
                {has ? (
                  <>
                    <Check />
                    {t("已自选", "Added")}
                  </>
                ) : (
                  <>
                    <Plus />
                    {t("添加", "Add")}
                  </>
                )}
              </span>
            </button>
          );
        })}
        {!results.length && (
          <p className="empty-search">
            {t(
              "没有匹配的模型，试试厂商或系列名称。",
              "No matches. Try a provider or model family.",
            )}
          </p>
        )}
        {results.length > limit && (
          <button
            className="plain load-more"
            onClick={() => setLimit(limit + 40)}
          >
            {t("显示更多", "Show more")}
          </button>
        )}
      </div>
      <div className="dialog-actions">
        <small>{t("自选会保存在此浏览器中", "Saved in this browser")}</small>
        <button className="primary" onClick={close}>
          {t("完成", "Done")}
        </button>
      </div>
    </Modal>
  );
}
