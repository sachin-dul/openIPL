"use client";

import { Fragment } from "react";
import { Arrow } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { cityOf } from "../teams/history";
import { ARRIVED, GONE, type Move, type Transition } from "./findings";

type NameIn = (code: string, season: number) => string;

/** Steps shown straight away. Older ones open from one line. */
const RECENT = 3;

/** Everyone one team signed and lost, one block for each pair of seasons. */
export function TeamMoves({
  code,
  transitions,
  nameIn,
}: {
  code: string;
  transitions: Transition[];
  nameIn: NameIn;
}) {
  const mine = transitions.filter((t) => t.leftTeams.includes(code) || t.rightTeams.includes(code));
  const recent = mine.slice(-RECENT);
  const earlier = mine.slice(0, -RECENT);
  const show = (list: Transition[]) =>
    list.map((t) => <Step key={t.toYear} code={code} step={t} nameIn={nameIn} />);
  return (
    <div className="grid gap-5">
      {earlier.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2.5 text-base font-extrabold hover:text-red">
            <Arrow size={11} className="group-open:rotate-180" />
            Earlier seasons, {earlier[0].fromYear} to {earlier[earlier.length - 1].toYear}
          </summary>
          <div className="mt-2 grid gap-5">{show(earlier)}</div>
        </details>
      )}
      {show(recent)}
    </div>
  );
}

function Step({ code, step: t, nameIn }: { code: string; step: Transition; nameIn: NameIn }) {
  const missing = !t.leftTeams.includes(code) ? t.fromYear : !t.rightTeams.includes(code) ? t.toYear : null;
  return (
    <section
      aria-label={`${t.fromYear} to ${t.toYear}`}
      className="[section+&]:border-t [section+&]:border-hairline [section+&]:pt-4"
    >
      <h3 className="flex items-baseline justify-between gap-3 bg-pale px-3 py-1.5 text-lg leading-[1.3] font-extrabold">
        <span>
          {t.fromYear} to {t.toYear}
        </span>
        <span className="text-right text-base font-bold">
          {missing ? `No team in ${missing}` : `${t.kept.get(code)?.length ?? 0} kept`}
        </span>
      </h3>
      <div className="mt-3 grid grid-cols-2 gap-x-3.5 gap-y-4 md:gap-x-7">
        <Side word="in" moves={t.moves.filter((m) => m.to === code)} end="from" season={t.fromYear} nameIn={nameIn} />
        <Side word="out" moves={t.moves.filter((m) => m.from === code)} end="to" season={t.toYear} nameIn={nameIn} />
      </div>
    </section>
  );
}

function Side({
  word,
  moves,
  end,
  season,
  nameIn,
}: {
  word: "in" | "out";
  moves: Move[];
  /** Which end of the move the other team is on. */
  end: "from" | "to";
  /** The season the player was somewhere else. */
  season: number;
  nameIn: NameIn;
}) {
  const nowhere = (m: Move) => m[end] === ARRIVED || m[end] === GONE;
  const ordered = [...moves].sort(
    (a, b) => Number(nowhere(b)) - Number(nowhere(a)) || b.players.length - a.players.length,
  );
  const total = moves.reduce((n, m) => n + m.players.length, 0);
  return (
    <div className="min-w-0">
      <p className={`flex items-baseline gap-2 border-b-[3px] pb-[3px] text-[17px] font-extrabold ${word === "in" ? "border-teal-mark" : "border-red"}`}>
        <span className="font-display text-[34px] leading-none">{total}</span>
        {word}
      </p>
      <ul className="mt-[9px] grid gap-[7px]">
        {ordered.map((m) => (
          <li
            key={m[end]}
            className="grid grid-cols-[26px_minmax(0,1fr)] items-start gap-x-2.5 text-[15px] leading-[1.38]"
          >
            {nowhere(m) ? (
              <span aria-hidden className="mt-[3px] size-[18px] justify-self-center bg-faint" />
            ) : (
              <TeamBadge team={nameIn(m[end], season)} season={season} size={26} />
            )}
            <span className="min-w-0 pt-0.5 [overflow-wrap:anywhere]">
              <strong className={`font-extrabold ${nowhere(m) ? "text-quiet" : ""}`}>
                {nowhere(m) ? `Did not play in ${season}` : cityOf(m[end])}:
              </strong>{" "}
              {m.players.map((p, i) => (
                <Fragment key={p}>
                  {i > 0 && ", "}
                  <PlayerLink name={p} inline />
                </Fragment>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
