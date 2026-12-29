"use client";

import Link from "next/link";
import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { matchupHref } from "@/app/matchup/matchup-content";
import { PairBar } from "@/app/matchup/pair-bar";
import {
  BarList,
  Disc,
  Door,
  Doors,
  Dropdown,
  EmptyLine,
  ErrorStrip,
  Fold,
  Folds,
  Headline,
  Key,
  Lede,
  LoadingFigure,
  LoadingStrips,
  MatchBill,
  Named,
  PageBody,
  rays,
  SectionTitle,
  Sheet,
  Wide,
  type Choice,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { numberWord, plural } from "@/lib/format";
import { FRANCHISES, franchiseByCode, franchiseByName, type Franchise } from "@/lib/franchises";
import { matchHref } from "@/lib/match-href";
import { contrast, PAINT, readablePaint, RESULT } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { marginText, useSuperOverWinners } from "@/lib/results";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { pairSubject, useLines } from "@/lib/use-line";
import { usePhone } from "@/lib/use-phone";
import { useTitle } from "@/lib/use-title";
import {
  billTitle,
  citiesOf,
  comparisons,
  finalsLine,
  leaderTitle,
  runsLine,
  seriesTitle,
  unsettled,
  whyNeverMet,
  type Cities,
  type Comparison,
} from "./findings";
import { pairPaint, type SidePaint } from "./pair-paint";
import {
  buildMeetings,
  byGround,
  bySeason,
  DUEL_SQL,
  figuresFor,
  inningsSql,
  leadersSql,
  margins,
  matchesSql,
  played,
  shortGround,
  type Figures,
  type InningsRow,
  type LeaderRow,
  type MatchRow,
  type Meeting,
  type Side,
  type Split,
} from "./record";
import { TugChart } from "./tug-chart";

const DEFAULT_A = "Chennai Super Kings";
const DEFAULT_B = "Mumbai Indians";

type Paints = Record<Side, SidePaint>;
type Clubs = Record<Side, Franchise>;

function clubOf(name: string): Franchise | undefined {
  return franchiseByName(name) ?? franchiseByCode(name);
}

export function h2hHref(a: Franchise, b: Franchise): string {
  return `/h2h?team1=${encodeURIComponent(a.name)}&team2=${encodeURIComponent(b.name)}`;
}

/** How often each pair of clubs has met, "CSK|MI" and "MI|CSK" alike. */
function useMeetingCounts(): Map<string, number> | null {
  const q = useDuckQuery<{ team_1: string; team_2: string; meetings: number }>(
    `SELECT team_1, team_2, CAST(COUNT(*) AS BIGINT) AS meetings FROM matches
      WHERE team_1 IS NOT NULL AND team_2 IS NOT NULL GROUP BY team_1, team_2`,
  );
  return useMemo(() => {
    if (!q.data) return null;
    const map = new Map<string, number>();
    for (const r of q.data) {
      const [x, y] = [franchiseByName(r.team_1)?.code, franchiseByName(r.team_2)?.code];
      if (!x || !y) continue;
      for (const k of [`${x}|${y}`, `${y}|${x}`]) map.set(k, (map.get(k) ?? 0) + r.meetings);
    }
    return map;
  }, [q.data]);
}

export function H2HContent() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const phone = usePhone();
  const counts = useMeetingCounts();

  const names = { a: params.get("team1") || DEFAULT_A, b: params.get("team2") || DEFAULT_B };
  const a = clubOf(names.a);
  const b = clubOf(names.b);
  useTitle(a && b && a !== b ? `${teamCity(a.name)} against ${teamCity(b.name)}` : null);

  const go = (team1: string, team2: string) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("team1", team1);
    sp.set("team2", team2);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const picker = (side: Side, club: Franchise | undefined, other: Franchise | undefined) => {
    const options = FRANCHISES.filter((f) => f === club || f !== other).map<Choice<string>>((f) => {
      const met = other && counts ? (counts.get(`${f.code}|${other.code}`) ?? 0) : null;
      return {
        value: f.name,
        label: phone && f === club ? teamCity(f.name) : f.name,
        icon: <TeamBadge team={f.name} size={32} />,
        detail: met == null ? undefined : met === 0 ? "Never met" : plural(met, "match", "matches"),
      };
    });
    return (
      <Dropdown
        wide
        className="w-full"
        label={side === "a" ? "First team" : "Second team"}
        align={side === "a" ? "left" : "right"}
        options={options}
        value={club?.name ?? ""}
        onChange={(v) => (side === "a" ? go(v, names.b) : go(names.a, v))}
      />
    );
  };

  return (
    <>
      <PairBar
        title="Head to head"
        left={picker("a", a, b)}
        right={picker("b", b, a)}
        onSwap={() => go(names.b, names.a)}
      />
      {!a || !b || a === b ? (
        <PageBody>
          <Sheet title="Pick two teams">
            <EmptyLine>
              {a && a === b
                ? `${a.name} can't play themselves. Pick another team above.`
                : `We don't know a team called "${a ? names.b : names.a}". Pick one from the lists above.`}
            </EmptyLine>
          </Sheet>
        </PageBody>
      ) : (
        <Pair key={`${a.code}|${b.code}`} a={a} b={b} counts={counts} />
      )}
    </>
  );
}

