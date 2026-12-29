import { teamCity } from "@/lib/teams";
import type { Who } from "./findings";
import type { Innings, Spell, Stint } from "./player-data";
import type { Filter } from "./player-stats";

/** Who the page is about and what the filters have left, for every section. */
export type Subject = {
  /** The name in the address first, then a second spelling if there is one. */
  names: readonly string[];
  who: Who;
  /** The team whose colours the charts use. */
  team: string;
  filter: Filter;
  filtered: boolean;
  /** "in 2016 for Bengaluru", or "" for the whole career. */
  scope: string;
  stints: readonly Stint[];
  innings: readonly Innings[];
  spells: readonly Spell[];
  /** The first match of the career, whatever the filters say. */
  debut: string;
  /** Full names, except MS Dhoni, who nobody calls Mahendra Singh. */
  resolve: (raw: string) => string;
  short: (raw: string) => string;
  /** Everybody's latest team, for the logos beside rivals. */
  rivalTeams: Map<string, string>;
};

/** For a year without any, which may only be down to the team chosen. */
export function didNot(what: "bat" | "bowl", s: Subject): string {
  return `Didn't ${what}${s.filter.team ? ` for ${teamCity(s.filter.team)}` : ""}`;
}
