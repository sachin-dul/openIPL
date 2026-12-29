import Link from "next/link";
import type { ReactNode } from "react";
import { Disc, ErrorStrip, LoadingFigure } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { fixed, plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { PAINT, PAPER } from "@/lib/palette";
import { marginText } from "@/lib/results";
import { teamCity } from "@/lib/teams";
import type { DuckQueryState } from "@/lib/use-duck-query";
import { otherSide, type Records, type SeasonMatch } from "./season-data";

/** One batter's season, with what both the Orange Cap and the boundary lists need. */
export type BatterRow = {
  batter: string;
  team: string;
  innings: number;
  runs: number;
  balls: number;
  outs: number;
  sixes: number;
  fours: number;
  best_sixes: number;
  best_fours: number;
};

/** Someone who retired hurt wasn't out, so it doesn't count against their average. */
export const battersSql = (year: number) => `
  SELECT batter, ARG_MAX(team, match_number) AS team, CAST(COUNT(*) AS BIGINT) AS innings,
         CAST(SUM(runs) AS BIGINT) AS runs, CAST(SUM(balls) AS BIGINT) AS balls,
         CAST(SUM(CASE WHEN dismissal IS NULL OR dismissal IN ('not out', 'retired hurt') THEN 0 ELSE 1 END) AS BIGINT) AS outs,
         CAST(SUM(sixes) AS BIGINT) AS sixes, CAST(SUM(fours) AS BIGINT) AS fours,
         CAST(MAX(sixes) AS BIGINT) AS best_sixes, CAST(MAX(fours) AS BIGINT) AS best_fours
    FROM batting_scorecard
   WHERE season = ${year} AND batter IS NOT NULL
   GROUP BY batter
   ORDER BY SUM(runs) DESC, SUM(runs) / NULLIF(SUM(balls), 0) DESC, batter`;

export type BowlerRow = {
  bowler: string;
  team: string;
  innings: number;
  wickets: number;
  runs: number;
  balls: number;
};

/** Bowlers level on wickets go by economy, as the Purple Cap does. */
export const topBowlerSql = (year: number) => `
  WITH spells AS (
    SELECT bowler, team, match_number, wickets, runs,
           FLOOR(overs) * 6 + ROUND((overs - FLOOR(overs)) * 10) AS balls
      FROM bowling_scorecard WHERE season = ${year} AND bowler IS NOT NULL
  )
  SELECT bowler, ARG_MAX(team, match_number) AS team, CAST(COUNT(*) AS BIGINT) AS innings,
         CAST(SUM(wickets) AS BIGINT) AS wickets, CAST(SUM(runs) AS BIGINT) AS runs,
         CAST(SUM(balls) AS BIGINT) AS balls
    FROM spells GROUP BY bowler
   ORDER BY wickets DESC, SUM(runs) / NULLIF(SUM(balls), 0), bowler
   LIMIT 1`;

export function OrangeCap({ year, query }: { year: number; query: DuckQueryState<BatterRow> }) {
  const top = query.status === "success" ? query.data[0] : undefined;
  return (
    <Cap
      title="Orange Cap"
      href={`/season/${year}/batting`}
      status={query.status}
      background={PAINT.marigold}
      color={PAINT.ink}
      figure={top?.runs}
      unit="runs"
      team={top?.team}
      player={top?.batter}
      line={
        top &&
        `${top.outs > 0 ? `Average ${fixed(top.runs / top.outs)}, strike rate` : "Strike rate"} ${fixed((100 * top.runs) / top.balls, 0)}, ${plural(top.innings, "innings", "innings")}`
      }
    />
  );
}

export function PurpleCap({ year, query }: { year: number; query: DuckQueryState<BowlerRow> }) {
  const top = query.status === "success" ? query.data[0] : undefined;
  return (
    <Cap
      title="Purple Cap"
      href={`/season/${year}/bowling`}
      status={query.status}
      background={PAINT.ink}
      color={PAPER.white}
      figure={top?.wickets}
      unit="wickets"
      team={top?.team}
      player={top?.bowler}
      line={
        top &&
        `Economy ${fixed((6 * top.runs) / top.balls, 2)}, average ${fixed(top.runs / top.wickets)}, ${plural(top.innings, "innings", "innings")}`
      }
    />
  );
}

function Cap({
  title,
  href,
  status,
  background,
  color,
  figure,
  unit,
  team,
  player,
  line,
}: {
  title: string;
  href: string;
  status: DuckQueryState<unknown>["status"];
  background: string;
  color: string;
  figure: number | undefined;
  unit: string;
  team: string | undefined;
  player: string | undefined;
  line: string | undefined;
}) {
  const dark = background === PAINT.ink;
  if (status === "error") return <ErrorStrip />;
  return (
    <section
      className={`${dark ? "on-dark " : ""}flex min-w-0 flex-col justify-between px-4 pt-3.5 pb-4 md:px-5 md:pt-4 md:pb-[18px]`}
      style={{ background, color }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-[1.1]">
            <Link href={href} className="underline-offset-4 hover:underline">
              {title}
            </Link>
          </h2>
          <p className="mt-1 flex items-baseline gap-2.5">
            <span
              className="font-display text-[74px] leading-[0.95] md:text-[84px]"
              style={{ color: dark ? PAINT.marigold : undefined }}
            >
              {figure ?? <LoadingFigure width="2.4ch" />}
            </span>
            <span className="text-xl font-bold">{unit}</span>
          </p>
        </div>
        {team && <Disc team={team} size={84} />}
      </div>
      <div className="mt-1.5">
        <p className="text-[21px] leading-[1.2] font-extrabold">
          {player ? (
            <PlayerLink name={player} className="underline-offset-4 hover:underline" />
          ) : (
            <LoadingFigure width="9ch" />
          )}
        </p>
        <p className="min-h-5 text-[15px] leading-[1.35] font-semibold">{line}</p>
      </div>
    </section>
  );
}

/* ── Closest, highest and lowest ───────────────────────────────────────── */

export function RecordTiles({ records }: { records: Records | null }) {
  const first = records?.closest[0];
  const total = (t: Records["highest"][number]) => (
    <Row key={t.match.match_number} match={t.match} team={t.team}>
      {teamCity(t.team)}, match {t.match.match_number}
    </Row>
  );
  return (
    <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3">
      <Tile
        label="Closest match"
        figure={first && marginText(first)}
        ready={records != null}
        color={PAINT.red}
        className="max-md:col-span-2"
      >
        {records?.closest.map((m) => (
          <Row key={m.match_number} match={m} team={m.winner!}>
            {teamCity(m.winner)} beat {teamCity(otherSide(m, m.winner!))}
            {marginText(m) !== marginText(first!) && ` by ${marginText(m)}`}
          </Row>
        ))}
      </Tile>
      <Tile label="Highest total" figure={records?.highest[0]?.score} ready={records != null}>
        {records?.highest.map(total)}
      </Tile>
      <Tile label="Lowest total" figure={records?.lowest[0]?.score} ready={records != null}>
        {records?.lowest.map(total)}
      </Tile>
    </div>
  );
}

function Tile({
  label,
  figure,
  ready,
  color,
  className = "",
  children,
}: {
  label: string;
  figure: string | undefined;
  ready: boolean;
  color?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 bg-white px-4 pt-3 pb-3.5 ${className}`}>
      <h2 className="text-base leading-[1.3] font-extrabold">{label}</h2>
      <p className="font-display text-[28px] leading-[1.1] whitespace-nowrap" style={{ color }}>
        {figure ?? (ready ? "None yet" : <LoadingFigure width="4ch" />)}
      </p>
      {children}
    </section>
  );
}

function Row({ match, team, children }: { match: SeasonMatch; team: string; children: ReactNode }) {
  return (
    <Link
      href={matchHref(match)}
      className="link mt-[5px] flex items-center gap-[7px] text-sm leading-[1.2] font-semibold max-md:-mt-1 max-md:-mb-[9px] max-md:py-[9px]"
    >
      <TeamBadge team={team} size={26} />
      <span className="min-w-0">{children}</span>
    </Link>
  );
}
