"use client";

import { Fragment } from "react";
import { Arrow, Lede, SectionTitle, Wide } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { numberWord } from "@/lib/format";
import { kitColor, PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { LATEST_SEASON, SEASONS } from "@/lib/seasons";
import { usePhone } from "@/lib/use-phone";
import type { Careers } from "../teams/history";
import { travellersLine, type Traveller } from "./findings";

type Career = NonNullable<ReturnType<Careers["get"]>>;

const TICKETS = 8;

/** Players who had a different team in each of the last three seasons. */
export function Tickets({ list, careers, to }: { list: Traveller[]; careers: Careers; to: number }) {
  const rest = list.slice(TICKETS);
  return (
    <Wide background={PAINT.marigold} label="Three seasons, three teams">
      <SectionTitle>Three seasons, three teams</SectionTitle>
      <Lede>{travellersLine(list.length, to)}</Lede>
      <ul className="mt-[22px] grid gap-3.5 md:grid-cols-2 md:gap-[22px]">
        {list.slice(0, TICKETS).map((t) => (
          <li key={t.player} className="min-w-0">
            <TeamTicket player={t.player} seasons={careers.get(t.player)!} to={to} />
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <p className="mt-5 max-w-[900px] text-[17px] leading-[1.6] font-semibold">
          {numberWord(rest.length, true)} more {rest.length === 1 ? "player" : "players"} did the same:{" "}
          {rest.map((t, i) => (
            <Fragment key={t.player}>
              {i > 0 && ", "}
              <PlayerLink name={t.player} inline className="font-extrabold underline underline-offset-4" />
            </Fragment>
          ))}
          .
        </p>
      )}
    </Wide>
  );
}

function TeamTicket({ player, seasons, to }: { player: string; seasons: Career; to: number }) {
  const { resolve } = usePlayerNames();
  const phone = usePhone();
  const teams = new Set([...seasons.values()].map((s) => s.code)).size;
  return (
    <PlayerLink name={player} className="bill block min-w-0 border-[3px] border-red bg-white text-ink no-underline">
      <span className="flex items-center justify-between gap-2.5 px-3.5 pt-[11px] pb-2.5">
        <span className="font-display min-w-0 text-2xl leading-[1.05] md:text-[27px]">{resolve(player)}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {[to - 2, to - 1, to].map((y, i) => (
            <Fragment key={y}>
              {i > 0 && <Arrow to="right" size={8} />}
              <TeamBadge team={seasons.get(y)!.team} season={y} size={phone ? 30 : 36} />
            </Fragment>
          ))}
        </span>
      </span>
      <span className="grid grid-cols-[repeat(var(--years),minmax(0,1fr))] border-t-[1.5px] border-red" style={{ "--years": SEASONS.length } as React.CSSProperties}>
        {SEASONS.map((y) => {
          const s = seasons.get(y);
          return (
            <span
              key={y}
              className="flex h-[30px] w-full items-center justify-center border-r border-red last:border-r-0 md:h-[33px]"
              style={{ background: y >= to - 2 && y <= to ? PAPER.pale : undefined }}
            >
              {s && (
                <span
                  role="img"
                  aria-label={`${y}, ${s.team}.`}
                  title={`${y}, ${s.team}`}
                  className="block aspect-square w-full max-w-[19px] md:max-w-[22px] rounded-full"
                  style={{ background: kitColor(s.team), boxShadow: "inset 2px 2px 0 rgba(0,0,0,.35)" }}
                />
              )}
            </span>
          );
        })}
      </span>
      <span className="flex justify-between border-t-[1.5px] border-red px-2 py-[3px] text-sm font-bold">
        <span>{SEASONS[0]}</span>
        <span>{teams} teams</span>
        <span>{LATEST_SEASON}</span>
      </span>
    </PlayerLink>
  );
}
