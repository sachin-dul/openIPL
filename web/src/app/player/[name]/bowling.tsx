"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { DismissalBar } from "@/components/charts/dismissal-bar";
import { RadarChart } from "@/components/charts/radar-chart";
import { useWidth } from "@/components/charts/use-width";
import {
  ColumnChart, DataTable, ErrorStrip, Fold, Lede, LoadingStrips, Note, SectionTitle, StatTile, TipBox, Wide,
  type Column,
} from "@/components/poster";
import { bestOn, deepPaint, doorPaint, type DeepPaint } from "@/app/players/paint";
import { ballsToOvers, count, fixed, formatDate, numberWord, ordinal, plural } from "@/lib/format";
import { BALL, PAINT, PAPER, kitMark } from "@/lib/palette";
import { LATEST_SEASON } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useLine } from "@/lib/use-line";
import { usePhone } from "@/lib/use-phone";
import { groundToday } from "@/lib/venues";
import { axisGate, axisNames, skillShown, wayCalled, waysNote } from "./batting";
import {
  battersTitle, bestYear, groundTitle, milestoneWords, shareLine, wicketOverTitle, wicketSeasonTitle,
  type RivalRow,
} from "./findings";
import {
  exchangesSql, HANDS_SQL, wicketsSql, type Exchange, type Hands, type Wicket,
} from "./player-data";
import {
  bowlFigures, bowlingAxes, bowlSeasons, economyOf, everyYear, groupBy, handsMap, keep, tally,
  type BowlFigures, type SeasonOf,
} from "./player-stats";
import {
  CareerBlock, GroundBars, matchupHref, matchupLists, Matchups, Part, Rivals, SplitBar, type Matchup,
} from "./shared";
import { didNot, type Subject } from "./subject";

function useBowled(s: Subject) {
  const query = useDuckQuery<Exchange>(exchangesSql(s.names, "bowler"));
  const hands = useDuckQuery<Hands>(HANDS_SQL);
  const rows = useMemo(() => (query.status === "success" ? keep(query.data, s.filter) : []), [query, s.filter]);
  const status = query.status !== "success" ? query.status : hands.status;
  const map = useMemo(() => handsMap(hands.status === "success" ? hands.data : []), [hands]);
  return { rows, hands: map, status };
}

function useWickets(s: Subject) {
  const query = useDuckQuery<Wicket>(wicketsSql(s.names));
  const rows = useMemo(() => (query.status === "success" ? keep(query.data, s.filter) : []), [query, s.filter]);
  return { rows, all: query.status === "success" ? query.data : [], status: query.status };
}

/* ── Wickets stacked over each over ────────────────────────────────────── */

type OverCount = { over: number; wickets: number; balls: number };

/** The page's picture for a bowler: one ball for every wicket, over by over. */
export function WicketStripe({ subject: s }: { subject: Subject }) {
  const written = useLine("Wickets by over", s.names[0]);
  const wickets = useWickets(s);
  const bowled = useBowled(s);
  const paint = deepPaint(s.team);
  if (wickets.status === "error" || bowled.status === "error") return <ErrorStrip />;
  const loading = wickets.status === "loading" || bowled.status === "loading";
  if (!loading && wickets.rows.length === 0) return null;
  const overs: OverCount[] = Array.from({ length: 20 }, (n, i) => ({
    over: i + 1,
    wickets: wickets.rows.filter((w) => w.over === i + 1).length,
    balls: tally(bowled.rows.filter((r) => r.over === i + 1)).legal,
  }));
  const total = wickets.rows.length;
  return (
    <Wide background={paint.background} color={paint.ink} label="Wickets by over">
      <SectionTitle>{(!loading && wicketOverTitle(overs)) || "Wickets by over"}</SectionTitle>
      <Lede>
        {s.filtered || !written
          ? total === 1
            ? `The only wicket${s.scope}, above the over it came in.`
            : `All ${numberWord(total)} wickets${s.scope}, sorted by the over they came in.`
          : written}
      </Lede>
      <div className="mt-5">
        {loading ? <div data-loading className="h-[380px] opacity-20" style={{ background: paint.ink }} /> : (
          <WicketStacks overs={overs} paint={paint} />
        )}
      </div>
      <p className="mt-1.5 text-[15px] leading-[1.4] font-semibold max-md:hidden">
        One ball for each wicket. The smaller numbers are how many balls {s.who.short}{" "}
        {s.who.active && !s.filtered ? "has bowled" : "bowled"} in that over.
      </p>
      <p className="mt-2.5 text-sm leading-[1.4] font-semibold md:hidden">
        There&apos;s one ball for each wicket, and the overs are along the bottom.
      </p>
    </Wide>
  );
}

