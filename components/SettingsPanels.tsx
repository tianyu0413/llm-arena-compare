import {
  ArrowDown,
  ArrowUp,
  Check,
  Clipboard,
  Download,
  CornerUpLeft,
  Pin,
  Trash2,
} from "lucide-react";
import { kinds, type Kind } from "@/lib/arena";
import {
  columns,
  labels,
  boardOptions,
  boardMeaning,
  boardTitle,
  boardName,
  modelLabel,
  initialColumns,
  type Boards,
  type Column,
  type Item,
  type Lang,
  type Pair,
} from "@/lib/watch";
import { moved, type Settings } from "@/lib/preferences";
import { Modal } from "./Modal";

type Common = { close: () => void; t: Lang };

export function BoardPanel({
  pair,
  slot,
  items,
  boards,
  choose,
  t,
  close,
}: Common & {
  pair: Pair;
  slot: 0 | 1;
  items: Item[];
  boards: Boards;
  choose: (kind: Kind) => void;
}) {
  return (
    <Modal
      {...{ t, close }}
      title={t("选择榜单", "Choose a board")}
      className="board-dialog"
    >
      <div className="board-head">
        <span>{t("榜单", "Board")}</span>
        <span>{t("上榜数", "Coverage")}</span>
      </div>
      <div className="board-options">
        {boardOptions.map((k) => {
          const hits = items.filter((m) => m[k]).length;
          return (
            <button
              key={k}
              data-board-option={k}
              className="option"
              aria-pressed={k === pair[slot]}
              onClick={() => choose(k)}
            >
              <span>
                <b>{boardTitle(t, k)}</b>
                {boards[k].stale && (
                  <small className="warning">
                    {t("超过 7 天", "Over 7 days old")}
                  </small>
                )}
                <small>{boardMeaning(t, k)}</small>
              </span>
              <span className="coverage">
                {hits} / {items.length}
              </span>
              {pair[slot] === k ? (
                <Check />
              ) : pair[1 - slot] === k ? (
                <CornerUpLeft aria-label={t("交换", "Swap")} />
              ) : (
                <span className="placeholder" />
              )}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function ColumnsPanel({
  visible,
  pair,
  show,
  t,
  close,
}: Common & {
  visible: Column[];
  pair: Pair;
  show: (columns: Column[]) => void;
}) {
  const names = labels(t, pair);
  return (
    <Modal {...{ t, close }} title={t("显示列", "Visible columns")}>
      <div className="choices">
        {columns.map((c) => (
          <label key={c}>
            <input
              type="checkbox"
              checked={visible.includes(c)}
              disabled={visible.length === 1 && visible[0] === c}
              onChange={() =>
                show(
                  columns.filter((k) =>
                    k === c ? !visible.includes(k) : visible.includes(k),
                  ),
                )
              }
            />
            {names[c]}
          </label>
        ))}
      </div>
      <div className="dialog-actions">
        <button className="plain" onClick={() => show(initialColumns)}>
          {t("恢复默认", "Reset")}
        </button>
        <button className="primary" onClick={close}>
          {t("完成", "Done")}
        </button>
      </div>
    </Modal>
  );
}

export function ManagePanel({
  item,
  settings,
  exports,
  patch,
  remove,
  t,
  close,
}: Common & {
  item: Item;
  settings: Settings;
  exports?: { markdown: () => void; download: () => void };
  patch: (values: Partial<Settings>) => void;
  remove: () => void;
}) {
  const { id } = item,
    { pins } = settings;
  const pinned = pins.includes(id);
  function update(values: Partial<Settings>) {
    patch({ ...values, sort: undefined });
    close();
  }
  const up = moved(settings, id, -1),
    down = moved(settings, id, 1);
  return (
    <Modal
      {...{ t, close }}
      title={modelLabel(item, t)}
      className="small-dialog"
    >
      <button
        className="option"
        onClick={() =>
          update({
            pins: pinned ? pins.filter((x) => x !== id) : [id, ...pins],
          })
        }
      >
        <Pin />
        {pinned ? t("取消置顶", "Unpin") : t("置顶", "Pin")}
      </button>
      {settings.watch.length > 1 && (
        <>
          <button
            className="option"
            disabled={!up}
            onClick={() => update({ watch: up })}
          >
            <ArrowUp />
            {t("上移", "Move up")}
          </button>
          <button
            className="option"
            disabled={!down}
            onClick={() => update({ watch: down })}
          >
            <ArrowDown />
            {t("下移", "Move down")}
          </button>
          {settings.sort && (
            <p className="hint">
              {t(
                "移动或置顶会切回手动排序。",
                "Moving or pinning returns to manual order.",
              )}
            </p>
          )}
        </>
      )}
      {exports && (
        <>
          <button className="option" onClick={exports.download}>
            <Download />
            {t("导出八榜 CSV", "Export all boards as CSV")}
          </button>
          <button className="option" onClick={exports.markdown}>
            <Clipboard />
            {t("复制八榜 Markdown", "Copy all boards as Markdown")}
          </button>
        </>
      )}
      <button className="option danger" onClick={remove}>
        <Trash2 />
        {t("从自选移除", "Remove from watchlist")}
      </button>
    </Modal>
  );
}

const source = "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset";
export function SourcePanel({ boards, t, close }: Common & { boards: Boards }) {
  const { fetchedAt, revision } = boards.text;
  return (
    <Modal
      {...{ t, close }}
      title={t("数据与方法", "Data & methods")}
      className="source-dialog"
    >
      <p>
        <a href={source + "/tree/" + revision} target="_blank" rel="noreferrer">
          Arena ↗
        </a>{" "}
        ·{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
      </p>
      <p>
        {t(
          "Agent 采用 Arena 官方能力指数（agent_capability），按会话计数。其他榜单反映对话或作品的两两偏好。文本各分类和视觉榜采用风格控制。仅在同一榜单内比较，微小分差未必代表稳定优势。",
          "Agent uses Arena’s capability index (agent_capability) and counts sessions. Other boards reflect pairwise preferences. Text categories and Vision use style control. Compare within a board only. Small differences may be noise.",
        )}
      </p>
      <div className="source-grid">
        <div>{t("榜单", "Board")}</div>
        <div>{t("发布日期", "Release")}</div>
        <div>{t("对照日期", "Compared")}</div>
        <div>{t("条数", "Rows")}</div>
        {kinds.map((k) => {
          const b = boards[k];
          return (
            <div
              className="data-row"
              key={k}
              title={b.config + " / " + b.category}
            >
              <b>{boardName(t, k)}</b>
              <span className={b.stale ? "warning" : ""}>{b.date}</span>
              <span>
                {b.previousDate ?? "—"}
                {b.historySource === "snapshot" ? "*" : ""}
              </span>
              <span>{b.models.length}</span>
            </div>
          );
        })}
      </div>
      <p>
        {t(
          "排名取自 Arena 全榜。↑2 表示比对照日上升两名，— 表示缺少数据。跨榜匹配要求厂商、型号和推理档位一致。",
          "Ranks come from Arena. ↑2 means two places higher than on the comparison date. A dash means unavailable. Matching requires the same provider, version and effort. Ambiguous entries stay separate.",
        )}
      </p>
      <p>
        {t(
          "分数保留一位小数。柱高默认表示与组内最低分的差距。点击柱子可更换基准，表格中的分差仍按组内最高分计算。",
          "Scores are rounded to one decimal. Bars show gaps from the lowest score in each group by default. Selecting a bar changes the chart reference. The table always uses the highest score.",
        )}
      </p>
      {kinds.some((k) => boards[k].historySource === "snapshot") && (
        <p>
          {t(
            "* 对照日采用上次有效快照，可能跨越多期。",
            "* The last valid snapshot may span more than one release.",
          )}
        </p>
      )}
      <p>
        <a
          href="https://openrouter.ai/api/v1/models"
          target="_blank"
          rel="noreferrer"
        >
          OpenRouter ↗
        </a>{" "}
        ·{" "}
        {t(
          "基础价为每百万 Token 的美元参考价。长输入、时段、缓存与路由可能改变费用。上下文为模型目录标注的 Token 上限，实际提供该价格的服务商可能支持更短的上下文。",
          "Base prices are in USD per million tokens. Long prompts, time, caching and routing can change costs. Context is the catalog limit. Providers offering the listed price may support fewer tokens.",
        )}
      </p>
      <small>
        {t("快照采集时间", "Fetched")}{" "}
        {fetchedAt.slice(0, 16).replace("T", " ")} UTC
      </small>
    </Modal>
  );
}
