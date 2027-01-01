import { useChartJump } from "./useChartJump";
import {
  Check,
  ChevronDown,
  Clipboard,
  Download,
  Info,
  Link2,
  LocateFixed,
  Monitor,
  Moon,
  Sun,
  Trash2,
  X,
  ArrowUp,
  Ellipsis,
  TableProperties,
} from "lucide-react";
import { modelLabel, type Item, type Lang, type Pair } from "@/lib/watch";
import { kinds } from "@/lib/arena";
import { lowest } from "@/lib/comparison";
import type { Theme } from "@/lib/preferences";
import { Modal } from "./Modal";

const appearance = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

export function Header({
  checking,
  theme,
  t,
  open,
  toggleLang,
}: {
  theme: Theme;
  t: Lang;
  checking: boolean;
  open: (panel: "source" | "theme") => void;
  toggleLang: () => void;
}) {
  const Icon = appearance[theme];
  return (
    <header>
      <div className="wrap nav">
        <div className="brand">
          <span />
          <div>
            LLM Arena Compare
            {checking && (
              <small role="status">
                {t("本机快照 · 正在检查更新", "Saved data · Checking…")}
              </small>
            )}
          </div>
        </div>
        <div className="tools">
          <button
            className="plain explain"
            aria-label={t("数据与方法", "Data & methods")}
            onClick={() => open("source")}
          >
            <Info />
            <span>{t("数据与方法", "Data & methods")}</span>
          </button>
          <span className="divider" />
          <button className="plain lang" onClick={toggleLang}>
            {t("EN", "中文")}
          </button>
          <button
            className="icon"
            aria-label={t("外观", "Appearance")}
            onClick={() => open("theme")}
          >
            <Icon />
          </button>
        </div>
      </div>
    </header>
  );
}

export function Themes({
  theme,
  t,
  close,
  change,
}: {
  theme: Theme;
  t: Lang;
  close: () => void;
  change: (mode: Theme) => void;
}) {
  const names = {
    system: t("跟随系统", "System"),
    light: t("浅色", "Light"),
    dark: t("深色", "Dark"),
  };
  return (
    <Modal
      {...{ t, close }}
      title={t("外观", "Appearance")}
      className="small-dialog"
    >
      {(Object.keys(appearance) as Theme[]).map((k) => {
        const Icon = appearance[k];
        return (
          <button
            className="option"
            key={k}
            aria-pressed={theme === k}
            onClick={() => {
              change(k);
              close();
            }}
          >
            <Icon />
            {names[k]}
            {theme === k && <Check />}
          </button>
        );
      })}
    </Modal>
  );
}

