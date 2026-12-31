import { Fragment, useState } from "react";
import { ChevronDown } from "lucide-react";
import { kinds, type Board, type Kind } from "@/lib/arena";
import { groupMovement, type MovementRow } from "@/lib/movements";
import {
  boardName,
  boardTitle,
  modelLabel,
  type Boards,
  type Item,
  type Lang,
} from "@/lib/watch";
import styles from "./Movements.module.css";

type Props = {
  items: Item[];
  boards: Boards;
  colors: Map<string, string>;
  t: Lang;
  highlight: string;
  onHighlight: (id: string) => void;
};
const switched = (r: MovementRow) => !!(r.passed.length || r.passedBy.length);

function title(t: Lang, k: Kind) {
  return k === "code" ? "WebDev" : boardTitle(t, k);
}

function Dates({ board, t }: { board: Board; t: Lang }) {
  const { date, previousDate, historySource, stale } = board;
  const prior = historySource && previousDate;
  const crossYear = prior && prior.slice(0, 4) !== date.slice(0, 4);
  const stamp = (day: string) => (
    <time dateTime={day} title={day} aria-label={day}>
      {day.slice(crossYear ? 2 : 5)}
    </time>
  );
  return (
    <span className={styles.dates}>
      {prior ? stamp(prior) : "—"}
      <span> → </span>
      {stamp(date)}
      {(stale || historySource === "snapshot") && (
        <small className={stale ? "warning" : ""}>
          {historySource === "snapshot" && t("对比快照", "vs snapshot")}
          {stale && t(" 旧榜", " stale")}
        </small>
      )}
    </span>
  );
}

function Ranks({ row }: { row: MovementRow }) {
  const { before, rank } = row;
  return rank === null ? null : (
    <span className={styles.ranks}>
      {before !== null && before !== rank && (
        <>
          #{before}
          <span> → </span>
        </>
      )}
      <b>#{rank}</b>
    </span>
  );
}

function Change({ row, t }: { row: MovementRow; t: Lang }) {
  const { rank, change, item } = row;
  if (change === null || change === 0) {
    const label =
      change === 0
        ? t("持平", "Flat")
        : rank !== null
          ? t("无对照", "No data")
          : item.ambiguous
            ? t("未匹配", "No match")
            : t("未上榜", "Unranked");
    return (
      <span className={styles.neutral} title={label}>
        <span className={styles.full}>{label}</span>
        <span className={styles.short} aria-label={label}>
          {change === 0 ? t("平", "=") : rank !== null ? t("缺", "N/A") : "—"}
        </span>
      </span>
    );
  }
  const up = change > 0;
  const label =
    (up ? t("上升 ", "Up ") : t("下降 ", "Down ")) + Math.abs(change);
  return (
    <span className={up ? styles.up : styles.down} aria-label={label}>
      {up ? "↑" : "↓"}
      {Math.abs(change)}
    </span>
  );
}

function Summary({
  count,
  total,
  t,
}: {
  count: number;
  total: number;
  t: Lang;
}) {
  const n = t(total + " 个榜单", total + (total === 1 ? " board" : " boards"));
  return (
    <div className={styles.summary}>
      <span>{t("全榜名次升降", "Full-board ranks")}</span>
      <span>
        {count
          ? t(
              count + " 个榜单有组内换位，展开模型查看",
              "Models traded places on " +
                count +
                (count === 1 ? " board" : " boards") +
                " · Expand for details",
            )
          : total
            ? t(
                n + "可比，未见组内换位",
                "No rank reversals on " + n + " with comparable ranks",
              )
            : t("暂无可比的组内名次", "Too few ranks to check order")}
      </span>
    </div>
  );
}

function Opponents({
  row,
  lookup,
  t,
}: {
  row: MovementRow;
  lookup: Map<string, MovementRow>;
  t: Lang;
}) {
  function rivals(ids: string[], label: string) {
    return (
      ids.length > 0 && (
        <div>
          {label}
          {ids.map((id) => {
            const other = lookup.get(id)!;
            return (
              <span key={id} className={styles.opponent}>
                {modelLabel(other.item, t)} <Ranks row={other} />
              </span>
            );
          })}
        </div>
      )
    );
  }
  return (
    <div className={styles.rivals}>
      {rivals(row.passed, t("名次超过 ", "Moved ahead of "))}
      {rivals(row.passedBy, t("被以下模型超过 ", "Passed by "))}
    </div>
  );
}

