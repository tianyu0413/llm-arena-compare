import { readFileSync } from "node:fs";
import { join } from "node:path";

// Load this release once per worker. Bundling it as a JSON module can round
// raw Arena scores one representable float away from the downloaded value.
export const snapshot: unknown = JSON.parse(
  readFileSync(join(process.cwd(), "data/snapshot.json"), "utf8"),
);
