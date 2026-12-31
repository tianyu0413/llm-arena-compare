import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { read, refresh } from "./source.mjs";
const file = "data/snapshot.json";
const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
try {
  const { data } = await read("https://openrouter.ai/api/v1/models");
  if (!data?.length) throw Error("Empty prices");
  const [text, code] = await Promise.all([
    refresh("text_style_control", "text", data, old.text),
    refresh("webdev", "code", data, old.code),
  ]);
  const snapshot = { fetchedAt: new Date().toISOString(), text, code };
  for (const b of [text, code]) {
    const priced = b.models.filter((x) => x.priceInput && x.priceOutput);
    if (!priced.length) throw Error("Missing prices");
    console.log(b.date, b.previousDate, b.models.length, priced.length);
  }
  writeFileSync(file + ".tmp", JSON.stringify(snapshot, null, 2) + "\n");
  renameSync(file + ".tmp", file);
} catch (e) {
  console.error("Snapshot unchanged", e);
  process.exitCode = 1;
}
