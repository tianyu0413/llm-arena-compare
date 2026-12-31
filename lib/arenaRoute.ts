import { snapshot } from "@/lib/serverSnapshot";
import { decodeSnapshot, type Kind } from "./arena";

export function getArenaLeaderboard(kind: Kind) {
  const board = decodeSnapshot(snapshot)[kind];
  return Response.json({
    ...board,
    cached: true,
    sourceUrl: "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
    license: "CC BY 4.0",
    split: "latest",
  });
}
