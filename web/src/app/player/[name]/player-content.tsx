"use client";

import { useMemo, useState } from "react";
import { doorPaint } from "@/app/players/paint";
import {
  Band, Door, Doors, ErrorStrip, Fold, Folds, Headline, LoadingStrips, PageBody,
} from "@/components/poster";
import { fixed, numberWord, plural, timesWord } from "@/lib/format";
import { franchiseByName } from "@/lib/franchises";
import { PAINT } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { LATEST_SEASON } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useLine } from "@/lib/use-line";
import { useTitle } from "@/lib/use-title";
import {
  BattingBody, BattingFolds, BattingInOneFold, mainRival, RunsStripe, ScoresStripe, useBowlersFaced,
} from "./batting";
import {
  BowlingBody, BowlingCareerFold, BowlingFolds, BowlingInOneFold, useBattersBowledTo, WicketStripe,
} from "./bowling";
import { Decoded, DecodedFold } from "./decoded-section";
import { sentence } from "./grounds";
import { NoPlayer, PlayerBand, TicketAndFilters, WaitingBand } from "./header";
import {
  inningsSql, metaSql, RIVAL_TEAMS_SQL, spellsSql, stintsSql, teamRecordSql, TIGHTEST_SQL,
  type Innings, type Meta, type Spell, type Stint,
} from "./player-data";
import { franchiseName, keep, mainSkill, NO_FILTER, type Filter } from "./player-stats";
import { gamesOf, matchupHref, RecentMatches } from "./shared";
import type { Subject } from "./subject";

export function PlayerContent({ name }: { name: string }) {
  const { resolve, ready } = usePlayerNames();
  useTitle(ready ? resolve(name) : null);
  const meta = useDuckQuery<Meta>(metaSql(name));
  if (meta.status === "error") return <Broken name={name} />;
  if (meta.status === "loading") return <Waiting />;
  const m = meta.data[0] ?? null;
  const names = [...new Set([name, m?.unique_name, m?.cricsheet_name].filter((n) => n != null))];
  return <Career name={name} names={names} meta={m} />;
}

function Waiting() {
  return (
    <>
      <WaitingBand />
      <PageBody>
        <LoadingStrips rows={12} className="bg-white p-5" />
      </PageBody>
    </>
  );
}

function Broken({ name }: { name: string }) {
  return (
    <>
      <Band paint="ink">
        <Headline as="h1" size="clamp(38px, 6vw, 78px)">{name}</Headline>
      </Band>
      <PageBody>
        <ErrorStrip />
      </PageBody>
    </>
  );
}

/** " in 2016 for Bengaluru", or nothing for the whole career. */
function scopeOf(f: Filter): string {
  return `${f.year != null ? ` in ${f.year}` : ""}${f.team != null ? ` for ${teamCity(f.team)}` : ""}`;
}

