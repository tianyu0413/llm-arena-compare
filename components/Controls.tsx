import {
  Check,
  ChevronDown,
  Clipboard,
  Download,
  Info,
  Link2,
  Monitor,
  Moon,
  Sun,
  Trash2,
  X,
  ArrowUp,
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
  theme,
  t,
  open,
  toggleLang,
}: {
  theme: Theme;
  t: Lang;
  open: (panel: "source" | "theme") => void;
  toggleLang: () => void;
}) {
  const Icon = appearance[theme];
  return (
    <header>
      <div className="wrap nav">
        <div className="brand">
          <span />
          LLM Arena Compare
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
      <span>{t("分差参照", "Compare to")}</span>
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
          aria-label={t("分差参照", "Compare to")}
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
  count,
  t,
  clear,
  jump,
  share,
  download,
  markdown,
  remove,
}: {
  count: number;
  t: Lang;
  clear: () => void;
  jump: () => void;
  share: () => void;
  download: () => void;
  markdown: () => void;
  remove: () => void;
}) {
  return (
    <div
      className="bulk"
      role="group"
      aria-label={t("管理所选模型", "Selection actions")}
    >
      <button
        className="plain"
        onClick={clear}
        aria-label={t("清除勾选", "Clear selection")}
      >
        <X />
        {t("已选 ", "Selected ")}
        {count}
      </button>
      <button className="primary" onClick={jump}>
        <ArrowUp />
        {count === 1 ? t("查看", "View") : t("看对比", "Compare")}
      </button>
      <button
        className="plain"
        onClick={share}
        aria-label={t("分享所选", "Share selected")}
      >
        <Link2 />
        <span>{t("分享", "Share")}</span>
      </button>
      <button
        className="plain"
        onClick={download}
        aria-label={t("导出 CSV", "Export CSV")}
      >
        <Download />
        <span>CSV</span>
      </button>
      <button
        className="plain"
        onClick={markdown}
        aria-label={t("复制 Markdown", "Copy Markdown")}
      >
        <Clipboard />
        <span>Markdown</span>
      </button>
      <button
        className="plain danger"
        onClick={remove}
        aria-label={t("移除所选", "Remove selected")}
      >
        <Trash2 />
        <span>{t("移除", "Remove")}</span>
      </button>
    </div>
  );
}