/** On a phone only the taller stacks have room for their number, so the tallest go first. */
function numbered(overs: readonly OverCount[]): Set<number> {
  const most = Math.max(...overs.map((o) => o.wickets), 1);
  const picked: number[] = [];
  for (const o of [...overs].sort((x, y) => y.wickets - x.wickets || y.over - x.over)) {
    if (o.wickets > 0 && o.wickets >= most * 0.4 && picked.every((p) => Math.abs(p - o.over) >= 3)) picked.push(o.over);
  }
  return new Set(picked);
}

function WicketStacks({ overs, paint }: { overs: OverCount[]; paint: DeepPaint }) {
  const phone = usePhone();
  const [ref, measured] = useWidth(0);
  const [active, setActive] = useState<number | null>(null);
  const width = measured || (phone ? 358 : 1256);
  const slot = width / 20;
  const roomy = slot >= 34;
  const most = Math.max(...overs.map((o) => o.wickets), 1);
  const step = roomy ? 12.4 : 7.4;
  const base = 30 + most * step;
  const height = base + (roomy ? 58 : 32);
  const best = overs.filter((o) => o.wickets === most).length <= 2 && most > 1 ? most : -1;
  const tall = numbered(overs);
  const dark = paint.ink === PAPER.white;
  const tip = active == null ? null : overs[active];
  const nearBest = (over: number) => overs.some((p) => p.wickets === best && Math.abs(p.over - over) === 1);
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      <svg
        role="img"
        aria-label={`Wickets in each over. ${overs.map((o) => `Over ${o.over}: ${o.wickets}`).join(", ")}.`}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block max-w-full"
        textAnchor="middle"
        fontWeight={800}
      >
        {overs.map((o, i) => {
          const x = (i + 0.5) * slot;
          const top = o.wickets === best;
          const text = !dark ? PAINT.ink : top ? paint.best : paint.ink;
          return (
            <g key={o.over} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
              <rect x={x - slot / 2} y={0} width={slot} height={height} fill="transparent" />
              {Array.from({ length: o.wickets }, (n, w) => (
                <ellipse
                  key={w}
                  cx={x} cy={base - (w + 0.6) * step} rx={slot * 0.36} ry={roomy ? 5.14 : 2.86}
                  fill={top && dark ? PAINT.marigold : top ? PAINT.ink : PAINT.red}
                  stroke={PAPER.white} strokeWidth={roomy ? 1 : 0.7}
                />
              ))}
              {o.wickets > 0 && (roomy || tall.has(o.over)) && (
                <text x={x} y={base - o.wickets * step - 8} fontSize={roomy ? (top ? 22 : 17) : 14} fill={text}>
                  {o.wickets}
                </text>
              )}
              {(roomy || top || ((o.over === 1 || o.over % 5 === 0) && !nearBest(o.over))) && (
                <text x={x} y={base + 24} fontSize={roomy ? 17 : 14} fill={text}>{o.over}</text>
              )}
              {roomy && <text x={x} y={base + 49} fontSize={15} fontWeight={600} fill={paint.quiet}>{o.balls.toLocaleString("en-US")}</text>}
            </g>
          );
        })}
        <rect x={0} y={base} width={width} height={3} fill={paint.ink} />
      </svg>
      {tip && active != null && (
        <TipBox
          title={`${ordinal(tip.over)} over`}
          figure={plural(tip.wickets, "wicket")}
          className="pointer-events-none absolute z-10 w-max max-w-[220px] border-2 border-white"
          style={{
            left: (active + 0.5) * slot,
            top: 0,
            transform: `translate(${active < 10 ? "14px" : "calc(-100% - 14px)"}, 0)`,
          }}
        >
          From {plural(tip.balls, "ball")}
        </TipBox>
      )}
    </div>
  );
}

/* ── Rivals and milestones ─────────────────────────────────────────────── */

