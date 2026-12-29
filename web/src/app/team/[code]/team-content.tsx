"use client";

import Link from "next/link";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import {
  Band,
  BarList,
  DataTable,
  Disc,
  Door,
  Doors,
  EmptyLine,
  ErrorStrip,
  Fold,
  Folds,
  Headline,
  Key,
  Lede,
  LoadingFigure,
  LoadingStrips,
  Note,
  PageBody,
  QueryView,
  SectionTitle,
  Sheet,
  Tag,
  Wide,
  type Column,
} from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { count, fixed, numberWord, plural, signed } from "@/lib/format";
import { FRANCHISES, franchiseByCode, sqlNameList } from "@/lib/franchises";
import { matchHref } from "@/lib/match-href";
import { PAINT, PAPER, kitMark } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { describeResult, useFinals, type FinalRow } from "@/lib/results";
import { LATEST_SEASON } from "@/lib/seasons";
import { useDuckQuery, type DuckQueryState } from "@/lib/use-duck-query";
import { usePhone } from "@/lib/use-phone";
import { canonicalVenue, venueCity, venueStadium } from "@/lib/venues";
import { atGround, groundLabel } from "../../player/[name]/grounds";
import {
  cityOf,
  codeOf,
  fullName,
  runsAfterLeaving,
  sideNotes,
  titlesOf,
  type Careers,
  type Departure,
  type Finish,
  type MatchRow,
} from "../../teams/history";
import { leaversTitle } from "../../teams/findings";
import { deepPaint, teamBand } from "../../teams/paint";
import { BeforeAfter, BeforeAfterKey } from "../../teams/parts";
import { useCareers, useFinishes, useMatchRows } from "../../teams/use-history";
import { Climb } from "./climb";
import {
  climbTitle,
  finalsTitle,
  finishesLine,
  finalLine,
  finishLabel,
  hasShortTitles,
  historyLine,
  leaderTitle,
  longestServing,
  rivalsByRecord,
  rivalsTitle,
  servedTitle,
  winRate,
  type Rival,
  type Served,
} from "./findings";
import { ServedGrid } from "./served";

type BatRow = {
  player: string;
  runs: number;
  innings: number;
  high: number;
  average: number | null;
  strike_rate: number | null;
};

type BowlRow = {
  player: string;
  wickets: number;
  innings: number;
  average: number | null;
  economy: number | null;
};

/** 3.4 overs is 22 balls. */
const BALLS = "FLOOR(overs) * 6 + ROUND((overs - FLOOR(overs)) * 10)";