export function Reference({
  items,
  pair,
  baseline,
  onBaseline,
  colors,
  t,
}: {
  items: Item[];
  pair: Pair;
  baseline: string;
  onBaseline: (id: string) => void;
  colors: Map<string, string>;
  t: Lang;
}) {
  const covered = (k: Pair[number]) => items.filter((m) => m[k]).length >= 2;
  if (!pair.some(covered)) {
    return (
      <span role="status" className="reference coverage-note">
        {kinds.some(covered)
          ? t("当前两榜缺少可比成绩", "No pairs on these boards")
          : t("这组模型暂无共同榜单", "No shared board for this group")}
      </span>
    );
  }
  const ref = items.find((m) => m.id === baseline);
  const top = t("各榜组内最高分", "Highest per board");
  const low = t("各榜组内最低分", "Lowest per board");
  return (
    <label className="reference">
      <span>{t("柱高参照", "Bar reference")}</span>
      <span className="current-ref">
        {ref && (
          <span
            className="dot"
            style={{ backgroundColor: colors.get(ref.id) }}
          />
        )}
        <b aria-live="polite">
          {ref ? modelLabel(ref, t) : baseline === lowest ? low : top}
        </b>
        <ChevronDown />
        <select
          aria-label={t("柱高参照", "Bar reference")}
          value={baseline}
          onChange={(e) => onBaseline(e.target.value)}
        >
          <option value={lowest}>{low}</option>
          <option value="">{top}</option>
          {items.map((m) => (
            <option value={m.id} key={m.id}>
              {modelLabel(m, t)}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

export function SelectionBar({
  selection,
  t,
  clear,
  show,
  share,
  download,
  markdown,
  remove,
  more,
}: {
  selection: string[];
  t: Lang;
  clear: () => void;
  show: () => void;
  share: () => void;
  download: () => void;
  markdown: () => void;
  remove: () => void;
  more: () => void;
}) {
  const { bar, away, jump } = useChartJump(selection);
  const count = selection.length;
  const single = count === 1;
  const jumpLabel = single
    ? t("在柱图中定位所选模型", "Locate selected model in charts")
    : t("看柱图", "Back to charts");
  const selected = t("已选 " + count, count + " selected");
  return (
    <div
      ref={bar}
      className="bulk"
      role="group"
      aria-label={t("管理所选模型", "Selection actions")}
    >
      <button
        className="plain clear-selection"
        type="button"
        onClick={clear}
        aria-label={selected + t("，清除勾选", ", clear selection")}
        title={t("清除勾选", "Clear selection")}
      >
        <X />
        <span role="status">{selected}</span>
      </button>
      <button
        className="primary"
        type="button"
        onClick={show}
        aria-haspopup="dialog"
      >
        <TableProperties />
        {single ? t("看详情", "Profile") : t("七榜对比", "All boards")}
      </button>
      {away && (
        <button
          type="button"
          className="plain jump"
          onClick={jump}
          title={jumpLabel}
          aria-label={jumpLabel}
        >
          {single ? <LocateFixed /> : <ArrowUp />}
          {single ? t("定位", "Locate") : t("看柱图", "Charts")}
        </button>
      )}
      <button
        type="button"
        className="plain"
        onClick={share}
        aria-label={t("分享所选", "Share selected")}
        title={t("分享所选", "Share selected")}
      >
        <Link2 />
        <span>{t("分享", "Share")}</span>
      </button>
      <button
        type="button"
        className="plain extra"
        onClick={download}
        aria-label={t("导出 CSV", "Export CSV")}
        title={t("导出 CSV", "Export CSV")}
      >
        <Download />
        <span>CSV</span>
      </button>
      <button
        type="button"
        className="plain extra"
        onClick={markdown}
        aria-label={t("复制 Markdown", "Copy Markdown")}
        title={t("复制 Markdown", "Copy Markdown")}
      >
        <Clipboard />
        <span>Markdown</span>
      </button>
      <button
        type="button"
        className="plain danger extra"
        onClick={remove}
        aria-label={t("移除所选", "Remove selected")}
        title={t("移除所选", "Remove selected")}
      >
        <Trash2 />
        <span>{t("移除", "Remove")}</span>
      </button>
      <button
        type="button"
        className="plain extras"
        onClick={more}
        aria-label={t("导出或移除所选", "Export or remove")}
        aria-haspopup="dialog"
      >
        <Ellipsis />
      </button>
    </div>
  );
}

export function SelectionOptions({
  t,
  close,
  count,
  download,
  markdown,
  remove,
}: {
  t: Lang;
  close: () => void;
  count: number;
  download: () => void;
  markdown: () => void;
  remove: () => void;
}) {
  return (
    <Modal
      close={close}
      t={t}
      className="small-dialog"
      title={t("已选 " + count + " 项", count + " selected")}
    >
      <button type="button" className="option" onClick={download}>
        <Download />
        {t("导出 CSV", "Export CSV")}
      </button>
      <button type="button" className="option" onClick={markdown}>
        <Clipboard />
        {t("复制 Markdown", "Copy Markdown")}
      </button>
      <button type="button" className="option danger" onClick={remove}>
        <Trash2 />
        {t("移除所选", "Remove selected")}
      </button>
    </Modal>
  );
}
