"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Band,
  Disc,
  Door,
  Doors,
  Dropdown,
  EmptyLine,
  ErrorStrip,
  Fold,
  Folds,
  Key,
  LoadingFigure,
  LoadingStrips,
  Note,
  PageBody,
  Sheet,
  teamDoor,
} from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { count, numberWord } from "@/lib/format";
import { FRANCHISES } from "@/lib/franchises";
import { PAINT, PAPER, teamMark, teamPaint } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { LATEST_SEASON, SEASONS } from "@/lib/seasons";
import { usePhone } from "@/lib/use-phone";
import {
  cityOf,
  fullName,
  namesBySeason,
  runsAfterLeaving,
  wallOrder,
  type AwayRuns,
  type Careers,
  type Finish,
} from "../teams/history";
import { runsApart, topTwo } from "../teams/findings";
import { BeforeAfter, BeforeAfterKey } from "../teams/parts";
import { useCareers, useFinishes, useMatchRows } from "../teams/use-history";
import { AuctionSection } from "./auction/auction-section";
import {
  awayOrder,
  awayTitle,
  headline,
  keptLine,
  keptRows,
  keptTitle,
  letGoTitle,
  missingLine,
  notSeen,
  posterName,
  transitionsBetween,
  travellers,
  type Transition,
} from "./findings";
import { CityOrCode, Kept } from "./kept";
import { TransferSankey } from "./sankey";
import { TeamMoves } from "./team-moves";
import { Tickets } from "./tickets";

const FIRST_SEASON = SEASONS[0];
/** Three seasons unless the address says otherwise. */
const DEFAULT_WINDOW = 2;
const SEASON_MOVES = "season-moves";

export function TransfersContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { from, to } = windowOf(params.get("from"), params.get("to"));

  const go = (nextFrom: number, nextTo: number) => {
    const next = new URLSearchParams(params.toString());
    next.set("from", String(nextFrom));
    next.set("to", String(nextTo));
    router.push(`/transfers?${next.toString()}`, { scroll: false });
  };
  const setFrom = (y: number) => go(y, y >= to ? y + 1 : to);
  const setTo = (y: number) => go(y <= from ? y - 1 : from, y);

  const careers = useCareers();
  const finishes = useFinishes();
  const years = useMemo(() => Array.from({ length: to - from + 1 }, (_, i) => from + i), [from, to]);
  const transitions = useMemo(
    () => (careers.data ? transitionsBetween(careers.data, years) : null),
    [careers, years],
  );
  const lead = useMemo(
    () => (transitions && finishes.data && careers.data ? headline(transitions, finishes.data, careers.data) : null),
    [transitions, finishes, careers],
  );
  const tickets = useMemo(
    () => (careers.data && to - from >= 2 ? travellers(careers.data, to) : []),
    [careers, from, to],
  );

  const broken = careers.status === "error" || finishes.status === "error";
  const waiting = !broken && (!transitions || !finishes.data);

  return (
    <>
      <AuctionSection below={SEASON_MOVES} />
      <div id={SEASON_MOVES} />
      <Band paint="ink" under={tickets.length > 0 ? PAINT.marigold : undefined}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-[18px]">
          <div className="min-w-0 flex-[1_1_300px] md:flex-[1_1_620px]">
            {(lead || waiting) && <p className="mb-1.5 text-[17px] font-extrabold text-glow">Season to season</p>}
            <h2 className="font-display text-[clamp(34px,5.4vw,72px)] leading-[1.04] text-balance">
              {waiting ? <LoadingFigure width="min(100%, 13ch)" /> : (lead?.title ?? "Season to season")}
            </h2>
            <p className="mt-3 text-[17px] leading-[1.35] font-bold md:text-xl">
              Player moves between IPL {from} and IPL {to}. We only count players who got a game.
            </p>
          </div>
          <div className="flex gap-3.5">
            <SeasonPicker
              label="From"
              value={from}
              options={SEASONS.filter((y) => y < LATEST_SEASON)}
              onChange={setFrom}
              align="left"
            />
            <SeasonPicker
              label="To"
              value={to}
              options={SEASONS.filter((y) => y > FIRST_SEASON)}
              onChange={setTo}
              align="right"
            />
          </div>
        </div>
      </Band>

      {tickets.length > 0 && careers.data && <Tickets list={tickets} careers={careers.data} to={to} />}

      <PageBody>
        {broken ? (
          <Sheet title="Where players went">
            <ErrorStrip />
          </Sheet>
        ) : !transitions || !finishes.data || !careers.data ? (
          <Sheet title="Where players went">
            <LoadingStrips rows={8} />
          </Sheet>
        ) : transitions.every((t) => t.moves.length === 0) ? (
          <Sheet title="Where players went">
            <EmptyLine>Nobody changed teams between these seasons.</EmptyLine>
          </Sheet>
        ) : (
          <Movement
            years={years}
            transitions={transitions}
            finishes={finishes.data}
            careers={careers.data}
            leadTeam={lead?.code ?? null}
          />
        )}
      </PageBody>
    </>
  );
}

