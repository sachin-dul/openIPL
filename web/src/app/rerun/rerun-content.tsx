"use client";

import { useMemo, useState } from "react";
import {
  Band,
  Button,
  DataTable,
  EmptyLine,
  ErrorStrip,
  Figure,
  Key,
  LoadingFigure,
  LoadingStrips,
  Named,
  Note,
  PageBody,
  Sheet,
  type Column,
} from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { formatDate, numberWord, plural, signed } from "@/lib/format";
import { PAINT, PAPER } from "@/lib/palette";
import { useDuckQuery } from "@/lib/use-duck-query";
import { saveStored, useStored, useToday } from "../home/browser-state";
import { isPlayoff, type Standing } from "../season/[year]/overview/season-data";
import { MatchPlay } from "./match-play";
import {
  BATTING_SQL,
  BOWLING_SQL,
  dayIn2008,
  inningsOf,
  leadersAfter,
  OVERS_SQL,
  PICKS,
  readPicks,
  RERUN_DAYS,
  RERUN_SQL,
  RERUN_START,
  stageOn,
  tableAfter,
  tallyLine,
  verdictOn,
  type Leader,
  type OverRow,
  type Pick,
  type RerunMatch,
  type Spell,
  type Verdict,
  washedOut,
} from "./rerun";

const NOBODY: ReadonlySet<number> = new Set();

