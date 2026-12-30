"use client";

import { useMemo } from "react";
import { DismissalBar } from "@/components/charts/dismissal-bar";
import { CareerChart, type CareerBar } from "@/components/charts/career-chart";
import { RadarChart } from "@/components/charts/radar-chart";
import {
  ColumnChart, DataTable, EmptyLine, ErrorStrip, Fold, Key, Lede, LoadingStrips, Note, ScoreBoard,
  SectionTitle, Sheet, StatTile, Wide, type Column,
} from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { bestOn, deepPaint } from "@/app/players/paint";
import { count, fixed, formatDate, listWords, numberWord, plural, timesWord } from "@/lib/format";
import { CHART, PAINT, kitMark } from "@/lib/palette";
import { teamCity, teamShort } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useLine } from "@/lib/use-line";
import { usePhone } from "@/lib/use-phone";
import { groundToday } from "@/lib/venues";
import {
  axesTitle, bestYear, bowlersTitle, caseFacts, groundTitle, inningsWord, missingScores, NEVER_MADE_INNINGS,
  overCountTitle, overRateFinding, overWord, runsSeasonFinding, shareLine, watchingWords,
  type CaseFact, type OverPoint, type RivalRow,
} from "./findings";
import { sentence } from "./grounds";
import { duller, OverBars } from "./over-bars";
import {
  CHAMPIONS_SQL, exchangesSql, exitsSql, HANDS_SQL, OVER_RATES_SQL, scoreHoldersSql, topSeasonsSql, watchingSql,
  type Exchange, type Exit, type Hands, type OverRate, type SeasonRank, type Watching,
} from "./player-data";
import {
  batFigures, batSeasons, battingAxes, everyYear, franchiseName, groupBy, handsMap, isOut, keep, strikeRate, tally,
  type BatFigures, type SeasonOf,
} from "./player-stats";
import {
  CareerBlock, GroundBars, matchupHref, matchupLists, Matchups, Part, Rivals, SplitBar, type Matchup,
} from "./shared";
import { didNot, type Subject } from "./subject";

const FEW_SEASONS = 3;

/* ── Runs, season by season ────────────────────────────────────────────── */

/**
 * The page's picture for a batter: a bar for every season. With a single
 * season chosen, or only a couple played, it's a bar for every innings.
 */
export function RunsStripe({ subject: s }: { subject: Subject }) {
  const top = useDuckQuery<SeasonRank>(topSeasonsSql("runs"));
  const champions = useDuckQuery<{ season: number; team: string }>(CHAMPIONS_SQL);
  const seasons = useMemo(() => batSeasons(s.innings, s.stints), [s.innings, s.stints]);
  const paint = deepPaint(s.team);
  const bySeason = seasons.length >= FEW_SEASONS;
  if (!bySeason && s.innings.length < 2) return null;

  const years = seasons.map((x) => ({ season: x.season, total: x.figures.runs }));
  const titles = champions.status === "success" ? champions.data : [];
  const wonTitle = (x: SeasonOf<BatFigures>) =>
    titles.some((t) => t.season === x.season && franchiseName(t.team) === franchiseName(x.team));
  const won = seasons.filter(wonTitle);
  const teams = [...new Set(seasons.map((x) => franchiseName(x.team)))];

  let title: string;
  let line: string;
  let bars: CareerBar[];
  if (bySeason) {
    const found = runsSeasonFinding(
      years, top.status === "success" && !s.filter.team ? top.data : null, s.who, s.names, s.resolve,
    );
    title = found.title;
    line =
      found.line +
      (won.length === 0
        ? ""
        : teams.length === 1
          ? ` Yellow dots are the years ${teamCity(teams[0])} won the title.`
          : " A yellow dot means their team won the title that year.");
    bars = everyYear(seasons).map(({ year, x }) => ({
      key: String(year),
      label: String(year),
      short: String(year % 100).padStart(2, "0"),
      value: x?.figures.runs ?? 0,
      figure: x ? undefined : "–",
      team: teams.length > 1 ? x?.team : undefined,
      season: year,
      dot: x != null && wonTitle(x),
      tip: x
        ? {
            title: `${year}, ${teamCity(x.team)}`,
            body: `${inningsWord(x.figures.innings)}, average ${fixed(x.figures.average)}, strike rate ${fixed(x.figures.rate)}`,
          }
        : { title: year, body: didNot("bat", s) },
    }));
  } else {
    const high = [...s.innings].sort((a, b) => b.runs - a.runs)[0];
    title = high.runs > 0 ? `${high.runs} against ${teamCity(high.against)}` : "Every innings";
    line =
      `${s.filtered ? "Every innings" : `All ${numberWord(s.innings.length)} innings`}${s.scope}, in order. ` +
      "A star means they weren't out.";
    bars = s.innings.map((i, n) => ({
      key: `${i.season}-${i.match_number}`,
      label: teamShort(i.against),
      short: String(n + 1),
      value: i.runs,
      figure: `${i.runs}${isOut(i) ? "" : "*"}`,
      team: i.against,
      season: i.season,
      tip: { title: `${teamCity(i.against)}, ${formatDate(i.date)}`, body: `Off ${plural(i.balls, "ball")}` },
    }));
  }
  return (
    <Wide background={paint.background} color={paint.ink} label="Runs by season">
      <SectionTitle>{title}</SectionTitle>
      <Lede>{line}</Lede>
      <div className="mt-[18px]">
        <CareerChart bars={bars} paint={paint} label={bySeason ? "Runs in each season" : "Runs in each innings"} />
      </div>
    </Wide>
  );
}

