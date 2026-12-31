import { decodeSnapshot } from "../lib/arena.ts";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { collect } from "./snapshot.mjs";

const file = "data/snapshot.json";
const temp = file + "." + process.pid + ".tmp";
function readPrevious() {
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
    // Distinguish a damaged file from an actual first sync.
    return null;
  }
}

try {
  const old = readPrevious();
  const snapshot = await collect(old, { report: console.log });
  decodeSnapshot(snapshot);
  const priced = snapshot.catalog.filter((m) => m.priceInput && m.priceOutput);
  console.log(
    snapshot.catalog.length,
    "models,",
    priced.length,
    "price pairs,",
    snapshot.revision,
  );
  writeFileSync(temp, JSON.stringify(snapshot, null, 2) + "\n", { flag: "wx" });
  renameSync(temp, file);
} catch (e) {
  rmSync(temp, { force: true });
  console.error("Snapshot unchanged", e);
  process.exitCode = 1;
}
