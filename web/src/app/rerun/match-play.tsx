"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Disc, OverBorder, Sheet } from "@/components/poster";
import { matchHref } from "@/lib/match-href";
import { teamMark } from "@/lib/palette";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { groundName, venueCity } from "@/lib/venues";
import { isPlayoff, same, STAGE_NAME, stageOf, type Standing } from "../season/[year]/overview/season-data";
import {
  formLine,
  liveLine,
  oversText,
  pickLine,
  resultLine,
  scoreAfter,
  tossLine,
  washedOut,
  type Innings,
  type Pick,
  type RerunMatch,
} from "./rerun";

/** How long each over stays up, in thousandths of a second. */
const OVER_TIME = 260;

const stillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One match of the rerun. First the two sides to pick from, then both innings
 * an over at a time, then the result.
 */
export function MatchPlay({
  match: m,
  innings,
  table,
  pick,
  open,
  opens,
  onPick,
  onDone,
}: {
  match: RerunMatch;
  innings: [Innings, Innings];
  /** The table before the day's matches. */
  table: readonly Standing[];
  pick: Pick | undefined;
  /** False until the day comes round. The winner can be picked, but not shown. */
  open: boolean;
  /** When it opens, "10 February". */
  opens: string;
  onPick: (pick: Pick) => void;
  onDone: () => void;
}) {
  const phone = usePhone();
  const total = innings[0].runs.length + innings[1].runs.length;
  const [over, setOver] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Someone who comes back to a match they have seen gets the result straight away.
  const shown = playing ? over : pick?.seen ? total : 0;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setOver((n) => Math.min(n + 1, total)), OVER_TIME);
    return () => window.clearInterval(timer);
  }, [playing, total]);

  const finished = shown >= total;
  useEffect(() => {
    if (!playing || !finished) return;
    const rest = window.setTimeout(() => {
      setPlaying(false);
      onDone();
    }, 0);
    return () => window.clearTimeout(rest);
  }, [playing, finished, onDone]);

  const start = () => {
    setOver(stillness() ? total : 0);
    setPlaying(true);
  };
  const choose = (team: string) => {
    onPick({ team, seen: open });
    if (open) start();
  };

  const stage = STAGE_NAME[stageOf(m)] || `Match ${m.match_number}`;
  const title = `${teamCity(m.team_1)} v ${teamCity(m.team_2)}`;
  const place = [groundName(m.venue), venueCity(m.venue)].filter(Boolean).join(", ");
  const sheet = (body: React.ReactNode) => (
    <Sheet title={title} name={stage}>
      <p className="mb-3.5 text-[15px] leading-[1.4] font-semibold text-quiet">
        {place}. {tossLine(m)}
      </p>
      {body}
    </Sheet>
  );

  if (washedOut(m)) {
    return (
      <Sheet title={title} name={stage}>
        <p className="mb-3.5 text-[15px] leading-[1.4] font-semibold text-quiet">{place}.</p>
        <p className="text-lg leading-[1.4] font-bold">
          It rained and they never got to bowl a ball, so both teams got a point.
        </p>
      </Sheet>
    );
  }

  if (!pick?.seen || !open) {
    return sheet(
      <>
        <p className="mb-3 text-lg leading-[1.3] font-extrabold">Who wins?</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[m.team_1, m.team_2].map((team) => {
            const on = pick !== undefined && same(pick.team, team);
            return (
              <button
                key={team}
                type="button"
                aria-pressed={pick === undefined ? undefined : on}
                onClick={() => choose(team)}
                className={`flex min-h-[76px] cursor-pointer items-center gap-3.5 border-2 border-ink px-3.5 py-2.5 text-left ${
                  on ? "bg-marigold" : "bg-white hover:bg-pale-light"
                }`}
              >
                <Disc team={team} size={52} season={m.season} />
                <span className="min-w-0">
                  <span className="font-display block text-[26px] leading-[1.1]">{teamCity(team)}</span>
                  <span className="block text-[15px] leading-[1.35] font-semibold">
                    {formLine(team, table, isPlayoff(m))}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {open ? (
          <div className="mt-3.5">
            {pick?.team ? (
              <Button onClick={() => choose(pick.team)}>Watch it with {teamCity(pick.team)} as your pick</Button>
            ) : (
              <Button onClick={() => choose("")}>Watch without picking</Button>
            )}
          </div>
        ) : (
          <p role="status" className="mt-3.5 text-base leading-[1.4] font-semibold">
            {pick
              ? `You picked ${teamCity(pick.team)}. Come back on ${opens} to see how they got on.`
              : `You can pick now, and we'll show you the match on ${opens}.`}
          </p>
        )}
      </>,
    );
  }

  const first = innings[0].runs.length;
  const sides = [
    { team: m.team_1, overs: m.team_1_overs, gone: Math.min(shown, first), of: innings[0] },
    { team: m.team_2, overs: m.team_2_overs, gone: Math.max(0, shown - first), of: innings[1] },
  ];
  return sheet(
    <>
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:items-center">
        <div>
          {sides.map((s) => {
            const won = finished && same(m.winner, s.team);
            return (
              <div key={s.team} className="flex items-center gap-3 border-b border-hairline py-2.5">
                <span aria-hidden className="h-10 w-1.5 shrink-0" style={{ background: teamMark(s.team) }} />
                <Disc team={s.team} size={40} season={m.season} />
                <span className={`min-w-0 flex-1 text-lg leading-[1.2] ${won ? "font-extrabold" : "font-semibold"}`}>
                  {teamCity(s.team)}
                  <span className="block text-sm font-semibold text-quiet">
                    {s.gone === 0 ? "Yet to bat" : finished ? oversText(s.overs) : oversText(s.gone)}
                  </span>
                </span>
                <span className="font-display text-[32px] leading-none tabular-nums">
                  {scoreAfter(s.of, s.gone) ?? "–"}
                </span>
              </div>
            );
          })}
        </div>
        <OverBorder
          first={innings[0].runs.slice(0, sides[0].gone)}
          second={innings[1].runs.slice(0, sides[1].gone)}
          wickets={[innings[0].wickets.slice(0, sides[0].gone), innings[1].wickets.slice(0, sides[1].gone)]}
          teams={[m.team_1, m.team_2]}
          width={phone ? 340 : 760}
          height={phone ? 74 : 104}
        />
      </div>
      <p className="mt-2.5 text-sm leading-[1.45] text-quiet">
        Each spike is an over, and a taller one means more runs. {teamCity(m.team_1)} point up and{" "}
        {teamCity(m.team_2)} point down. A ring is a wicket.
      </p>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="min-h-[1.35em] text-lg leading-[1.35] font-bold md:text-xl">
          {/* Read out once, at the end, and not after every over. */}
          <span role="status">{finished ? `${resultLine(m)} ${pickLine(m, pick.team)}`.trim() : ""}</span>
          {!finished && shown > 0 && liveLine(m, innings, shown)}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {finished ? (
            <>
              <Button onClick={start}>Watch it again</Button>
              <Link href={matchHref(m)} className="link text-base font-bold">
                See the whole match
              </Link>
            </>
          ) : (
            <Button onClick={() => setOver(total)}>Skip to the end</Button>
          )}
        </div>
      </div>
    </>,
  );
}
