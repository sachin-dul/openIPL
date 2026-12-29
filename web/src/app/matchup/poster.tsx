"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { BallTape, Key } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { formatDate, numberWord, plural, timesWord } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { BALL, BALL_KEY, contrast, PAINT } from "@/lib/palette";
import { franchiseByName } from "@/lib/franchises";
import { teamCity, teamColor } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import type { Act } from "./findings";
import { PHASES, strikeRate, type Meeting, type Phase, type Rivalry } from "./rivalry";
import type { Player } from "./use-players";

/** "28 Mar 2019", the short form the rows on the poster use. */
export function shortDate(iso: string): string {
  return formatDate(iso).replace(/[A-Z][a-z]+/, (month) => month.slice(0, 3));
}

/**
 * A team's colour when it reads well on white, or aubergine when it doesn't.
 * Bengaluru's red is so close to the red around the poster that it is printed
 * in that red.
 */
export function nameColor(team: string): string {
  if (franchiseByName(team)?.code === "RCB") return PAINT.red;
  const c = teamColor(team);
  return contrast(c, "#ffffff") >= 3 ? c : PAINT.ink;
}

/** Names longer than `room` letters go on two lines, split as evenly as they allow. */
export function nameLines(name: string, room: number): string[] {
  if (name.length <= room) return [name];
  const words = name.split(" ");
  if (words.length === 1) return [name];
  let best = 1;
  const longest = (i: number) =>
    Math.max(words.slice(0, i).join(" ").length, words.slice(i).join(" ").length);
  for (let i = 1; i < words.length; i++) if (longest(i) <= longest(best)) best = i;
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

/** How wide each letter of the poster lettering is, in hundredths of its size. */
const LETTER: Record<string, number> = {
  " ": 20, "'": 26, "-": 57, ".": 30,
  A: 70, B: 76, C: 69, D: 77, E: 67, F: 63, G: 76, H: 83, I: 40, J: 59, K: 79, L: 65, M: 103,
  N: 73, O: 73, P: 68, Q: 73, R: 76, S: 69, T: 76, U: 79, V: 73, W: 114, X: 81, Y: 79, Z: 73,
  a: 65, b: 68, c: 54, d: 66, e: 56, f: 42, g: 64, h: 71, i: 37, j: 34, k: 70, l: 37, m: 105,
  n: 72, o: 66, p: 69, q: 68, r: 58, s: 59, t: 43, u: 69, v: 60, w: 93, x: 60, y: 62, z: 66,
};

/** The width of a line of poster lettering, as a multiple of its size. */
function lineWidth(line: string): number {
  return [...line].reduce((sum, c) => sum + (LETTER[c] ?? 70), 0) / 100;
}

/** One player's name as big as the poster allows, with the logo beside it. */
export function PosterName({
  player,
  team,
  logo,
}: {
  player: Player;
  team: string;
  logo: "left" | "right";
}) {
  const phone = usePhone();
  const lines = nameLines(player.name, phone ? 15 : 20);
  const widest = Math.max(...lines.map(lineWidth), 3) + 0.08;
  const badge = phone ? (widest > 7 ? 50 : 60) : 104;
  const style: CSSProperties = {
    color: nameColor(team),
    fontSize: `clamp(20px, calc((100cqw - ${badge + (phone ? 12 : 26)}px) / ${widest.toFixed(2)}), ${phone ? 42 : lines.length > 1 ? 84 : 112}px)`,
  };
  const mark = <TeamBadge team={team} size={badge} />;
  return (
    <span className="flex items-center justify-center gap-3 md:gap-[26px]">
      {logo === "left" && mark}
      <Link
        href={`/player/${encodeURIComponent(player.id)}`}
        className="font-display min-w-0 leading-[1.02] hover:underline hover:decoration-4 hover:underline-offset-8"
        style={style}
      >
        {lines.map((l) => (
          <span key={l} className="block whitespace-nowrap">
            {l}
          </span>
        ))}
      </Link>
      {logo === "right" && mark}
    </span>
  );
}

export function outWords(outs: number): string {
  return outs === 0 ? "never out" : `out ${timesWord(outs)}`;
}

/** "18 meetings, 108 balls, 159 runs, out 5 times" */
export function totalsLine({ total, meetings }: Rivalry): string {
  const outs = total.outs === 0 ? "never out" : total.outs <= 2 ? `out ${timesWord(total.outs)}` : `out ${total.outs} times`;
  return `${plural(meetings.length, "meeting")}, ${plural(total.balls, "ball")}, ${plural(total.runs, "run")}, ${outs}`;
}

export function Totals({ rivalry }: { rivalry: Rivalry }) {
  return (
    <p className="mt-3 border-y-4 border-ink py-2 text-center text-[17px] leading-[1.25] font-extrabold md:mt-4 md:py-[9px] md:text-[26px]">
      {totalsLine(rivalry)}
    </p>
  );
}

export const PHASE_NAME: Record<Phase, string> = {
  powerplay: "Powerplay",
  middle: "Middle overs",
  death: "Death overs",
};

export function ByPhase({ phases }: { phases: Rivalry["phases"] }) {
  return (
    <div>
      <dl className="grid grid-cols-3 border-y-2 border-ink">
        {PHASES.map((p, i) => {
          const t = phases[p];
          const rate = strikeRate(t);
          return (
            <div
              key={p}
              className={`flex flex-col px-1 py-2.5 text-center md:p-3 ${i > 0 ? "border-l-2 border-ink" : ""}`}
            >
              <dt className="order-2 text-sm leading-[1.25] font-bold md:text-[17px]">{PHASE_NAME[p]}</dt>
              <dd className="font-display order-1 text-[34px] leading-[1.05] md:text-[52px]">
                {rate == null ? "–" : Math.round(rate)}
              </dd>
              <dd className="order-3 text-sm leading-[1.25] font-bold md:text-[17px]">
                {t.balls === 0 ? "no balls" : outWords(t.outs)}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-1.5 text-center text-sm leading-[1.4] font-semibold text-quiet">Runs per 100 balls</p>
    </div>
  );
}

export function phasesUsed(phases: Rivalry["phases"]): Phase[] {
  return PHASES.filter((p) => phases[p].balls > 0);
}

/** Every meeting, ball by ball, in chapters when the rivalry has them. */
export function Meetings({ acts, notes, count }: { acts: Act[]; notes: Map<string, string>; count: number }) {
  const all = acts.flatMap((a) => a.meetings);
  const tape = all.flatMap((m) => m.tape);
  const few = tape.length <= 12;
  return (
    <div className={acts[0]?.title ? "" : "mt-2 md:mt-3"}>
      {acts.map((act, i) => {
        const before = acts.slice(0, i).reduce((n, a) => n + a.meetings.length, 0);
        return (
          <section key={act.meetings[0].key}>
            {act.title && (
              <h3 className="font-display flex flex-wrap items-baseline justify-center gap-x-3.5 pt-3.5 pb-1.5 text-center text-2xl leading-[1.12] text-red md:pt-5 md:pb-2 md:text-[34px]">
                {act.title}
                {act.line && (
                  <span className="font-sans text-base leading-[1.12] font-bold text-ink md:text-[19px]">{act.line}</span>
                )}
              </h3>
            )}
            <ol>
              {act.meetings.map((m, j) => (
                <MeetingRow
                  key={m.key}
                  m={m}
                  number={count > 1 ? before + j + 1 : null}
                  note={notes.get(m.key)}
                  big={few}
                />
              ))}
            </ol>
          </section>
        );
      })}
      <Key
        className="mt-[18px]"
        items={[
          ...BALL_KEY.filter((k) => !few || tape.some((b) => BALL[b].background === k.color)),
          ...(tape.includes("n") ? [{ label: "No-ball, no run", color: BALL.n.background, outline: true }] : []),
        ]}
      />
    </div>
  );
}

function MeetingRow({
  m,
  number,
  note,
  big,
}: {
  m: Meeting;
  number: number | null;
  note?: string;
  big: boolean;
}) {
  const phone = usePhone();
  const size = big ? (phone ? 36 : 44) : phone ? 21 : 30;
  const score = (
    <span className="text-right text-base leading-[1.3] whitespace-nowrap md:text-lg">
      {note && !phone && <span className="pr-3 text-[15px] font-semibold text-quiet">{note}</span>}
      <strong className="font-extrabold">
        {m.runs} off {m.balls}
      </strong>
      {m.out ? (
        <>
          , <strong className="font-extrabold text-red">{m.out}</strong>
        </>
      ) : (
        m.gone && <span className="font-semibold text-quiet">, {m.gone}</span>
      )}
    </span>
  );
  const tape = (
    <BallTape
      balls={m.tape}
      size={size}
      gap={phone ? 2 : 3}
      label={`${numberWord(m.balls, true)} ${m.balls === 1 ? "ball" : "balls"}`}
    />
  );
  const title = `${teamCity(m.team)} batting against ${teamCity(m.against)}`;
  return (
    <li>
      <Link
        href={matchHref({ ...m, cricsheet_match_id: m.match_id })}
        title={title}
        className="block py-[7px] text-ink no-underline hover:bg-pale-light max-md:border-t max-md:border-hairline md:py-[5px]"
      >
        <span className="mb-1 flex justify-between gap-2.5 text-base leading-[1.3] md:hidden">
          <span className="font-bold">
            {number != null && `${number}. `}
            {shortDate(m.date)}
          </span>
          {score}
        </span>
        <span
          className={`md:grid md:items-center md:gap-3.5 ${
            number != null
              ? "md:grid-cols-[34px_118px_auto_minmax(12px,1fr)_auto]"
              : "md:grid-cols-[118px_auto_minmax(12px,1fr)_auto]"
          }`}
        >
          {number != null && (
            <span className="font-display text-right text-[21px] leading-none text-red max-md:hidden">{number}</span>
          )}
          <span className="text-[17px] leading-tight font-bold whitespace-nowrap max-md:hidden">{shortDate(m.date)}</span>
          {tape}
          <span aria-hidden className="h-0 min-w-3 border-b-[3px] border-dotted border-faint max-md:hidden" />
          <span className="max-md:hidden">{score}</span>
        </span>
        {note && phone && <span className="mt-[3px] block text-sm leading-[1.3] text-quiet">{note}</span>}
      </Link>
    </li>
  );
}