function Pair({ a, b, counts }: { a: Franchise; b: Franchise; counts: Map<string, number> | null }) {
  const clubs = useMemo<Clubs>(() => ({ a, b }), [a, b]);
  const cities = useMemo(() => citiesOf(a, b), [a, b]);
  const paints = useMemo(() => pairPaint(a.name, b.name), [a, b]);
  const matchesQ = useDuckQuery<MatchRow>(matchesSql(a, b));
  const inningsQ = useDuckQuery<InningsRow>(inningsSql(a, b));
  const meetings = useMemo(
    () => (matchesQ.data ? buildMeetings(matchesQ.data, a, b) : null),
    [matchesQ.data, a, b],
  );
  const figures = useMemo<Record<Side, Figures> | null>(
    () =>
      meetings && inningsQ.data
        ? { a: figuresFor("a", a, meetings, inningsQ.data), b: figuresFor("b", b, meetings, inningsQ.data) }
        : null,
    [meetings, inningsQ.data, a, b],
  );

  if (matchesQ.status === "error" || inningsQ.status === "error") {
    return (
      <PageBody>
        <ErrorStrip />
      </PageBody>
    );
  }
  const never = meetings?.length === 0;
  return (
    <>
      <PairBand clubs={clubs} paints={paints} meetings={meetings} figures={figures} />
      {never ? (
        <NeverMet clubs={clubs} counts={counts} />
      ) : (
        <>
          <Series cities={cities} paints={paints} meetings={meetings} figures={figures} />
          <PageBody>
            {meetings && figures ? (
              <Comparisons rows={comparisons(meetings.length, figures, cities)} cities={cities} paints={paints} />
            ) : (
              <Sheet title="Side by side">
                <LoadingStrips rows={3} />
              </Sheet>
            )}
            <Leaders clubs={clubs} paints={paints} count={meetings?.length ?? 0} />
            {meetings && <Margins meetings={meetings} clubs={clubs} cities={cities} />}
            {meetings && figures && (
              <Details cities={cities} paints={paints} meetings={meetings} figures={figures} />
            )}
            {meetings && <NextDoors clubs={clubs} cities={cities} meetings={meetings} />}
          </PageBody>
        </>
      )}
    </>
  );
}

/* ── Band ────────────────────────────────────────────────────────────── */

function yearsPlayed(f: Franchise): string {
  return f.firstSeason === f.lastSeason
    ? `Played in ${f.firstSeason}`
    : `${f.firstSeason} to ${f.lastSeason}`;
}