const battersOf = (rows: readonly Exchange[]): RivalRow[] =>
  groupBy(rows, (r) => r.rival)
    .map(({ key, t }) => ({ raw: key, runs: t.runs, balls: t.faced, outs: t.outs }))
    .filter((r) => r.outs >= 2)
    .sort((a, b) => b.outs - a.outs || b.balls - a.balls)
    .slice(0, 6);

/** The batters they get out most, and in how many matches the two have met. */
export function useBattersBowledTo(s: Subject): { rivals: RivalRow[]; metIn: (batter: string) => number } {
  const { rows } = useBowled(s);
  return useMemo(
    () => ({
      rivals: battersOf(rows),
      metIn: (batter) =>
        new Set(rows.filter((r) => r.rival === batter).map((r) => `${r.season}-${r.match_number}`)).size,
    }),
    [rows],
  );
}

export function BowlingBody({ subject: s }: { subject: Subject }) {
  const bowled = useBowled(s);
  const wickets = useWickets(s);
  const rivals = useMemo(() => battersOf(bowled.rows), [bowled.rows]);
  if (bowled.status === "error" || wickets.status === "error") return <ErrorStrip />;
  if (bowled.status === "loading" || wickets.status === "loading") {
    return <LoadingStrips rows={10} className="bg-white p-5" />;
  }
  const milestone = s.filtered ? null : milestoneWords(wickets.all, s.debut, s.who, s);
  const seasons = bowlSeasons(s.spells, s.stints);
  const wicketless = wickets.rows.length === 0;
  return (
    <>
      {(rivals.length > 0 || milestone) && (
        <div className={`grid gap-3.5 md:gap-[22px] ${rivals.length > 0 && milestone ? "lg:grid-cols-[1.2fr_1fr]" : ""}`}>
          {rivals.length > 0 && (
            <Rivals
              title={battersTitle(rivals, s.who, s.short)}
              rows={rivals}
              teams={s.rivalTeams}
              hrefOf={(batter) => matchupHref(batter, s.names[0])}
              resolve={s.resolve}
            />
          )}
          {milestone && <Milestone words={milestone} subject={s} />}
        </div>
      )}
      {!wicketless && (
        <div className={`grid gap-3.5 md:gap-[22px] ${seasons.length >= 2 ? "lg:grid-cols-2" : ""}`}>
          {seasons.length >= 2 && <WicketSeasons seasons={seasons} subject={s} />}
          <WicketGrounds rows={bowled.rows} subject={s} />
        </div>
      )}
    </>
  );
}

function Milestone({ words: m, subject: s }: { words: NonNullable<ReturnType<typeof milestoneWords>>; subject: Subject }) {
  const same = m.first.batter === m.later.batter;
  const paint = doorPaint(s.rivalTeams.get(m.later.batter) ?? s.team);
  const dark = paint.color === PAPER.white;
  const number = "shaded text-[clamp(80px,9vw,124px)]";
  const style = (dark ? { color: PAPER.white } : { color: PAINT.red, "--shade": PAINT.ink }) as CSSProperties;
  return (
    <section
      className={`${dark ? "on-dark " : ""}flex min-w-0 flex-col justify-center px-4 pt-5 pb-[22px] md:px-7 md:py-[26px]`}
      style={paint}
    >
      <p className="font-display flex items-end gap-[18px] leading-none">
        <span className={number} style={style}>1</span>
        <span className="text-[26px] leading-[1.6] md:text-[34px]">and</span>
        <span className={number} style={style}>{m.nth}</span>
      </p>
      <h2 className="font-display pt-2.5 text-[30px] leading-[1.08] text-balance md:text-[40px]">{m.title}</h2>
      <p className="mt-2 mb-3.5 max-w-[520px] text-lg leading-[1.35] font-bold">{m.line}</p>
      <Link
        href={matchupHref(m.later.batter, s.names[0])}
        className="inline-flex min-h-11 items-center self-start bg-white px-[18px] py-[9px] text-[17px] font-extrabold text-ink hover:bg-marigold"
      >
        {same ? "Every ball between them" : `Every ball to ${s.short(m.later.batter)}`}
      </Link>
    </section>
  );
}

/* ── Seasons, grounds, skill ───────────────────────────────────────────── */

type BowlRow = SeasonOf<BowlFigures>;