function Career({ name, names, meta }: { name: string; names: string[]; meta: Meta | null }) {
  const { resolve, short } = usePlayerNames();
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const stints = useDuckQuery<Stint>(stintsSql(names));
  const innings = useDuckQuery<Innings>(inningsSql(names));
  const spells = useDuckQuery<Spell>(spellsSql(names));
  const latest = useDuckQuery<{ player: string; team: string }>(RIVAL_TEAMS_SQL);
  const rivalTeams = useMemo(
    () => new Map(latest.status === "success" ? latest.data.map((r) => [r.player, r.team]) : []),
    [latest],
  );
  const kept = useMemo(
    () => ({
      innings: innings.status === "success" ? keep(innings.data, filter) : [],
      spells: spells.status === "success" ? keep(spells.data, filter) : [],
    }),
    [innings, spells, filter],
  );

  if ([stints.status, innings.status, spells.status].includes("error")) return <Broken name={resolve(name)} />;
  if (stints.status !== "success" || innings.status !== "success" || spells.status !== "success") return <Waiting />;
  if (stints.data.length === 0) {
    return <NoPlayer name={name} inRegister={meta ? resolve(name) : null} />;
  }

  const runs = innings.data.reduce((n, i) => n + i.runs, 0);
  const wickets = spells.data.reduce((n, s) => n + s.wickets, 0);
  const batted = innings.data.length > 0;
  const bowled = spells.data.length > 0;
  const main = mainSkill(meta?.role ?? null, runs, wickets, bowled, batted);
  const careerOvers = spells.data.reduce((n, s) => n + s.balls, 0) / 6;
  const mainlyBowls = meta?.role === "Bowler" || meta?.role === "All-rounder";
  const decoded = careerOvers >= (mainlyBowls ? 10 : 50);

  const inScope = keep(stints.data, filter);
  const last = stints.data[stints.data.length - 1];
  const first = [innings.data[0]?.date, spells.data[0]?.date].filter((d) => d != null).sort()[0];
  const subject: Subject = {
    names,
    who: { short: short(name), full: resolve(name), active: last.season === LATEST_SEASON },
    team: (inScope[inScope.length - 1] ?? last).team,
    filter,
    filtered: filter.team != null || filter.year != null,
    scope: scopeOf(filter),
    stints: stints.data,
    innings: kept.innings,
    spells: kept.spells,
    debut: first ?? "",
    resolve: (raw) => (raw === "MS Dhoni" ? raw : resolve(raw)),
    short,
    rivalTeams,
  };
  // Someone who took a catch or a run-out and never batted or bowled.
  const fielded =
    batted || bowled
      ? undefined
      : `${sentence(subject.who.short)} fielded for ${teamCity(last.team)} in ${last.season}, but ${
          subject.who.active ? "hasn't batted or bowled in the IPL yet" : "never batted or bowled in the IPL"
        }.`;
  const nothing = main === "bat" ? kept.innings.length === 0 : kept.spells.length === 0;
  const unit = main === "bat" ? (runs === 1 ? "run" : "runs") : wickets === 1 ? "wicket" : "wickets";
  const games = gamesOf(kept.innings, kept.spells);
  return (
    <>
      <PlayerBand
        name={resolve(name)}
        meta={meta}
        stints={stints.data}
        batted={batted}
        bowled={bowled}
        total={fielded ? null : main === "bat" ? runs : wickets}
        unit={unit}
      />
      <div className="mx-auto w-full max-w-[1320px] pt-4 pb-6 md:px-8 md:pt-[30px] md:pb-[34px]">
        <TicketAndFilters names={names} stints={stints.data} filter={filter} onFilter={setFilter} fielded={fielded} />
        {nothing && !fielded && (
          <p className="mt-4 px-4 text-lg font-bold md:px-0">
            {sentence(subject.who.short)} didn&apos;t {main}{subject.scope}.
          </p>
        )}
      </div>

      {main === "bat" ? (
        <>
          <RunsStripe subject={subject} />
          <ScoresStripe subject={subject} />
        </>
      ) : (
        <WicketStripe subject={subject} />
      )}

      <PageBody>
        {main === "bat" ? (
          <BattingBody subject={subject} />
        ) : (
          <>
            {decoded && kept.spells.length > 0 && <Decoded subject={subject} />}
            <BowlingBody subject={subject} />
          </>
        )}
        <Folds>
          {main === "bat" ? (
            <>
              <BattingFolds subject={subject} />
              <BowlingInOneFold subject={subject} />
              {decoded && kept.spells.length > 0 && <DecodedFold subject={subject} />}
            </>
          ) : (
            <>
              <BowlingFolds subject={subject} />
              <BattingInOneFold subject={subject} />
              <BowlingCareerFold subject={subject} />
            </>
          )}
          {games.length > 0 && (
            <Fold
              title="Matches"
              line={
                games.length > 10
                  ? "the last ten, with a link to each"
                  : games.length > 1
                    ? `all ${numberWord(games.length)}, with a link to each`
                    : "just one, with a link to it"
              }
            >
              <RecentMatches games={games} />
            </Fold>
          )}
        </Folds>
        {main === "bat" ? <BatterDoors subject={subject} /> : <BowlerDoors subject={subject} />}
      </PageBody>
    </>
  );
}

/* ── Where to go next ──────────────────────────────────────────────────── */

