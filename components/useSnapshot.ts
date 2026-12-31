import { useEffect, useEffectEvent, useState } from "react";
import { decodeSnapshot } from "@/lib/arena";
import { regresses } from "@/lib/persistence";
import { shareQuery } from "@/lib/share";
import {
  catalog,
  prefix,
  readList,
  type Catalog,
  type Boards,
} from "@/lib/watch";

export type Snapshot = {
  boards: Boards;
  all: Catalog;
  fallback?: "error" | "older";
};
const endpoint = "/api/arena";
const cacheName = "llm-arena-compare-v1";

const dayMs = 86_400_000;
type DatedSnapshot = Snapshot & { raw: unknown; day: number };

function decode(raw: unknown, now = Date.now()): DatedSnapshot {
  const boards = decodeSnapshot(raw, now);
  return { raw, day: Math.floor(now / dayMs), boards, all: catalog(boards) };
}

function asOf(last: DatedSnapshot, now: number) {
  if (last.day === Math.floor(now / dayMs)) return last;
  return { ...decode(last.raw, now), fallback: last.fallback };
}

async function readCache() {
  try {
    const r = await caches.match(endpoint, { cacheName });
    if (r?.ok) return decode(await r.json());
  } catch {
    // CacheStorage may be missing, disabled, or hold an incompatible release.
  }
}

async function cacheValid(raw: unknown) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(endpoint, Response.json(raw));
  } catch {
    // Denied persistence must not hide a valid network response.
  }
}

async function load(
  signal: AbortSignal,
  visible: () => DatedSnapshot | undefined,
): Promise<DatedSnapshot> {
  // A slow reload may be showing a known-good copy already. Keep it
  // even if Cache Storage is evicted or cleared while the request is open.
  async function lastGood() {
    const saved = await readCache();
    const current = visible();
    if (current && (!saved || regresses(saved.boards, current.boards)))
      return current;
    return saved;
  }
  try {
    const r = await fetch(endpoint, { signal });
    if (!r.ok) throw Error("Snapshot unavailable");
    const raw = await r.json();
    const next = decode(raw);
    // Compare *after* downloading. Another tab may have accepted a newer
    // response in the meantime. Keep the check and write together if possible.
    async function accept(): Promise<DatedSnapshot> {
      const last = await lastGood();
      if (last && regresses(next.boards, last.boards))
        return { ...last, fallback: "older" };
      if (!signal.aborted) await cacheValid(raw);
      return next;
    }
    try {
      if (navigator.locks)
        return await navigator.locks.request(cacheName, { signal }, accept);
    } catch {
      // Web Locks are optional in restricted browser contexts.
    }
    return accept();
  } catch (error) {
    const last = await lastGood();
    if (last) return { ...last, fallback: "error" };
    throw error;
  }
}

export function useSnapshot() {
  const [snapshot, setSnapshot] = useState<DatedSnapshot>();
  const current = useEffectEvent(() => snapshot);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [pending, setPending] = useState(true);
  // Dates and route expirations in the feed are UTC days. A sleeping
  // tab can miss midnight. Re-evaluate locally on resume without fetching,
  // replacing the watchlist, or discarding the last-good fallback signal.
  useEffect(() => {
    let timer = window.setTimeout(checkDay, dayMs - (Date.now() % dayMs));
    function checkDay() {
      window.clearTimeout(timer);
      const now = Date.now();
      setSnapshot((last) => last && asOf(last, now));
      timer = window.setTimeout(checkDay, dayMs - (now % dayMs));
    }
    window.addEventListener("pageshow", checkDay);
    document.addEventListener("visibilitychange", checkDay);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", checkDay);
      document.removeEventListener("visibilitychange", checkDay);
    };
  }, []);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    // Usually preload has already fetched the feed. Only race a cache read
    // when the network stalls, and never replace an in-progress edit on retry.
    let visible = current();
    const preview = setTimeout(async () => {
      // A shared list may include a just-released model which would
      // otherwise be missing from the one-click save action.
      if (
        visible ||
        new URLSearchParams(shareQuery(location.href)).has("models")
      )
        return;
      // Only established lists can be hydrated provisionally. Migrating
      // legacy slugs against an older catalog might drop a valid favorite.
      const watch = readList(
        (key) => localStorage.getItem(key),
        prefix + "watch.v2",
      );
      if (!watch?.every((id) => id.includes("/"))) return;
      const saved = await readCache();
      if (disposed || !saved) return;
      visible = asOf(saved, Date.now());
      setSnapshot(visible);
    }, 450);
    load(controller.signal, () => visible)
      .then((next) => {
        if (!disposed) setSnapshot(asOf(next, Date.now()));
      })
      .catch(() => {
        if (disposed) return;
        setError(true);
      })
      .finally(() => {
        clearTimeout(timeout);
        clearTimeout(preview);
        if (!disposed) setPending(false);
        disposed = true;
      });
    return () => {
      disposed = true;
      clearTimeout(timeout);
      clearTimeout(preview);
      controller.abort();
    };
  }, [attempt]);
  return {
    snapshot,
    error,
    pending,
    reload() {
      setError(false);
      setPending(true);
      retry((n) => n + 1);
    },
  };
}