export function Movements({
  items,
  boards,
  colors,
  t,
  highlight,
  onHighlight,
}: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const groups = kinds.map((kind) => {
    const board = boards[kind];
    const changes = groupMovement(items, board, kind);
    return {
      kind,
      board,
      changed: changes.switched > 0,
      comparable: changes.compared >= 2,
      lookup: new Map(changes.rows.map((r) => [r.item.id, r])),
    };
  });
  // A change of order within the selection is different from a change of
  // rank in the full board. Preserve the given order inside each group.
  const models = items
    .map((item) => {
      const cells = groups.map((group) => ({
        ...group,
        row: group.lookup.get(item.id)!,
      }));
      return { item, cells, moved: cells.some((c) => switched(c.row)) };
    })
    .sort((a, b) => Number(b.moved) - Number(a.moved));
  return (
    <section className={styles.sheet} data-movements>
      <Summary
        count={groups.filter((g) => g.changed).length}
        total={groups.filter((g) => g.comparable).length}
        t={t}
      />
      <table aria-label={t("七榜排名变化", "Rank changes on seven boards")}>
        <thead>
          <tr>
            <th scope="col">
              {t("模型", "Model")}
              <small>
                {groups.some((g) => g.board.historySource === "snapshot")
                  ? t("对照 → 本期", "Reference → Current")
                  : t("上期 → 本期", "Previous → Current")}
              </small>
            </th>
            {groups.map(({ kind, board }) => (
              <th key={kind} scope="col" data-board-name={kind}>
                <span className={styles.full}>{title(t, kind)}</span>
                <span
                  className={styles.short}
                  title={boardTitle(t, kind)}
                  aria-label={boardTitle(t, kind)}
                >
                  {kind === "code" ? t("网页", "Web") : boardName(t, kind)}
                </span>
                <Dates board={board} t={t} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {models.map(({ item, cells, moved }) => {
            const { id } = item;
            const open = expanded.includes(id);
            const name = modelLabel(item, t);
            const label = (
              <>
                <i style={{ backgroundColor: colors.get(id) }} />
                {name}
              </>
            );
            return (
              <Fragment key={id}>
                <tr
                  data-move={id}
                  data-active={highlight === id}
                  data-cross={moved}
                  onMouseEnter={() => onHighlight(id)}
                  onMouseLeave={() => onHighlight("")}
                  onFocus={() => onHighlight(id)}
                  onBlur={() => onHighlight("")}
                >
                  <th scope="row">
                    {!moved && (
                      <span className={styles.staticName}>{label}</span>
                    )}
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setExpanded(
                          open
                            ? expanded.filter((x) => x !== id)
                            : [...expanded, id],
                        )
                      }
                    >
                      {label}
                      <ChevronDown aria-hidden="true" />
                    </button>
                  </th>
                  {cells.map(({ kind, row }) => (
                    <td
                      key={kind}
                      data-kind={kind}
                      data-switched={switched(row)}
                      data-rank={row.rank}
                      data-change={row.change}
                      data-before={row.before}
                    >
                      <Change row={row} t={t} />
                      <Ranks row={row} />
                      {switched(row) && (
                        <span className="sr-only">
                          {t("组内换位", "Order changed")}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                {open && (
                  <tr className={styles.more}>
                    <td colSpan={kinds.length + 1}>
                      {cells.map(({ board, kind, row, lookup }) => (
                        <div
                          key={kind}
                          data-detail={kind}
                          data-cross={switched(row)}
                        >
                          <b>{title(t, kind)}</b>
                          <Dates board={board} t={t} />
                          {row.rank === null ? <span /> : <Ranks row={row} />}
                          <Change row={row} t={t} />
                          {switched(row) && (
                            <Opponents row={row} t={t} lookup={lookup} />
                          )}
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <small className={styles.note}>
        {t(
          "榜单收录与投票都会影响名次，升降不等于能力变化。",
          "Entries and votes can shift rankings without a change in ability.",
        )}
      </small>
    </section>
  );
}