/** Seasons from the address, falling back to the last three. */
function windowOf(fromText: string | null, toText: string | null): { from: number; to: number } {
  const valid = (text: string | null) => (text != null && SEASONS.includes(Number(text)) ? Number(text) : null);
  const askedTo = valid(toText);
  const to = askedTo != null && askedTo > FIRST_SEASON ? askedTo : LATEST_SEASON;
  const askedFrom = valid(fromText);
  const from = askedFrom != null && askedFrom < to ? askedFrom : Math.max(FIRST_SEASON, to - DEFAULT_WINDOW);
  return { from, to };
}

function SeasonPicker({
  label,
  value,
  options,
  onChange,
  align,
}: {
  label: string;
  value: number;
  options: number[];
  onChange: (y: number) => void;
  align: "left" | "right";
}) {
  return (
    <div>
      <span aria-hidden className="block pb-1 text-base font-bold">
        {label}
      </span>
      <Dropdown
        dark
        label={`${label} season`}
        align={align}
        className="[&>button]:text-lg"
        value={value}
        onChange={onChange}
        options={[...options].reverse().map((y) => ({ value: y, label: String(y) }))}
      />
    </div>
  );
}

function Movement({
  years,
  transitions,
  finishes,
  careers,
  leadTeam,
}: {
  years: number[];
  transitions: Transition[];
  finishes: Map<string, Finish[]>;
  careers: Careers;
  leadTeam: string | null;
}) {
  const phone = usePhone();
  const [picked, setPicked] = useState<string | null>(null);
  const to = years[years.length - 1];

  const nameIn = useMemo(() => namesBySeason(careers), [careers]);
  const away = useMemo(() => runsAfterLeaving(careers), [careers]);
  const now = useMemo(() => new Set(FRANCHISES.filter((f) => !f.isDefunct).map((f) => f.code)), []);
  const teams = useMemo(
    () =>
      [...new Set(transitions.flatMap((t) => [...t.leftTeams, ...t.rightTeams]))].sort((a, b) =>
        fullName(a).localeCompare(fullName(b)),
      ),
    [transitions],
  );
  const counts = useMemo(() => new Map(keptRows(transitions).map((r) => [r.code, r.counts])), [transitions]);

  // A team picked in one window may not have played in the next.
  const focus = picked && teams.includes(picked) ? picked : null;
  const open = focus ?? (leadTeam && teams.includes(leadTeam) ? leadTeam : teams[0]);
  const lost = awayOrder(away, now);
  const most = [...lost].sort((a, b) => b.after - a.after)[0];
  const keptName = "Players kept from one season to the next";
  const awayName = "Runs before and after leaving";
  const kept = keptTitle(transitions, finishes);
  const logo = <Disc team={nameIn(open, to)} season={to} size={36} />;
  const gone = awayTitle(lost);

  return (
    <>
      <div
        className={`grid gap-3.5 md:gap-[22px] ${
          transitions.length > 6 ? "grid-cols-[minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1fr)]"
        }`}
      >
        <Sheet title={kept ?? keptName} name={kept ? keptName : undefined}>
          <Kept transitions={transitions} nameIn={nameIn} />
        </Sheet>
        <Sheet title={gone ?? awayName} name={gone ? awayName : undefined}>
          <AwayTeams teams={lost} />
        </Sheet>
      </div>
      {most && <LetGo team={most} />}
      <NotSeen careers={careers} to={to} />

      <Sheet title={`Every move, all ${numberWord(teams.length)} teams`} name="Where players went">
        <TransferSankey years={years} transitions={transitions} picked={focus} onPick={setPicked} nameIn={nameIn} />
        <Key items={[{ label: "Did not play the season before, or the season after", color: PAPER.faint }]} />
        <Note>{phone ? "Tap" : "Hover over"} a band to see who moved. Pick a team to see just its players.</Note>
      </Sheet>

      <Sheet
        title={
          phone ? (
            <span className="flex w-[calc(100vw-28px)] max-w-full items-center justify-between gap-3">
              <span>{`${fullName(open)}, in and out`}</span>
              {logo}
            </span>
          ) : (
            `${fullName(open)}, in and out`
          )
        }
        right={phone ? undefined : logo}
      >
        <TeamMoves code={open} transitions={transitions} nameIn={nameIn} />
      </Sheet>
      <Folds>
        {teams
          .filter((c) => c !== open)
          .map((c) => (
            <Fold key={c} title={fullName(c)} line={keptLine(counts.get(c) ?? [])}>
              <TeamMoves code={c} transitions={transitions} nameIn={nameIn} />
            </Fold>
          ))}
      </Folds>
      <TransfersDoors finishes={finishes} />
      <span className="sr-only" aria-live="polite">
        {focus ? `Showing ${fullName(focus)}` : ""}
      </span>
    </>
  );
}