/* ── Every score made ──────────────────────────────────────────────────── */

const BOARD_INNINGS = 20;

export function ScoresStripe({ subject: s }: { subject: Subject }) {
  const phone = usePhone();
  const written = useLine("Never made", s.names[0]);
  const common = useLine("Most common score", s.names[0]);
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const i of s.innings) m.set(i.runs, (m.get(i.runs) ?? 0) + 1);
    return m;
  }, [s.innings]);
  const high = Math.max(0, ...counts.keys());
  const missing = missingScores(counts, high);
  const never = s.innings.length >= NEVER_MADE_INNINGS && missing.length > 0 ? missing[0] : null;
  const holders = useDuckQuery<{ player: string; times: number }>(scoreHoldersSql(never ?? -1));
  if (s.innings.length < BOARD_INNINGS || high < 10) return null;

  const had = s.who.active && !s.filtered ? "has never made" : "never made";
  const first = missing.slice(0, 3);
  const line =
    !s.filtered && written && never != null
      ? written
      : first.length > 0
        ? `There's no ${listWords(first.map(String), "or")} in these ${s.innings.length} innings.`
        : `Every score up to ${high} has come up at least once.`;
  const most = Math.max(...counts.values());
  const modes = [...counts].filter(([, n]) => n === most).map(([r]) => r).sort((a, b) => a - b);
  const usual =
    !s.filtered && common
      ? common
      : most > 1 && modes.length === 1
        ? `The most common is ${modes[0]}, ${timesWord(most)}.`
        : most > 1 && modes.length <= 3
          ? `The most common are ${listWords(modes.map(String))}, ${timesWord(most)} each.`
          : null;
  const holder = holders.status === "success" && holders.data[0]?.times > 1 ? holders.data : null;
  const level = holder?.filter((h) => h.times === holder[0].times) ?? [];
  return (
    <Wide label="Every score made">
      <SectionTitle>
        {never != null ? sentence(`${s.who.short} ${had} ${never}`) : `Every score from 0 to ${high}`}
      </SectionTitle>
      <Lede>
        {line} Darker squares are scores that have come up more often, and the dashed ones{" "}
        {s.who.active && !s.filtered ? "haven't happened yet" : "never happened"}.
      </Lede>
      <div className="mt-[18px]">
        <ScoreBoard
          counts={counts}
          to={high}
          columns={19}
          outlined={high}
          height={phone ? 32 : 40}
          label={`${line} The highest is ${high}.`}
        />
      </div>
      <p className="mt-3.5 text-[17px] font-bold">
        {usual}
        {never != null && level.length > 0 && level.length < 3 && (
          <>
            {" "}
            {level.map((h, i) => (
              <span key={h.player}>
                {i > 0 && " and "}
                <PlayerLink name={h.player}>{s.resolve(h.player)}</PlayerLink>
              </span>
            ))}{" "}
            {level.length === 1 ? "has" : "have each"} made {never} {timesWord(level[0].times)}.
          </>
        )}
      </p>
    </Wide>
  );
}