function WicketSeasons({ seasons, subject: s, inside }: { seasons: BowlRow[]; subject: Subject; inside?: boolean }) {
  const years = seasons.map((x) => ({ season: x.season, total: x.figures.wickets }));
  const best = bestYear(years);
  return (
    <Part inside={inside} title={wicketSeasonTitle(years, s.who)} name="Wickets by season">
      <div className={inside ? "max-w-[760px]" : ""}>
        <ColumnChart
          height={200}
          label={`Wickets in each season. ${years.map((y) => `${y.season}: ${y.total}`).join(", ")}`}
          data={everyYear(seasons).map(({ year, x }) => {
            const wickets = x?.figures.wickets ?? 0;
            const top = best != null && wickets > 0 && wickets === best.total;
            return {
              key: year,
              label: String(year % 100).padStart(2, "0"),
              value: wickets,
              color: top ? bestOn(x?.team) : kitMark(x?.team),
              named: top,
              tip: x
                ? {
                    title: `${year}, ${teamCity(x.team)}`,
                    figure: plural(wickets, "wicket"),
                    body: `${ballsToOvers(x.figures.balls)} overs, economy ${fixed(x.figures.economy, 2)}`,
                  }
                : { title: year, body: didNot("bowl", s) },
            };
          })}
        />
      </div>
    </Part>
  );
}

function WicketGrounds({ rows, subject: s, inside }: { rows: readonly Exchange[]; subject: Subject; inside?: boolean }) {
  const grounds = groupBy(rows, (r) => groundToday(r.venue))
    .filter((g) => g.t.outs > 0)
    .sort((a, b) => b.t.outs - a.t.outs || b.t.legal - a.t.legal)
    .slice(0, 6);
  if (grounds.length === 0) return null;
  return (
    <Part inside={inside} title={groundTitle(grounds[0].key, grounds[0].t.outs, "wickets")} name="Where the wickets come">
      <GroundBars
        color={kitMark(s.team)}
        figure={count}
        rows={grounds.map((g) => ({ venue: g.key, value: g.t.outs, beside: `at ${fixed(economyOf(g.t))}` }))}
      />
      <Note>Wickets at each ground, with the economy next to them.</Note>
    </Part>
  );
}

/** The centre and the edge of the skill chart, moved out for anyone beyond them. */
const [DEAREST, CHEAPEST] = [13, 4];

function BowlingSkill({ rows, hands, subject: s }: { rows: readonly Exchange[]; hands: ReturnType<typeof handsMap>; subject: Subject }) {
  const axes = bowlingAxes(rows, hands);
  const gate = axisGate(tally(rows).legal, s.filter.year != null);
  const shown = axes.flatMap((a) => (a.t.legal >= gate ? [economyOf(a.t)!] : []));
  const [centre, edge] = [Math.max(DEAREST, ...shown), Math.min(CHEAPEST, ...shown)];
  return (
    <>
      <RadarChart
        color={kitMark(s.team)}
        label={`Economy for ${s.who.short} by batting hand and phase`}
        axes={axes.map((a) => {
          const v = a.t.legal >= gate ? economyOf(a.t) : null;
          return {
            key: a.key,
            ...axisNames(a.label),
            value: v == null ? null : (centre - v) / (centre - edge),
            figure: v == null ? "too few" : v.toFixed(2),
            hint: plural(a.t.legal, "ball"),
          };
        })}
      />
      <Note>Economy against left and right-handers and in each phase. Further from the centre is cheaper.</Note>
    </>
  );
}

/* ── Folded tables ─────────────────────────────────────────────────────── */

function seasonColumns(): Column<BowlRow>[] {
  const figure = (key: string, label: string, of: (f: BowlFigures) => number | null, text?: (f: BowlFigures) => string, extra?: Partial<Column<BowlRow>>): Column<BowlRow> => ({
    key, label, align: "right", sort: (r) => of(r.figures),
    cell: (r) => (text ? text(r.figures) : count(of(r.figures))),
    ...extra,
  });
  return [
    { key: "season", label: "Year", sort: (r) => r.season, cell: (r) => r.season },
    figure("matches", "Matches", (f) => f.matches, undefined, { hint: "Matches they played in" }),
    figure("innings", "Innings", (f) => f.innings, undefined, { hint: "Matches they bowled in" }),
    figure("overs", "Overs", (f) => f.balls, (f) => ballsToOvers(f.balls)),
    figure("maidens", "Maidens", (f) => f.maidens),
    figure("runs", "Runs", (f) => f.runs, undefined, { first: "asc" }),
    figure("wickets", "Wickets", (f) => f.wickets, undefined, {
      cell: (r) => <strong className="font-extrabold">{r.figures.wickets}</strong>,
    }),
    figure(
      "best", "Best", (f) => (f.best ? f.best.wickets * 1000 - f.best.runs : null),
      (f) => (f.best ? `${f.best.wickets}/${f.best.runs}` : fixed(null)),
    ),
    figure("average", "Average", (f) => f.average, (f) => fixed(f.average), { first: "asc" }),
    figure("economy", "Economy", (f) => f.economy, (f) => fixed(f.economy, 2), { first: "asc" }),
    figure("rate", "Strike rate", (f) => f.rate, (f) => fixed(f.rate), { first: "asc", hint: "Balls for each wicket" }),
    figure("fours", "4 wkts", (f) => f.fours, undefined, { hint: "Matches with four wickets" }),
    figure("fives", "5 wkts", (f) => f.fives, undefined, { hint: "Matches with five wickets or more" }),
  ];
}

