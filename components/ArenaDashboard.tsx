"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  Clock3,
  X,
  Columns3,
  Link2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { type Kind } from "@/lib/arena";
import { modelColors } from "@/lib/comparison";
import {
  addModels,
  removeModels,
  replaceBoard,
  nextSort,
  sorted,
  type Settings,
} from "@/lib/preferences";
import { exportText, linkFor, parseShared } from "@/lib/share";
import {
  boardName,
  initialColumns,
  legacyPair,
  modelLabel,
  recommended,
  type Boards,
  type Catalog,
  type Item,
  type Lang,
} from "@/lib/watch";

import { AddModels } from "./AddModels";
import { Header, Themes, Reference, SelectionBar } from "./Controls";
import { Modal } from "./Modal";
import { ScoreComparison } from "./ScoreComparison";
import {
  BoardPanel,
  ColumnsPanel,
  ManagePanel,
  SourcePanel,
} from "./SettingsPanels";
import { WatchTable } from "./WatchTable";
import { useSettings, useSnapshot } from "./useWorkspace";

type Panel =
  | "add"
  | "columns"
  | "theme"
  | "source"
  | "remove"
  | "copy"
  | "expired"
  | { slot: 0 | 1 }
  | { item: Item };
type Notice = { text: string; undo?: () => void };

export function ArenaDashboard() {
  const { snapshot, error, reload, pending } = useSnapshot();
  if (!snapshot) {
    return (
      <main className="state" role="status">
        <span className="brand">
          <span />
          LLM Arena Compare
        </span>
        {error ? (
          <>
            <p>
              {document.documentElement.lang === "en"
                ? "Snapshot unavailable"
                : "暂时无法读取榜单"}
            </p>
            <button className="primary" onClick={reload}>
              <RefreshCw />
              {document.documentElement.lang === "en" ? "Retry" : "重试"}
            </button>
          </>
        ) : (
          <div className="loader" aria-label="正在读取自选 · Loading" />
        )}
      </main>
    );
  }
  return (
    <Workspace
      key={snapshot.boards.text.fetchedAt}
      {...snapshot}
      {...{ pending, reload }}
    />
  );
}

