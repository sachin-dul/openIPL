import { homeSides, NEUTRAL_SEASONS } from "@/lib/home-side";
import { canonicalTeam, teamCity, teamShort } from "@/lib/teams";
import { canonicalVenue, venueCity } from "@/lib/venues";
import { leagueOf, otherSide, same, victor, type SeasonMatch, type SuperOvers } from "./season-data";

export type GridMatch = {
  match: SeasonMatch;
  /** Who won, counting a super over. Null for a washout. */
  winner: string | null;
  /** Played at a ground that was home to neither side, in a season that had home grounds. */
  neutral: boolean;
};

export type SeasonGrid = {
  /** Down the left and along the top, by short name. */
  teams: string[];
  /** `cells.get(left)?.get(top)` lists the matches in that square, usually one. */
  cells: Map<string, Map<string, GridMatch[]>>;
  /**
   * False when the season had no home grounds. The first meeting of a pair is
   * then above the diagonal and the second below it.
   */
  hasHome: boolean;
};

export type HomeRecord = { team: string; played: number; won: number };

/** Puts every league match of a season in its square. */
export function seasonGrid(matches: SeasonMatch[], season: number, superOver: SuperOvers): SeasonGrid {
  const league = leagueOf(matches, season);
  const teams = [...new Set(league.flatMap((m) => [m.team_1, m.team_2]).map(canonicalTeam))].sort((a, b) =>
    teamShort(a).localeCompare(teamShort(b)),
  );
  const cells = new Map(teams.map((t) => [t, new Map(teams.map((u) => [u, [] as GridMatch[]]))]));
  const square = (left: string, top: string) => cells.get(canonicalTeam(left))?.get(canonicalTeam(top)) ?? [];
  const hasHome = !NEUTRAL_SEASONS.has(season);
  const home = homeSides(matches.filter((m) => m.season === season));

  for (const m of league) {
    const left = hasHome ? home.get(m.match_number) : undefined;
    if (left) square(left, otherSide(m, left)).push({ match: m, winner: victor(m, superOver), neutral: false });
  }
  for (const m of league) {
    if (hasHome && home.has(m.match_number)) continue;
    const [a, b] = [m.team_1, m.team_2].sort((x, y) => teamShort(x).localeCompare(teamShort(y)));
    const target = square(a, b).length <= square(b, a).length ? square(a, b) : square(b, a);
    target.push({ match: m, winner: victor(m, superOver), neutral: hasHome });
  }
  return { teams, cells, hasHome };
}

export function homeRecords(grid: SeasonGrid): HomeRecord[] {
  if (!grid.hasHome) return [];
  return grid.teams.map((team) => {
    const here = [...(grid.cells.get(team)?.values() ?? [])].flat().filter((g) => !g.neutral);
    return { team, played: here.length, won: here.filter((g) => same(g.winner, team)).length };
  });
}

/** Where people expect each team to play, for teams whose name isn't the city. */
const HOME_CITIES: Record<string, string[]> = {
  Mumbai: ["Mumbai", "Navi Mumbai"],
  Punjab: ["Mohali", "New Chandigarh"],
  Rajasthan: ["Jaipur"],
  Gujarat: ["Ahmedabad"],
  "Gujarat Lions": ["Rajkot"],
  Deccan: ["Hyderabad"],
  "Pune Warriors": ["Pune", "Navi Mumbai"],
};

/** Home matches a team played away from its own city, most first. */
export function borrowedGrounds(grid: SeasonGrid): { team: string; city: string; matches: number }[] {
  if (!grid.hasHome) return [];
  const out: { team: string; city: string; matches: number }[] = [];
  for (const team of grid.teams) {
    const cities = new Map<string, number>();
    for (const g of [...(grid.cells.get(team)?.values() ?? [])].flat()) {
      if (g.neutral) continue;
      const city = venueCity(canonicalVenue(g.match.venue));
      cities.set(city, (cities.get(city) ?? 0) + 1);
    }
    const own = HOME_CITIES[teamCity(team)] ?? [teamCity(team)];
    for (const [city, n] of cities) if (city && !own.includes(city)) out.push({ team, city, matches: n });
  }
  return out.sort((a, b) => b.matches - a.matches);
}
