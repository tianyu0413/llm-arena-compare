import { useState, type ComponentProps } from "react";
import { Columns3 } from "lucide-react";
import { WatchTable } from "./WatchTable";
import { Movements } from "./Movements";

type Props = ComponentProps<typeof WatchTable> & {
  showColumns?: () => void;
};

export function ModelDetails({ showColumns, ...table }: Props) {
  const [changes, view] = useState(false);
  const {
    t,
    items,
    selected = [],
    visible,
    boards,
    colors,
    highlight,
    onHighlight,
  } = table;
  const focus = selected.length >= 2;
  const names = [t("模型明细", "Model details"), t("排名变化", "Rank changes")];
  const priced =
    visible.includes("priceInput") || visible.includes("priceOutput");
  const cols = t("显示列", "Columns");
  return (
    <>
      <div className="details-heading">
        <div
          className="views"
          role="group"
          aria-label={t("表格视图", "Table view")}
        >
          {names.map((name, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={changes === !!i}
              onClick={() => {
                onHighlight("");
                view(!!i);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {!changes ? (
          <>
            {priced && (
              <span className="hint unit">
                <span>
                  {t("基础价 · 美元 / 百万 Token", "Base USD / 1M tokens")}
                </span>
                <span>{t("美元 / 百万", "USD / 1M")}</span>
              </span>
            )}
            {showColumns && (
              <button
                className="plain customize"
                aria-label={cols}
                onClick={showColumns}
                aria-haspopup="dialog"
              >
                <Columns3 />
                <span>{cols}</span>
              </button>
            )}
          </>
        ) : (
          <span className="hint scope">
            {focus
              ? t(
                  "已选 " + selected.length + " 项",
                  selected.length + " selected",
                )
              : t("全部 " + items.length + " 项", "All " + items.length)}
          </span>
        )}
      </div>
      {changes ? (
        <Movements
          {...{ t, boards, colors, highlight, onHighlight }}
          items={focus ? items.filter((m) => selected.includes(m.id)) : items}
        />
      ) : (
        <WatchTable {...table} />
      )}
    </>
  );
}
