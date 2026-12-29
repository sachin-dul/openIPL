"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Disc, ErrorStrip } from "@/components/poster";
import { count } from "@/lib/format";
import { FRANCHISES, franchiseByName } from "@/lib/franchises";
import { PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { saveStored, useStored } from "./browser-state";
import {
  gapCall,
  happenedFor,
  milestoneLine,
  pickMilestone,
  titleCall,
  verdict,
  type Answer,
  type Call,
  type Milestones,
} from "./findings";
import { FINALS_SQL, type FinalLine } from "./finals";
import { NEXT_IPL } from "./season-dates";

/** Places shown in each list. */
const PLACES = 5;

type LeaderRow = {
  kind: "runs" | "wickets";
  player: string;
  team: string;
  total: number;
  seat: number;
  season: number;
  season_total: number;
};

/**
 * Season by season totals of the leading run-scorers and wicket-takers. Level
 * players go in order of who needed fewer balls, or gave away fewer runs.
 * A few places more than the list shows, to spot ties at the bottom of it.
 */
const LEADERS_SQL = `
  WITH bat AS (
    SELECT batter AS player, SUM(runs) AS total, ARG_MAX(team, season) AS team, SUM(balls) AS cost
      FROM batting_scorecard WHERE batter IS NOT NULL GROUP BY batter
  ), bowl AS (
    SELECT bowler AS player, SUM(wickets) AS total, ARG_MAX(team, season) AS team, SUM(runs) AS cost
      FROM bowling_scorecard WHERE bowler IS NOT NULL GROUP BY bowler
  ), top AS (
    SELECT 'runs' AS kind, *, ROW_NUMBER() OVER (ORDER BY total DESC, cost, player) AS seat FROM bat
    UNION ALL
    SELECT 'wickets', *, ROW_NUMBER() OVER (ORDER BY total DESC, cost, player) FROM bowl
  ), by_season AS (
    SELECT 'runs' AS kind, batter AS player, season, SUM(runs) AS season_total FROM batting_scorecard GROUP BY ALL
    UNION ALL
    SELECT 'wickets', bowler, season, SUM(wickets) FROM bowling_scorecard GROUP BY ALL
  )
  SELECT t.kind, t.player, t.team, CAST(t.total AS BIGINT) AS total, CAST(t.seat AS BIGINT) AS seat,
         CAST(s.season AS BIGINT) AS season, CAST(s.season_total AS BIGINT) AS season_total
    FROM top t JOIN by_season s USING (kind, player)
   WHERE t.seat <= ${PLACES + 3} ORDER BY t.kind, t.seat, s.season`;

type Leader = Milestones & { team: string; total: number };

function leadersOf(rows: readonly LeaderRow[], kind: LeaderRow["kind"]): Leader[] {
  const list: Leader[] = [];
  for (const r of rows) {
    if (r.kind !== kind) continue;
    if (list[list.length - 1]?.player !== r.player) {
      list.push({ player: r.player, team: r.team, total: r.total, seasons: [] });
    }
    list[list.length - 1].seasons.push({ season: r.season, total: r.season_total });
  }
  return list;
}

const CALLS = "openipl-calls";

function checkAnswers(stored: unknown): Record<string, Answer> {
  const out: Record<string, Answer> = {};
  if (!stored || typeof stored !== "object") return out;
  for (const [key, value] of Object.entries(stored)) {
    const a = value as Partial<Answer> | null;
    if (/^\d{4}\|\w+$/.test(key) && a && (a.said === "yes" || a.said === "no") && typeof a.title === "string") {
      out[key] = { said: a.said, title: a.title, player: a.player, target: a.target };
    }
  }
  return out;
}

/** The three records, each with a yes or no question about next season. */
export function Leaders() {
  const { resolve, short, ready } = usePlayerNames();
  const leaders = useDuckQuery<LeaderRow>(LEADERS_SQL);
  const finals = useDuckQuery<FinalLine>(FINALS_SQL);
  const played = useDuckQuery<{ season: number; team: string }>(
    "SELECT DISTINCT CAST(season AS BIGINT) AS season, team FROM points_table",
  );

  const bat = useMemo(() => (leaders.status === "success" ? leadersOf(leaders.data, "runs") : []), [leaders]);
  const bowl = useMemo(() => (leaders.status === "success" ? leadersOf(leaders.data, "wickets") : []), [leaders]);

  const titles = useMemo(() => {
    if (finals.status !== "success" || played.status !== "success") return null;
    const won = finals.data.filter((f) => f.winner);
    const done = Math.max(...won.map((f) => f.season));
    const lastTitle = new Map<string, number>();
    const firstTitles = new Map<number, boolean>();
    let newest: { team: string; season: number } | null = null;
    for (const f of won) {
      const code = franchiseByName(f.winner ?? "")?.code ?? f.winner ?? "";
      firstTitles.set(f.season, !lastTitle.has(code));
      if (!lastTitle.has(code)) newest = { team: teamCity(f.winner), season: f.season };
      lastTitle.set(code, f.season);
    }
    const waits = FRANCHISES.filter((f) => !f.isDefunct)
      .map((f) => {
        const since = lastTitle.get(f.code) ?? 0;
        const seasons = new Set(
          played.data
            .filter((p) => f.allNames.includes(p.team) && p.season > since && p.season <= done)
            .map((p) => p.season),
        );
        return { name: f.name, code: f.code, seasons: seasons.size, never: since === 0 };
      })
      .sort((a, b) => b.seasons - a.seasons || a.name.localeCompare(b.name));
    return { done, waits, newest, firstTitles, champion: teamCity(won[won.length - 1]?.winner) };
  }, [finals, played]);

  const year = (titles?.done ?? NEXT_IPL.year - 1) + 1;
  const names = bat.length > 0 && ready && titles;

  const callFor = (id: "runs" | "wickets", list: readonly Leader[], steps: readonly number[]): Call | null => {
    if (!names) return null;
    const pick = pickMilestone(list.slice(0, PLACES), titles.done, steps);
    if (!pick) {
      return gapCall(id, year, { name: resolve(list[0].player), total: list[0].total }, {
        name: resolve(list[1].player),
        short: short(list[1].player),
        total: list[1].total,
      });
    }
    return {
      id,
      player: pick.player,
      target: pick.target,
      title:
        id === "runs"
          ? `Will ${resolve(pick.player)} reach ${count(pick.target)} in ${year}?`
          : `Will ${resolve(pick.player)} take a ${pick.target}th wicket?`,
      line: milestoneLine(short(pick.player), pick.need, pick.seasons),
    };
  };
  const never = titles?.waits.filter((w) => w.never).map((w) => teamCity(w.name)) ?? [];
  const failed = [leaders, finals, played].some((q) => q.status === "error");

  if (failed) {
    return (
      <div className="bg-ink px-4 py-8 md:px-8">
        <ErrorStrip />
      </div>
    );
  }
  return (
    <section aria-label="Records and predictions for next season" className="grid lg:grid-cols-3">
      <Column
        title="Most runs"
        background={PAINT.red}
        color={PAPER.white}
        rows={bat.slice(0, PLACES).map((p) => ({
          key: p.player,
          team: p.team,
          name: resolve(p.player),
          href: `/player/${encodeURIComponent(p.player)}`,
          figure: count(p.total),
        }))}
        figureColor={PAPER.glow}
        call={callFor("runs", bat, [1000, 500])}
        year={year}
        milestones={bat}
        firstTitles={titles?.firstTitles}
        done={titles?.done}
      />
      <Column
        title="Most wickets"
        background={PAINT.marigold}
        color={PAINT.ink}
        rows={bowl.slice(0, PLACES).map((p) => ({
          key: p.player,
          team: p.team,
          name: resolve(p.player),
          href: `/player/${encodeURIComponent(p.player)}`,
          figure: count(p.total),
        }))}
        figureColor={PAINT.ink}
        call={callFor("wickets", bowl, [100, 50, 25])}
        year={year}
        milestones={bowl}
        firstTitles={titles?.firstTitles}
        done={titles?.done}
      />
      <Column
        title="Longest wait"
        background={PAINT.teal}
        color={PAPER.white}
        note="Seasons played since their last title, or since they joined"
        rows={(titles?.waits ?? []).slice(0, PLACES).map((w) => ({
          key: w.code,
          team: w.name,
          name: teamCity(w.name),
          href: `/team/${w.code}`,
          figure: String(w.seasons),
        }))}
        figureColor={PAPER.glow}
        call={names ? titleCall(never, titles.newest, titles.champion, year) : null}
        year={year}
        milestones={[]}
        firstTitles={titles?.firstTitles}
        done={titles?.done}
      />
    </section>
  );
}

function Column({
  title,
  background,
  color,
  figureColor,
  rows,
  note = "",
  call,
  year,
  milestones,
  firstTitles,
  done,
}: {
  title: string;
  background: string;
  color: string;
  figureColor: string;
  rows: { key: string; team: string; name: string; href: string; figure: string }[];
  note?: ReactNode;
  call: Call | null;
  year: number;
  milestones: readonly Milestones[];
  firstTitles: ReadonlyMap<number, boolean> | undefined;
  done: number | undefined;
}) {
  return (
    <div
      className={`${color === PAPER.white ? "on-dark " : ""}flex flex-col justify-between gap-[22px] px-4 pt-[26px] pb-7 md:px-8 md:pt-[38px] md:pb-10`}
      style={{ background, color }}
    >
      <div>
        <h2 className="font-display pb-2.5 text-4xl leading-[1.05] md:text-[42px]">{title}</h2>
        {rows.length === 0 ? (
          <div role="status" aria-label="Loading" data-loading>
            {Array.from({ length: PLACES }, (_, i) => (
              <div key={i} className="flex items-center gap-3.5 py-1.5">
                <span className="size-11 rounded-full bg-current opacity-20" />
                <span className="h-5 flex-1 bg-current opacity-20" />
              </div>
            ))}
          </div>
        ) : (
          <ol>
            {rows.map((r) => (
              <li key={r.key}>
                <Link href={r.href} className="group flex items-center gap-3.5 py-1.5">
                  <Disc team={r.team} size={44} season={null} />
                  <span className="min-w-0 flex-1 text-[19px] leading-[1.2] font-bold underline-offset-4 group-hover:underline">
                    {r.name}
                  </span>
                  <span className="font-display text-4xl leading-none" style={{ color: figureColor }}>
                    {r.figure}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        {note && rows.length > 0 && <p className="mt-2 text-[15px] leading-[1.4] font-semibold">{note}</p>}
      </div>
      {call ? (
        <CallBox call={call} year={year} milestones={milestones} firstTitles={firstTitles} done={done} />
      ) : (
        <div data-loading className="min-h-[190px] bg-white/80" />
      )}
    </div>
  );
}

function CallBox({
  call,
  year,
  milestones,
  firstTitles,
  done,
}: {
  call: Call;
  year: number;
  milestones: readonly Milestones[];
  firstTitles: ReadonlyMap<number, boolean> | undefined;
  done: number | undefined;
}) {
  const answers = useStored(CALLS, checkAnswers);
  const key = `${year}|${call.id}`;
  const said = answers[key]?.said;
  const say = (word: "yes" | "no") => {
    const rest = Object.fromEntries(Object.entries(answers).filter(([k]) => k !== key));
    const answer: Answer = { said: word, title: call.title, player: call.player, target: call.target };
    saveStored(CALLS, said === word ? rest : { ...rest, [key]: answer });
  };
  // The newest earlier call whose season is over.
  const past = Object.entries(answers)
    .map(([k, a]) => ({ year: Number(k.split("|")[0]), id: k.split("|")[1], a }))
    .filter((p) => p.id === call.id && done !== undefined && p.year <= done)
    .sort((a, b) => b.year - a.year)[0];
  const outcome = past
    ? verdict(past.a, past.year, happenedFor(past.a, past.id, past.year, milestones, firstTitles ?? new Map()))
    : null;

  return (
    <div className="flex flex-col gap-3 bg-white px-4 py-4 text-ink md:px-[22px] md:py-5">
      <h3 className="font-display text-[25px] leading-[1.12] md:text-[29px]">{call.title}</h3>
      <p className="flex-1 text-base leading-[1.4] font-semibold">{call.line}</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label={call.title} className="flex gap-2.5">
          {(["yes", "no"] as const).map((word) => (
            <button
              key={word}
              type="button"
              aria-pressed={said === word}
              onClick={() => say(word)}
              className={`min-h-[46px] min-w-[84px] cursor-pointer border-2 border-ink text-lg font-extrabold ${
                said === word ? "bg-ink text-white" : "bg-white hover:bg-pale-light"
              }`}
            >
              {word === "yes" ? "Yes" : "No"}
            </button>
          ))}
        </div>
        <p className="text-[15px] font-bold" aria-live="polite">
          {said ? `We'll check after the ${year} final. Your answer is kept on this device.` : "We'll check after the final"}
        </p>
      </div>
      {outcome && <p className="border-t border-hairline pt-3 text-[15px] leading-[1.35] font-semibold">{outcome}</p>}
    </div>
  );
}
