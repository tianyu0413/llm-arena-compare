import { ArrowRight, Check, Plus } from "lucide-react";
import {
  boardTitle,
  examplesFor,
  type Catalog,
  type Lang,
  type Pair,
} from "@/lib/watch";
import { Modal } from "./Modal";

type Active = { ids: string[]; pair: Pair };
type Props = {
  all: Catalog;
  t: Lang;
  choose: (ids: string[], pair: Pair) => void;
};
function Examples({ all, t, choose, active }: Props & { active?: Active }) {
  const groups = examplesFor(all);
  if (!groups.length) return null;
  return (
    <div className="sample-list">
      {groups.map(({ pair, ids }) => {
        const name = pair.map((k) => boardTitle(t, k)).join(" · ");
        const selected =
          active?.pair.join() === pair.join() &&
          ids.join() === active.ids.join();
        return (
          <button
            className="option"
            key={pair.join()}
            data-sample={pair.join()}
            onClick={() => choose(ids, pair)}
            aria-pressed={active ? selected : undefined}
          >
            <span>
              <b>{name}</b>
              <small>{ids.map((id) => all.get(id)?.name).join(" · ")}</small>
            </span>
            {selected ? <Check /> : <ArrowRight />}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyWatchlist({ add, ...props }: Props & { add: () => void }) {
  const { t, all } = props;
  return (
    <section className="empty new-list">
      <h2>{t("还没有自选模型", "Your watchlist is empty")}</h2>
      <p>
        {t(
          "添加常用模型，就能看见同榜分差。",
          "Add your go-to models to see the gaps on each board.",
        )}
      </p>
      <button
        className="primary"
        onClick={add}
        aria-keyshortcuts="/ Control+k Meta+k"
      >
        <Plus />
        {t("添加模型", "Add models")}
      </button>
      {!!examplesFor(all).length && (
        <div className="empty-samples">
          <h3>{t("也可以从示例组合开始", "Or try a sample list")}</h3>
          <Examples {...props} />
        </div>
      )}
    </section>
  );
}

export function SamplePicker({
  keep,
  clear,
  close,
  active,
  ...props
}: Props & {
  active: Active;
  keep: () => void;
  clear: () => void;
  close: () => void;
}) {
  const { t } = props;
  return (
    <Modal t={t} title={t("示例组合", "Sample watchlists")} close={close}>
      <p className="hint">
        {t(
          "选择一组切换示例和榜单。添加或移除模型后，这份列表就成为你的个人自选。",
          "Pick a sample to change the models and boards. Adding or removing a model makes this list your own.",
        )}
      </p>
      <Examples {...props} active={active} />
      <div className="dialog-actions">
        <button className="plain" onClick={clear}>
          {t("清空示例", "Clear sample")}
        </button>
        <button className="primary" onClick={keep}>
          {t("保留当前自选", "Keep this list")}
        </button>
      </div>
    </Modal>
  );
}
