import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import snapshot from "@/data/snapshot.json";

// The bundled feed changes only at build time. Compute both representations
// once per worker, revalidate on every load, and never cache a user's state.
export const dynamic = "force-dynamic";
const json = JSON.stringify(snapshot);
const compressed = gzipSync(json);
const tag = 'W/"' + createHash("sha256").update(json).digest("base64url") + '"';
const headers = {
  "Cache-Control": "private, no-cache",
  ETag: tag,
  Vary: "Accept-Encoding",
};

export function GET(request: Request) {
  const tags = request.headers.get("if-none-match")?.split(",");
  if (tags?.some((value) => value.trim() === tag)) {
    return new Response(null, { status: 304, headers });
  }
  const encodings = request.headers.get("accept-encoding")?.split(",");
  const gzip = encodings?.some(
    (value) => value.trim().toLowerCase() === "gzip",
  );
  return new Response(gzip ? compressed : json, {
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      ...(gzip ? { "Content-Encoding": "gzip" } : {}),
    },
  });
}
