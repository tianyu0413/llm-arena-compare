import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import { prefix, type Catalog } from "@/lib/watch";
import { loadSettings, type Settings } from "@/lib/preferences";
import { persistSettings, sessionReader } from "@/lib/persistence";

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useSettings(
  all: Catalog,
  fallback: boolean,
  onSync: (next: Settings) => void,
) {
  // A storage event can arrive between a render and its effect. Track the
  // origin on the update itself so a remote revision can never echo back.
  const [{ settings, received }, update] = useState(() => ({
    settings: loadSettings(all, read),
    received: false,
  }));
  const setSettings = useCallback((action: SetStateAction<Settings>) => {
    update((current) => {
      const next =
        typeof action === "function" ? action(current.settings) : action;
      return next === current.settings
        ? current
        : { settings: next, received: false };
    });
  }, []);
  const [blocked, block] = useState(false);
  // Retry can swap the catalog while the user is editing a cached view.
  // Keep the current in-memory state unless an ID appeared or disappeared.
  const [catalog, setCatalog] = useState(all);
  if (catalog !== all) {
    setCatalog(all);
    // A failed first visit can show an older catalog. Retry the original
    // bookmark migration after recovery, even if all visible IDs still fit.
    const migrate = !fallback && !blocked && read(prefix + "watch.v2") === null;
    if (
      migrate ||
      settings.watch.some((id) => !all.has(id)) ||
      settings.unavailable.some((id) => all.has(id))
    ) {
      const next = loadSettings(
        all,
        blocked ? sessionReader(settings, read) : read,
      );
      update({ settings: next, received: !blocked && !migrate });
      onSync(next);
    }
  }
  const previous = useRef<Settings | undefined>(undefined);
  const sync = useEffectEvent((e: StorageEvent) => {
    if (blocked || (e.key !== null && !e.key.startsWith(prefix))) return;
    const next = loadSettings(all, read);
    update({ settings: next, received: true });
    onSync(next);
  });
  useEffect(() => {
    const changed = (e: StorageEvent) => sync(e);
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  useEffect(() => {
    if (previous.current === settings) return;
    try {
      if (!received)
        persistSettings(localStorage, settings, previous.current, fallback);
      previous.current = settings;
      if (blocked) queueMicrotask(() => block(false));
    } catch {
      // Remember the pre-edit state even when the initial seeding failed.
      previous.current ??= settings;
      if (!blocked) queueMicrotask(() => block(true));
    }
  }, [settings, blocked, received, fallback]);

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