/* ── Ball by ball ──────────────────────────────────────────────────────── */

type Rates = { over: number; runs: number; balls: number; boundaries: number; dots: number };

/** Everyone's figures by over, in the seasons this player is being judged on. */
function ratesIn(rows: readonly OverRate[], seasons: ReadonlySet<number>): Rates[] {
  const by = new Map<number, Rates>();
  for (const r of rows) {
    if (!seasons.has(r.season)) continue;
    const o = by.get(r.over) ?? { over: r.over, runs: 0, balls: 0, boundaries: 0, dots: 0 };
    o.runs += r.runs;
    o.balls += r.balls;
    o.boundaries += r.boundaries;
    o.dots += r.dots;
    by.set(r.over, o);
  }
  return [...by.values()];
}

function useFaced(s: Subject) {
  const query = useDuckQuery<Exchange>(exchangesSql(s.names, "batter"));
  const hands = useDuckQuery<Hands>(HANDS_SQL);
  const rows = useMemo(() => (query.status === "success" ? keep(query.data, s.filter) : []), [query, s.filter]);
  const status = query.status !== "success" ? query.status : hands.status;
  const map = useMemo(() => handsMap(hands.status === "success" ? hands.data : []), [hands]);
  return { rows, hands: map, status };
}

const rivalsOf = (rows: readonly Exchange[]): RivalRow[] =>
  groupBy(rows, (r) => r.rival)
    .map(({ key, t }) => ({ raw: key, runs: t.runs, balls: t.faced, outs: t.outs }))
    .filter((r) => r.outs >= 2)
    .sort((a, b) => b.outs - a.outs || a.balls - b.balls)
    .slice(0, 6);

/** The rival worth a page of its own: out often, over the most balls. */
export function mainRival(rows: readonly RivalRow[]): RivalRow | null {
  return [...rows].sort((a, b) => b.balls - a.balls)[0] ?? null;
}

export function useBowlersFaced(s: Subject): RivalRow[] {
  const { rows } = useFaced(s);
  return useMemo(() => rivalsOf(rows), [rows]);
}