function PairBand({
  clubs,
  paints,
  meetings,
  figures,
}: {
  clubs: Clubs;
  paints: Paints;
  meetings: Meeting[] | null;
  figures: Record<Side, Figures> | null;
}) {
  const n = meetings?.length ?? null;
  const half = (side: Side) => {
    const [club, p] = [clubs[side], paints[side]];
    const wins = meetings?.filter((m) => m.won === side).length;
    const flip = side === "b";
    // A red shade disappears on red teams, so those get a yellow one.
    const shade = contrast(PAINT.red, p.background) < 1.35 ? PAINT.marigold : PAINT.red;
    return (
      <div
        className={`flex min-w-0 flex-col items-start gap-1.5 px-4 pt-[18px] md:px-8 md:pt-7 ${
          n === 0 ? "pb-6 md:pb-[84px]" : "pb-5 md:pb-[70px]"
        } ${flip ? "md:items-end md:text-right" : ""}`}
        style={{ ...rays(p.background, p.ray, flip ? "100% 130%" : "0% 130%"), color: p.ink }}
      >
        <Link
          href={`/team/${club.code}`}
          className={`flex items-center gap-3.5 hover:underline ${flip ? "md:flex-row-reverse" : ""} ${p.ink === "#ffffff" ? "on-dark" : ""}`}
        >
          <span className="md:hidden">
            <Disc team={club.name} size={58} />
          </span>
          <span className="max-md:hidden">
            <Disc team={club.name} size={80} />
          </span>
          <span className="text-[22px] leading-[1.1] font-extrabold md:text-[28px]">{club.name}</span>
        </Link>
        {n === 0 ? (
          <span className="text-xl font-bold">{yearsPlayed(club)}</span>
        ) : (
          <>
            <Headline size="clamp(120px, 18vw, 230px)" shade={shade} className={`leading-[.95]! ${flip ? "md:pr-2.5" : ""}`}>
              {wins ?? <LoadingFigure width="1.1em" />}
            </Headline>
            <span className="text-[17px] leading-[1.4] font-bold md:text-xl md:leading-[1.4]">
              {wins != null && n ? `${wins === 1 ? "win" : "wins"}, ${((100 * wins) / n).toFixed(1)}%` : "wins"}
            </span>
          </>
        )}
      </div>
    );
  };
  const extra = meetings ? unsettled(meetings) : null;
  return (
    <section aria-label={`${clubs.a.name} against ${clubs.b.name}`} className="mb-3.5 bg-white md:mb-0.5 md:pb-[18px]">
      <div className="mx-auto grid md:grid-cols-2">
        {half("a")}
        {half("b")}
      </div>
      {n != null && (n === 0 || figures) && (
        <div className="relative flex justify-center px-4 pt-2.5 md:-mt-11 md:pt-0">
          <div className="rotate-[-1.2deg] bg-white px-[22px] py-2.5 text-center text-ink shadow-[0_0_0_4px_var(--color-ink)] md:px-[34px] md:py-3">
            <span className="font-display block text-[30px] leading-[1.1] text-red md:text-[42px]">
              {billTitle(n, { a: figures?.a.runs ?? 0, b: figures?.b.runs ?? 0 })}
            </span>
            {extra && <span className="block text-base leading-[1.3] font-bold md:text-lg">{extra}</span>}
          </div>
        </div>
      )}
    </section>
  );
}

/* ── The series, match by match ──────────────────────────────────────── */

/** With this few matches, the matches themselves are the picture. */
const FEW = 4;

function Series({
  cities,
  paints,
  meetings,
  figures,
}: {
  cities: Cities;
  paints: Paints;
  meetings: Meeting[] | null;
  figures: Record<Side, Figures> | null;
}) {
  const line = useLines();
  const superOver = useSuperOverWinners();
  if (!meetings) {
    return (
      <Wide>
        <LoadingStrips rows={7} />
      </Wide>
    );
  }
  const few = meetings.length <= FEW;
  const subject = pairSubject(cities.a, cities.b);
  const total = figures ? runsLine(meetings.length, { a: figures.a.runs, b: figures.b.runs }, cities) : null;
  const together = [finalsLine(meetings, cities) ?? line("Finals between them", subject), total].filter(Boolean).join(" ");
  const top = Math.max(...meetings.map((m) => m.lead)) > Math.max(...meetings.map((m) => -m.lead)) ? "a" : "b";
  return (
    <Wide label="Match by match">
      <SectionTitle className="max-w-[900px]">{seriesTitle(meetings, cities)}</SectionTitle>
      {few ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(260px,300px))]">
          {meetings.map((m) => (
            <MatchBill
              key={`${m.season}-${m.match_number}`}
              match={m}
              label={m.isFinal ? `${m.season} final` : `IPL ${m.season}`}
              superOverWinner={superOver(m.season, m.match_number)}
              className="border-2 border-ink"
            />
          ))}
        </div>
      ) : (
        <>
          <Lede>
            Each block is a match, in the winner&apos;s colour. The blocks climb when {cities[top]} win and drop when{" "}
            {cities[top === "a" ? "b" : "a"]} win.
          </Lede>
          <div className="mt-[22px]">
            <TugChart meetings={meetings} cities={cities} paints={paints} superOver={superOver} />
          </div>
        </>
      )}
      {together && (
        <p className="mt-3.5 max-w-[900px] text-[17px] leading-[1.4] font-bold md:text-xl">{together}</p>
      )}
    </Wide>
  );
}