function SeasonTable({ rows }: { rows: BowlRow[] }) {
  return (
    <DataTable
      rows={[...rows].reverse()}
      columns={seasonColumns()}
      dense
      rowKey={(r) => r.season}
      caption="Bowling in every season"
      pin="season"
      minWidth={760}
    />
  );
}

function CareerFigures({ subject: s }: { subject: Subject }) {
  const f = bowlFigures(s.spells);
  const best = bestYear(bowlSeasons(s.spells, s.stints).map((x) => ({ season: x.season, total: x.figures.wickets })));
  const dots = Number(((100 * f.dots) / Math.max(1, f.balls)).toFixed(1));
  return (
    <>
      <CareerBlock
        total={count(f.wickets)}
        sub={`${f.wickets === 1 ? "wicket" : "wickets"} from ${oversWord(f.balls)}, ${plural(f.runs, "run")} given`}
        main={[
          { label: "Average", value: fixed(f.average), sub: "runs a wicket" },
          { label: "Economy", value: fixed(f.economy, 2), sub: "runs an over" },
          { label: "Strike rate", value: fixed(f.rate), sub: "balls a wicket" },
        ]}
        more={[
          { label: "Overs", value: ballsToOvers(f.balls) },
          { label: "Runs given", value: count(f.runs) },
          best && best.total > 0
            ? { label: "Best season", value: plural(best.total, "wicket"), sub: best.season }
            : { label: "Best season", value: fixed(null) },
        ]}
      />
      <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-4">
        <StatTile label="Four-wicket hauls" value={f.fours + f.fives} size={44} sub={f.fives > 0 ? `${f.fives} with five or more` : undefined} />
        <StatTile label="Maidens" value={f.maidens} size={44} />
        {f.best && f.best.wickets > 0 && (
          <StatTile
            label="Best bowling"
            value={`${f.best.wickets}/${f.best.runs}`}
            size={44}
            sub={`against ${teamCity(f.best.against)}, ${formatDate(f.best.date)}`}
          />
        )}
      </div>
      <SplitBar share={dots} left="Dot balls" right="Scoring balls" colors={[kitMark(s.team), BALL["0"].background]} />
    </>
  );
}

const oversWord = (balls: number) => `${ballsToOvers(balls)} ${balls === 6 ? "over" : "overs"}`;

function matchupsOf(rows: readonly Exchange[]): Matchup[] {
  return groupBy(rows, (r) => r.rival)
    .filter((g) => g.t.legal >= 6)
    .map(({ key, t }) => ({ raw: key, balls: t.legal, runs: t.given, outs: t.outs, rate: economyOf(t) }));
}

function AgainstBatters({ rows, subject: s }: { rows: readonly Matchup[]; subject: Subject }) {
  return (
    <Matchups
      rows={rows}
      as="bowler"
      oneSeason={s.filter.year != null}
      resolve={s.resolve}
      hrefOf={(batter) => matchupHref(batter, s.names[0])}
    />
  );
}

function waysOf(wickets: readonly Wicket[]) {
  const by = new Map<string, number>();
  for (const w of wickets) by.set(w.kind, (by.get(w.kind) ?? 0) + 1);
  return [...by]
    .map(([kind, n]) => ({ kind: wayCalled(kind), n }))
    .sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
}