function AwayTeams({ teams }: { teams: AwayRuns[] }) {
  return (
    <>
      <BeforeAfter
        height={13}
        reach={80}
        figures="text-sm"
        nameWidth="grid-cols-[84px_minmax(0,1fr)] md:grid-cols-[150px_minmax(0,1fr)]"
        rows={teams.map((t) => ({
          key: t.code,
          label: (
            <span className="flex items-center gap-[9px] text-base font-bold">
              <TeamBadge team={fullName(t.code)} size={30} />
              <CityOrCode code={t.code} />
            </span>
          ),
          before: t.before,
          after: t.after,
          color: teamMark(fullName(t.code)),
        }))}
      />
      <Key
        items={[
          {
            label: "Runs for the team",
            color: `linear-gradient(90deg, ${teamMark("Mumbai Indians")} 50%, ${teamMark("Royal Challengers Bengaluru")} 50%)`,
          },
          { label: "Made elsewhere since leaving", color: PAPER.faint },
        ]}
      />
      <Note>This covers anyone who&apos;s been in the squad. Their runs count from the season after they left.</Note>
    </>
  );
}

/** The team whose old players have made the most since leaving. */
function LetGo({ team }: { team: AwayRuns }) {
  const { resolve } = usePlayerNames();
  const city = cityOf(team.code);
  return (
    <Sheet title={letGoTitle(team.code, team.players[0], resolve) ?? `Players who left ${city}`}>
      <BeforeAfter
        nameWidth="grid-cols-[128px_minmax(0,1fr)] md:grid-cols-[170px_minmax(0,1fr)]"
        rows={team.players.slice(0, 6).map((p) => ({
          key: p.player,
          label: <PlayerLink name={p.player} />,
          before: p.before,
          after: p.after,
          color: teamMark(fullName(team.code)),
        }))}
      />
      <BeforeAfterKey team={fullName(team.code)} before={`Runs for ${city}`} after="Runs for others since leaving" />
    </Sheet>
  );
}

function NotSeen({ careers, to }: { careers: Careers; to: number }) {
  const { resolve } = usePlayerNames();
  const list = useMemo(() => notSeen(careers, to), [careers, to]);
  if (list.length === 0) return null;
  return (
    <section>
      <h2 className="font-display px-4 text-[28px] leading-[1.1] md:px-0 md:text-[38px]">{`Not seen in ${to}`}</h2>
      <ul className="sleek-scroll flex gap-[18px] overflow-x-auto px-4 pt-3 pb-2.5 md:grid md:grid-cols-5 md:overflow-visible md:px-0 md:pt-4 md:pb-1">
        {list.map((m) => (
          <li key={m.player} className="w-[196px] shrink-0 md:w-auto">
            <PlayerLink
              name={m.player}
              className="bill flex h-full flex-col bg-white text-ink no-underline"
            >
              <span className="flex justify-center py-3.5" style={{ background: teamPaint(m.team).background }}>
                <Disc team={m.team} season={m.season} size={84} />
              </span>
              <span className="flex flex-1 flex-col px-3.5 pt-3 pb-3.5">
                <span className="font-display min-h-12 text-[23px] leading-[1.05]">{posterName(m.player, resolve(m.player))}</span>
                <span className="font-display text-[40px] leading-[1.05]">{count(m.figure)}</span>
                <span className="text-[15px] leading-[1.3] font-bold">{missingLine(m, to, LATEST_SEASON)}</span>
                {m.back && <span className="text-[15px] leading-[1.3] font-semibold text-quiet">Back in {m.back}</span>}
              </span>
            </PlayerLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TransfersDoors({ finishes }: { finishes: Map<string, Finish[]> }) {
  const matches = useMatchRows();
  const pair = topTwo(wallOrder(finishes), finishes);
  const [a, b] = pair?.codes ?? [];
  return (
    <Doors>
      <Door
        title={`All ${numberWord(FRANCHISES.length)} teams`}
        line="How every team has finished since 2008."
        href="/teams"
        background={PAINT.teal}
      />
      <Door
        title="One team for life"
        line="Players who stuck with one team."
        href="/players?ask=one-team"
        background={PAINT.red}
      />
      {pair && a && b && (
        <Door
          title={`${cityOf(a)} v ${cityOf(b)}`}
          line={(matches.data && runsApart(pair.line, matches.data, [a, b])) ?? pair.line}
          href={`/h2h?team1=${encodeURIComponent(fullName(a))}&team2=${encodeURIComponent(fullName(b))}`}
          {...teamDoor(fullName(b))}
        />
      )}
    </Doors>
  );
}