export function TeamContent({ code }: { code: string }) {
  const franchise = franchiseByCode(code)!;
  const past = franchise.isDefunct;
  const team = franchise.name;
  const city = cityOf(code);
  const names = sqlNameList(franchise);

  const finishes = useFinishes();
  const matches = useMatchRows();
  const careers = useCareers();
  const finals = useFinals();

  const mine = finishes.data?.get(code);
  const record = useMemo(
    () => (matches.status === "success" ? recordOf(matches.data, code) : null),
    [matches, code],
  );
  const played = useMemo(
    () => [...finals.values()].filter((f) => [f.team_1, f.team_2].some((t) => codeOf(t) === code)),
    [finals, code],
  );
  const leavers = useMemo(
    () => (careers.data ? (runsAfterLeaving(careers.data).get(code)?.players ?? []) : null),
    [careers, code],
  );

  const batters = useDuckQuery<BatRow>(
    `SELECT batter AS player, CAST(SUM(runs) AS BIGINT) AS runs, CAST(COUNT(*) AS BIGINT) AS innings,
            CAST(MAX(runs) AS BIGINT) AS high,
            CAST(SUM(runs) AS DOUBLE)
              / NULLIF(COUNT(*) FILTER (WHERE dismissal IS NOT NULL AND dismissal <> 'not out'), 0) AS average,
            100.0 * SUM(runs) / NULLIF(SUM(balls), 0) AS strike_rate
       FROM batting_scorecard WHERE team IN (${names})
      GROUP BY batter ORDER BY SUM(runs) DESC, COUNT(*), batter LIMIT 5`,
  );
  const bowlers = useDuckQuery<BowlRow>(
    `SELECT bowler AS player, CAST(SUM(wickets) AS BIGINT) AS wickets, CAST(COUNT(*) AS BIGINT) AS innings,
            CAST(SUM(runs) AS DOUBLE) / NULLIF(SUM(wickets), 0) AS average,
            6.0 * SUM(runs) / NULLIF(SUM(${BALLS}), 0) AS economy
       FROM bowling_scorecard WHERE team IN (${names})
      GROUP BY bowler ORDER BY SUM(wickets) DESC, SUM(runs), bowler LIMIT 5`,
  );

  // Three to five finals are about as tall as five players, so the two sheets
  // sit side by side. Otherwise each one takes the full width.
  const beside = played.length >= 3 && played.length <= 5;

  const broken = finishes.status === "error" || careers.status === "error";

  return (
    <>
      <TeamHead team={team} past={past} finishes={mine} record={record} />
      {mine ? (
        <ClimbStripe finishes={mine} code={code} city={city} team={team} past={past} />
      ) : (
        <Wide label="Every finish" background={deepPaint(team)} color={PAPER.white}>
          {broken ? <ErrorStrip /> : <LoadingStrips rows={6} className="opacity-25" />}
        </Wide>
      )}
      <ServedStripe careers={careers.data} finishes={mine} code={code} team={team} past={past} broken={broken} />

      <PageBody>
        <Against record={record} failed={matches.status === "error"} past={past} code={code} city={city} team={team} />
        <div
          className={`grid gap-3.5 md:gap-[22px] ${
            beside ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.13fr)]" : "grid-cols-[minmax(0,1fr)]"
          }`}
        >
          <Finals finals={played} ready={finals.size > 0} failed={matches.status === "error"} code={code} past={past} beside={beside} />
          <Leavers rows={leavers?.slice(0, beside ? 5 : 6) ?? null} failed={careers.status === "error"} code={code} city={city} team={team} />
        </div>
        <div className="grid gap-3.5 md:gap-[22px] lg:grid-cols-2">
          <TopBatters query={batters} careers={careers.data} code={code} />
          <TopBowlers query={bowlers} careers={careers.data} code={code} />
        </div>
        {mine && record && (
          <Folds>
            <Fold title="Every league finish" line={finishesLine(mine)}>
              <FinishTable finishes={mine} />
            </Fold>
            <Fold
              title="Grounds"
              line={`${plural(record.grounds[0].matches, "match", "matches")} ${atGround(record.grounds[0].venue)}`}
            >
              <Grounds rows={record.grounds} team={team} />
            </Fold>
          </Folds>
        )}
        <TeamDoors
          code={code}
          city={city}
          top={batters.data?.[0]}
          careers={careers.data}
          finishes={mine}
          final={played[played.length - 1]}
          matches={matches.data}
        />
      </PageBody>
    </>
  );
}

/* ── Wins, opponents and grounds, from the list of matches ─────────────── */

type Ground = { venue: string; matches: number };

type TeamRecord = { played: number; won: number; lost: number; rivals: Rival[]; grounds: Ground[] };

function recordOf(matches: MatchRow[], code: string): TeamRecord {
  const rivals = new Map<string, Rival>();
  const grounds = new Map<string, number>();
  const total = { played: 0, won: 0, lost: 0 };
  for (const m of matches) {
    const [a, b] = [codeOf(m.team_1), codeOf(m.team_2)];
    if (a !== code && b !== code) continue;
    const other = a === code ? b : a;
    const r = rivals.get(other) ?? {
      code: other,
      city: cityOf(other),
      played: 0,
      won: 0,
      lost: 0,
      past: franchiseByCode(other)?.isDefunct ?? false,
    };
    const won = m.winner != null && codeOf(m.winner) === code;
    const lost = m.winner != null && !won;
    for (const t of [r, total]) {
      t.played += 1;
      t.won += won ? 1 : 0;
      t.lost += lost ? 1 : 0;
    }
    rivals.set(other, r);
    if (m.venue) {
      const venue = canonicalVenue(m.venue);
      grounds.set(venue, (grounds.get(venue) ?? 0) + 1);
    }
  }
  return {
    ...total,
    rivals: [...rivals.values()],
    grounds: [...grounds]
      .map(([venue, n]) => ({ venue, matches: n }))
      .sort((x, y) => y.matches - x.matches || x.venue.localeCompare(y.venue)),
  };
}

/* ── Band ──────────────────────────────────────────────────────────────── */

