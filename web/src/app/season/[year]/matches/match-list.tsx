"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { OverBorder } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { matchHref } from "@/lib/match-href";
import { PAINT } from "@/lib/palette";
import { marginText } from "@/lib/results";
import { teamCity } from "@/lib/teams";
import { canonicalVenue, groundName, venueCity } from "@/lib/venues";
import { same, stageOf, STAGE_NAME, type SeasonMatch, type SuperOvers } from "../overview/season-data";
import { shortened, stoppedLine } from "./findings";

/** Runs in overs 1 to 20 for each innings of a match, by match number. */
export type OverRuns = Map<number, [number[], number[]]>;

const COLUMNS =
  "min-[75rem]:grid min-[75rem]:grid-cols-[84px_30px_minmax(0,1.25fr)_minmax(0,1.25fr)_176px_minmax(0,1.75fr)_minmax(0,1.2fr)] min-[75rem]:gap-x-5 min-[75rem]:px-5";

const WIDE = "(min-width: 75rem)";

function subscribe(onChange: () => void) {
  const list = window.matchMedia(WIDE);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/** True when there is room for one match on one line. Same width as `COLUMNS`. */
function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "Sun 31 May" */
function dayOf(date: string): string {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
}

type Common = {
  overs: OverRuns | null;
  notes: Map<number, string>;
  superOver: SuperOvers;
  name: (raw: string) => string;
};

/** Newest first: the final, the playoffs, then the league month by month. */
export function MatchList({ matches, ...rest }: { matches: SeasonMatch[] } & Common) {
  const newest = [...matches].sort((a, b) => b.date.localeCompare(a.date) || b.match_number - a.match_number);
  const inSection = (want: "final" | "playoffs" | "league") =>
    newest.filter((m) => {
      const s = stageOf(m);
      return want === "final" ? s === "final" : want === "league" ? s === "league" || s === "replayed" : s !== "final" && s !== "league" && s !== "replayed";
    });
  const league = inSection("league");
  const months = [...new Set(league.map((m) => m.date.slice(0, 7)))];
  const [final, playoffs] = [inSection("final"), inSection("playoffs")];
  return (
    <div className="min-w-0 bg-white">
      <div
        aria-hidden
        className={`${COLUMNS} sticky top-0 z-[2] hidden min-h-10 items-center bg-pale text-sm font-extrabold`}
      >
        {["Date", "No.", "Batted first", "Batted second", "Runs in each over", "Result", "Ground"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      {final.length > 0 && (
        <section aria-label="Final">
          <Heading background={PAINT.red}>Final</Heading>
          <Rows matches={final} {...rest} />
        </section>
      )}
      {playoffs.length > 0 && (
        <section aria-label="Playoffs">
          <Heading>Playoffs</Heading>
          <Rows matches={playoffs} {...rest} />
        </section>
      )}
      {league.length > 0 && (
        <section aria-label="League">
          <Heading>League</Heading>
          {months.map((month) => (
            <div key={month}>
              <h3 className="bg-pale px-3.5 py-[5px] text-[17px] leading-[1.35] font-extrabold md:px-5">
                {FULL_MONTHS[Number(month.slice(5, 7)) - 1]}
              </h3>
              <Rows matches={league.filter((m) => m.date.startsWith(month))} {...rest} />
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function Heading({ children, background = PAINT.ink }: { children: string; background?: string }) {
  return (
    <h2 className="font-display px-3.5 py-2 text-2xl leading-[1.2] text-white md:px-5" style={{ background }}>
      {children}
    </h2>
  );
}

function Rows({ matches, ...rest }: { matches: SeasonMatch[] } & Common) {
  const wide = useWide();
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 min-[75rem]:grid-cols-1">
      {matches.map((m, i) => (
        <Row key={m.match_number} match={m} sameDay={i > 0 && matches[i - 1].date === m.date} wide={wide} {...rest} />
      ))}
    </ul>
  );
}

function Row({
  match: m,
  sameDay,
  wide,
  overs,
  notes,
  superOver,
  name,
}: { match: SeasonMatch; sameDay: boolean; wide: boolean } & Common) {
  const stage = stageOf(m) === "final" ? "" : STAGE_NAME[stageOf(m)];
  const spikes = overs?.get(m.match_number);
  const note = notes.get(m.match_number);
  const city = venueCity(canonicalVenue(m.venue));
  const player = m.player_of_match ? name(m.player_of_match) : null;
  const none = m.winner == null && m.result !== "tie";
  const over = m.result === "tie" ? superOver(m.season, m.match_number) : null;
  return (
    <li
      className={`border-b border-hairline min-[75rem]:border-b-0 ${
        sameDay ? "" : "min-[75rem]:border-t-2"
      }`}
    >
      <Link
        href={matchHref(m)}
        className={`${COLUMNS} grid h-full grid-cols-[minmax(0,1fr)_auto] content-start gap-x-2.5 px-3.5 pt-[11px] pb-3 text-ink no-underline hover:bg-pale-light focus-visible:-outline-offset-4 md:px-5 min-[75rem]:min-h-[72px] min-[75rem]:content-center min-[75rem]:items-center min-[75rem]:py-2 min-[75rem]:text-[15px] min-[75rem]:leading-[1.25]`}
      >
        <span className="text-sm leading-[1.3] font-bold min-[75rem]:text-[15px] min-[75rem]:font-extrabold">
          <span className={sameDay ? "min-[75rem]:sr-only" : ""}>{dayOf(m.date)}</span>
          {stage && (
            <>
              <span className="min-[75rem]:hidden">, {stage}</span>
              <span className="hidden text-[13px] font-bold text-red min-[75rem]:block">{stage}</span>
            </>
          )}
        </span>
        <span className="text-sm leading-[1.3] font-bold text-quiet min-[75rem]:text-[15px]">
          <span className="min-[75rem]:sr-only">Match </span>
          {m.match_number}
        </span>
        <Side match={m} team={m.team_1} score={m.team_1_score} />
        <Side match={m} team={m.team_2} score={m.team_2_score} />
        <span className="col-span-2 min-[75rem]:col-span-1">
          {none ? (
            <span className="block pt-2 text-sm font-semibold text-quiet min-[75rem]:pt-0">{stoppedLine(m)}</span>
          ) : spikes && (
            <span className="block pt-2 pb-0.5 min-[75rem]:p-0" title={shortened(m)}>
              <OverBorder
                first={spikes[0]}
                second={spikes[1]}
                teams={[m.team_1, m.team_2]}
                width={wide ? 176 : 320}
                height={wide ? 25 : 20}
              />
            </span>
          )}
        </span>
        <span className="col-span-2 pt-1 text-sm leading-[1.35] min-[75rem]:col-span-1 min-[75rem]:pt-0 min-[75rem]:text-[15px] min-[75rem]:leading-[1.25]">
          {note && <span className="block text-sm leading-[1.25] font-extrabold text-red">{note}</span>}
          {m.winner ? (
            <span className="block">
              <strong className="font-extrabold">{teamCity(m.winner)}</strong> won by {marginText(m)}
            </span>
          ) : (
            <span className="block">
              <strong className="font-bold">{none ? "No result" : "Tied"}</strong>
              {over && `, and ${teamCity(over)} won the super over`}
            </span>
          )}
          {player && <span className="hidden text-sm text-quiet min-[75rem]:block">{player}</span>}
          <span className="block text-quiet min-[75rem]:hidden">
            {city}
            {player && `, player of the match ${player}`}
          </span>
        </span>
        <span className="hidden min-[75rem]:block">
          <span className="block">{groundName(m.venue)}</span>
          <span className="block text-[13px] text-quiet">{city}</span>
        </span>
      </Link>
    </li>
  );
}

function Side({ match: m, team, score }: { match: SeasonMatch; team: string; score: string | null }) {
  const won = same(m.winner, team);
  return (
    <span
      className={`col-span-2 flex min-w-0 items-center gap-[9px] pt-[3px] text-[17px] leading-[1.2] min-[75rem]:col-span-1 min-[75rem]:pt-0 min-[75rem]:text-[15px] ${
        won ? "font-extrabold" : "font-medium"
      }`}
    >
      <TeamBadge team={team} size={28} />
      <span className="min-w-0">{teamCity(team)}</span>
      <span
        className={`font-display ml-auto text-[21px] leading-[1.1] font-normal ${won || !m.winner ? "" : "text-quiet"}`}
      >
        {score}
      </span>
    </span>
  );
}
