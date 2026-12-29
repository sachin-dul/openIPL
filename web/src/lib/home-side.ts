import { canonicalVenue } from "@/lib/venues";

/** What the home-side rule needs from a match row. */
export type HomeSideMatch = {
  season: number;
  match_number: number;
  venue: string;
  team_1: string;
  team_2: string;
  match_stage: string | null;
};

/** Seasons played away from the usual home grounds. */
export const NEUTRAL_SEASONS: ReadonlySet<number> = new Set([2009, 2020, 2021, 2022]);
const UAE = /dubai|sharjah|zayed/i;

/** The one match the counting can't settle: Punjab hosted Kolkata in Cuttack, where each played once more. */
const KNOWN_HOMES: Record<string, string> = { "2014-34": "Kings XI Punjab" };

/**
 * The home team of every league match in one season, by match number. In the
 * data `team_1` is whoever batted first, so the home side has to be worked out:
 *
 * 1. the side that played more of its matches at that ground,
 * 2. when both claim home against the same rival, the match at a ground that
 *    belongs to somebody else was the moved one, so it goes to the other side,
 * 3. anything still open follows the return fixture, then the side short of homes.
 *
 * Playoffs and seasons on neutral grounds have no home side and are left out.
 * Pass the whole season, since the rule counts matches.
 */
export function homeSides(matches: HomeSideMatch[]): Map<number, string> {
  const home = new Map<number, string>();
  const league = matches
    .filter((m) => (m.match_stage ?? "league").toLowerCase() === "league")
    .filter((m) => !NEUTRAL_SEASONS.has(m.season) && !UAE.test(m.venue))
    .map((m) => ({ ...m, ground: canonicalVenue(m.venue) }));

  const visits = new Map<string, Map<string, number>>();
  for (const m of league) {
    const at = visits.get(m.ground) ?? new Map<string, number>();
    for (const t of [m.team_1, m.team_2]) at.set(t, (at.get(t) ?? 0) + 1);
    visits.set(m.ground, at);
  }
  const played = (team: string, ground: string) => visits.get(ground)?.get(team) ?? 0;
  const owns = (team: string, ground: string) =>
    played(team, ground) === Math.max(...(visits.get(ground)?.values() ?? [0]));
  const other = (m: HomeSideMatch, team: string) => (team === m.team_1 ? m.team_2 : m.team_1);
  const pair = (m: HomeSideMatch) => [m.team_1, m.team_2].sort().join("|");

  for (const m of league) {
    const a = played(m.team_1, m.ground);
    const b = played(m.team_2, m.ground);
    if (a !== b) home.set(m.match_number, a > b ? m.team_1 : m.team_2);
    const known = KNOWN_HOMES[`${m.season}-${m.match_number}`];
    if (known) home.set(m.match_number, known);
  }
  for (const m of league) {
    const side = home.get(m.match_number);
    if (!side || owns(side, m.ground)) continue;
    const twin = league.find((x) => x !== m && pair(x) === pair(m));
    if (twin && home.get(twin.match_number) === side) home.set(m.match_number, other(m, side));
  }
  for (const m of league) {
    if (home.has(m.match_number)) continue;
    const twin = league.find((x) => x !== m && pair(x) === pair(m));
    const back = twin && home.get(twin.match_number);
    if (back) {
      home.set(m.match_number, other(m, back));
      continue;
    }
    const homes = (team: string) => [...home.values()].filter((t) => t === team).length;
    const gap = homes(m.team_1) - homes(m.team_2);
    if (gap !== 0) home.set(m.match_number, gap < 0 ? m.team_1 : m.team_2);
  }
  return home;
}
