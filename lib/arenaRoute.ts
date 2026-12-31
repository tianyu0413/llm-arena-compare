import snapshot from "@/data/snapshot.json";
import type { Kind } from "./arena";

export function getArenaLeaderboard(kind: Kind) {
  const board = snapshot[kind];
  const stale = Date.now() - Date.parse(board.date) > 7 * 86400000;
  return Response.json({
    ...board,
    stale,
    cached: true,
    fetchedAt: snapshot.fetchedAt,
    sourceUrl: "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
    config: kind === "text" ? "text_style_control" : "webdev",
    license: "CC BY 4.0",
    split: "latest",
    category: "overall",
  });
}