function Ways({ rows, subject: s }: { rows: ReturnType<typeof waysOf>; subject: Subject }) {
  return (
    <>
      <DismissalBar rows={rows} color={kitMark(s.team)} />
      <Note>{waysNote(rows, s.filtered ? "wicket" : "career wicket")}</Note>
    </>
  );
}

/** The folds under a bowler's page. */
export function BowlingFolds({ subject: s }: { subject: Subject }) {
  const bowled = useBowled(s);
  const wickets = useWickets(s);
  if (s.spells.length === 0) return null;
  const seasons = bowlSeasons(s.spells, s.stints);
  const best = bestYear(seasons.map((x) => ({ season: x.season, total: x.figures.wickets })));
  const ways = waysOf(wickets.rows);
  const matchups = matchupsOf(bowled.rows);
  const playing = s.who.active && !s.filtered && seasons[seasons.length - 1].season === LATEST_SEASON;
  return (
    <>
      <Fold
        title="Every bowling season"
        line={
          seasons.length === 1
            ? `just ${seasons[0].season}`
            : `${numberWord(seasons.length)}${playing ? " so far" : ""}, with a best of ${plural(best?.total ?? 0, "wicket")}`
        }
      >
        <SeasonTable rows={seasons} />
      </Fold>
      {matchupLists(matchups, false, s.filter.year != null).length > 0 && (
        <Fold title="Every batter" line="the easiest, the hardest and the most dismissed">
          <AgainstBatters rows={matchups} subject={s} />
        </Fold>
      )}
      {ways.length > 0 && (
        <Fold title="Style of wicket" line={shareLine(ways)}>
          <Ways rows={ways} subject={s} />
        </Fold>
      )}
      {skillShown(bowled.rows, "bowl") && (
        <Fold title="Skill profile" line="economy against left and right-handers and in each phase">
          <BowlingSkill rows={bowled.rows} hands={bowled.hands} subject={s} />
        </Fold>
      )}
    </>
  );
}

/** A bowler's totals. They come after the folds about the batters and the seasons. */
export function BowlingCareerFold({ subject: s }: { subject: Subject }) {
  if (s.spells.length === 0) return null;
  const f = bowlFigures(s.spells);
  return (
    <Fold
      title="Career figures"
      line={[f.average != null && `${fixed(f.average)} average`, `${fixed(f.economy, 2)} economy`, oversWord(f.balls)]
        .filter(Boolean).join(", ")}
    >
      <CareerFigures subject={s} />
    </Fold>
  );
}

/** All of a batter's bowling, in one fold. */
export function BowlingInOneFold({ subject: s }: { subject: Subject }) {
  const bowled = useBowled(s);
  const wickets = useWickets(s);
  if (s.spells.length === 0) return null;
  const f = bowlFigures(s.spells);
  const seasons = bowlSeasons(s.spells, s.stints);
  const ways = waysOf(wickets.rows);
  const matchups = matchupsOf(bowled.rows);
  const waiting = bowled.status === "loading" || wickets.status === "loading";
  const skill = skillShown(bowled.rows, "bowl");
  return (
    <Fold title="Bowling" line={`${plural(f.wickets, "wicket")} from ${oversWord(f.balls)}`}>
      <div className="grid gap-4">
        <Part inside title={null} name="Bowling, career"><CareerFigures subject={s} /></Part>
        <Part inside title={null} name="Bowling by season"><SeasonTable rows={seasons} /></Part>
        {seasons.length >= 3 && f.wickets > 0 && <WicketSeasons seasons={seasons} subject={s} inside />}
        {waiting && <LoadingStrips rows={5} />}
        {!waiting && (skill || f.wickets > 0) && (
          <div className={`grid gap-x-8 gap-y-4 ${skill && f.wickets > 0 ? "lg:grid-cols-2" : ""}`}>
            {skill && (
              <Part inside title={null} name="Bowling skill profile">
                <BowlingSkill rows={bowled.rows} hands={bowled.hands} subject={s} />
              </Part>
            )}
            {f.wickets > 0 && <WicketGrounds rows={bowled.rows} subject={s} inside />}
          </div>
        )}
        {matchupLists(matchups, false, s.filter.year != null).length > 0 && (
          <Part inside title={null} name="Against batters"><AgainstBatters rows={matchups} subject={s} /></Part>
        )}
        {ways.length > 0 && (
          <Part inside title={null} name="Style of wicket"><Ways rows={ways} subject={s} /></Part>
        )}
      </div>
    </Fold>
  );
}
