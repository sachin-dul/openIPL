import Link from "next/link";
import { Key, Note } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { borrowedGrounds, type GridMatch, type SeasonGrid } from "@/app/season/[year]/overview/season-grid";
import { otherSide, same } from "@/app/season/[year]/overview/season-data";
import { formatDate, listWords, numberWord, plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { CHART, PAPER } from "@/lib/palette";
import { describeResult } from "@/lib/results";
import { canonicalTeam, teamCity, teamShort } from "@/lib/teams";

/**
 * Home and away points matrix: home teams down the left, visitors along the
 * top, one square for each league match. In a season without home grounds the
 * first meeting of a pair is above the diagonal and the second below it.
 *
 * Build `grid` with `seasonGrid()`, which works out who was at home.
 */
export function HeadToHeadMatrix({ grid, season }: { grid: SeasonGrid; season: number }) {
  const { teams, cells, hasHome } = grid;
  const all = [...cells.values()].flatMap((row) => [...row.values()].flat());
  const neutral = all.filter((g) => g.neutral).length;
  const gaps = teams.some((a) => teams.some((b) => a !== b && !cells.get(a)?.get(b)?.length));
  const undecided = all.some((g) => g.match.winner == null);
  return (
    <div className="min-w-0">
      <div className="sleek-scroll overflow-x-auto max-md:-mr-3.5 max-md:pr-3.5">
        <table
          className="w-full table-fixed border-separate border-spacing-0 text-sm"
          style={{ minWidth: 112 + teams.length * 75 }}
        >
          <caption className="sr-only">
            {hasHome
              ? `Every league match of ${season}, home teams in rows and visitors in columns`
              : `Every league match of ${season}, by the two teams that played it`}
          </caption>
          <colgroup>
            <col style={{ width: "13%" }} />
            {teams.map((t) => (
              <col key={t} style={{ width: `${87 / teams.length}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-pale px-2 py-1.5 text-left text-[13px] leading-[1.25] font-extrabold">
                {hasHome ? (
                  <>
                    Home side
                    <br />
                    below
                  </>
                ) : (
                  "Team"
                )}
              </th>
              {teams.map((t) => (
                <th key={t} scope="col" className="bg-pale px-0.5 py-1.5 text-[13px] font-extrabold">
                  <span className="grid justify-items-center leading-[1.2]">
                    <TeamBadge team={t} size={26} />
                    {teamShort(t)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {teams.map((left) => (
              <tr key={left}>
                <th scope="row" className="sticky left-0 z-10 bg-pale px-2 py-[5px] text-left font-extrabold">
                  <span className="flex items-center gap-[9px]">
                    <TeamBadge team={left} size={26} />
                    {teamShort(left)}
                  </span>
                </th>
                {teams.map((top) => (
                  <Square key={top} left={left} top={top} matches={cells.get(left)?.get(top) ?? []} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Key
        items={[
          { label: hasHome ? "Home side won" : "Team on the left won", color: CHART.homeWin },
          { label: hasHome ? "Away side won" : "Team along the top won", color: CHART.awayWin },
          ...(undecided ? [{ label: "Tied or no result", color: CHART.noResult }] : []),
          ...(gaps ? [{ label: hasHome ? "Not played" : "No second match", color: PAPER.white, outline: true }] : []),
        ]}
      />
      <Note>{hasHome ? homeNote(grid, neutral) : NEUTRAL_NOTE[season]}</Note>
    </div>
  );
}

const ABOVE_BELOW = "The first match between two teams is above the diagonal and the second is below it.";

const NEUTRAL_NOTE: Record<number, string> = {
  2009: `The whole season was played in South Africa, so nobody had a home ground. ${ABOVE_BELOW}`,
  2020: `The whole season was played in the UAE, so nobody had a home ground. ${ABOVE_BELOW}`,
  2021: `Teams shared grounds in India and then in the UAE, so nobody had a home ground. ${ABOVE_BELOW}`,
  2022: `Every league match was in Mumbai, Navi Mumbai or Pune, so teams had no home grounds. ${ABOVE_BELOW}`,
};

function homeNote(grid: SeasonGrid, neutral: number): string {
  const parts = ["Home teams are down the left."];
  if (neutral > 0) {
    parts.push(
      neutral === 1
        ? "The striped square is the match in the UAE, where nobody was at home."
        : `The striped squares are the ${neutral} matches in the UAE, where nobody was at home.`,
    );
  }
  const byTeam = new Map<string, { city: string; matches: number }[]>();
  for (const b of borrowedGrounds(grid)) byTeam.set(b.team, [...(byTeam.get(b.team) ?? []), b]);
  const teams = [...byTeam];
  const words = (list: { city: string; matches: number }[], withNoun: boolean) =>
    listWords(
      list.map((b, i) =>
        `${numberWord(b.matches)}${withNoun && i === 0 ? ` home ${b.matches === 1 ? "match" : "matches"}` : ""} in ${b.city}`,
      ),
    );
  if (teams.length > 0 && teams.length <= 3 && teams.every(([, list]) => list.length === 1)) {
    parts.push(`${listWords(teams.map(([t, list], i) => `${teamCity(t)}${i === 0 ? " had" : ""} ${words(list, i === 0)}`))}.`);
  } else {
    for (const [i, [t, list]] of teams.entries()) parts.push(`${teamCity(t)} had ${words(list, i === 0)}.`);
  }
  return parts.join(" ");
}

function Square({ left, top, matches }: { left: string; top: string; matches: GridMatch[] }) {
  if (left === top || matches.length === 0) {
    return (
      <td
        className="border-r-2 border-b-2 border-white"
        style={{ background: left === top ? PAPER.track : PAPER.white }}
      />
    );
  }
  return (
    <td className="border-r-2 border-b-2 border-white p-0">
      {matches.map((g) => (
        <Result key={g.match.match_number} left={left} game={g} />
      ))}
    </td>
  );
}

function Result({ left, game }: { left: string; game: GridMatch }) {
  const { match: m, winner, neutral } = game;
  // A tie says so here, and who won its super over is read out and shown on hover.
  const color = m.winner == null ? CHART.noResult : same(m.winner, left) ? CHART.homeWin : CHART.awayWin;
  const text =
    m.winner == null
      ? m.result === "tie"
        ? "Tied"
        : "No result"
      : m.win_by_runs
        ? plural(m.win_by_runs, "run")
        : `${m.win_by_wickets} ${m.win_by_wickets === 1 ? "wkt" : "wkts"}`;
  const right = otherSide(m, left);
  const label = `${teamCity(left)} v ${teamCity(right)}, ${formatDate(m.date)}. ${describeResult(m, winner)}.`;
  return (
    <Link
      href={matchHref(m)}
      title={label}
      aria-label={label}
      className="flex min-h-[45px] flex-col items-center justify-center px-0.5 py-1 text-center text-[13px] leading-[1.15] font-semibold text-ink hover:underline focus-visible:-outline-offset-4"
      style={{
        background: neutral
          ? `repeating-linear-gradient(135deg, ${color} 0 7px, ${PAPER.white} 7px 11px)`
          : color,
      }}
    >
      {m.winner && <TeamBadge team={canonicalTeam(m.winner)} size={22} />}
      <span className={m.winner ? "" : "font-bold"}>{text}</span>
    </Link>
  );
}