function Workspace({
  boards,
  all,
  offline,
  pending,
  reload,
}: {
  boards: Boards;
  all: Catalog;
  offline: boolean;
  pending: boolean;
  reload: () => void;
}) {
  const { settings: s, setSettings, blocked } = useSettings(all);
  const [shared, setShared] = useState(() => parseShared(location.search, all));
  const [legacy, setLegacy] = useState(
    () =>
      !shared && new URLSearchParams(location.search).get("board") === "code",
  );
  const [marked, setMarked] = useState<string[]>([]);
  const [temporaryRef, setTemporaryRef] = useState<string>();
  const [hover, highlight] = useState("");
  const [panel, open] = useState<Panel>();
  const [notice, notify] = useState<Notice>();
  const [manual, setManual] = useState("");
  const timer = useRef(0);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const t: Lang = (zh, en) => (s.language === "en" ? en : zh);
  const pair = shared?.pair ?? (legacy ? legacyPair : s.pair);
  const visible = shared ? initialColumns : s.visible;
  const sort = shared
    ? undefined
    : legacy
      ? { column: "wr" as const, direction: 1 as const }
      : s.sort;
  const ids = shared?.ids ?? s.watch;
  const find = (ids: string[]) => ids.flatMap((id) => all.get(id) ?? []);
  const rows = sorted(find(ids), shared ? [] : s.pins, pair, sort);
  const selected = shared ? [] : marked.filter((id) => ids.includes(id));
  const focus = selected.length >= 2;
  const chartItems = focus ? find(selected) : find(ids);
  const baseline =
    shared?.baseline ??
    (focus
      ? temporaryRef !== undefined &&
        (!temporaryRef || selected.includes(temporaryRef))
        ? temporaryRef
        : selected.includes(s.baseline)
          ? s.baseline
          : selected[0]
      : s.baseline);
  const colors = modelColors([...s.colors, ...ids]);
  const chosen = selected.length
    ? rows.filter((m) => selected.includes(m.id))
    : rows;
  const close = () => open(undefined);
  const add = () => open("add");
  const patch = (values: Partial<Settings>) =>
    setSettings((p) => ({ ...p, ...values }));

  function toast(text: string, undo?: () => void) {
    notify({ text, undo });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => notify(undefined),
      undo ? 5500 : 2500,
    );
  }
  function select(next: string[]) {
    if (next.length < 2) setTemporaryRef(undefined);
    setMarked(next);
  }
  function leave() {
    setShared(undefined);
    setLegacy(false);
    const url = new URL(location.href);
    for (const key of ["board", "models", "boards", "ref"])
      url.searchParams.delete(key);
    history.replaceState(history.state, "", url.href);
  }
  function changeBoard(slot: 0 | 1, k: Kind) {
    const next = replaceBoard(pair, slot, k);
    if (shared) setShared({ ...shared, pair: next });
    else {
      if (legacy) leave();
      patch({ pair: next, sort: undefined });
    }
    close();
  }
  function onBaseline(id: string) {
    if (shared) setShared({ ...shared, baseline: id });
    else if (focus) setTemporaryRef(id);
    else patch({ baseline: id });
  }
  function include(ids: string[]) {
    setSettings((p) => addModels(p, ids));
  }
  function remove(ids: string[]) {
    setSettings((p) => removeModels(p, ids));
    select(selected.filter((id) => !ids.includes(id)));
    close();
    toast(
      t(
        "已移除 " + ids.length + " 个模型",
        "Removed " + ids.length + " models",
      ),
      () => {
        patch({ watch: s.watch, pins: s.pins, baseline: s.baseline });
        select(selected);
      },
    );
  }

  async function copy(content: string, message: string) {
    try {
      await navigator.clipboard.writeText(content);
      toast(message);
    } catch {
      setManual(content);
      open("copy");
    }
  }
  function share() {
    copy(
      linkFor(
        location.href,
        chosen.map((m) => m.id),
        { pair, baseline },
      ),
      t("已复制对比链接", "Comparison link copied"),
    );
  }
  function download() {
    const a = document.createElement("a");
    a.download = "arena.csv";
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", exportText(chosen, false, boards, pair)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const common = {
    boards,
    pair,
    t,
    baseline,
    onBaseline,
    colors,
    highlight: hover || (selected.length === 1 ? selected[0] : ""),
    onHighlight: highlight,
  };
  const dialog = { t, close };
  const stale = pair.filter((k) => boards[k].stale).map((k) => boardName(t, k));
  const title = shared
    ? t("分享的对比", "Shared comparison")
    : t("我的自选", "My watchlist");
  const addLabel = t("添加模型", "Add models");
  const cols = t("显示列", "Columns");
  const suggested = recommended(all);
  return (
    <>
      <Header
        theme={s.theme}
        t={t}
        open={open}
        toggleLang={() =>
          patch({ language: s.language === "en" ? "zh" : "en" })
        }
      />
      <main
        className={
          "wrap" +
          (selected.length ? " with-selection" : "") +
          (shared ? " shared" : "")
        }
      >
        <div className="toolbar" ref={top}>
          <h1>
            {title}
            <span>{ids.length}</span>
          </h1>
          {chartItems.length > 1 && (
            <Reference {...common} items={chartItems} />
          )}
          {focus && (
            <button
              className="focus-label"
              onClick={() => select([])}
              aria-label={t("返回全部模型", "Show all models")}
            >
              {t(
                "对比中 " + selected.length + " 项",
                "Comparing " + selected.length,
              )}{" "}
              <X />
            </button>
          )}
          <div className={shared ? "tools shared-tools" : "tools"}>
            {shared ? (
              <>
                <button
                  className="plain back-home"
                  aria-label={t("我的自选", "My watchlist")}
                  onClick={leave}
                >
                  <ArrowLeft />
                  <span>{t("我的自选", "My watchlist")}</span>
                </button>
                {!!ids.length && (
                  <button
                    className="primary"
                    onClick={() => {
                      include(ids);
                      leave();
                      toast(t("已加入我的自选", "Saved to watchlist"));
                    }}
                  >
                    <Plus />
                    {t("加入自选", "Add all")}
                  </button>
                )}
              </>
            ) : (
              <>
                {!selected.length && (
                  <button
                    className="secondary share-all"
                    onClick={share}
                    disabled={!chosen.length}
                    aria-label={t("分享对比", "Share comparison")}
                  >
                    <Link2 />
                    <span>{t("分享", "Share")}</span>
                  </button>
                )}
                <button className="primary" onClick={add}>
                  <Plus />
                  {addLabel}
                </button>
              </>
            )}
          </div>
        </div>
        {offline && (
          <div className="message" role="status">
            {t(
              "榜单更新失败，正在使用此浏览器上次保存的快照。",
              "Refresh failed. Showing the last snapshot saved in this browser.",
            )}
            <button className="plain" disabled={pending} onClick={reload}>
              <RefreshCw />
              {t("重试", "Retry")}
            </button>
          </div>
        )}
        {!!stale.length && (
          <div className="message">
            <Clock3 />
            {stale.join(" · ")} {t("榜单已超过 7 天", "older than 7 days")}
          </div>
        )}
        {blocked && (
          <p className="message">
            {t(
              "存储不可用，本次修改无法保存。",
              "Storage unavailable. Changes last for this session only.",
            )}
          </p>
        )}
        {!!shared?.missing && !!ids.length && (
          <p className="message">
            {t(
              "链接中有 " + shared.missing + " 个型号已下榜或无法唯一匹配。",
              shared.missing + " linked models unavailable or ambiguous.",
            )}
          </p>
        )}
        {!shared && s.unavailable.length > 0 && (
          <button className="plain expired" onClick={() => open("expired")}>
            {t(
              "暂缺 " + s.unavailable.length + " 个历史型号",
              s.unavailable.length + " saved models unavailable",
            )}
            <ChevronDown />
          </button>
        )}
        {rows.length ? (
          <>
            <ScoreComparison
              {...common}
              items={chartItems}
              onBoard={(slot) => open({ slot })}
            />
            {selected.length ? (
              <SelectionBar
                {...{ t, share, download }}
                count={selected.length}
                clear={() => select([])}
                jump={() =>
                  top.current?.scrollIntoView({
                    block: "start",
                    behavior: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? "instant"
                      : "smooth",
                  })
                }
                markdown={() =>
                  copy(
                    exportText(chosen, true, boards, pair),
                    t("已复制 Markdown", "Markdown copied"),
                  )
                }
                remove={() => open("remove")}
              />
            ) : (
              <div className="details-heading">
                <h2>{t("模型明细", "Model details")}</h2>
                <span className="hint detail-hint">
                  {t("升降对比上期", "Rank vs prior release")}
                </span>
                <span className="hint unit">
                  {t("基础价 · 美元 / 百万 Token", "Base USD / 1M tokens")}
                </span>
                {!shared && (
                  <button
                    className="plain"
                    aria-label={cols}
                    onClick={() => open("columns")}
                  >
                    <Columns3 />
                    <span>{cols}</span>
                  </button>
                )}
              </div>
            )}
            <WatchTable
              {...common}
              items={rows}
              visible={visible}
              {...(!shared
                ? {
                    pins: s.pins,
                    selected,
                    select,
                    manage: (item: Item) => open({ item }),
                    sort: sort?.column,
                    direction: sort?.direction,
                    onSort: (column) => {
                      if (legacy) {
                        leave();
                        patch({ pair, sort: nextSort(column, sort) });
                      } else patch({ sort: nextSort(column, sort) });
                    },
                    reset: () => {
                      if (legacy) leave();
                      patch({ pair, sort: undefined });
                    },
                    reverse: () => {
                      if (sort) {
                        if (legacy) leave();
                        patch({
                          pair,
                          sort: {
                            ...sort,
                            direction: sort.direction === 1 ? -1 : 1,
                          },
                        });
                      }
                    },
                  }
                : {})}
            />
          </>
        ) : (
          <section className="empty">
            <Bookmark />
            <h2>
              {shared
                ? t(
                    "链接中的型号已下榜或无法唯一匹配",
                    "These models are no longer listed or are ambiguous",
                  )
                : t("还没有自选模型", "Your watchlist is empty")}
            </h2>
            {shared ? (
              <button className="secondary" onClick={leave}>
                {t("返回我的自选", "Back to watchlist")}
              </button>
            ) : (
              <>
                <p>
                  {t(
                    "添加常用模型，随时查看它们在同一榜单的分差。",
                    "Add your go-to models to compare scores on the same board.",
                  )}
                </p>
                <button className="primary" onClick={add}>
                  <Plus />
                  {addLabel}
                </button>
                {!!suggested.length && (
                  <button className="plain" onClick={() => include(suggested)}>
                    {t("添加示例组合", "Add example models")}
                  </button>
                )}
              </>
            )}
          </section>
        )}
        <footer>
          <span>
            {t(
              "Arena 用户偏好 · 分数仅限同榜比较，微小分差未必代表稳定优势。",
              "Arena preferences · Compare within a board only. Small gaps may be noise.",
            )}
          </span>
          <button className="plain" onClick={() => open("source")}>
            {t("数据来源", "Sources")}
            <ChevronDown />
          </button>
        </footer>
      </main>
      {panel === "add" && (
        <AddModels
          {...dialog}
          all={all}
          watch={s.watch}
          toggle={(id) =>
            setSettings((p) =>
              p.watch.includes(id) ? removeModels(p, [id]) : addModels(p, [id]),
            )
          }
        />
      )}
      {panel === "theme" && (
        <Themes
          {...dialog}
          theme={s.theme}
          change={(theme) => patch({ theme })}
        />
      )}
      {panel === "source" && <SourcePanel {...dialog} boards={boards} />}
      {panel === "columns" && (
        <ColumnsPanel
          {...dialog}
          pair={pair}
          visible={visible}
          show={(visible) =>
            patch({
              visible,
              sort:
                s.sort && visible.includes(s.sort.column) ? s.sort : undefined,
            })
          }
        />
      )}
      {typeof panel === "object" &&
        ("slot" in panel ? (
          <BoardPanel
            {...dialog}
            pair={pair}
            slot={panel.slot}
            items={chartItems}
            boards={boards}
            choose={(k) => changeBoard(panel.slot, k)}
          />
        ) : (
          <ManagePanel
            {...dialog}
            item={panel.item}
            settings={s}
            patch={patch}
            remove={() => remove([panel.item.id])}
          />
        ))}
      {panel === "remove" && (
        <Modal
          {...dialog}
          title={t(
            "从自选移除 " + selected.length + " 个模型？",
            "Remove " + selected.length + " from watchlist?",
          )}
        >
          <p className="hint">
            {chosen.map((m) => modelLabel(m, t)).join(" · ")}
          </p>
          <div className="dialog-actions">
            <button className="plain" onClick={close}>
              {t("取消", "Cancel")}
            </button>
            <button
              className="secondary danger"
              onClick={() => remove(selected)}
            >
              {t("确认移除", "Remove")}
            </button>
          </div>
        </Modal>
      )}
      {panel === "copy" && (
        <Modal {...dialog} title={t("请手动复制", "Copy manually")}>
          <textarea
            readOnly
            value={manual}
            onFocus={(e) => e.target.select()}
          />
        </Modal>
      )}
      {panel === "expired" && (
        <Modal {...dialog} title={t("暂缺的型号", "Unavailable models")}>
          <p className="hint">
            {t(
              "这些 ID 暂时没有对应数据，原型号再次上榜时会自动恢复。",
              "These IDs will return when their exact model reappears.",
            )}
          </p>
          {s.unavailable.map((id) => (
            <p className="hint" key={id}>
              {id}
            </p>
          ))}
          <button
            className="plain danger"
            onClick={() => {
              patch({ unavailable: [] });
              close();
            }}
          >
            {t("清除这些记录", "Forget these IDs")}
          </button>
        </Modal>
      )}
      {notice && (
        <aside className="toast" role="status">
          <Check />
          {notice.text}
          {notice.undo && (
            <button
              onClick={() => {
                notice.undo?.();
                notify(undefined);
              }}
            >
              {t("撤销", "Undo")}
            </button>
          )}
        </aside>
      )}
    </>
  );
}
