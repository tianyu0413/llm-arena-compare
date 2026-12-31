import snapshot from "@/data/snapshot.json";
import { decodeSnapshot, type Kind } from "./arena";

export function getArenaSnapshot() {
  return Response.json(snapshot);
}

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
