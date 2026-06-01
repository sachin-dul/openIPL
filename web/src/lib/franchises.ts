/**
 * Franchise identity registry — one entry per franchise (not per historical
 * name). Used by /teams, /team/[code], and the ⌘K search palette.
 *
 * Where `teams.ts` keeps per-name metadata (color, logo, short code) and
 * collapses *cosmetic* renames via TEAM_ALIASES, this file collapses *identity*
 * across renames the user considers the same franchise: e.g. Delhi Daredevils
 * → Delhi Capitals, Kings XI Punjab → Punjab Kings. SRH and Deccan Chargers
 * stay separate (different ownership, gap year).
 *
 * `allNames` is the full set of strings cricsheet has used for the franchise;
 * SQL filters should widen via this rather than the lone display name.
 */
import { teamColor, teamShort } from "./teams";

export type Franchise = {
  /** Stable URL code, e.g. "CSK". Distinct from `teamShort()` to avoid the
   *  Delhi Capitals / Deccan Chargers collision (both render as "DC"). */
  code: string;
  /** Current/canonical display name — passed to teamInfo() for color + logo. */
  name: string;
  /** Every historical name the franchise has played under (incl. canonical). */
  allNames: string[];
  /** Seasons the franchise actually fielded a team. Includes gap years for
   *  CSK/RR (suspended 2016–17) only via a `gaps` list, so the hero range
   *  reads as "2008–2025 (gap 2016–17)" not "2008–2025". */
  firstSeason: number;
  lastSeason: number;
  gaps?: number[];
  isDefunct: boolean;
};

export const FRANCHISES: Franchise[] = [
  // Active 10 — ordered by founding season, then alpha
  {
    code: "CSK",
    name: "Chennai Super Kings",
    allNames: ["Chennai Super Kings"],
    firstSeason: 2008,
    lastSeason: 2025,
    gaps: [2016, 2017],
    isDefunct: false,
  },
  {
    code: "DC",
    name: "Delhi Capitals",
    allNames: ["Delhi Capitals", "Delhi Daredevils"],
    firstSeason: 2008,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "KKR",
    name: "Kolkata Knight Riders",
    allNames: ["Kolkata Knight Riders"],
    firstSeason: 2008,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "MI",
    name: "Mumbai Indians",
    allNames: ["Mumbai Indians"],
    firstSeason: 2008,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "PBKS",
    name: "Punjab Kings",
    allNames: ["Punjab Kings", "Kings XI Punjab"],
    firstSeason: 2008,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "RR",
    name: "Rajasthan Royals",
    allNames: ["Rajasthan Royals"],
    firstSeason: 2008,
    lastSeason: 2025,
    gaps: [2016, 2017],
    isDefunct: false,
  },
  {
    code: "RCB",
    name: "Royal Challengers Bengaluru",
    allNames: ["Royal Challengers Bengaluru", "Royal Challengers Bangalore"],
    firstSeason: 2008,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "SRH",
    name: "Sunrisers Hyderabad",
    allNames: ["Sunrisers Hyderabad"],
    firstSeason: 2013,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "GT",
    name: "Gujarat Titans",
    allNames: ["Gujarat Titans"],
    firstSeason: 2022,
    lastSeason: 2025,
    isDefunct: false,
  },
  {
    code: "LSG",
    name: "Lucknow Super Giants",
    allNames: ["Lucknow Super Giants"],
    firstSeason: 2022,
    lastSeason: 2025,
    isDefunct: false,
  },
  // Defunct
  {
    code: "DCH",
    name: "Deccan Chargers",
    allNames: ["Deccan Chargers"],
    firstSeason: 2008,
    lastSeason: 2012,
    isDefunct: true,
  },
  {
    code: "KTK",
    name: "Kochi Tuskers Kerala",
    allNames: ["Kochi Tuskers Kerala"],
    firstSeason: 2011,
    lastSeason: 2011,
    isDefunct: true,
  },
  {
    code: "PW",
    name: "Pune Warriors",
    allNames: ["Pune Warriors"],
    firstSeason: 2011,
    lastSeason: 2013,
    isDefunct: true,
  },
  {
    code: "GL",
    name: "Gujarat Lions",
    allNames: ["Gujarat Lions"],
    firstSeason: 2016,
    lastSeason: 2017,
    isDefunct: true,
  },
  {
    code: "RPS",
    name: "Rising Pune Supergiant",
    allNames: ["Rising Pune Supergiant", "Rising Pune Supergiants"],
    firstSeason: 2016,
    lastSeason: 2017,
    isDefunct: true,
  },
];

const BY_CODE: Record<string, Franchise> = Object.fromEntries(
  FRANCHISES.map((f) => [f.code, f]),
);

const BY_NAME: Record<string, Franchise> = (() => {
  const m: Record<string, Franchise> = {};
  for (const f of FRANCHISES) {
    for (const n of f.allNames) m[n] = f;
  }
  return m;
})();

/** Look up a franchise by URL code (e.g. "CSK", "PBKS"). */
export function franchiseByCode(code: string): Franchise | undefined {
  return BY_CODE[code.toUpperCase()];
}

/** Resolve any historical team name to its franchise (or undefined). */
export function franchiseByName(name: string): Franchise | undefined {
  return BY_NAME[name];
}

/** Comma-separated, SQL-quoted name list for `team IN (...)` filters. */
export function sqlNameList(f: Franchise): string {
  return f.allNames.map((n) => `'${n.replace(/'/g, "''")}'`).join(", ");
}

/** Convenience accessors — pass through to teams.ts using the canonical name. */
export function franchiseColor(f: Franchise): string {
  return teamColor(f.name);
}
export function franchiseShort(f: Franchise): string {
  return teamShort(f.name);
}

/** Active years label for a franchise — collapses gap years, e.g. "2008–2025
 *  (gap 2016–17)". Used in the hero strip on /team/[code]. */
export function activeYearsLabel(f: Franchise): string {
  const range = f.firstSeason === f.lastSeason
    ? String(f.firstSeason)
    : `${f.firstSeason}–${f.lastSeason}`;
  if (!f.gaps || f.gaps.length === 0) return range;
  const gaps = [...f.gaps].sort((a, b) => a - b);
  const first = gaps[0];
  const last = gaps[gaps.length - 1];
  const gapStr =
    first === last ? String(first) : `${first}–${String(last).slice(-2)}`;
  return `${range} · gap ${gapStr}`;
}