/* ── Side by side ────────────────────────────────────────────────────── */

function Comparisons({ rows, cities, paints }: { rows: Comparison[]; cities: Cities; paints: Paints }) {
  return (
    <div className="grid gap-3.5 md:grid-cols-3 md:gap-x-[22px] md:gap-y-0">
      {rows.map((r) => (
        <section key={r.key} className="min-w-0 bg-white p-4 md:row-span-3 md:grid md:grid-rows-subgrid lg:p-5">
          <div>
            {r.label !== r.title && <p className="text-base leading-[1.4] font-bold text-quiet">{r.label}</p>}
            <h2 className="font-display pb-3 text-[27px] leading-[1.12]">{r.title}</h2>
          </div>
          <div className="flex items-stretch">
            {(["a", "b"] as const).map((s) => (
              <span
                key={s}
                className="min-w-0 flex-1 px-3.5 py-2.5"
                style={{ background: paints[s].background, color: paints[s].ink }}
              >
                <span className="block text-[15px] leading-[22.4px] font-bold">{cities[s]}</span>
                <span className={`font-display block leading-[1.1] ${r[s].best ? "text-[44px]" : "text-[32px]"}`}>
                  {r[s].text}
                </span>
              </span>
            ))}
          </div>
          <p className="pt-1.5 text-sm leading-[1.4] font-semibold text-quiet">{r.unit}</p>
        </section>
      ))}
    </div>
  );
}

/* ── Players ─────────────────────────────────────────────────────────── */

function Leaders({ clubs, paints, count }: { clubs: Clubs; paints: Paints; count: number }) {
  const names = usePlayerNames();
  const resolve = (key: string) => names.resolve(key).replace("Mahendra Singh ", "MS ");
  const q = useDuckQuery<LeaderRow>(leadersSql(clubs.a, clubs.b));
  const sheet = (kind: LeaderRow["kind"]) => {
    const rows = (q.data ?? []).filter((r) => r.kind === kind).sort((x, y) => y.value - x.value);
    const plain = kind === "runs" ? "Most runs" : "Most wickets";
    const title = leaderTitle(rows, count, resolve);
    return (
      <Sheet title={title ?? plain} name={title ? plain : undefined}>
        {q.status === "loading" ? (
          <LoadingStrips rows={4} />
        ) : q.status === "error" ? (
          <ErrorStrip />
        ) : rows.length === 0 ? (
          <EmptyLine>{kind === "runs" ? "Nobody scored a run." : "Nobody took a wicket."}</EmptyLine>
        ) : (
          <BarList
            figureWidth={56}
            rows={rows.map((r) => ({
              key: `${r.player}-${r.side}`,
              label: (
                <Named team={clubs[r.side].name} size={28} sub={plural(r.matches, "match", "matches")}>
                  <Link href={`/player/${encodeURIComponent(r.player)}`} className="link">
                    {resolve(r.player)}
                  </Link>
                </Named>
              ),
              value: r.value,
              figure: <span className="font-display text-[26px] leading-none font-normal">{r.value}</span>,
              color: paints[r.side].background,
            }))}
          />
        )}
      </Sheet>
    );
  };
  return (
    <div className="grid gap-3.5 md:gap-[22px] lg:grid-cols-2">
      {sheet("runs")}
      {sheet("wickets")}
    </div>
  );
}

