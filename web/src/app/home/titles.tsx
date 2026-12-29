"use client";

import Link from "next/link";
import { useMemo, type CSSProperties } from "react";
import {
  DataTable,
  ErrorStrip,
  Fold,
  LoadingStrips,
  Named,
  SectionTitle,
  tiltOf,
  Wide,
  type Column,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { count } from "@/lib/format";
import { franchiseByName } from "@/lib/franchises";
import { contrast, mix, PAINT, teamPaint } from "@/lib/palette";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { FINALS_SQL, type FinalLine } from "./finals";
import { titlesHeadline, winnersLine } from "./findings";

/** A team's colour, darkened a touch when small white text would be hard to read on it. */
function brick(team: string): CSSProperties {
  const { background, ink } = teamPaint(team);
  let shade = background;
  for (let t = 0; t <= 0.4 && contrast(ink, shade) < 4.5; t += 0.1) shade = mix(background, PAINT.ink, t);
  return { background: shade, color: ink };
}

/** Every title as a brick in its team's stack. */
export function Titles() {
  const finals = useDuckQuery<FinalLine>(FINALS_SQL);
  const teams = useDuckQuery<{ team: string }>("SELECT DISTINCT team FROM points_table");

  const stacks = useMemo(() => {
    if (finals.status !== "success") return [];
    const map = new Map<string, { code: string; name: string; wins: { season: number; team: string; loser: string | null }[] }>();
    for (const f of finals.data) {
      if (!f.winner) continue;
      const side = franchiseByName(f.winner);
      const code = side?.code ?? f.winner;
      const entry = map.get(code) ?? { code, name: side?.name ?? f.winner, wins: [] };
      entry.wins.push({ season: f.season, team: f.winner, loser: f.loser });
      map.set(code, entry);
    }
    // Most titles first, then most finals, then whoever won one first.
    const finalsOf = (code: string) =>
      finals.data.filter((f) => [f.winner, f.loser].some((t) => t && (franchiseByName(t)?.code ?? t) === code)).length;
    return [...map.values()]
      .map((s) => ({ ...s, finals: finalsOf(s.code) }))
      .sort((a, b) => b.wins.length - a.wins.length || b.finals - a.finals || a.wins[0].season - b.wins[0].season);
  }, [finals]);

  const sides =
    teams.status === "success" ? new Set(teams.data.map((t) => franchiseByName(t.team)?.code ?? t.team)).size : 0;
  const aside = stacks.length > 0 && sides > 0 ? winnersLine(stacks.length, sides) : "";

  return (
    <Wide label="Titles by team">
      <SectionTitle>{titlesHeadline(stacks.map((s) => s.wins.length))}</SectionTitle>
      {finals.status === "error" ? (
        <div className="mt-6">
          <ErrorStrip />
        </div>
      ) : stacks.length === 0 ? (
        <LoadingStrips rows={6} className="mt-6" />
      ) : (
        <>
          <ul className="grid gap-[17px] pt-3.5 md:hidden">
            {stacks.map((s) => (
              <li key={s.code} className="flex items-center gap-2">
                <Link href={`/team/${s.code}`} aria-label={s.name} className="shrink-0">
                  <TeamBadge team={s.name} size={44} season={null} />
                </Link>
                <span className="flex min-w-0 flex-1 gap-2">
                  {s.wins.map((w) => (
                    <Link
                      key={w.season}
                      href={`/season/${w.season}/overview`}
                      aria-label={`${w.season}, beat ${teamCity(w.loser)}`}
                      className="font-display flex h-11 min-w-0 flex-[0_1_56px] items-center justify-center text-[22px]"
                      style={brick(w.team)}
                    >
                      {String(w.season % 100).padStart(2, "0")}
                    </Link>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[17px] leading-[1.4] font-bold md:mt-2 md:hidden">{aside}</p>

          <div className="relative mt-[26px] hidden md:block">
            <p className="absolute top-0 right-0 max-w-[50%] text-right text-2xl leading-[1.35] font-bold">{aside}</p>
            <ul
              className="grid items-end gap-x-3 lg:gap-x-4"
              style={{ gridTemplateColumns: `repeat(${Math.max(stacks.length, 6)}, minmax(0, 1fr))` }}
            >
              {stacks.map((s) => (
                <li key={s.code} className="flex min-w-0 flex-col justify-end gap-[7px]">
                  {[...s.wins].reverse().map((w) => (
                    <Link
                      key={w.season}
                      href={`/season/${w.season}/overview`}
                      className="bill block px-1 pt-[9px] pb-2 text-center"
                      style={{ ...brick(w.team), "--tilt": tiltOf(w.season) } as CSSProperties}
                    >
                      <span className="font-display block text-[28px] leading-none lg:text-4xl">{w.season}</span>
                      <span className="mt-[3px] block text-[15px] leading-tight font-bold">beat {teamCity(w.loser)}</span>
                    </Link>
                  ))}
                  <Link
                    href={`/team/${s.code}`}
                    className="link flex flex-col items-center gap-1 border-t-[5px] border-ink pt-2.5"
                  >
                    <TeamBadge team={s.name} size={66} season={null} />
                    <span className="text-[17px] font-extrabold">{teamCity(s.name)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      <SeasonTable />
    </Wide>
  );
}

type SeasonRow = {
  season: number;
  winner: string | null;
  loser: string | null;
  topper: string | null;
  matches: number;
  runs: number;
  sixes: number;
};

/** What the old champions wall listed, one row for each season. */
function SeasonTable() {
  const q = useDuckQuery<SeasonRow>(`
    WITH played AS (
      SELECT season, COUNT(cricsheet_match_id) AS matches FROM matches GROUP BY season
    ), made AS (
      SELECT season, SUM(total_runs) AS runs FROM ball_by_ball GROUP BY season
    ), hit AS (
      SELECT season, SUM(sixes) AS sixes FROM batting_scorecard GROUP BY season
    ), finals AS (${FINALS_SQL})
    SELECT CAST(p.season AS BIGINT) AS season, f.winner, f.loser, t.team AS topper,
           CAST(p.matches AS BIGINT) AS matches, CAST(m.runs AS BIGINT) AS runs, CAST(h.sixes AS BIGINT) AS sixes
      FROM played p LEFT JOIN made m USING (season) LEFT JOIN hit h USING (season)
      LEFT JOIN finals f USING (season)
      LEFT JOIN points_table t ON t.season = p.season AND t.position = 1
     ORDER BY p.season DESC`);
  const rows = q.status === "success" ? q.data : [];
  const matches = rows.reduce((n, r) => n + r.matches, 0);
  const runs = rows.reduce((n, r) => n + r.runs, 0);

  const side = (team: string | null, season: number, empty: string) =>
    team ? (
      <Named team={team} season={season} size={28}>
        {teamCity(team)}
      </Named>
    ) : (
      <span className="text-quiet">{empty}</span>
    );
  const columns: Column<SeasonRow>[] = [
    {
      key: "season",
      label: "Season",
      width: "10%",
      sort: (r) => r.season,
      cell: (r) => (
        <Link href={`/season/${r.season}/overview`} className="link inline-flex min-h-8 items-center font-extrabold">
          {r.season}
        </Link>
      ),
    },
    { key: "champion", label: "Champions", width: "20%", cell: (r) => side(r.winner, r.season, "Not decided yet") },
    { key: "loser", label: "Beaten in the final", width: "20%", cell: (r) => side(r.loser, r.season, "") },
    { key: "topper", label: "Top of the table", width: "20%", cell: (r) => side(r.topper, r.season, "") },
    { key: "matches", label: "Matches", align: "right", width: "10%", sort: (r) => r.matches, cell: (r) => r.matches },
    { key: "runs", label: "Runs", align: "right", width: "10%", sort: (r) => r.runs, cell: (r) => count(r.runs) },
    { key: "sixes", label: "Sixes", align: "right", width: "10%", sort: (r) => r.sixes, cell: (r) => count(r.sixes) },
  ];
  return (
    <div className="-mx-3.5 mt-6 border-t-2 border-hairline md:-mx-5 md:mt-9">
      <Fold
        title="Every season in one table."
        line={
          rows.length > 0
            ? `${rows.length} seasons, ${count(matches)} matches and ${count(runs)} runs.`
            : "Champions, runners-up and who finished top."
        }
      >
        {q.status === "error" ? (
          <ErrorStrip />
        ) : rows.length === 0 ? (
          <LoadingStrips rows={8} />
        ) : (
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.season}
            caption="Champions, beaten finalists, table toppers, matches, runs and sixes in every season"
            pin="season"
            defaultSort={{ key: "season", direction: "desc" }}
            minWidth={880}
          />
        )}
      </Fold>
    </div>
  );
}