function BatterDoors({ subject: s }: { subject: Subject }) {
  const rival = mainRival(useBowlersFaced(s));
  const oneTeam = new Set(s.stints.map((x) => franchiseName(x.team))).size === 1;
  const seasons = new Set(s.stints.map((x) => x.season)).size;
  return (
    <Doors>
      {rival && (
        <Door
          title={sentence(`${s.who.short} against ${s.short(rival.raw)}`)}
          line={`${plural(rival.runs, "run")} off ${plural(rival.balls, "ball")}, and out ${timesWord(rival.outs)}.`}
          href={matchupHref(s.names[0], rival.raw)}
          {...doorPaint(s.rivalTeams.get(rival.raw) ?? s.team)}
        />
      )}
      <TeamDoor subject={s} by="results" />
      {oneTeam && seasons >= 5 ? (
        <Door
          title="One team for life"
          line="Other players who stuck with one team."
          href="/players?ask=one-team"
          background={PAINT.marigold}
          color={PAINT.ink}
        />
      ) : (
        <Door
          title="The fastest scorers"
          line="The best strike rate of anyone who's faced at least 500 balls."
          href="/players?ask=strike-rate"
          background={PAINT.marigold}
          color={PAINT.ink}
        />
      )}
    </Doors>
  );
}

function BowlerDoors({ subject: s }: { subject: Subject }) {
  const { rivals, metIn } = useBattersBowledTo(s);
  const rival = mainRival(rivals);
  const met = rival ? metIn(rival.raw) : 0;
  return (
    <Doors>
      {rival && (
        <Door
          title={sentence(`${s.short(rival.raw)} against ${s.who.short}`)}
          line={met === 1 ? "Every ball from the one match they've shared." : `Every ball from ${met === 2 ? "both" : `all ${numberWord(met)}`} matches.`}
          href={matchupHref(rival.raw, s.names[0])}
          background={PAINT.red}
        />
      )}
      <TeamDoor subject={s} by="titles" />
      <TightestDoor subject={s} />
    </Doors>
  );
}

function TeamDoor({ subject: s, by }: { subject: Subject; by: "results" | "titles" }) {
  const team = franchiseByName(s.team);
  const waiting = useLine("Titles", teamCity(s.team));
  const record = useDuckQuery<{ won: number; lost: number; titles: number }>(teamRecordSql(team?.allNames ?? []));
  if (!team) return null;
  const r = record.status === "success" ? record.data[0] : null;
  const years = !team.isDefunct
    ? `since ${team.firstSeason}`
    : team.firstSeason === team.lastSeason
      ? `in ${team.firstSeason}`
      : `from ${team.firstSeason} to ${team.lastSeason}`;
  const line = !r
    ? null
    : by === "results"
      ? `${plural(r.won, "win")} and ${plural(r.lost, "defeat")} ${years}.`
      : r.titles > 0
        ? `${numberWord(r.titles, true)} ${r.titles === 1 ? "title" : "titles"}, and the players they let go.`
        : waiting;
  return (
    <Door
      title={by === "results" ? teamCity(team.name) : team.name}
      line={line ?? "Every season, and everyone who played for them."}
      href={`/team/${team.code}`}
      {...doorPaint(team.name)}
    />
  );
}

/** The best economy of all, or the next best on that bowler's own page. */
function TightestDoor({ subject: s }: { subject: Subject }) {
  const query = useDuckQuery<{ bowler: string; economy: number; last: number }>(TIGHTEST_SQL);
  const rows = query.status === "success" ? query.data : [];
  const other = rows.find((r) => !s.names.includes(r.bowler));
  return (
    <Door
      title="Another bowler"
      line={
        other
          ? `${s.resolve(other.bowler)} ${other.last === LATEST_SEASON ? "has gone" : "went"} for ${fixed(other.economy, 2)} an over, the ${
              other === rows[0] ? "best" : "next best"
            } of anyone with at least 100 overs.`
          : "The best economy of anyone with at least 100 overs."
      }
      href="/players?ask=economy"
      background={PAINT.marigold}
      color={PAINT.ink}
    />
  );
}
