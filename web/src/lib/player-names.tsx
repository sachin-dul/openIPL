"use client";

import { useSyncExternalStore } from "react";
import { runQuery } from "./db";

type NameMap = Map<string, string>;

let cachePromise: Promise<NameMap> | null = null;
let globalMap: NameMap | null = null;
let surnameCounts = new Map<string, number>();
const subscribers = new Set<() => void>();

const PARTICLES = new Set(["de", "du", "van", "der", "den", "le", "von"]);
/** Mujeeb Ur Rahman and Shakib Al Hasan go by their first name. */
const JOINERS = new Set(["ur", "ul", "al"]);

/** "AB de Villiers" gives "de Villiers". Same rule as scripts/line_patterns.py. */
export function surname(displayName: string): string {
  const parts = displayName.split(/\s+/).filter((p) => !/^\(\d\)$/.test(p));
  if (parts.length > 2 && JOINERS.has(parts[1].toLowerCase())) return parts[0];
  for (let i = 1; i < parts.length; i++) {
    if (PARTICLES.has(parts[i].toLowerCase())) return parts.slice(i).join(" ");
  }
  return parts[parts.length - 1] ?? displayName;
}

function ensureLoaded(): void {
  if (cachePromise) return;
  type Row = {
    registry_name: string;
    unique_name: string | null;
    display_name: string;
  };
  cachePromise = runQuery<Row>(
    "SELECT registry_name, unique_name, display_name FROM players_meta"
  ).then((rows) => {
    const m: NameMap = new Map();
    for (const r of rows) {
      if (r.registry_name) m.set(r.registry_name, r.display_name);
      if (r.unique_name && r.unique_name !== r.registry_name) {
        m.set(r.unique_name, r.display_name);
      }
    }
    globalMap = m;
    // Four or more players share some surnames (Sharma, Singh, Kumar), so
    // those keep the full name in sentences.
    surnameCounts = new Map();
    for (const name of new Set(rows.map((r) => r.display_name))) {
      const s = surname(name);
      surnameCounts.set(s, (surnameCounts.get(s) ?? 0) + 1);
    }
    for (const cb of subscribers) cb();
    return m;
  });
  cachePromise.catch(() => {
    cachePromise = null;
  });
}

/* React reads the names again right after it subscribes, so a list that lands
   between a component's first render and its effects isn't missed. */
function subscribe(changed: () => void): () => void {
  subscribers.add(changed);
  ensureLoaded();
  return () => {
    subscribers.delete(changed);
  };
}
const loadedNames = () => globalMap;
const noNames = () => null;

/**
 * Returns a synchronous resolver that maps a raw Cricsheet short name
 * ("MS Dhoni") to its display name ("Mahendra Singh Dhoni"). While the
 * lookup table is still loading the resolver returns the raw name, then
 * re-renders the subscribing component once data is ready.
 */
export function usePlayerNames(): {
  resolve: (raw: string | null | undefined) => string;
  /** The name to use after the first mention: "Kohli", but "Rohit Sharma". */
  short: (raw: string | null | undefined) => string;
  ready: boolean;
} {
  const names = useSyncExternalStore(subscribe, loadedNames, noNames);

  return {
    ready: names != null,
    resolve: (raw) => {
      if (!raw) return "";
      return names?.get(raw) ?? raw;
    },
    short: (raw) => {
      if (!raw) return "";
      const full = (names?.get(raw) ?? raw).replace(/ \(\d\)$/, "");
      const last = surname(full);
      return (surnameCounts.get(last) ?? 0) >= 4 ? full : last;
    },
  };
}