function TeamHead({
  team,
  past,
  finishes,
  record,
}: {
  team: string;
  past: boolean;
  finishes: Finish[] | undefined;
  record: TeamRecord | null;
}) {
  const paint = teamBand(team);
  const light = paint.ink === PAPER.white;
  const titles = finishes ? titlesOf(finishes).length : 0;
  const waiting = <LoadingFigure width="2ch" />;
  const lostFinals = finishes?.filter((f) => f.outcome === "final").length;
  const word = titles === 0 ? (past ? "titles" : "titles yet") : titles === 1 ? "title" : "titles";

  return (
    <Band paint={paint} under={deepPaint(team)}>
      <div className="flex flex-wrap items-center gap-x-12 gap-y-[22px]">
        <div className="min-w-0 flex-[1_1_320px] md:flex-[1_1_560px]">
          <div className="flex items-center gap-3.5 md:gap-[26px]">
            <span className="md:hidden">
              <Disc team={team} size={84} />
            </span>
            <span className="hidden md:block">
              <Disc team={team} size={150} />
            </span>
            <h1
              className="font-display min-w-0 text-[clamp(32px,5.2vw,68px)] leading-[1.02]"
              style={light ? { textShadow: `.04em .04em 0 ${PAINT.ink}` } : undefined}
            >
              {team}
            </h1>
          </div>
          <p className="mt-3.5 text-[17px] leading-[1.35] font-bold md:text-xl">
            {finishes ? historyLine(finishes, past, sideNotes(finishes)) : <LoadingFigure width="14ch" />}
          </p>
        </div>
        <div className="flex items-end gap-3.5">
          {finishes ? (
            <>
              <Headline
                size={titles === 0 ? "clamp(92px, 12vw, 160px)" : "clamp(120px, 17vw, 220px)"}
                color={light ? PAINT.marigold : PAPER.white}
                shade={PAINT.ink}
                className="leading-[.85]!"
              >
                {titles === 0 ? "No" : titles}
              </Headline>
              <span className="font-display text-4xl leading-[1.2] md:text-[52px]">{word}</span>
            </>
          ) : (
            <span className="text-[120px] leading-none">{waiting}</span>
          )}
        </div>
      </div>
      <dl
        className="mt-[22px] grid grid-cols-3 gap-x-4 gap-y-3.5 border-t-[3px] pt-4 md:mt-[30px] md:grid-cols-5"
        style={{ borderColor: paint.ink } as CSSProperties}
      >
        <HeadFigure label={lostFinals === 1 ? "Final lost" : "Finals lost"} value={lostFinals} />
        <HeadFigure label="Matches" value={record && count(record.played)} />
        <HeadFigure label="Won" value={record && count(record.won)} />
        <HeadFigure label="Lost" value={record && count(record.lost)} />
        <HeadFigure label="Win rate" value={record && winRate(record.won, record.lost)} />
      </dl>
    </Band>
  );
}

function HeadFigure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-[15px] leading-tight font-bold md:text-[17px]">{label}</dt>
      <dd className="font-display text-[34px] leading-[1.1] md:text-[50px]">
        {value ?? <LoadingFigure width="2ch" />}
      </dd>
    </div>
  );
}

/* ── Full-width stripes ────────────────────────────────────────────────── */

function ClimbStripe({
  finishes,
  code,
  city,
  team,
  past,
}: {
  finishes: Finish[];
  code: string;
  city: string;
  team: string;
  past: boolean;
}) {
  const paint = deepPaint(team);
  const only = finishes.length === 1 ? finishes[0] : null;
  return (
    <Wide background={paint} color={PAPER.white} label={`Where ${city} finished`}>
      <SectionTitle className="max-w-[26ch]">{climbTitle(finishes, city, past, hasShortTitles(code))}</SectionTitle>
      {only ? (
        <Lede>
          {city} won {plural(only.won, "match", "matches")} and lost {only.lost} in {only.season}, and finished with{" "}
          {plural(only.points, "point")}.
        </Lede>
      ) : (
        <div className="mt-[18px]">
          <Climb finishes={finishes} city={city} paint={paint} />
        </div>
      )}
    </Wide>
  );
}

const ROWS = 16;

function servedFor(careers: Careers, code: string): Served[] {
  const out: Served[] = [];
  for (const [player, seasons] of careers) {
    // A stint with no matches is a substitute who only took a catch.
    const here = [...seasons.values()].filter((s) => s.code === code && s.matches > 0);
    if (here.length === 0) continue;
    out.push({
      player,
      seasons: here.map((s) => s.season).sort((a, b) => a - b),
      matches: here.reduce((a, s) => a + s.matches, 0),
    });
  }
  return out;
}

