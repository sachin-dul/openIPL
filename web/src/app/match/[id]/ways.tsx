"use client";

import { useMemo } from "react";
import { hash, shuffled } from "@/app/home/deal";
import { ODD_MATCHES_SQL, type OddMatch } from "@/app/home/odd-matches";
import { Door, Doors } from "@/components/poster";
import { formatDate, numberWord, plural } from "@/lib/format";
import { franchiseByName, type Franchise } from "@/lib/franchises";
import { matchHref } from "@/lib/match-href";
import { PAINT } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import type { PastChase } from "./chases";
import type { SidePaint } from "./match-band";
import type { MatchInfo, SeasonMatch } from "./match-data";
import type { BatRow, BowlRow } from "./scorecards";

export type Star = { player: string; team: string; known: "innings" | "wickets" };

/** The player of the match, and whether it was more for the runs or the wickets. */
export function starOf(player: string | null, bat: readonly BatRow[], bowl: readonly BowlRow[]): Star | null {
  const batted = bat.find((r) => r.batter === player);
  const bowled = bowl.find((r) => r.bowler === player);
  const team = batted?.team ?? bowled?.team;
  if (!player || !team) return null;
  return { player, team, known: (bowled?.wickets ?? 0) * 20 > (batted?.runs ?? 0) ? "wickets" : "innings" };
}

/** "Every season since 2008, including both titles." */
function seasonsLine(f: Franchise, titles: readonly number[]): string {
  if (f.firstSeason === f.lastSeason) return `They only played in ${f.firstSeason}.`;
  const seasons = f.gaps
    ? `Every season they've played since ${f.firstSeason}`
    : f.isDefunct
      ? `Every season from ${f.firstSeason} to ${f.lastSeason}`
      : `Every season since ${f.firstSeason}`;
  const won =
    titles.length === 0
      ? ""
      : titles.length === 1
        ? `, including the ${titles[0]} title`
        : `, including ${titles.length === 2 ? "both" : `all ${numberWord(titles.length)}`} titles`;
  return `${seasons}${won}.`;
}

/** "Matches, table and a final that went to the last ball." */
function seasonLine(m: MatchInfo, season: readonly SeasonMatch[]): string {
  const final = season.find((o) => (o.match_stage ?? "").toLowerCase() === "final");
  if (!final?.winner || final.match_number === m.match_number) return `All ${season.length} matches and the table.`;
  const runs = final.win_by_runs ?? 0;
  const wickets = final.win_by_wickets ?? 0;
  // All the overs were bowled, and one hit off the last ball could still change it.
  const lastBall = final.team_2_overs === final.target_overs && (wickets > 0 || (runs > 0 && runs <= 5));
  return lastBall
    ? "Matches, table and a final that went to the last ball."
    : `Matches, table and a final ${teamCity(final.winner)} won by ${
        runs > 0 ? plural(runs, "run") : plural(wickets, "wicket")
      }.`;
}

/**
 * Where to go next. A match settled in its last over leads to more like it.
 * Any other leads to the winners, the season and the biggest last over of all.
 */
export function Ways({
  m,
  replay,
  season,
  winner,
  paint,
  close,
  record,
  star,
}: {
  m: MatchInfo;
  /** The same two teams again, when this match was called off and replayed. */
  replay: SeasonMatch | undefined;
  /** Every match of the season. */
  season: readonly SeasonMatch[];
  winner: string | null;
  paint: (team: string) => SidePaint;
  /** Settled in its last over. */
  close: boolean;
  /** The most runs anyone has needed off a last over and got. */
  record: { chase: PastChase; need: number } | null;
  star: Star | null;
}) {
  const { resolve } = usePlayerNames();
  const finals = useDuckQuery<{ season: number; winner: string }>(
    `SELECT CAST(season AS INTEGER) AS season, winner FROM matches
      WHERE LOWER(match_stage) = 'final' AND winner IS NOT NULL ORDER BY season`,
  );
  const odd = useDuckQuery<OddMatch>(ODD_MATCHES_SQL);
  const next = useMemo(() => (odd.status === "success" ? nextOdd(odd.data, m) : null), [odd, m]);

  if (close && star && odd.status === "loading") return null;
  if (close && star && next) {
    const name = resolve(star.player);
    return (
      <Doors>
        <Door
          title="Drop me somewhere else"
          line="Open another odd match."
          href={matchHref(next)}
          background={PAINT.marigold}
          color={PAINT.ink}
        />
        <Door
          title={`${name}'s career`}
          line={`All of ${name}'s ${star.known}.`}
          href={`/player/${encodeURIComponent(star.player)}`}
          background={paint(star.team).background}
          color={paint(star.team).ink}
        />
        <Door
          title={`IPL ${m.season}`}
          line={seasonLine(m, season)}
          href={`/season/${m.season}/overview`}
          background={PAINT.red}
        />
      </Doors>
    );
  }

  const team = winner ?? m.team_1;
  const franchise = franchiseByName(team);
  const titles = finals.status === "success" ? finals.data.filter((f) => franchiseByName(f.winner) === franchise) : [];
  const played = franchise ? franchise.lastSeason - franchise.firstSeason + 1 - (franchise.gaps?.length ?? 0) : 0;
  return (
    <Doors>
      {franchise && (
        <Door
          title={`${teamCity(team)}, ${numberWord(played)} ${played === 1 ? "finish" : "finishes"}`}
          line={seasonsLine(franchise, titles.map((f) => f.season))}
          href={`/team/${franchise.code}`}
          background={paint(team).background}
          color={paint(team).ink}
        />
      )}
      <Door
        title={`The rest of ${m.season}`}
        line={`All ${season.length} matches, over by over.`}
        href={`/season/${m.season}/matches`}
        background={PAINT.marigold}
        color={PAINT.ink}
      />
      {replay ? (
        <Door
          title="They played it again"
          line={`${teamCity(m.team_1)} and ${teamCity(m.team_2)} met again on ${formatDate(replay.date)}.`}
          href={matchHref({ ...replay, season: m.season })}
          background={PAINT.ink}
        />
      ) : (
        record && (
          <Door
            title="A chase nobody had won"
            line={`${teamCity(record.chase.team_2)} need ${record.need} off the last over.`}
            href={matchHref(record.chase)}
            background={PAINT.ink}
          />
        )
      )}
    </Doors>
  );
}

/** The odd match dealt after this one. Going on from there reaches every one before any comes back. */
function nextOdd(list: readonly OddMatch[], m: MatchInfo): OddMatch | null {
  const key = (o: { season: number; match_number: number }) => `${o.season}-${o.match_number}`;
  const order = shuffled(list, key);
  const here = order.findIndex((o) => key(o) === key(m));
  return order[(here < 0 ? hash(key(m)) : here + 1) % Math.max(1, order.length)] ?? null;
}