export function BattingBody({ subject: s }: { subject: Subject }) {
  const faced = useFaced(s);
  const rates = useDuckQuery<OverRate>(OVER_RATES_SQL);
  const watch = useDuckQuery<Watching>(watchingSql(s.names));
  const chasing = useLine("Average when chasing", s.names[0]);
  const seasons = useMemo(() => new Set(s.innings.map((i) => i.season)), [s.innings]);
  const league = useMemo(() => ratesIn(rates.status === "success" ? rates.data : [], seasons), [rates, seasons]);
  const rivals = useMemo(() => rivalsOf(faced.rows), [faced.rows]);

  if (faced.status === "error" || rates.status === "error") return <ErrorStrip />;
  if (faced.status === "loading" || rates.status === "loading") {
    return <LoadingStrips rows={12} className="bg-white p-5" />;
  }
  if (faced.rows.length === 0) return null;

  const all = tally(faced.rows);
  const gate = s.filter.year != null ? 6 : 12;
  const byOver = groupBy(faced.rows, (r) => r.over);
  const hidden = byOver.some((o) => o.t.faced > 0 && o.t.faced < gate);
  const points: OverPoint[] = byOver
    .filter((o) => o.t.faced >= gate)
    .flatMap((o) => {
      const l = league.find((x) => x.over === o.key);
      return l ? [{ over: o.key, value: strikeRate(o.t)!, average: (100 * l.runs) / l.balls, balls: o.t.faced }] : [];
    })
    .sort((a, b) => a.over - b.over);
  const finding = overRateFinding(points);
  const counted = overCountTitle(points);
  const mark = kitMark(s.team);

  // The average is weighted by when this player faced their balls, so an
  // opener isn't compared with finishers.
  const weigh = (of: (r: Rates) => number) => {
    let expected = 0;
    for (const o of groupBy(faced.rows, (r) => r.over)) {
      const l = league.find((x) => x.over === o.key);
      if (l) expected += (o.t.faced * of(l)) / l.balls;
    }
    return expected / Math.max(1, all.faced);
  };
  const enough = all.faced >= 200;
  const nemesis = rivals[0];
  const facts = caseFacts({
    innings: s.innings,
    over: finding,
    boundary: enough ? { own: (all.fours + all.sixes) / all.faced, average: weigh((l) => l.boundaries) } : null,
    dots: enough ? { own: all.dots / all.faced, average: weigh((l) => l.dots) } : null,
    nemesis: nemesis ? { name: s.resolve(nemesis.raw), outs: nemesis.outs, balls: nemesis.balls } : null,
    chasingLine: s.filtered ? null : chasing,
  });
  const watched = watch.status === "success" && !s.filtered ? (watch.data[0] ?? null) : null;
  const words = watchingWords(watched);
  return (
    <>
      {points.length >= 4 && (
        <Sheet lead title={finding?.title ?? counted ?? "Strike rate in each over"} name={finding || counted ? "Strike rate in each over" : undefined}>
          <OverBars
            points={points}
            color={mark}
            better="high"
            named={finding ? [finding.slow.over, finding.quick.over] : []}
            digits={0}
            label={`Strike rate for ${s.who.short} in each over, against all batters`}
            tip={(p) => `Off ${plural(p.balls, "ball")}. The average is ${p.average.toFixed(0)}.`}
          />
          <Key
            items={[
              ...(points.some((p) => p.value >= p.average)
                ? [{ label: `${sentence(s.who.short)}, faster than average`, color: mark }]
                : []),
              ...(points.some((p) => p.value < p.average)
                ? [{ label: `${sentence(s.who.short)}, slower than average`, color: duller(mark) }]
                : []),
              { label: "All batters in that over", color: PAINT.ink },
            ]}
          />
          {(finding || hidden) && (
            <Note>
              {finding &&
                `${sentence(s.who.short)} ${s.who.active ? "has faced" : "faced"} ${finding.slow.balls} balls in the ${overWord(finding.slow.over)} over and ${finding.quick.balls} in the ${overWord(finding.quick.over)}. `}
              {hidden && `Overs with fewer than ${gate} balls don't get a bar.`}
            </Note>
          )}
        </Sheet>
      )}

      {facts && (
        <div className="grid gap-3.5 md:grid-cols-2 md:gap-[22px]">
          <Case title="The case for" facts={facts.pro} background={PAINT.teal} />
          <Case title="The case against" facts={facts.con} background={PAINT.ink} />
        </div>
      )}

      {(rivals.length > 0 || words) && (
        <div className={`grid gap-3.5 md:gap-[22px] ${rivals.length > 0 && words ? "lg:grid-cols-[1.2fr_1fr]" : ""}`}>
          {rivals.length > 0 && (
            <Rivals
              title={bowlersTitle(rivals, s.who, s.short)}
              rows={rivals}
              teams={s.rivalTeams}
              hrefOf={(bowler) => matchupHref(s.names[0], bowler)}
              resolve={s.resolve}
            />
          )}
          {words && watched && (
            <section className="flex flex-col justify-center bg-marigold px-4 pt-5 pb-[22px] md:px-7 md:py-[26px]">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { n: watched.striking, text: "balls on strike", color: PAINT.ink },
                  { n: watched.watching, text: "balls at the non-striker's end", color: PAINT.red },
                ].map((b) => (
                  <p key={b.text} className="min-w-0 text-[17px] leading-[1.4] font-bold">
                    <span className="font-display block text-[46px] leading-none font-normal md:text-[62px]" style={{ color: b.color }}>
                      {count(b.n)}
                    </span>
                    {b.text}
                  </p>
                ))}
              </div>
              <h2 className="font-display pt-[18px] text-[30px] leading-[1.06] text-balance md:text-[40px]">{words.title}</h2>
              <p className="mt-2 text-lg leading-[1.35] font-bold">{words.line}</p>
            </section>
          )}
        </div>
      )}

      <div className={`grid gap-3.5 md:gap-[22px] ${skillShown(faced.rows, "bat") ? "lg:grid-cols-2" : ""}`}>
        <BattingSkill rows={faced.rows} hands={faced.hands} subject={s} />
        <RunGrounds rows={faced.rows} subject={s} />
      </div>
    </>
  );
}

