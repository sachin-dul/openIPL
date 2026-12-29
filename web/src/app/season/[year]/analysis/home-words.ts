import { listWords, numberWord, plural } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import type { Homes, TeamHome } from "./analysis-data";

/** Why there is no home-and-away chart in some seasons. */
export function neutralLine(year: number): string {
  const where: Record<number, string> = {
    2009: "The 2009 season was played in South Africa",
    2020: "The 2020 season was played in the UAE",
    2021: "The 2021 season was split between neutral grounds in India and the UAE",
    2022: "Mumbai and Pune hosted the whole 2022 league",
  };
  return `${where[year] ?? `The ${year} season was played on neutral grounds`}, so nobody had a home ground.`;
}

/** Matches the home and away figures leave out. */
export function leftOut(h: Homes): string {
  const parts = [
    h.ties ? (h.ties === 1 ? "the tie" : `the ${plural(h.ties, "tie")}`) : "",
    h.washouts ? (h.washouts === 1 ? "the washout" : `the ${plural(h.washouts, "washout")}`) : "",
    h.abroad ? `the ${plural(h.abroad, "match", "matches")} played in the UAE` : "",
  ].filter(Boolean);
  return `League matches only${parts.length ? `, without ${listWords(parts)}` : ""}.`;
}

/** Teams named after a state, so no single city is their usual home. */
const STATES = new Set(["Punjab", "Rajasthan", "Gujarat", "Gujarat Lions", "Deccan"]);

/** Punjab have played some home matches in Dharamsala since 2010. */
const SECOND_HOME: Record<string, string> = { Punjab: "Dharamsala" };

/** Cities where a team was at home, leaving out the ones people would expect. */
function otherHomes({ team, cities }: TeamHome): string[] {
  const name = teamCity(team);
  const known = cities.filter((c) => c !== SECOND_HOME[name]);
  return STATES.has(name) ? known.slice(1) : known.filter((c) => !name.startsWith(c));
}

/** How many home matches everyone had in the league, and which other cities count as home. */
export function groundsLine({ teams, abroad }: Homes): string {
  const homes = [...new Set(teams.map((t) => t.home.played))].sort((a, b) => a - b);
  const aways = new Set(teams.map((t) => t.away.played));
  const said: string[] = [];
  if (homes.length === 1 && aways.size === 1 && aways.has(homes[0])) {
    const n = numberWord(homes[0]);
    said.push(`Everyone played ${n} at home and ${n} away in the league.`);
  } else if (abroad) {
    const each = listWords(homes.map((n) => numberWord(n)), "or");
    said.push(`${numberWord(abroad, true)} matches were played in the UAE, so each team had ${each} at home in the league.`);
  } else {
    said.push("These are league matches only.");
  }
  // Kolkata and Punjab both hosted matches in Cuttack in 2014.
  const hosts = new Map<string, string[]>();
  for (const t of teams) {
    const where = listWords(otherHomes(t));
    if (where) hosts.set(where, [...(hosts.get(where) ?? []), teamCity(t.team)]);
  }
  const list = [...hosts].map(([where, names], i) => {
    const verb = i > 0 ? "" : where.includes(" and ") ? " count as home" : " counts as home";
    return `${where}${verb} for ${listWords(names)}`;
  });
  // With an "and" inside one of them, a comma keeps the list readable.
  if (list.length === 2) said.push(`${list.join(", and ")}.`);
  else if (list.length) said.push(`${list.some((s) => s.includes(" and ")) ? list.join(", ") : listWords(list)}.`);
  return said.join(" ");
}
