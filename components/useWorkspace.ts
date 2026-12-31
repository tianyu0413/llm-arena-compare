import { useEffect, useRef, useState } from "react";
import { decodeSnapshot } from "@/lib/arena";
import { catalog, prefix, type Catalog, type Boards } from "@/lib/watch";
import { loadSettings, serialize } from "@/lib/preferences";

type Snapshot = { boards: Boards; all: Catalog; offline: boolean };
const endpoint = "/api/arena";
const cacheName = "llm-arena-compare-v1";

function decode(raw: unknown, offline = false): Snapshot {
  const boards = decodeSnapshot(raw);
  return { boards, all: catalog(boards), offline };
}

async function load(signal: AbortSignal) {
  try {
    const r = await fetch(endpoint, { signal, cache: "no-store" });
    if (!r.ok) throw Error("Snapshot unavailable");
    const raw = await r.json();
    const snapshot = decode(raw);
    // Write through only after validating every board. Display does not
    // depend on cache support, persistence permission or available quota.
    if (!signal.aborted && "caches" in window)
      void caches
        .open(cacheName)
        .then((c) => c.put(endpoint, Response.json(raw)))
        .catch(() => {});
    return snapshot;
  } catch (err) {
    const r = await caches.open(cacheName).then((c) => c.match(endpoint));
    if (!r) throw err;
    return decode(await r.json(), true);
  }
}

export function useSnapshot() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [pending, setPending] = useState(true);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    load(controller.signal)
      .then((next) => {
        if (!disposed) setSnapshot(next);
      })
      .catch(() => {
        if (!disposed) setError(true);
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!disposed) setPending(false);
      });
    return () => {
      disposed = true;
      clearTimeout(timeout);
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

export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useSettings(all: Catalog) {
  const [settings, setSettings] = useState(() => loadSettings(all, read));
  const [blocked, block] = useState(false);
  const previous = useRef<Record<string, string>>({});
  useEffect(() => {
    function changed(e: StorageEvent) {
      if (e.key !== null && !e.key.startsWith(prefix)) return;
      const next = loadSettings(all, read);
      previous.current = serialize(next);
      setSettings(next);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [all]);
  useEffect(() => {
    const next = serialize(settings);
    try {
      for (const [key, value] of Object.entries(next)) {
        if (previous.current[key] !== value && read(prefix + key) !== value)
          localStorage.setItem(prefix + key, value);
      }
      previous.current = next;
    } catch {
      queueMicrotask(() => block(true));
    }
  }, [settings]);

  const { theme, language } = settings;
  useEffect(() => {
    const root = document.documentElement;
    root.lang = language === "en" ? "en" : "zh-CN";
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    function update() {
      root.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && scheme.matches),
      );
    }
    update();
    scheme.addEventListener("change", update);
    return () => scheme.removeEventListener("change", update);
  }, [theme, language]);
  return { settings, setSettings, blocked };
}