function Case({ title, facts, background }: { title: string; facts: CaseFact[]; background: string }) {
  return (
    <section className="on-dark px-4 pt-[18px] pb-5 text-white md:px-7 md:pt-6 md:pb-[26px]" style={{ background }}>
      <h2 className="font-display text-[28px] leading-[1.1] md:text-[36px]">{title}</h2>
      <dl className="mt-3">
        {facts.map((f) => (
          <div key={f.text} className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3.5 border-t-2 border-white/35 py-[11px] md:grid-cols-[150px_minmax(0,1fr)]">
            <dt className="font-display text-[34px] leading-none text-glow md:text-[46px]">{f.value}</dt>
            <dd className="text-base leading-[1.3] font-bold md:text-lg">{f.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── Skill and grounds ─────────────────────────────────────────────────── */

/** The edge of the skill chart, moved out for anyone faster. */
const FASTEST = 200;

/** Balls needed before a corner counts: 30, less for short careers and single seasons. */
export function axisGate(total: number, oneSeason: boolean): number {
  return Math.min(oneSeason ? 12 : 30, Math.max(6, Math.round(total * 0.15)));
}

/** Too short a career has nothing to show around a circle. */
export function skillShown(rows: readonly Exchange[], side: "bat" | "bowl"): boolean {
  const t = tally(rows);
  return (side === "bat" ? t.faced : t.legal) >= 30;
}

/** "All spin" is "Spin", and phones say "Left pace" for left-arm pace. */
export function axisNames(label: string): { label: string; short: string } {
  const full = label.replace(/^All (\w)/, (m, first: string) => first.toUpperCase());
  return { label: full, short: full.replace(/-arm|-handers/, "") };
}

function BattingSkill({
  rows, hands, subject: s, inside,
}: {
  rows: readonly Exchange[]; hands: ReturnType<typeof handsMap>; subject: Subject; inside?: boolean;
}) {
  const axes = battingAxes(rows, hands);
  const gate = axisGate(tally(rows).faced, s.filter.year != null);
  const rated = axes.flatMap((axis) => (axis.t.faced >= gate ? [{ axis, value: strikeRate(axis.t)! }] : []));
  if (!skillShown(rows, "bat") || rated.length < 3) return null;
  const edge = Math.max(FASTEST, ...rated.map((r) => r.value));
  return (
    <Part inside={inside} title={axesTitle(rated, 10, 0, "high")} name="Batting skill profile">
      <RadarChart
        color={kitMark(s.team)}
        label={`Strike rate for ${s.who.short} by type of bowling and phase`}
        axes={axes.map((a) => {
          const rate = a.t.faced >= gate ? strikeRate(a.t) : null;
          return {
            key: a.key,
            ...axisNames(a.label),
            value: rate == null ? null : rate / edge,
            figure: rate == null ? "too few" : rate.toFixed(0),
            hint: plural(a.t.faced, "ball"),
          };
        })}
      />
      <Note>
        Strike rate against each type of bowling and in each phase. Further from the centre is faster.
      </Note>
    </Part>
  );
}

function RunGrounds({ rows, subject: s, inside }: { rows: readonly Exchange[]; subject: Subject; inside?: boolean }) {
  const grounds = groupBy(rows, (r) => groundToday(r.venue))
    .filter((g) => g.t.runs > 0)
    .sort((a, b) => b.t.runs - a.t.runs)
    .slice(0, 6);
  if (grounds.length === 0) return null;
  return (
    <Part inside={inside} title={groundTitle(grounds[0].key, grounds[0].t.runs, "runs")} name="Where the runs come">
      <GroundBars
        color={kitMark(s.team)}
        figure={count}
        rows={grounds.map((g) => ({ venue: g.key, value: g.t.runs }))}
      />
    </Part>
  );
}

/* ── Folded tables ─────────────────────────────────────────────────────── */

type BatRow = SeasonOf<BatFigures>;

function seasonColumns(): Column<BatRow>[] {
  const figure = (key: string, label: string, of: (f: BatFigures) => number | null, text?: (f: BatFigures) => string, hint?: string): Column<BatRow> => ({
    key, label, hint, align: "right", sort: (r) => of(r.figures),
    cell: (r) => (text ? text(r.figures) : count(of(r.figures))),
  });
  return [
    { key: "season", label: "Year", sort: (r) => r.season, cell: (r) => r.season },
    figure("matches", "Matches", (f) => f.matches, undefined, "Matches they played in"),
    figure("innings", "Innings", (f) => f.innings),
    figure("notOut", "Not out", (f) => f.notOut),
    {
      key: "runs", label: "Runs", align: "right", sort: (r) => r.figures.runs,
      cell: (r) => <strong className="font-extrabold">{count(r.figures.runs)}</strong>,
    },
    figure("high", "High", (f) => f.high, (f) => `${f.high}${f.highNotOut ? "*" : ""}`, "A star means not out"),
    figure("average", "Average", (f) => f.average, (f) => fixed(f.average)),
    figure("balls", "Balls", (f) => f.balls),
    figure("rate", "Strike rate", (f) => f.rate, (f) => fixed(f.rate)),
    figure("hundreds", "100s", (f) => f.hundreds),
    figure("fifties", "50s", (f) => f.fifties),
    figure("fours", "Fours", (f) => f.fours),
    figure("sixes", "Sixes", (f) => f.sixes),
  ];
}

function SeasonTable({ rows }: { rows: BatRow[] }) {
  return (
    <DataTable
      rows={[...rows].reverse()}
      columns={seasonColumns()}
      dense
      rowKey={(r) => r.season}
      caption="Batting in every season"
      pin="season"
      minWidth={760}
    />
  );
}

function CareerFigures({ subject: s }: { subject: Subject }) {
  const caps = useDuckQuery<{ season: number; batter: string }>(
    `SELECT CAST(season AS BIGINT) AS season, batter FROM orange_cap_winners ORDER BY season`,
  );
  const f = batFigures(s.innings);
  const won =
    caps.status === "success"
      ? caps.data.filter((c) => s.names.includes(c.batter) && s.innings.some((i) => i.season === c.season))
      : [];
  const seasons = batSeasons(s.innings, s.stints);
  const best = bestYear(seasons.map((x) => ({ season: x.season, total: x.figures.runs })));
  // Counts matches where they neither batted nor bowled, like the top of the page.
  const inScope = keep(s.stints, s.filter);
  const matches = inScope.reduce((n, x) => n + x.matches, 0);
  const years = new Set(inScope.map((x) => x.season)).size;
  return (
    <CareerBlock
      total={count(f.runs)}
      sub={`${f.runs === 1 ? "run" : "runs"} in ${plural(matches, "match", "matches")} ${
        years === 1 ? `in ${inScope[0].season}` : `over ${years} seasons`
      }`}
      main={[
        { label: "Average", value: fixed(f.average), sub: plural(f.balls, "ball") },
        { label: "Strike rate", value: fixed(f.rate), sub: `${plural(f.innings, "innings", "innings")}, ${f.outs} out` },
        { label: "High score", value: f.high, sub: best && best.total > 0 ? `Best season ${best.season}` : undefined },
      ]}
      more={[
        { label: "Fifties, hundreds", value: `${f.fifties}, ${f.hundreds}` },
        { label: "Fours, sixes", value: `${f.fours}, ${f.sixes}` },
        {
          label: "Orange Caps", value: won.length,
          sub: won.length > 0 ? listWords(won.map((c) => String(c.season))) : undefined,
        },
      ]}
    />
  );
}

function matchupsOf(rows: readonly Exchange[]): Matchup[] {
  return groupBy(rows, (r) => r.rival)
    .filter((g) => g.t.faced >= 6)
    .map(({ key, t }) => ({ raw: key, balls: t.faced, runs: t.runs, outs: t.outs, rate: strikeRate(t) }));
}

function WaysOut({ subject: s }: { subject: Subject }) {
  const exits = useDuckQuery<Exit>(exitsSql(s.names));
  if (exits.status === "loading") return <LoadingStrips rows={4} />;
  if (exits.status === "error") return <ErrorStrip />;
  const rows = waysOf(exits.data, s);
  if (rows.length === 0) return <EmptyLine>They haven&apos;t been out{s.scope}.</EmptyLine>;
  return (
    <>
      <DismissalBar rows={rows} color={kitMark(s.team)} />
      <Note>{waysNote(rows, s.filtered ? "dismissal" : "career dismissal")}</Note>
    </>
  );
}

/** "231 career dismissals, 68% caught." */
export function waysNote(rows: readonly { kind: string; n: number }[], what: string): string {
  const total = rows.reduce((n, r) => n + r.n, 0);
  return `${plural(total, what)}, ${Math.round((100 * rows[0].n) / total)}% ${rows[0].kind === "LBW" ? "LBW" : rows[0].kind.toLowerCase()}.`;
}

/** "Caught and bowled", with LBW in capitals. */
export const wayCalled = (kind: string) => (kind === "lbw" ? "LBW" : sentence(kind));

function waysOf(exits: readonly Exit[], s: Subject) {
  const by = new Map<string, number>();
  for (const e of keep(exits, s.filter)) by.set(e.kind, (by.get(e.kind) ?? 0) + e.n);
  return [...by]
    .map(([kind, n]) => ({ kind: wayCalled(kind), n }))
    .sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
}

function Boundaries({ f }: { f: BatFigures }) {
  const fours = Math.round((100 * f.fours) / (f.fours + f.sixes));
  return (
    <div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-4">
        <StatTile label="Fours" value={count(f.fours)} size={44} />
        <StatTile label="Sixes" value={count(f.sixes)} size={44} />
      </div>
      <SplitBar share={fours} left="Fours" right="Sixes" colors={[CHART.teal, PAINT.marigold]} />
    </div>
  );
}

/** The folds under a batter's page. */
export function BattingFolds({ subject: s }: { subject: Subject }) {
  const faced = useFaced(s);
  const exits = useDuckQuery<Exit>(exitsSql(s.names));
  const f = batFigures(s.innings);
  const seasons = batSeasons(s.innings, s.stints);
  const ways = exits.status === "success" ? waysOf(exits.data, s) : [];
  const matchups = matchupsOf(faced.rows);
  if (s.innings.length === 0) return null;
  return (
    <>
      <Fold
        title="Career figures"
        line={[
          f.average != null && `${fixed(f.average)} average`,
          f.rate != null && `${fixed(f.rate)} strike rate`,
          f.fifties > 0 && plural(f.fifties, "fifty", "fifties"),
        ].filter(Boolean).join(", ")}
      >
        <CareerFigures subject={s} />
      </Fold>
      <Fold
        title="Every batting season"
        line={seasons.length === 1 ? `just ${seasons[0].season}` : `all ${numberWord(seasons.length)}, with averages and strike rates`}
      >
        <SeasonTable rows={seasons} />
      </Fold>
      {matchupLists(matchups, true, s.filter.year != null).length > 0 && (
        <Fold title="Every bowler" line="best and worst strike rates, and most wickets">
          <Matchups
            rows={matchups}
            as="batter"
            oneSeason={s.filter.year != null}
            resolve={s.resolve}
            hrefOf={(bowler) => matchupHref(s.names[0], bowler)}
          />
        </Fold>
      )}
      {ways.length > 0 && (
        <Fold title="Ways out" line={shareLine(ways)}>
          <WaysOut subject={s} />
        </Fold>
      )}
      {f.fours + f.sixes > 0 && (
        <Fold title="Boundaries" line={`${plural(f.fours, "four")}, ${plural(f.sixes, "six", "sixes")}`}>
          <Boundaries f={f} />
        </Fold>
      )}
    </>
  );
}

/** All of a bowler's batting, in one fold. */
export function BattingInOneFold({ subject: s }: { subject: Subject }) {
  const faced = useFaced(s);
  if (s.innings.length === 0) return null;
  const f = batFigures(s.innings);
  const seasons = batSeasons(s.innings, s.stints);
  const matchups = matchupsOf(faced.rows);
  const best = bestYear(seasons.map((x) => ({ season: x.season, total: x.figures.runs })));
  return (
    <Fold title="Batting" line={`${plural(f.runs, "run")} in ${inningsWord(f.innings)}, high score ${f.high}`}>
      <div className="grid gap-4">
        <Part inside title={null} name="Batting, career"><CareerFigures subject={s} /></Part>
        <Part inside title={null} name="Batting by season"><SeasonTable rows={seasons} /></Part>
        <Part inside title={null} name="Ways out"><WaysOut subject={s} /></Part>
        {seasons.length >= FEW_SEASONS && best && best.total > 0 && (
          <Part inside title={null} name="Runs by season">
            <div className="max-w-[760px]">
              <ColumnChart
                height={200}
                label="Runs in each season"
                data={everyYear(seasons).map(({ year, x }) => ({
                  key: year,
                  label: String(year % 100).padStart(2, "0"),
                  value: x?.figures.runs ?? 0,
                  color: x?.figures.runs === best.total ? bestOn(x.team) : kitMark(x?.team),
                  named: x?.figures.runs === best.total,
                  tip: x
                    ? { title: `${year}, ${teamCity(x.team)}`, figure: x.figures.runs, body: inningsWord(x.figures.innings) }
                    : { title: year, body: didNot("bat", s) },
                }))}
              />
            </div>
          </Part>
        )}
        {faced.status === "loading" && <LoadingStrips rows={5} />}
        {faced.status === "error" && <ErrorStrip />}
        {faced.status === "success" && (skillShown(faced.rows, "bat") || f.runs > 0) && (
          <div className={`grid gap-x-8 gap-y-4 ${skillShown(faced.rows, "bat") && f.runs > 0 ? "lg:grid-cols-2" : ""}`}>
            <BattingSkill rows={faced.rows} hands={faced.hands} subject={s} inside />
            <RunGrounds rows={faced.rows} subject={s} inside />
          </div>
        )}
        {matchupLists(matchups, true, s.filter.year != null).length > 0 && (
          <Part inside title={null} name="Against bowlers">
            <Matchups
              rows={matchups}
              as="batter"
              oneSeason={s.filter.year != null}
              resolve={s.resolve}
              hrefOf={(bowler) => matchupHref(s.names[0], bowler)}
            />
          </Part>
        )}
        {f.fours + f.sixes > 0 && (
          <Part inside title={null} name="Boundaries"><Boundaries f={f} /></Part>
        )}
      </div>
    </Fold>
  );
}