export function RerunContent() {
  const today = useToday();
  const picks = useStored(PICKS, readPicks);
  const season = useDuckQuery<RerunMatch>(RERUN_SQL);
  const overs = useDuckQuery<OverRow>(OVERS_SQL);
  const batting = useDuckQuery<Spell>(BATTING_SQL);
  const bowling = useDuckQuery<Spell>(BOWLING_SQL);

  const [chosen, setChosen] = useState<string | null>(null);
  /** Matches on show right now, whose results stay hidden until they end. */
  const [playing, setPlaying] = useState<ReadonlySet<number>>(NOBODY);

  const stage = today ? stageOn(today) : null;
  const now = today ? dayIn2008(today) : null;
  const matches = useMemo(() => (season.status === "success" ? season.data : []), [season]);
  // Once the final has come round, the page opens on the first match they haven't watched.
  const next = stage === "over" ? matches.find((m) => !washedOut(m) && !picks[m.match_number]?.seen) : undefined;
  const day = chosen ?? next?.date ?? now;

  const verdicts = useMemo(() => {
    const seen = new Map<number, Verdict>();
    for (const m of matches) {
      const open = stage !== null && stage !== "before" && now !== null && m.date <= now;
      seen.set(m.match_number, verdictOn(m, picks, open && !playing.has(m.match_number)));
    }
    return seen;
  }, [matches, picks, playing, stage, now]);

  /** Everything before the chosen day, and whatever has been watched on it. */
  const { before, done } = useMemo(() => {
    const earlier = matches.filter((m) => day !== null && m.date < day);
    const watched = matches.filter((m) => m.date === day && verdicts.get(m.match_number) !== "unpicked");
    return { before: earlier, done: [...earlier, ...watched] };
  }, [matches, day, verdicts]);

  const morning = useMemo(() => tableAfter(matches, before), [matches, before]);
  const table = useMemo(() => tableAfter(matches, done), [matches, done]);

  const broken = [season, overs, batting, bowling].some((q) => q.status === "error");
  const ready =
    day !== null &&
    season.status === "success" &&
    overs.status === "success" &&
    batting.status === "success" &&
    bowling.status === "success";
  const on = matches.filter((m) => m.date === day);
  const opens = formatDate(RERUN_START, false);
  const numbers = useMemo(() => new Set(done.map((m) => m.match_number)), [done]);

  const keep = (n: number, pick: Pick) => {
    saveStored(PICKS, { ...picks, [n]: pick });
    // Stay on this day if midnight comes round in the middle of a match.
    setChosen(day);
    if (pick.seen) setPlaying((was) => new Set(was).add(n));
  };
  const finish = (n: number) =>
    setPlaying((was) => {
      const next = new Set(was);
      next.delete(n);
      return next;
    });

  return (
    <>
      <Band paint="teal">
        <p className="mb-1.5 text-[17px] font-extrabold">The rerun</p>
        <h1 className="font-display text-[clamp(34px,5.4vw,72px)] leading-[1.04] text-balance">
          {day === null || stage === null || (stage === "over" && season.status === "loading") ? (
            <LoadingFigure width="min(100%, 12ch)" />
          ) : stage === "before" ? (
            `IPL 2008 starts again on ${opens}`
          ) : (
            `It's ${formatDate(day)} again`
          )}
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[1.4] font-bold md:text-xl">
          We&apos;re playing the first IPL over again, a day at a time. Pick a winner and then watch the match go
          by. Our other pages tell you how 2008 ended, so stay on this one if you&apos;d rather not know.
        </p>
      </Band>

      <PageBody>
        {broken ? (
          <Sheet title="Matches">
            <ErrorStrip />
          </Sheet>
        ) : !ready ? (
          <Sheet title="Matches">
            <LoadingStrips rows={8} />
          </Sheet>
        ) : (
          <>
            {on.length === 0 ? (
              <Sheet title="A day off">
                <EmptyLine>There was no match on {formatDate(day)}. The semi-finals started a day later.</EmptyLine>
              </Sheet>
            ) : (
              on.map((m) => (
                <MatchPlay
                  key={m.match_number}
                  match={m}
                  innings={inningsOf(overs.data, m.match_number)}
                  table={morning}
                  pick={picks[m.match_number]}
                  open={stage !== "before"}
                  opens={opens}
                  onPick={(pick) => keep(m.match_number, pick)}
                  onDone={() => finish(m.match_number)}
                />
              ))
            )}

            {stage !== "before" && now !== null && (
              <Calendar
                day={day}
                now={now}
                matches={matches}
                verdicts={verdicts}
                tally={tallyLine([...verdicts.values()])}
                onDay={(d) => {
                  setPlaying(NOBODY);
                  setChosen(d);
                }}
              />
            )}

            {stage !== "before" && (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 md:gap-[22px] lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
                <Sheet title={tableTitle(on, done, day)}>
                  <Standings rows={table} />
                  {on.some((m) => !isPlayoff(m) && verdicts.get(m.match_number) === "unpicked") && (
                    <Note>
                      {on.length === 1
                        ? "The day's match goes in once you've watched it."
                        : `The day's ${numberWord(on.length)} matches go in once you've watched them.`}
                    </Note>
                  )}
                </Sheet>
                <div className="grid content-start gap-3.5 md:gap-[22px]">
                  <Leaders
                    title="Most runs so far"
                    unit="runs"
                    empty="Nobody has batted yet."
                    list={leadersAfter(batting.data, numbers)}
                  />
                  <Leaders
                    title="Most wickets so far"
                    unit="wickets"
                    empty="Nobody has taken a wicket yet."
                    list={leadersAfter(bowling.data, numbers)}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}

function tableTitle(on: readonly RerunMatch[], done: readonly RerunMatch[], day: string): string {
  if (done.length === 0) return "The table before a ball was bowled";
  const over = done.filter((m) => !isPlayoff(m)).length === 56;
  return over || on.some(isPlayoff) ? "The final table" : `The table on ${formatDate(day, false)}`;
}

/* ── The calendar ──────────────────────────────────────────────────────── */

const MARK: Partial<Record<Verdict, { color: string; word: string }>> = {
  right: { color: PAINT.teal, word: "you were right" },
  wrong: { color: PAINT.red, word: "you were wrong" },
  watched: { color: PAPER.quiet, word: "watched" },
  washout: { color: PAPER.quiet, word: "washed out" },
};

/** Every day of the season, with a mark for each match once it has been watched. */
function Calendar({
  day,
  now,
  matches,
  verdicts,
  tally,
  onDay,
}: {
  day: string;
  now: string;
  matches: readonly RerunMatch[];
  verdicts: ReadonlyMap<number, Verdict>;
  tally: string;
  onDay: (day: string) => void;
}) {
  const at = RERUN_DAYS.indexOf(day);
  const earlier = RERUN_DAYS[at - 1];
  const later = RERUN_DAYS[at + 1];
  return (
    <Sheet
      title={tally}
      right={
        <span className="flex gap-2">
          <Button dark disabled={!earlier} onClick={() => earlier && onDay(earlier)}>
            Day before
          </Button>
          <Button dark disabled={!later || later > now} onClick={() => later && onDay(later)}>
            Day after
          </Button>
        </span>
      }
    >
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-3">
        {["04", "05", "06"].map((month) => (
          <div key={month}>
            <p className="mb-2 text-base font-extrabold">{formatDate(`2008-${month}-01`, false).slice(2)}</p>
            <ul className="flex flex-wrap gap-1.5">
              {RERUN_DAYS.filter((d) => d.slice(5, 7) === month).map((d) => {
                const on = matches.filter((m) => m.date === d);
                const open = d <= now;
                const marks = on.map((m) => MARK[verdicts.get(m.match_number) ?? "unpicked"]);
                const said = marks.flatMap((k) => (k ? [k.word] : [])).join(", ");
                return (
                  <li key={d}>
                    <button
                      type="button"
                      disabled={!open}
                      aria-current={d === day ? "date" : undefined}
                      aria-label={`${formatDate(d)}, ${on.length === 0 ? "no match" : plural(on.length, "match", "matches")}${said ? `, ${said}` : ""}`}
                      onClick={() => onDay(d)}
                      className={`flex size-11 flex-col items-center justify-center gap-1 border-2 text-[15px] leading-none font-extrabold ${
                        d === day
                          ? "border-ink bg-marigold"
                          : open
                            ? "cursor-pointer border-ink bg-white hover:bg-pale-light"
                            : "border-dashed border-faint text-quiet"
                      }`}
                    >
                      {Number(d.slice(8))}
                      <span aria-hidden className="flex h-1.5 gap-[3px]">
                        {marks.map((k, i) => (
                          <span
                            key={i}
                            className="block h-1.5 w-3"
                            style={k ? { background: k.color } : { boxShadow: `inset 0 0 0 1px ${PAPER.faint}` }}
                          />
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <Key
        items={[
          { label: "You were right", color: PAINT.teal },
          { label: "You were wrong", color: PAINT.red },
          { label: "Watched or washed out", color: PAPER.quiet },
          { label: "Still to watch", color: PAPER.white, outline: true },
        ]}
        className="mt-4"
      />
    </Sheet>
  );
}

/* ── The table and the leaders ─────────────────────────────────────────── */

type Placed = Standing & { place: number };

const COLUMNS: Column<Placed>[] = [
  {
    key: "place",
    label: "#",
    hint: "Place in the table",
    width: "8%",
    cell: (r) => <span className="font-extrabold">{r.place}</span>,
  },
  {
    key: "team",
    label: "Team",
    width: "40%",
    cell: (r) => (
      <Named team={r.team} size={30} season={2008}>
        {r.team}
      </Named>
    ),
  },
  { key: "points", label: "Points", width: "12%", align: "right", cell: (r) => <Figure>{r.points}</Figure> },
  { key: "played", label: "Played", width: "11%", align: "right", cell: (r) => r.played },
  { key: "won", label: "Won", width: "8%", align: "right", cell: (r) => r.won },
  { key: "lost", label: "Lost", width: "8%", align: "right", cell: (r) => r.lost },
  {
    key: "rate",
    label: "Run rate",
    hint: "Net run rate: runs scored an over, less runs given away an over",
    width: "13%",
    align: "right",
    cell: (r) => <span className="whitespace-nowrap">{r.played ? signed(r.rate) : "–"}</span>,
  },
];

function Standings({ rows }: { rows: readonly Standing[] }) {
  return (
    <DataTable
      rows={rows.map((r, i) => ({ ...r, place: i + 1 }))}
      columns={COLUMNS}
      rowKey={(r) => r.team}
      caption="Points table as it stood on this day of IPL 2008."
      pin="team"
      minWidth={520}
    />
  );
}

function Leaders({
  title,
  unit,
  empty,
  list,
}: {
  title: string;
  unit: string;
  empty: string;
  list: readonly Leader[];
}) {
  return (
    <Sheet title={title}>
      {list.length === 0 ? (
        <EmptyLine>{empty}</EmptyLine>
      ) : (
        <ol>
          {list.map((l) => (
            <li
              key={l.player}
              className="flex items-center gap-3 border-b border-hairline py-2 first:pt-0 last:border-0 last:pb-0"
            >
              <span className="min-w-0 flex-1">
                <Named
                  team={l.team}
                  size={30}
                  season={2008}
                  sub={`in ${plural(l.matches, unit === "runs" ? "innings" : "match", unit === "runs" ? "innings" : "matches")}`}
                >
                  <PlayerLink name={l.player} />
                </Named>
              </span>
              <span className="font-display text-[28px] leading-none">{l.made}</span>
              <span className="sr-only">{unit}</span>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
