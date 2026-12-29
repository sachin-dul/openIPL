"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/* ── Today's date ──────────────────────────────────────────────────────── */

function localDate(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function onDateChange(changed: () => void) {
  // Checked every half minute and when the tab comes back, so a page left open
  // past midnight moves on to the new day.
  const timer = window.setInterval(changed, 30_000);
  document.addEventListener("visibilitychange", changed);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}

/**
 * The visitor's own date as "2026-12-28". Null on the server and on the first
 * paint, so the two always agree and nothing has to be repainted as an error.
 */
export function useToday(): string | null {
  return useSyncExternalStore(onDateChange, localDate, () => null);
}

/* ── Things kept in this browser ───────────────────────────────────────── */

const listeners = new Map<string, Set<() => void>>();
/** Used when the browser refuses storage, so the page still works until it closes. */
const fallback = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? fallback.get(key) ?? null;
  } catch {
    return fallback.get(key) ?? null;
  }
}

export function saveStored(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    fallback.set(key, raw);
  }
  for (const tell of listeners.get(key) ?? []) tell();
}

/**
 * A value kept in this browser. `check` turns whatever was stored into a value
 * that can be trusted, and is given null when there is nothing. Keep `check`
 * outside the component so it doesn't change between renders.
 */
export function useStored<T>(key: string, check: (stored: unknown) => T): T {
  const subscribe = useCallback(
    (changed: () => void) => {
      const set = listeners.get(key) ?? new Set();
      listeners.set(key, set.add(changed));
      const otherTab = (e: StorageEvent) => {
        if (e.key === key || e.key === null) changed();
      };
      window.addEventListener("storage", otherTab);
      return () => {
        set.delete(changed);
        window.removeEventListener("storage", otherTab);
      };
    },
    [key],
  );
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);
  return useMemo(() => {
    let stored: unknown = null;
    try {
      stored = raw === null ? null : JSON.parse(raw);
    } catch {
      // Something else wrote to this key. Start again.
    }
    return check(stored);
  }, [raw, check]);
}