function ServedStripe({
  careers,
  finishes,
  code,
  team,
  past,
  broken,
}: {
  careers: Careers | null;
  finishes: Finish[] | undefined;
  code: string;
  team: string;
  past: boolean;
  broken: boolean;
}) {
  const { resolve } = usePlayerNames();
  const finishesAll = useFinishes().data;
  const served = useMemo(() => (careers ? servedFor(careers, code) : null), [careers, code]);
  if (broken) return null;
  if (!served || !finishes) {
    return (
      <Wide label="Longest-serving players">
        <LoadingStrips rows={8} />
      </Wide>
    );
  }
  if (finishes.length < 2) return null;

  const city = cityOf(code);
  const seasons = finishes.map((f) => f.season);
  const throughout = served.filter((p) => p.seasons.length === seasons.length);
  const longest = Math.max(...served.map((p) => p.seasons.length));
  const rows = longestServing(served, ROWS);
  const highlight = new Set(
    (throughout.length > 0 && throughout.length <= 5
      ? throughout
      : served.filter((p) => p.seasons.length === longest)
    ).map((p) => p.player),
  );
  if (highlight.size > 5) highlight.clear();

  // Only claim "no other team" after checking every team that began that year.
  const only = throughout.length === 1 ? throughout[0] : null;
  const sameStart = finishesAll
    ? [...finishesAll].filter(([c, f]) => c !== code && f[0].season === seasons[0])
    : [];
  const alone =
    only != null &&
    careers != null &&
    sameStart.length > 0 &&
    sameStart.every(([c, f]) => servedFor(careers, c).every((p) => p.seasons.length < f.length));

  return (
    <Wide label={`Longest-serving players for ${city}`}>
      <SectionTitle>
        {servedTitle({
          players: served,
          teamSeasons: seasons.length,
          city,
          past,
          latest: LATEST_SEASON,
          name: resolve,
        }) ?? "Longest-serving players"}
      </SectionTitle>
      <Lede>
        Each block is a season someone played for {city}.
        {only &&
          ` ${resolve(only.player)} has all ${numberWord(seasons.length)}${
            alone ? `, and no other team from ${seasons[0]} has anyone who can say that` : ""
          }.`}
      </Lede>
      <ServedGrid players={rows} seasons={seasons} highlight={highlight} team={team} />
    </Wide>
  );
}

/* ── Against every team ────────────────────────────────────────────────── */

function Against({
  record,
  failed,
  past,
  code,
  city,
  team,
}: {
  record: TeamRecord | null;
  failed: boolean;
  past: boolean;
  code: string;
  city: string;
  team: string;
}) {
  const name = "Against every team";
  const rivals = record ? rivalsByRecord(record.rivals) : null;
  const title = rivals ? rivalsTitle(rivals, city, past, hasShortTitles(code)) : null;
  return (
    <Sheet lead title={title ?? name} name={title ? name : undefined}>
      {failed ? (
        <ErrorStrip />
      ) : !rivals ? (
        <LoadingStrips rows={7} />
      ) : (
        <>
          <RivalList rows={rivals.main} team={team} />
          {rivals.few.length > 0 && (
            <>
              <h3 className="mt-6 mb-3 border-t border-hairline pt-4 text-[17px] font-extrabold">
                Fewer than {numberWord(rivals.limit!)} matches
              </h3>
              <RivalList rows={rivals.few} team={team} />
            </>
          )}
          <Note>Toughest opponents first. The dark line is 50%.</Note>
        </>
      )}
    </Sheet>
  );
}

