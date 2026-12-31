"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Columns3,
  Download,
  GitCompareArrows,
  Languages,
  Link2,
  Monitor,
  Moon,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
  Info,
  Clipboard,
  CalendarDays,
  Bookmark,
  Clock3,
} from "lucide-react";
import {
  catalog,
  columns,
  exportText,
  labels,
  matches,
  prefix,
  recommended,
  resolveIds,
  restore,
  value,
  type Boards,
  type Column,
  type Item,
  type Lang,
} from "@/lib/watch";
import { WatchTable, Identity } from "./WatchTable";
import { Modal } from "./Modal";
import { modelColors } from "@/lib/comparison";
import { ScoreComparison } from "./ScoreComparison";

const initial = columns.slice(0, 7);
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function preferences(key: string): string[] {
  try {
    const a = JSON.parse(read(prefix + key) ?? "null");
    if (Array.isArray(a)) return a;
  } catch {}
  return [];
}
type Panel =
  | "add"
  | "manage"
  | "columns"
  | "theme"
  | "compare"
  | "shared"
  | "remove"
  | "source"
  | "copy";
export function ArenaDashboard() {
  const [boards, setBoards] = useState<Boards>();
  const [failed, fail] = useState(false);
  const [en, english] = useState(false);
  const [theme, setTheme] = useState("system");
  const [watch, setWatch] = useState<string[]>([]);
  const [pins, pin] = useState<string[]>([]);
  const [selected, select] = useState<string[]>([]);
  const [shared, share] = useState<string[]>([]);
  const [visible, show] = useState<Column[]>(initial);
  const [sort, sortBy] = useState<Column>();
  const [direction, dir] = useState(1);
  const [panel, open] = useState<Panel>();
  const [active, manage] = useState<Item>();
  const [q, query] = useState("");
  const [notice, notify] = useState("");
  const [manual, setManual] = useState("");
  const [blocked, block] = useState(false);
  const timer = useRef<number>(0);
  const t: Lang = (zh, enText) => (en ? enText : zh);
  function toast(s: string) {
    notify(s);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 2300);
  }
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      english(read(prefix + "language") === "en");
      const mode = read(prefix + "theme");
      if (mode === "light" || mode === "dark") setTheme(mode);
      const [text, code] = await Promise.all(
        ["text", "code"].map(async (kind) => {
          const r = await fetch("/api/arena/" + kind, {
            signal: controller.signal,
          });
          if (!r.ok) throw Error();
          const b = await r.json();
          if (!b.models?.length) throw Error();
          return b;
        }),
      );
      if (controller.signal.aborted) return;
      const data = { text, code };
      const all = catalog(data);
      const ids = restore(all, read);
      setWatch(ids);
      pin(preferences("pins").filter((id) => ids.includes(id)));
      const shown = columns.filter((c) => preferences("columns").includes(c));
      if (shown.length) show(shown);
      const params = new URLSearchParams(location.search);
      const board = params.get("board");
      const models = params.get("models");
      if (models) {
        share(
          resolveIds(
            all,
            models.split(","),
            board === "code" || board === "text" ? board : undefined,
          ),
        );
        open("shared");
      } else if (board === "code") sortBy("wr");
      setBoards(data);
    }
    load().catch(() => {
      if (!controller.signal.aborted) fail(true);
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!boards) return;
    try {
      for (const [key, v] of Object.entries({
        "watch.v2": watch,
        pins,
        columns: visible,
        theme,
        language: en ? "en" : "zh",
      }))
        localStorage.setItem(
          prefix + key,
          typeof v === "string" ? v : JSON.stringify(v),
        );
    } catch {
      queueMicrotask(() => block(true));
    }
  }, [boards, watch, pins, visible, theme, en]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
    const mq = matchMedia("(prefers-color-scheme: dark)");
    function update() {
      document.documentElement.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && mq.matches),
      );
    }
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [theme, en]);
  if (!boards)
    return (
      <main className="state" role="status">
        {failed ? (
          <>
            {t("无法读取榜单快照", "Snapshot unavailable")}{" "}
            <button onClick={() => location.reload()}>
              {t("重试", "Retry")}
            </button>
          </>
        ) : (
          t("正在读取自选…", "Loading watchlist…")
        )}
      </main>
    );
  const all = catalog(boards);
  const find = (ids: string[]) => ids.map((id) => all.get(id)!);
  const items = find(watch);
  if (sort)
    items.sort((a, b) => {
      const x = value(a, sort),
        y = value(b, sort);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return (parseFloat(String(x)) - parseFloat(String(y))) * direction;
    });
  else
    items.sort(
      (a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)),
    );
  const results =
    panel === "add"
      ? Array.from(all.values()).filter((m) => matches(m, q))
      : [];
  const colors = modelColors([...watch, ...shared]);
  const chosen = find(panel === "shared" ? shared : selected);
  const close = () => {
    if (panel === "shared") {
      const url = new URL(location.href);
      url.searchParams.delete("models");
      url.searchParams.delete("board");
      history.replaceState(history.state, "", url);
    }
    open(undefined);
  };
  const add = () => {
    query("");
    open("add");
  };
  function include(ids: string[]) {
    setWatch([...new Set([...watch, ...ids])]);
  }
  function remove(ids: string[]) {
    const keep = (id: string) => !ids.includes(id);
    setWatch(watch.filter(keep));
    select(selected.filter(keep));
    pin(pins.filter(keep));
  }
  function move(id: string, step: number) {
    const ids = find(watch)
      .sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)))
      .map((m) => m.id);
    const i = ids.indexOf(id),
      j = i + step;
    if (ids[j] && pins.includes(id) === pins.includes(ids[j])) {
      ids.splice(i, 1);
      ids.splice(j, 0, id);
      setWatch(ids);
    }
    sortBy(undefined);
    close();
  }
  function order(c: Column) {
    const first = ["ts", "ws", "tv", "wv", "context"].includes(c) ? -1 : 1;
    if (c === sort && direction !== first) {
      sortBy(undefined);
      return;
    }
    dir(sort === c ? -direction : first);
    sortBy(c);
  }
  async function copy(content: string) {
    try {
      await navigator.clipboard.writeText(content);
      toast(t("已复制", "Copied"));
    } catch {
      setManual(content);
      open("copy");
    }
  }
  function link() {
    const u = new URL(location.pathname, location.origin);
    u.searchParams.set("models", selected.join(","));
    copy(u.href);
  }
  function download() {
    const a = document.createElement("a");
    a.download = "arena.csv";
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", exportText(chosen, false, boards)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const themes = [
    ["system", t("跟随系统", "System"), Monitor],
    ["light", t("浅色", "Light"), Sun],
    ["dark", t("深色", "Dark"), Moon],
  ] as const;
  const ThemeIcon = themes.find(([v]) => v === theme)![2];
  const names = labels(t);
  const stale = boards.text.stale || boards.code.stale;
  const source = t("数据说明", "Data sources");
  const addLabel = t("添加模型", "Add models");
  const colLabel = t("显示列", "Columns");
  const compare = t("对比", "Compare");
  const del = t("移除", "Remove");
  const themeLabel = t("外观", "Appearance");
  const priceNote = t(
    "参考价格为美元 / 百万 Token",
    "Reference prices in USD / 1M tokens",
  );
  const dates = (
    <>
      <CalendarDays />
      {t("文本", "Text")} {boards.text.date}
      <i />
      WebDev {boards.code.date}
    </>
  );
  return (
    <>
      <header>
        <div className="wrap nav">
          <div className="brand">
            <span />
            LLM Arena Compare
          </div>
          <div className="tools">
            <button onClick={() => english(!en)}>
              <Languages />
              {en ? "中文" : "EN"}
            </button>
            <i />
            <button aria-label={themeLabel} onClick={() => open("theme")}>
              <ThemeIcon />
              <ChevronDown size={13} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="toolbar">
          <div>
            <h1>
              {t("我的自选", "My watchlist")}
              <span>{watch.length}</span>
            </h1>
            <button className="dates" onClick={() => open("source")}>
              {dates}
            </button>
          </div>
          <div className="tools">
            <button
              className="secondary"
              aria-label={colLabel}
              onClick={() => open("columns")}
            >
              <Columns3 />
              <span>{colLabel}</span>
            </button>
            <button className="primary" onClick={add}>
              <Plus />
              {addLabel}
            </button>
          </div>
        </div>
        {stale && (
          <p className="warning">
            <Clock3 />
            {t(
              "榜单已超过 7 天，当前显示最近成功快照。",
              "Snapshot older than 7 days. Showing the last successful update.",
            )}
          </p>
        )}
        {blocked && (
          <p>
            {t(
              "浏览器存储不可用，变更仅本次有效",
              "Browser storage unavailable. Session only.",
            )}
          </p>
        )}
        {items.length ? (
          <>
            <ScoreComparison
              items={selected.length ? find(selected) : items}
              colors={colors}
              t={t}
            />
            <WatchTable
              items={items}
              t={t}
              visible={visible}
              selected={selected}
              select={select}
              pins={pins}
              sort={sort}
              direction={direction}
              onSort={order}
              reset={() => sortBy(undefined)}
              reverse={() => dir(-direction)}
              manage={(m) => {
                manage(m);
                open("manage");
              }}
            />
          </>
        ) : (
          <div className="empty">
            <Bookmark />
            <h2>{t("还没有自选模型", "Your watchlist is empty")}</h2>
            <button className="primary" onClick={add}>
              {addLabel}
            </button>
            <button onClick={() => include(recommended(all))}>
              {t("添加推荐组合", "Add suggested models")}
            </button>
          </div>
        )}
        <footer>
          <span>
            <Info />
            {t("排名变化相对上期", "Rank vs previous release")} · {priceNote}
          </span>
          <button onClick={() => open("source")}>
            {source}
            <ChevronDown />
          </button>
        </footer>
        {!!selected.length && (
          <div className="bulk">
            <button onClick={() => select([])}>
              <X />
              {t("已选 ", "Selected ")}
              {selected.length}
            </button>
            <button className="primary" onClick={() => open("compare")}>
              <GitCompareArrows />
              {compare}
            </button>
            <button onClick={link}>
              <Link2 />
              {t("分享", "Share")}
            </button>
            <button onClick={download}>
              <Download />
              CSV
            </button>
            <button onClick={() => copy(exportText(chosen, true, boards))}>
              <Clipboard />
              Markdown
            </button>
            <button className="danger" onClick={() => open("remove")}>
              <Trash2 />
              {del}
            </button>
          </div>
        )}
      </main>
      {panel === "add" && (
        <Modal title={addLabel} close={close}>
          <label className="search">
            <Search />
            <input
              type="search"
              value={q}
              onChange={(e) => query(e.target.value)}
              placeholder={t(
                "搜索模型、厂商或别名",
                "Search models, providers or aliases",
              )}
            />
          </label>
          <div className="sub">
            {results.length} {t("个模型", "models")} · {t("自选", "Watching")}{" "}
            {watch.length}
          </div>
          <div className="results">
            {results.map((m) => {
              const has = watch.includes(m.id);
              return (
                <button
                  key={m.id}
                  onClick={() => (has ? remove([m.id]) : include([m.id]))}
                >
                  <Identity m={m} />
                  <span className={has ? "added" : ""}>
                    {has ? (
                      <>
                        <Check />
                        {del}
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
            {!results.length && <p>{t("没有匹配的模型", "No matches")}</p>}
          </div>
          <button className="primary done" onClick={close}>
            {t("完成", "Done")}
          </button>
        </Modal>
      )}
      {panel === "columns" && (
        <Modal title={colLabel} close={close}>
          <div className="choices">
            {columns.map((c) => (
              <label key={c}>
                <input
                  type="checkbox"
                  checked={visible.includes(c)}
                  disabled={visible.length === 1 && visible.includes(c)}
                  onChange={() => {
                    show(
                      columns.filter((k) =>
                        k === c ? !visible.includes(k) : visible.includes(k),
                      ),
                    );
                    if (c === sort) sortBy(undefined);
                  }}
                />
                {names[c]}
              </label>
            ))}
          </div>
          <button
            className="secondary"
            onClick={() => {
              show(initial);
              sortBy(undefined);
            }}
          >
            {t("恢复默认", "Reset")}
          </button>
        </Modal>
      )}
      {panel === "theme" && (
        <Modal title={themeLabel} close={close}>
          {themes.map(([v, label, Icon]) => (
            <button
              className="option"
              key={v}
              onClick={() => {
                setTheme(v);
                close();
              }}
            >
              <Icon />
              {label}
              {v === theme && <Check />}
            </button>
          ))}
        </Modal>
      )}
      {panel === "manage" && active && (
        <Modal title={active.name} close={close}>
          <button
            className="option"
            onClick={() => {
              pin(
                pins.includes(active.id)
                  ? pins.filter((x) => x !== active.id)
                  : [active.id, ...pins],
              );
              sortBy(undefined);
              close();
            }}
          >
            <Pin />
            {pins.includes(active.id)
              ? t("取消置顶", "Unpin")
              : t("置顶", "Pin")}
          </button>
          <button className="option" onClick={() => move(active.id, -1)}>
            <ArrowUp />
            {t("上移", "Move up")}
          </button>
          <button className="option" onClick={() => move(active.id, 1)}>
            <ArrowDown />
            {t("下移", "Move down")}
          </button>
          <button
            className="option danger"
            onClick={() => {
              remove([active.id]);
              close();
            }}
          >
            <Trash2 />
            {del}
          </button>
        </Modal>
      )}
      {panel === "remove" && (
        <Modal
          title={
            t("从自选中移除 ", "Remove from watchlist · ") +
            selected.length +
            t(" 项？", "?")
          }
          close={close}
        >
          <button
            className="secondary danger"
            onClick={() => {
              remove(selected);
              close();
            }}
          >
            {t("确认移除", "Confirm removal")}
          </button>
        </Modal>
      )}
      {(panel === "compare" || panel === "shared") && (
        <Modal
          wide
          title={
            panel === "shared"
              ? t("分享的对比", "Shared comparison")
              : t("模型能力对比", "Model comparison")
          }
          close={close}
        >
          {chosen.length ? (
            <>
              <ScoreComparison items={chosen} t={t} colors={colors} expanded />
              <details className="comparison-details">
                <summary>
                  {t("查看排名、价格与详细数据", "Ranks, pricing and details")}
                </summary>
                <WatchTable items={chosen} visible={initial} t={t} />
                <p>{priceNote}</p>
              </details>
              {panel === "shared" && (
                <button
                  className="primary"
                  onClick={() => {
                    include(shared);
                    close();
                  }}
                >
                  {t("加入我的自选", "Add to my watchlist")}
                </button>
              )}
            </>
          ) : (
            <p>
              {t(
                "链接中的模型已失效或无法唯一匹配",
                "No unambiguous models available",
              )}
            </p>
          )}
        </Modal>
      )}
      {panel === "copy" && (
        <Modal title={t("请手动复制", "Copy manually")} close={close}>
          <textarea
            readOnly
            onFocus={(e) => e.target.select()}
            value={manual}
          />
        </Modal>
      )}
      {panel === "source" && (
        <Modal title={source} close={close}>
          <div className="notes">
            <p>
              <a href="https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset">
                Arena
              </a>{" "}
              ·{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/">
                CC BY 4.0
              </a>
            </p>
            <p>
              {t(
                "选取 overall，按厂商和模型名对齐，分数取整，排名变化按同榜上期计算。▲ 上升，▼ 下降，· 持平，— 缺失。",
                "Overall rows joined by vendor and name. Scores rounded. ▲ up, ▼ down, · unchanged, — unavailable.",
              )}
            </p>
            {(["text", "code"] as const).map((k) => (
              <p key={k}>
                {k === "text"
                  ? t("文本（风格控制）", "Text (style control)")
                  : t(
                      "WebDev（网页开发，非通用编程）",
                      "WebDev (web development only)",
                    )}
                <br />
                {boards[k].date} · {t("上期", "Previous")}{" "}
                {boards[k].previousDate ?? "—"}
              </p>
            ))}
            <p>
              <a href="https://openrouter.ai/api/v1/models">OpenRouter</a> ·{" "}
              {priceNote}
              {t(
                "，仅匹配明确型号，非实际账单。上下文单位为 Token。",
                " for exact matches only. Context in tokens.",
              )}
            </p>
            <small>
              {t("快照生成于", "Snapshot generated")} {boards.text.fetchedAt}
            </small>
          </div>
        </Modal>
      )}
      {notice && <aside role="status">{notice}</aside>}
    </>
  );
}