const groundOf = (m: Meeting) => shortGround(m.venue ?? "");

/* ── Close ones and big ones ─────────────────────────────────────────── */

function how(m: Meeting, c: Cities): string {
  const left = m.win_by_wickets && m.balls_left != null && m.balls_left > 0 ? `, ${plural(m.balls_left, "ball")} left` : "";
  const last = m.win_by_wickets && m.balls_left === 0 ? " off the last ball" : "";
  return `${m.won ? c[m.won] : ""} by ${marginText(m)}${left}${last}`;
}

function Margins({ meetings, clubs, cities }: { meetings: Meeting[]; clubs: Clubs; cities: Cities }) {
  const { closest, biggest } = margins(meetings);
  // With a handful of matches, the posters above already show every result.
  if (meetings.length <= FEW) return null;
  const list = (rows: Meeting[]) => (
    <ul>
      {rows.map((m) => (
        <li key={`${m.season}-${m.match_number}`} className="border-b border-hairline last:border-b-0">
          <Link
            href={matchHref(m)}
            className="link grid grid-cols-[66px_40px_minmax(0,1fr)] items-center gap-3 py-[9px] hover:no-underline md:grid-cols-[88px_40px_minmax(0,1fr)]"
          >
            <span className="font-display text-2xl leading-none md:text-[30px]">{m.season}</span>
            <TeamBadge team={m.won ? clubs[m.won].name : m.team_1} size={38} season={m.season} />
            <span className="leading-[1.3]">
              <span className="block text-[17px] font-extrabold">{how(m, cities)}</span>
              <span className="block text-sm leading-[1.3] text-quiet">
                {groundOf(m)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="grid gap-3.5 md:gap-[22px] lg:grid-cols-2">
      <Sheet title="Closest finishes">{list(closest)}</Sheet>
      <Sheet title="Biggest wins">{list(biggest)}</Sheet>
    </div>
  );
}

/* ── Folded tables ───────────────────────────────────────────────────── */

function Blocks({ row, most, paints }: { row: Split; most: number; paints: Paints }) {
  const colors = [
    ...Array<string>(row.a).fill(paints.a.background),
    ...Array<string>(row.other).fill(RESULT.N),
    ...Array<string>(row.b).fill(paints.b.background),
  ];
  return (
    <span aria-hidden className="flex h-[18px] gap-0.5">
      {colors.map((c, i) => (
        <span key={i} style={{ width: `calc(${100 / most}% - 2px)`, background: c }} />
      ))}
    </span>
  );
}

function SplitList({
  rows,
  paints,
  cities,
  nameClass,
}: {
  rows: Split[];
  paints: Paints;
  cities: Cities;
  nameClass: string;
}) {
  const most = Math.max(...rows.map(played), 4);
  return (
    <ul className="grid gap-2">
      {rows.map((r) => (
        <li
          key={r.key}
          className={`grid items-center gap-2.5 ${nameClass}`}
          aria-label={`${r.key}: ${cities.a} ${r.a}, ${cities.b} ${r.b}${r.other > 0 ? `, nobody ${r.other}` : ""}`}
        >
          <span className="text-[15px] leading-[1.2] font-bold">{r.key}</span>
          <Blocks row={r} most={most} paints={paints} />
          <span className="text-right text-base font-extrabold whitespace-nowrap tabular-nums">
            {r.a}–{r.b}
          </span>
        </li>
      ))}
    </ul>
  );
}

function teamFigures(f: Record<Side, Figures>, count: number) {
  const row = (label: string, pick: (x: Figures) => number | null, digits = 0, unit = "") => ({
    label,
    a: pick(f.a),
    b: pick(f.b),
    text: (v: number | null) => (v == null ? "–" : `${v.toFixed(digits)}${unit}`),
  });
  return [
    row("Wins", (x) => x.wins),
    row(count === 1 ? "Total" : "Highest total", (x) => x.highest),
    row("Average score", (x) => x.average, 1),
    row("Boundaries an innings", (x) => x.boundaries, 1),
    row("Sixes an innings", (x) => x.sixes, 1),
    row("Dot balls", (x) => x.dots, 1, "%"),
    row("Tosses won", (x) => x.tosses),
    row("Wins batting first", (x) => x.wonBattingFirst),
    row("Powerplay runs an over", (x) => x.rate.powerplay, 2),
    row("Middle-overs runs an over", (x) => x.rate.middle, 2),
    row("Death-overs runs an over", (x) => x.rate.death, 2),
  ];
}

function TeamFigures({ figures, paints, count }: { figures: Record<Side, Figures>; paints: Paints; count: number }) {
  return (
    <div className="grid gap-3.5 md:gap-3">
      {teamFigures(figures, count).map((r) => {
        const [a, b] = [r.a ?? 0, r.b ?? 0];
        const most = Math.max(a, b);
        const figure = (v: number | null, best: boolean, side: Side) => (
          <span
            className={`tabular-nums ${side === "a" ? "md:text-right" : "max-md:text-right"} ${
              best ? "text-[19px] font-extrabold" : "text-[17px] font-semibold text-quiet"
            }`}
          >
            {r.text(v)}
          </span>
        );
        const bar = (v: number, best: boolean, side: Side) => (
          <span aria-hidden className={`flex h-[18px] ${side === "a" ? "justify-end" : ""}`}>
            <span
              style={{
                width: `${most > 0 ? (100 * v) / most : 0}%`,
                background: best ? paints[side].background : paints[side].faded,
              }}
            />
          </span>
        );
        return (
          <div
            key={r.label}
            className="grid grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)_52px] items-center gap-x-1 md:grid-cols-[64px_minmax(0,1fr)_210px_minmax(0,1fr)_64px] md:gap-x-3.5"
          >
            <span className="col-span-4 text-center text-[15px] leading-[1.3] font-bold md:order-3 md:col-span-1 md:text-base">
              {r.label}
            </span>
            <span className="grid md:order-1">{figure(r.a, a >= b, "a")}</span>
            <span className="md:order-2">{bar(a, a >= b, "a")}</span>
            <span className="md:order-4">{bar(b, b >= a, "b")}</span>
            <span className="grid md:order-5">{figure(r.b, b >= a, "b")}</span>
          </div>
        );
      })}
    </div>
  );
}

const EIGHT = 8;

function Details({
  cities,
  paints,
  meetings,
  figures,
}: {
  cities: Cities;
  paints: Paints;
  meetings: Meeting[];
  figures: Record<Side, Figures>;
}) {
  const line = useLines();
  const grounds = byGround(meetings);
  const n = meetings.length;
  const wins = line("Head to head", pairSubject(cities.a, cities.b));
  const key = (
    <Key
      items={[
        { label: cities.a, color: paints.a.background },
        { label: cities.b, color: paints.b.background },
        ...(meetings.some((m) => m.won == null) ? [{ label: "Nobody won", color: RESULT.N }] : []),
      ]}
    />
  );
  return (
    <Folds>
      {n > 1 && (
        <Fold title="Every season" line="wins for each side, year by year">
          <SplitList
            rows={bySeason(meetings)}
            paints={paints}
            cities={cities}
            nameClass="grid-cols-[48px_minmax(0,1fr)_40px]"
          />
          {key}
          <p className="mt-2 text-sm text-quiet">Each block is a win. {wins}</p>
        </Fold>
      )}
      {n > 1 && (
        <Fold
          title="Every ground"
          line={
            grounds.length > EIGHT
              ? "the eight with the most matches"
              : grounds.length === 1
                ? `every match at ${grounds[0].key}`
                : `all ${numberWord(grounds.length)} of them`
          }
        >
          <SplitList
            rows={grounds.slice(0, EIGHT)}
            paints={paints}
            cities={cities}
            nameClass="grid-cols-[minmax(0,150px)_minmax(0,1fr)_40px] md:grid-cols-[minmax(0,170px)_minmax(0,1fr)_40px]"
          />
          {key}
          <p className="mt-2 text-sm text-quiet">
            {grounds.length > EIGHT ? "The eight grounds where they've played the most." : "Each block is a win."}
          </p>
        </Fold>
      )}
      <Fold title="Eleven team figures" line="totals, dot balls, sixes and more">
        <TeamFigures figures={figures} paints={paints} count={n} />
        {key}
        <p className="mt-2 text-sm text-quiet">The higher number is in solid colour.</p>
      </Fold>
    </Folds>
  );
}

/* ── Doors ───────────────────────────────────────────────────────────── */

function NextDoors({ clubs, cities, meetings }: { clubs: Clubs; cities: Cities; meetings: Meeting[] }) {
  const duelQ = useDuckQuery<{ matches: number }>(DUEL_SQL);
  const duel = duelQ.data?.[0]?.matches;
  const ahead: Side = meetings[meetings.length - 1].lead > 0 ? "a" : "b";
  const club = clubs[ahead];
  const finals = margins(meetings.filter((m) => m.isFinal)).closest;
  const match = finals[0] ?? margins(meetings).closest[0];
  return (
    <Doors>
      <Door
        title="Kohli against Bumrah"
        line={duel ? `Every ball from all ${numberWord(duel)} matches.` : "Every ball from all their matches."}
        href={matchupHref("V Kohli", "JJ Bumrah")}
        background={PAINT.red}
      />
      <Door
        title={club.name}
        line={
          club.isDefunct
            ? `Every finish ${club.firstSeason === club.lastSeason ? `in ${club.firstSeason}` : `from ${club.firstSeason} to ${club.lastSeason}`}, and who played for them.`
            : `Every finish since ${club.firstSeason}, and the players they let go.`
        }
        href={`/team/${club.code}`}
        {...readablePaint(club.name)}
      />
      {match && match.won && (
        <Door
          title={match.isFinal ? `The ${match.season} final` : meetings.length === 1 ? "Their only match" : "Their closest match"}
          line={`${cities[match.won]} win by ${marginWords(match)}${match.isFinal ? "" : ` in ${match.season}`}.`}
          href={matchHref(match)}
          background={PAINT.marigold}
          color={PAINT.ink}
        />
      )}
    </Doors>
  );
}

function marginWords(m: Meeting): string {
  const [n, unit] = m.win_by_runs ? [m.win_by_runs, "run"] : [m.win_by_wickets ?? 0, "wicket"];
  return `${numberWord(n)} ${unit}${n === 1 ? "" : "s"}`;
}

/* ── Teams that never played each other ──────────────────────────────── */

function NeverMet({ clubs, counts }: { clubs: Clubs; counts: Map<string, number> | null }) {
  const met = (club: Franchise) =>
    FRANCHISES.map((f) => ({ f, n: counts?.get(`${club.code}|${f.code}`) ?? 0 }))
      .filter((x) => x.n > 0)
      .sort((x, y) => y.n - x.n);
  return (
    <>
      <Wide>
        <SectionTitle>
          {teamCity(clubs.a.name)} and {teamCity(clubs.b.name)} never met
        </SectionTitle>
        <Lede>{whyNeverMet(clubs.a, clubs.b)}</Lede>
      </Wide>
      <PageBody>
        <div className="grid gap-3.5 md:gap-[22px] lg:grid-cols-2">
          {[clubs.a, clubs.b].map((club) => (
            <Sheet key={club.code} title={`Who ${teamCity(club.name)} ${club.isDefunct ? "played" : "play"}`}>
              {!counts ? (
                <LoadingStrips rows={6} />
              ) : (
                <ul className="grid gap-x-6 sm:grid-cols-2">
                  {met(club).map(({ f, n }) => (
                    <li key={f.code}>
                      <Link
                        href={h2hHref(club, f)}
                        className="link flex min-h-12 items-center justify-between gap-3 border-b border-hairline hover:no-underline"
                      >
                        <Named team={f.name}>{teamCity(f.name)}</Named>
                        <span className="text-[15px] font-semibold">{plural(n, "match", "matches")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Sheet>
          ))}
        </div>
        <Doors>
          {[clubs.a, clubs.b].map((club) => (
            <Door
              key={club.code}
              title={club.name}
              line={club.isDefunct ? "Where they finished, and who played for them." : `Every finish since ${club.firstSeason}, and the players they let go.`}
              href={`/team/${club.code}`}
              {...readablePaint(club.name)}
            />
          ))}
        </Doors>
      </PageBody>
    </>
  );
}