function RivalList({ rows, team }: { rows: Rival[]; team: string }) {
  return (
    <ul className="grid gap-x-9 gap-y-3.5 lg:grid-cols-2">
      {rows.map((r) => (
        <li key={r.code}>
          <Link
            href={`/h2h?team1=${encodeURIComponent(team)}&team2=${encodeURIComponent(fullName(r.code))}`}
            className="link grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-x-2.5 hover:no-underline"
          >
            <TeamBadge team={fullName(r.code)} size={34} />
            <span className="min-w-0">
              <span className="block text-[15px] leading-tight font-bold">{fullName(r.code)}</span>
              <span aria-hidden className="relative mt-1 block h-3.5 bg-track">
                <span
                  className="animate-bar-x absolute inset-y-0 left-0 block"
                  style={{ width: `${(100 * r.won) / r.played}%`, background: kitMark(team) }}
                />
                <span className="absolute -inset-y-[3px] left-1/2 w-0.5 -translate-x-1/2 bg-ink" />
              </span>
            </span>
            <span className="min-w-[78px] text-right whitespace-nowrap">
              <span className="sr-only">won </span>
              <span className="font-display text-[26px] leading-none text-ink">{r.won}</span>{" "}
              <span className="text-[15px] font-bold text-quiet">of {r.played}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── Finals ────────────────────────────────────────────────────────────── */

function Finals({
  finals,
  ready,
  failed,
  code,
  past,
  beside,
}: {
  finals: FinalRow[];
  ready: boolean;
  failed: boolean;
  code: string;
  past: boolean;
  /** The sheet has another next to it. */
  beside: boolean;
}) {
  const won = (f: FinalRow) => f.winner != null && codeOf(f.winner) === code;
  const title = finalsTitle(finals.map(won), cityOf(code), past, hasShortTitles(code));
  return (
    <Sheet title={title ?? "Finals"} name={title ? "Finals" : undefined}>
      {failed ? (
        <ErrorStrip />
      ) : !ready ? (
        <LoadingStrips rows={4} />
      ) : finals.length === 0 ? (
        <EmptyLine>
          {past ? `${cityOf(code)} never reached a final.` : `${cityOf(code)} haven't reached a final yet.`}
        </EmptyLine>
      ) : (
        <>
          <ul
            className={`grid gap-2 ${beside || finals.length === 1 ? "" : "md:grid-cols-2"}`}
          >
            {[...finals].reverse().map((f) => {
              const other = codeOf(f.team_1) === code ? f.team_2 : f.team_1;
              const venue = venueCity(f.venue);
              return (
                <li key={f.season}>
                  <Link
                    href={matchHref(f)}
                    className={`grid grid-cols-[80px_46px_minmax(0,1fr)] items-center gap-3 px-3.5 py-3 hover:underline md:grid-cols-[104px_48px_minmax(0,1fr)] ${
                      won(f) ? "bg-marigold" : "bg-pale-light"
                    }`}
                  >
                    <span className="font-display text-[28px] leading-none md:text-4xl">{f.season}</span>
                    <Disc team={other} season={f.season} size={46} />
                    <span className="min-w-0">
                      <span className="block text-lg leading-[1.2] font-extrabold">
                        {won(f) ? "Beat" : "Lost to"} {cityOf(codeOf(other))}
                      </span>
                      <span className="block text-[15px] leading-[1.3] font-semibold md:text-sm md:leading-[1.3]">
                        {venueStadium(f.venue)}
                        {venue && `, ${venue}`}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Key
            items={[
              { label: "Won", color: PAINT.marigold },
              { label: "Lost", color: PAPER.light },
            ]}
          />
        </>
      )}
    </Sheet>
  );
}

/* ── Players who left ──────────────────────────────────────────────────── */

function Leavers({
  rows,
  failed,
  code,
  city,
  team,
}: {
  rows: Departure[] | null;
  failed: boolean;
  code: string;
  city: string;
  team: string;
}) {
  const { resolve } = usePlayerNames();
  const name = "Runs before and after leaving";
  const title = rows ? leaversTitle(rows[0], resolve, city, hasShortTitles(code)) : null;
  return (
    <Sheet title={title ?? name} name={title ? name : undefined}>
      {failed ? (
        <ErrorStrip />
      ) : !rows ? (
        <LoadingStrips rows={5} />
      ) : rows.length === 0 ? (
        <EmptyLine>Nobody has left {city} and made runs elsewhere.</EmptyLine>
      ) : (
        <>
          <BeforeAfter
            nameWidth="grid-cols-[128px_minmax(0,1fr)] md:grid-cols-[170px_minmax(0,1fr)]"
            rows={rows.map((p) => ({
              key: p.player,
              label: <PlayerLink name={p.player} />,
              before: p.before,
              after: p.after,
              color: kitMark(team),
            }))}
          />
          <BeforeAfterKey team={team} before={`Runs for ${city}`} after="Runs for others since leaving" />
        </>
      )}
    </Sheet>
  );
}

/* ── Most runs and most wickets ────────────────────────────────────────── */

function useLeaderTitle(
  rows: { player: string; value: number }[],
  careers: Careers | null,
  code: string,
  unit: "runs" | "wickets",
): string | null {
  const { short } = usePlayerNames();
  if (!careers) return null;
  return leaderTitle(
    rows.map((r) => ({ ...r, here: careers.get(r.player)?.get(LATEST_SEASON)?.code === code })),
    short,
    unit,
    franchiseByCode(code)?.isDefunct ?? false,
  );
}

type LeaderProps<T> = {
  query: DuckQueryState<T>;
  careers: Careers | null;
  code: string;
};

function TopBatters({ query, careers, code }: LeaderProps<BatRow>) {
  const phone = usePhone();
  const title = useLeaderTitle(
    (query.data ?? []).map((r) => ({ player: r.player, value: r.runs })),
    careers,
    code,
    "runs",
  );
  const columns: Column<BatRow>[] = [
    { key: "player", label: "Batter", width: "36%", cell: (r) => <strong><PlayerLink name={r.player} /></strong> },
    {
      key: "runs", label: "Runs", align: "right", sort: (r) => r.runs,
      cell: (r) => <strong className="text-[17px] font-extrabold">{count(r.runs)}</strong>,
    },
    { key: "innings", label: phone ? "Inns" : "Innings", align: "right", sort: (r) => r.innings, cell: (r) => r.innings },
    { key: "high", label: "High", hint: "Highest score", align: "right", sort: (r) => r.high, cell: (r) => r.high },
    { key: "average", label: phone ? "Ave" : "Average", align: "right", sort: (r) => r.average, cell: (r) => fixed(r.average) },
    {
      key: "rate", label: phone ? "Rate" : "Strike rate", hint: "Runs per 100 balls", align: "right",
      sort: (r) => r.strike_rate, cell: (r) => fixed(r.strike_rate),
    },
  ];
  return (
    <Sheet title={title ?? "Most runs"} name={title ? "Most runs" : undefined}>
      <QueryView query={query} empty="No runs recorded yet.">
        {(rows) => (
          <DataTable
            caption={`Most runs for ${cityOf(code)}`}
            rows={rows}
            columns={columns}
            rowKey={(r) => r.player}
            pin="player"
            defaultSort={{ key: "runs", direction: "desc" }}
          />
        )}
      </QueryView>
    </Sheet>
  );
}

function TopBowlers({ query, careers, code }: LeaderProps<BowlRow>) {
  const phone = usePhone();
  const title = useLeaderTitle(
    (query.data ?? []).map((r) => ({ player: r.player, value: r.wickets })),
    careers,
    code,
    "wickets",
  );
  const columns: Column<BowlRow>[] = [
    { key: "player", label: "Bowler", width: "38%", cell: (r) => <strong><PlayerLink name={r.player} /></strong> },
    {
      key: "wickets", label: phone ? "Wkts" : "Wickets", align: "right", sort: (r) => r.wickets,
      cell: (r) => <strong className="text-[17px] font-extrabold">{r.wickets}</strong>,
    },
    { key: "innings", label: "Innings", align: "right", sort: (r) => r.innings, cell: (r) => r.innings },
    {
      key: "average", label: "Average", hint: "Runs per wicket", align: "right", first: "asc",
      sort: (r) => r.average, cell: (r) => fixed(r.average),
    },
    {
      key: "economy", label: "Economy", hint: "Runs per over", align: "right", first: "asc",
      sort: (r) => r.economy, cell: (r) => fixed(r.economy, 2),
    },
  ];
  return (
    <Sheet title={title ?? "Most wickets"} name={title ? "Most wickets" : undefined}>
      <QueryView query={query} empty="No wickets recorded yet.">
        {(rows) => (
          <DataTable
            caption={`Most wickets for ${cityOf(code)}`}
            rows={rows}
            columns={columns}
            rowKey={(r) => r.player}
            pin="player"
            defaultSort={{ key: "wickets", direction: "desc" }}
          />
        )}
      </QueryView>
    </Sheet>
  );
}

/* ── Folded tables ─────────────────────────────────────────────────────── */

function FinishTable({ finishes }: { finishes: Finish[] }) {
  const columns: Column<Finish>[] = [
    {
      key: "season", label: "Season", width: "12%", sort: (f) => f.season,
      cell: (f) => <Link href={`/season/${f.season}/overview`} className="link font-extrabold">{f.season}</Link>,
    },
    {
      key: "finish", label: "Finish", width: "22%", first: "asc",
      sort: (f) => ({ champions: 0, final: 1, playoffs: 2, league: f.position })[f.outcome],
      cell: (f) =>
        f.outcome === "champions" ? (
          <Tag color="marigold">{finishLabel(f)}</Tag>
        ) : f.outcome === "final" ? (
          <Tag>{finishLabel(f)}</Tag>
        ) : (
          <span className={`whitespace-nowrap ${f.outcome === "playoffs" ? "font-bold" : ""}`}>{finishLabel(f)}</span>
        ),
    },
    { key: "played", label: "Played", align: "right", sort: (f) => f.played, cell: (f) => f.played },
    { key: "won", label: "Won", align: "right", sort: (f) => f.won, cell: (f) => f.won },
    { key: "lost", label: "Lost", align: "right", sort: (f) => f.lost, cell: (f) => f.lost },
    { key: "none", label: "No result", align: "right", sort: (f) => f.no_result, cell: (f) => f.no_result },
    { key: "points", label: "Points", align: "right", sort: (f) => f.points, cell: (f) => <strong>{f.points}</strong> },
    { key: "rate", label: "Net run rate", align: "right", sort: (f) => f.net_run_rate, cell: (f) => signed(f.net_run_rate) },
  ];
  return (
    <>
      <DataTable
        caption="Every league finish"
        rows={finishes}
        columns={columns}
        rowKey={(f) => f.season}
        pin="season"
        defaultSort={{ key: "season", direction: "desc" }}
        minWidth={560}
      />
      <Note>
        Points and run rate are from the league. The finish includes the playoffs. The win rate at the top leaves out
        ties and washouts.
      </Note>
    </>
  );
}

/** "Eden Gardens, Kolkata", or "Dubai Stadium", which already has the city. */
function groundIn(venue: string): string {
  const [ground, city] = [groundLabel(venue), venueCity(venue)];
  return !city || ground.includes(city) || ground.includes(",") ? ground : `${ground}, ${city}`;
}

function Grounds({ rows, team }: { rows: Ground[]; team: string }) {
  return (
    <div className="max-w-[760px]">
      <BarList
        nameWidth="minmax(0,220fr)"
        rows={rows.slice(0, 6).map((g) => ({
          key: g.venue,
          label: groundIn(g.venue),
          value: g.matches,
          figure: g.matches,
          color: kitMark(team),
        }))}
      />
      <Note>
        {rows.length > 6
          ? `Matches played at each ground. The other ${rows.length - 6} grounds had fewer.`
          : "Matches played at each ground."}
      </Note>
    </div>
  );
}

/* ── Where to go next ──────────────────────────────────────────────────── */

function TeamDoors({
  code,
  city,
  top,
  careers,
  finishes,
  final,
  matches,
}: {
  code: string;
  city: string;
  top: BatRow | undefined;
  careers: Careers | null;
  finishes: Finish[] | undefined;
  final: FinalRow | undefined;
  matches: MatchRow[] | null;
}) {
  const { resolve } = usePlayerNames();
  if (!top || !careers || !finishes) return null;
  const seasons = servedFor(careers, code).find((p) => p.player === top.player)?.seasons ?? [];
  const all = seasons.length === finishes.length && seasons.length > 1;
  const last = finishes[finishes.length - 1];
  const decider = final && matches?.find((m) => m.season === final.season && m.match_number === final.match_number);
  return (
    <Doors>
      <Door
        title={resolve(top.player)}
        line={
          all
            ? `${seasons.length === 2 ? "Both" : `All ${numberWord(seasons.length)}`} seasons with ${city}.`
            : `${numberWord(seasons.length, true)} ${seasons.length === 1 ? "season" : "seasons"} with ${city}.`
        }
        href={`/player/${encodeURIComponent(top.player)}`}
        background={PAINT.ink}
      />
      {final ? (
        <Door
          title={`The ${final.season} final`}
          line={(decider && finalLine(decider)) ?? `${describeResult(final)}.`}
          href={matchHref(final)}
          background={PAINT.marigold}
          color={PAINT.ink}
        />
      ) : (
        <Door
          title={`IPL ${last.season}`}
          line={`${city} won ${last.won} of ${last.played} league matches.`}
          href={`/season/${last.season}/overview`}
          background={PAINT.marigold}
          color={PAINT.ink}
        />
      )}
      <Door
        title={`All ${numberWord(FRANCHISES.length)} teams`}
        line="How every team has finished since 2008."
        href="/teams"
        background={PAINT.teal}
      />
    </Doors>
  );
}
