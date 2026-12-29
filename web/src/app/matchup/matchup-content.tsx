"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Band,
  BarList,
  Button,
  DataTable,
  Disc,
  Dropdown,
  EmptyLine,
  ErrorStrip,
  Fold,
  Folds,
  LoadingStrips,
  Named,
  PageBody,
  SectionTitle,
  Sheet,
  type Choice,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { WICKET_EXCLUDE } from "@/lib/cricket-sql";
import { fixed, formatDate, ordinal, plural } from "@/lib/format";
import { franchiseByName } from "@/lib/franchises";
import { matchHref } from "@/lib/match-href";
import { CHART, PAINT } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { LATEST_SEASON } from "@/lib/seasons";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useTitle } from "@/lib/use-title";
import { groundName } from "@/lib/venues";
import {
  acts as splitActs,
  callName,
  cap,
  howOut,
  remarks,
  suggestionLine,
  verdict,
  whyNever,
  type Career,
  type Names,
  type Suggestion,
  type UsualByPhase,
} from "./findings";
import { PairBar } from "./pair-bar";
import { savePicture } from "./picture";
import { ByPhase, Meetings, outWords, PHASE_NAME, phasesUsed, PosterName, Totals } from "./poster";
import {
  ballsSql,
  buildRivalry,
  milestonesSql,
  sqlList,
  strikeRate,
  type BallRow,
  type Meeting,
  type MilestoneRow,
  type Rivalry,
} from "./rivalry";
import { findPlayer, usePlayers, type Player } from "./use-players";

const DEFAULT_BATTER = "V Kohli";
const DEFAULT_BOWLER = "JJ Bumrah";

type Draw = () => Promise<"copied" | "saved">;

export function matchupHref(batter: string, bowler: string): string {
  return `/matchup?batter=${encodeURIComponent(batter)}&bowler=${encodeURIComponent(bowler)}`;
}

export function MatchupContent() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const batterParam = params.get("batter") || DEFAULT_BATTER;
  const bowlerParam = params.get("bowler") || DEFAULT_BOWLER;
  const { status, players } = usePlayers();
  const batter = useMemo(() => findPlayer(players, batterParam), [players, batterParam]);
  const bowler = useMemo(() => findPlayer(players, bowlerParam), [players, bowlerParam]);
  useTitle(batter && bowler ? `${batter.name} against ${bowler.name}` : null);

  const go = (next: { batter?: string; bowler?: string }) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("batter", next.batter ?? batterParam);
    sp.set("bowler", next.bowler ?? bowlerParam);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const picker = (side: "batter" | "bowler", player: Player | null, other: Player | null) => (
    <PlayerPicker
      label={side === "batter" ? "Batter" : "Bowler"}
      value={player?.id ?? ""}
      players={players}
      leaveOut={other?.id === player?.id ? undefined : other?.id}
      loading={status === "loading"}
      align={side === "batter" ? "left" : "right"}
      onChange={(id) => go(side === "batter" ? { batter: id } : { bowler: id })}
    />
  );

  // The poster leaves its drawing function here once its figures are in.
  const picture = useRef<Draw | null>(null);
  const keepPicture = useCallback((draw: Draw | null) => {
    picture.current = draw;
  }, []);

  return (
    <>
      <PairBar
        title="Matchup"
        left={picker("batter", batter, bowler)}
        right={picker("bowler", bowler, batter)}
        onSwap={() => go({ batter: bowlerParam, bowler: batterParam })}
        swapOnPhone={false}
      >
        <PictureButton draw={() => picture.current?.() ?? Promise.resolve("nothing")} />
      </PairBar>
      {status === "loading" ? (
        <Paper>
          <LoadingStrips rows={9} />
        </Paper>
      ) : status === "error" ? (
        <PageBody>
          <ErrorStrip />
        </PageBody>
      ) : !batter || !bowler ? (
        <Paper>
          <EmptyLine>
            {!batter && !bowler
              ? `We can't find a player called "${batterParam}" or "${bowlerParam}".`
              : `We can't find a player called "${batter ? bowlerParam : batterParam}".`}{" "}
            Open the lists above and type part of a name.
          </EmptyLine>
        </Paper>
      ) : batter.id === bowler.id ? (
        <Paper>
          <EmptyLine>
            {batter.name} is picked twice. Pick somebody else in one of the lists above.
          </EmptyLine>
        </Paper>
      ) : (
        <Pair
          key={`${batter.id}|${bowler.id}`}
          batter={batter}
          bowler={bowler}
          players={players}
          onPicture={keepPicture}
        />
      )}
      <TryThese batter={batter} bowler={bowler} />
    </>
  );
}

/** The red band with the white poster on it. */
function Paper({ children }: { children: React.ReactNode }) {
  return (
    <Band paint="red" at="50% 330px" className="max-md:px-3 max-md:pt-[18px] max-md:pb-[26px]! md:pb-[54px]!">
      <article className="relative mx-auto max-w-[1040px] bg-white px-4 pt-5 pb-[22px] text-ink md:px-[62px] md:pt-10 md:pb-11">
        <PrinterMarks />
        <div className="@container">{children}</div>
      </article>
    </Band>
  );
}

function PrinterMarks() {
  return (
    <>
      {["top-3.5 left-3.5", "top-3.5 right-3.5", "bottom-3.5 left-3.5", "right-3.5 bottom-3.5"].map((at) => (
        <svg
          key={at}
          aria-hidden
          width={26}
          height={26}
          viewBox="0 0 22 22"
          className={`absolute max-md:hidden ${at}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
        >
          <circle cx={11} cy={11} r={6} />
          <path d="M11 0V22M0 11H22" />
        </svg>
      ))}
    </>
  );
}

/* ── Controls ────────────────────────────────────────────────────────── */

function PlayerPicker({
  label,
  value,
  players,
  leaveOut,
  loading,
  align,
  onChange,
}: {
  label: string;
  value: string;
  players: readonly Player[];
  leaveOut?: string;
  loading: boolean;
  align: "left" | "right";
  onChange: (id: string) => void;
}) {
  const options = useMemo<Choice<string>[]>(
    () =>
      players
        .filter((p) => p.id !== leaveOut)
        .map((p) => ({
          value: p.id,
          label: p.name,
          icon: <TeamBadge team={p.team} size={32} />,
          detail: p.first === p.last ? String(p.first) : `${p.first} to ${p.last}`,
          also: p.keys.join(" "),
        })),
    [players, leaveOut],
  );
  return (
    <Dropdown
      wide
      searchable
      className="w-full"
      label={loading ? "Loading players" : label}
      align={align}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
}

function useNotice(): [string | null, (text: string) => void] {
  const [notice, setNotice] = useState<string | null>(null);
  return [
    notice,
    (text) => {
      setNotice(text);
      window.setTimeout(() => setNotice(null), 1800);
    },
  ];
}

const TALL = "min-h-12 justify-center md:min-h-12";

function CopyLink() {
  const [notice, say] = useNotice();
  return (
    <Button
      className={TALL}
      onClick={() =>
        navigator.clipboard?.writeText(window.location.href).then(
          () => say("Link copied"),
          () => say("Copy it from the address bar"),
        ) ?? say("Copy it from the address bar")
      }
    >
      <span aria-live="polite">{notice ?? "Copy link"}</span>
    </Button>
  );
}

function PictureButton({ draw }: { draw: () => Promise<"copied" | "saved" | "nothing"> }) {
  const [notice, say] = useNotice();
  return (
    <Button
      className={TALL}
      onClick={() =>
        draw().then(
          (how) => say(how === "copied" ? "Picture copied" : how === "saved" ? "Picture saved" : "Nothing to copy yet"),
          () => say("That didn't work"),
        )
      }
    >
      <span aria-live="polite">{notice ?? "Copy as a picture"}</span>
    </Button>
  );
}

/* ── The rivalry ─────────────────────────────────────────────────────── */

type UsualRow = { phase: keyof UsualByPhase; rate: number; average: number };

function useNames(batter: Player, bowler: Player): Names {
  const { short } = usePlayerNames();
  const plain = (name: string) => name.replace(/ \(\d\)$/, "");
  const [a, b] = [short(batter.id), short(bowler.id)];
  const [x, y] = a === b ? [plain(batter.name), plain(bowler.name)] : [a, b];
  const active = batter.last === LATEST_SEASON && bowler.last === LATEST_SEASON;
  return useMemo(() => ({ batter: x, bowler: y, active }), [x, y, active]);
}

function Pair({
  batter,
  bowler,
  players,
  onPicture,
}: {
  batter: Player;
  bowler: Player;
  players: readonly Player[];
  onPicture: (draw: Draw | null) => void;
}) {
  const names = useNames(batter, bowler);
  const ballsQ = useDuckQuery<BallRow>(ballsSql(batter.keys, bowler.keys));
  const rivalry = useMemo(() => (ballsQ.data ? buildRivalry(ballsQ.data) : null), [ballsQ.data]);

  if (ballsQ.status === "error") {
    return (
      <PageBody>
        <ErrorStrip />
      </PageBody>
    );
  }
  if (rivalry && rivalry.meetings.length === 0) {
    return <NeverMet batter={batter} bowler={bowler} names={names} players={players} wides={rivalry.wides} />;
  }
  return (
    <>
      <Paper>
        <Rival
          batter={batter}
          bowler={bowler}
          names={names}
          rivalry={rivalry}
          onPicture={onPicture}
        />
      </Paper>
      {rivalry && (
        <PageBody className="!pb-0">
          <Folds>
            {rivalry.total.outs > 0 && <Dismissals meetings={rivalry.meetings} names={names} />}
            <Fold title="More figures" line="strike rate, boundaries, dot balls and a link to share">
              <MoreFigures rivalry={rivalry} names={names} swapped={matchupHref(bowler.id, batter.id)} />
            </Fold>
            <Fold title="Other rivals" line={`who ${names.batter} has faced most, and who ${names.bowler} has bowled to most`}>
              <Rivals batter={batter} bowler={bowler} names={names} players={players} />
            </Fold>
          </Folds>
        </PageBody>
      )}
    </>
  );
}

function Rival({
  batter,
  bowler,
  names,
  rivalry,
  onPicture,
}: {
  batter: Player;
  bowler: Player;
  names: Names;
  rivalry: Rivalry | null;
  onPicture: (draw: Draw | null) => void;
}) {
  const milestonesQ = useDuckQuery<MilestoneRow>(milestonesSql(batter.keys, bowler.keys));
  const usualQ = useDuckQuery<UsualRow>(
    `SELECT COALESCE(phase, 'all') AS phase,
            100.0 * SUM(batter_runs) / SUM(CASE WHEN COALESCE(wides, 0) = 0 THEN 1 ELSE 0 END) AS rate,
            1.0 * SUM(batter_runs) / SUM(CASE WHEN is_wicket AND ${WICKET_EXCLUDE} THEN 1 ELSE 0 END) AS average
       FROM ball_by_ball WHERE phase IS NOT NULL GROUP BY ROLLUP (phase)`,
  );
  const sides = useMemo(() => {
    const most = (pick: (m: Meeting) => string, otherwise: string) => {
      const balls = new Map<string, number>();
      for (const m of rivalry?.meetings ?? []) balls.set(pick(m), (balls.get(pick(m)) ?? 0) + m.balls);
      return [...balls.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? otherwise;
    };
    return { batter: most((m) => m.team, batter.team), bowler: most((m) => m.against, bowler.team) };
  }, [rivalry, batter.team, bowler.team]);

  const finding = useMemo(() => {
    if (!rivalry || usualQ.status !== "success") return null;
    const none = { rate: 0, average: 0 };
    const usual: UsualByPhase = { all: none, powerplay: none, middle: none, death: none };
    for (const r of usualQ.data) usual[r.phase] = r;
    return verdict(rivalry, names, usual);
  }, [rivalry, names, usualQ]);
  const { notes, chapters } = useMemo(() => {
    const said = remarks(rivalry?.meetings ?? [], names, milestonesQ.data ?? []);
    return { notes: said.notes, chapters: splitActs(rivalry?.meetings ?? [], names, said.firstOver) };
  }, [rivalry, names, milestonesQ.data]);

  const ready = rivalry != null && usualQ.status !== "loading" && milestonesQ.status !== "loading";
  const phases = rivalry ? phasesUsed(rivalry.phases) : [];

  useEffect(() => {
    if (!ready || !rivalry) return;
    onPicture(() =>
      savePicture({ batter: batter.name, bowler: bowler.name, sides, rivalry, finding, chapters, notes }),
    );
    return () => onPicture(null);
  }, [ready, rivalry, onPicture, batter.name, bowler.name, sides, finding, chapters, notes]);

  return (
    <>
      <div className="text-center">
        <PosterName player={batter} team={sides.batter} logo="left" />
        <p className="py-0.5 text-[17px] font-bold md:text-[21px]">against</p>
        <PosterName player={bowler} team={sides.bowler} logo="right" />
      </div>
      {!ready || !rivalry ? (
        <LoadingStrips rows={9} className="mt-6" />
      ) : (
        <>
          <Totals rivalry={rivalry} />
          {(finding || phases.length > 1) && (
            <h2 className="font-display pt-3.5 pb-2.5 text-center text-[27px] leading-[1.08] text-balance md:pt-[18px] md:pb-3 md:text-[46px]">
              {finding ?? "By phase"}
            </h2>
          )}
          {phases.length > 1 && <ByPhase phases={rivalry.phases} />}
          <Meetings acts={chapters} notes={notes} count={rivalry.meetings.length} />
        </>
      )}
    </>
  );
}

/* ── Under the poster ────────────────────────────────────────────────── */

/** Strike rate, dot balls and boundaries, all together and in each phase. */
function MoreFigures({ rivalry, names, swapped }: { rivalry: Rivalry; names: Names; swapped: string }) {
  const rows = [
    { name: "All overs", t: rivalry.total },
    ...phasesUsed(rivalry.phases).map((p) => ({ name: PHASE_NAME[p], t: rivalry.phases[p] })),
  ];
  return (
    <>
      <DataTable
        rows={rows}
        rowKey={(r) => r.name}
        caption={`${names.batter} against ${names.bowler}, all together and in each part of the innings`}
        pin="name"
        minWidth={620}
        columns={[
          { key: "name", label: "Overs", width: "20%", cell: (r) => <strong className="font-bold">{r.name}</strong> },
          { key: "runs", label: "Runs", align: "right", cell: (r) => r.t.runs },
          { key: "balls", label: "Balls", align: "right", cell: (r) => r.t.balls },
          {
            key: "rate",
            label: "Strike rate",
            hint: "Runs per 100 balls",
            align: "right",
            cell: (r) => fixed(strikeRate(r.t)),
          },
          { key: "outs", label: "Out", align: "right", cell: (r) => r.t.outs },
          {
            key: "dots",
            label: "Dot balls",
            align: "right",
            cell: (r) => (r.t.balls > 0 ? `${Math.round((100 * r.t.dots) / r.t.balls)}%` : "–"),
          },
          { key: "fours", label: "Fours", align: "right", cell: (r) => r.t.fours },
          { key: "sixes", label: "Sixes", align: "right", cell: (r) => r.t.sixes },
        ]}
      />
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <CopyLink />
        <Link className="link flex min-h-11 items-center font-bold" href={swapped} scroll={false}>
          {names.bowler} batting against {names.batter}
        </Link>
      </div>
    </>
  );
}

function Dismissals({ meetings, names }: { meetings: Meeting[]; names: Names }) {
  const outs = meetings.filter((m) => m.out);
  const { kinds, line } = howOut(meetings);
  return (
    <Fold title={`How ${names.bowler} got ${names.batter} out`} line={line}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <DataTable
          rows={outs}
          rowKey={(m) => m.key}
          caption={`Every time ${names.bowler} got ${names.batter} out`}
          pin="date"
          minWidth={560}
          columns={[
            {
              key: "date",
              label: "Date",
              width: "27%",
              cell: (m) => (
                <Link className="link font-bold" href={matchHref({ ...m, cricsheet_match_id: m.match_id })}>
                  {formatDate(m.date)}
                </Link>
              ),
            },
            { key: "how", label: "How", width: "18%", cell: (m) => cap(m.out ?? "") },
            { key: "over", label: "Over", width: "11%", cell: (m) => ordinal(m.outOver ?? 0) },
            {
              key: "score",
              label: "Score",
              hint: "Runs and balls against this bowler in that match",
              width: "14%",
              cell: (m) => `${m.runs} off ${m.balls}`,
            },
            { key: "ground", label: "Ground", width: "30%", cell: (m) => <span className="whitespace-nowrap">{groundName(m.venue ?? "")}</span> },
          ]}
        />
        {outs.length > 1 && (
          <BarList
            nameWidth="minmax(0,150fr)"
            figureWidth={74}
            max={outs.length}
            rows={kinds.map((k) => ({
              key: k.kind,
              label: cap(k.kind),
              value: k.count,
              figure: `${k.count} (${Math.round((100 * k.count) / outs.length)}%)`,
              color: CHART.red,
            }))}
          />
        )}
      </div>
    </Fold>
  );
}

type RivalRow = {
  side: "bowlers" | "batters";
  other: string;
  balls: number;
  runs: number;
  outs: number;
  team: string;
};

/** Who this batter and this bowler have met most, each a link to that pair. */
function Rivals({
  batter,
  bowler,
  names,
  players,
}: {
  batter: Player;
  bowler: Player;
  names: Names;
  players: readonly Player[];
}) {
  const list = (side: RivalRow["side"], mine: "batter" | "bowler", theirs: "batter" | "bowler", keys: string[]) => {
    const team = theirs === "batter" ? "b.team" : "CASE WHEN b.team = m.team_1 THEN m.team_2 ELSE m.team_1 END";
    return `(SELECT '${side}' AS side, b.${theirs} AS other, MODE(${team}) AS team,
        CAST(SUM(CASE WHEN COALESCE(b.wides, 0) = 0 THEN 1 ELSE 0 END) AS BIGINT) AS balls,
        CAST(SUM(b.batter_runs) AS BIGINT) AS runs,
        CAST(SUM(CASE WHEN b.is_wicket AND ${WICKET_EXCLUDE} THEN 1 ELSE 0 END) AS BIGINT) AS outs
      FROM ball_by_ball b JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
      WHERE b.${mine} IN (${sqlList(keys)})
      GROUP BY b.${theirs} ORDER BY balls DESC, runs DESC, other LIMIT 5)`;
  };
  const q = useDuckQuery<RivalRow>(
    `${list("bowlers", "batter", "bowler", batter.keys)} UNION ALL ${list("batters", "bowler", "batter", bowler.keys)}`,
  );
  if (q.status === "loading") return <LoadingStrips rows={4} />;
  if (q.status === "error") return <ErrorStrip />;
  const block = (side: RivalRow["side"], heading: string, none: string) => {
    const rows = q.data.filter((r) => r.side === side).sort((a, b) => b.balls - a.balls);
    return (
      <div className="min-w-0">
        <h3 className="border-b-[3px] border-ink pb-1 text-lg leading-[1.3] font-extrabold">{heading}</h3>
        {rows.length === 0 && <p className="py-3 font-semibold">{none}</p>}
        <ul>
          {rows.map((r) => {
            const other = findPlayer(players, r.other);
            const id = other?.id ?? r.other;
            return (
              <li key={r.other} className="border-b border-hairline last:border-b-0">
                <Link
                  href={side === "bowlers" ? matchupHref(batter.id, id) : matchupHref(id, bowler.id)}
                  className="link flex min-h-12 items-center justify-between gap-3 py-1.5 hover:no-underline"
                >
                  <Named team={r.team}>{other?.name ?? r.other}</Named>
                  <span className="text-right text-[15px] leading-[1.25] font-semibold">
                    {r.runs} off {plural(r.balls, "ball")}, {outWords(r.outs)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };
  return (
    <div className="grid gap-6 pt-2 md:grid-cols-2 md:gap-10">
      {block("bowlers", `${cap(names.batter)} has faced these bowlers most`, `${cap(names.batter)} has never faced a ball in the IPL.`)}
      {block("batters", `${cap(names.bowler)} has bowled to these batters most`, `${cap(names.bowler)} has never bowled a ball in the IPL.`)}
    </div>
  );
}

type NeverRow = { player: string; season: number; team: string; reverse_balls: number };

function NeverMet({
  batter,
  bowler,
  names,
  players,
  wides,
}: {
  batter: Player;
  bowler: Player;
  names: Names;
  players: readonly Player[];
  wides: number;
}) {
  const router = useRouter();
  const q = useDuckQuery<NeverRow>(
    `SELECT player, CAST(season AS BIGINT) AS season, team,
        (SELECT CAST(COUNT(*) AS BIGINT) FROM ball_by_ball
          WHERE batter IN (${sqlList(bowler.keys)}) AND bowler IN (${sqlList(batter.keys)})
            AND COALESCE(wides, 0) = 0) AS reverse_balls
       FROM players WHERE player IN (${sqlList([...batter.keys, ...bowler.keys])})`,
  );
  const why = useMemo(() => {
    if (!q.data) return null;
    const career = (p: Player): Career => {
      const teams = new Map<number, Set<string>>();
      for (const r of q.data) {
        if (p.keys.includes(r.player)) teams.set(r.season, (teams.get(r.season) ?? new Set()).add(r.team));
      }
      return { first: p.first, last: p.last, teams };
    };
    return whyNever(names, career(batter), career(bowler));
  }, [q.data, batter, bowler, names]);
  const reverse = q.data?.[0]?.reverse_balls ?? 0;
  return (
    <>
      <Paper>
        <div className="text-center">
          <PosterName player={batter} team={batter.team} logo="left" />
          <p className="py-0.5 text-[17px] font-bold md:text-[21px]">against</p>
          <PosterName player={bowler} team={bowler.team} logo="right" />
          <div className="mt-3 border-y-4 border-ink py-4 md:mt-4 md:py-6">
            <p className="text-xl leading-[1.3] font-extrabold text-balance md:text-[28px]">
              {batter.name} has never faced a ball from {bowler.name} in the IPL.
            </p>
            {(why || wides > 0) && (
              <p className="mt-1.5 text-base leading-[1.35] font-semibold text-balance md:text-lg">
                {wides > 0
                  ? wides === 1
                    ? "The only delivery between them was a wide, which doesn't count as a ball faced."
                    : `All ${wides} deliveries between them were wides, which don't count as balls faced.`
                  : why}
              </p>
            )}
            {reverse > 0 && (
              <div className="mt-4">
                <Button solid className={TALL} onClick={() => router.replace(matchupHref(bowler.id, batter.id), { scroll: false })}>
                  See {names.bowler} batting against {names.batter}: {plural(reverse, "ball")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Paper>
      <PageBody className="!pb-0">
        <Sheet title="Pairs who have met">
          <Rivals batter={batter} bowler={bowler} names={names} players={players} />
        </Sheet>
      </PageBody>
    </>
  );
}

/* ── Other pairs ─────────────────────────────────────────────────────── */

/** Odd pairs from all 19 seasons, one for each rule. Three each, so the pair on show can be skipped. */
const SUGGESTIONS = `WITH p AS (
    SELECT b.batter, b.bowler, MODE(b.team) AS batter_team,
      MODE(CASE WHEN b.team = m.team_1 THEN m.team_2 ELSE m.team_1 END) AS bowler_team,
      CAST(SUM(CASE WHEN COALESCE(b.wides, 0) = 0 THEN 1 ELSE 0 END) AS BIGINT) AS balls,
      CAST(SUM(b.batter_runs) AS BIGINT) AS runs,
      CAST(SUM(CASE WHEN b.is_wicket AND ${WICKET_EXCLUDE} THEN 1 ELSE 0 END) AS BIGINT) AS outs,
      CAST(SUM(CASE WHEN b.batter_runs = 4 THEN 1 ELSE 0 END) AS BIGINT) AS fours,
      CAST(SUM(CASE WHEN b.batter_runs = 6 THEN 1 ELSE 0 END) AS BIGINT) AS sixes
    FROM ball_by_ball b JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
    GROUP BY b.batter, b.bowler
  ), ranked AS (
    SELECT *, 'no boundary' AS rule, ROW_NUMBER() OVER (ORDER BY balls DESC, outs DESC) AS place
      FROM p WHERE fours + sixes = 0
    UNION ALL SELECT *, 'slowest', ROW_NUMBER() OVER (ORDER BY 1.0 * runs / balls, balls DESC)
      FROM p WHERE balls >= 60
    UNION ALL SELECT *, 'never out', ROW_NUMBER() OVER (ORDER BY 1.0 * runs / balls DESC, balls DESC)
      FROM p WHERE balls >= 60 AND outs = 0
    UNION ALL SELECT *, 'no runs', ROW_NUMBER() OVER (ORDER BY outs DESC, balls)
      FROM p WHERE runs = 0 AND outs > 0
  )
  SELECT * EXCLUDE (place), CAST(place AS BIGINT) AS place FROM ranked WHERE place <= 3 ORDER BY place`;

const RULES: { rule: Suggestion["rule"]; background: string; color: string }[] = [
  { rule: "no boundary", background: PAINT.ink, color: "#ffffff" },
  { rule: "slowest", background: PAINT.marigold, color: PAINT.ink },
  { rule: "never out", background: PAINT.teal, color: "#ffffff" },
  { rule: "no runs", background: PAINT.red, color: "#ffffff" },
];

/** The club each player turned out for most, under the name it has now. */
const CLUBS = `SELECT player, ARG_MAX(team, games) AS team FROM (
    SELECT player, team, SUM(matches) AS games FROM players WHERE player IS NOT NULL AND team IS NOT NULL GROUP BY player, team
  ) GROUP BY player`;

function TryThese({ batter, bowler }: { batter: Player | null; bowler: Player | null }) {
  const { short } = usePlayerNames();
  const q = useDuckQuery<Suggestion>(SUGGESTIONS);
  const clubsQ = useDuckQuery<{ player: string; team: string }>(CLUBS);
  if (q.status === "error") return null;
  const showing = (s: Suggestion) =>
    (batter?.keys.includes(s.batter) ?? false) && (bowler?.keys.includes(s.bowler) ?? false);
  const club = (player: string, otherwise: string) => {
    const team = clubsQ.data?.find((c) => c.player === player)?.team ?? otherwise;
    return franchiseByName(team)?.name ?? team;
  };
  const loading = q.status === "loading" || clubsQ.status === "loading";
  return (
    <section className="px-4 pt-3.5 pb-[26px] md:px-8 md:pt-5 md:pb-10">
      <div className="mx-auto max-w-[1256px]">
        <SectionTitle>Now try these</SectionTitle>
        <nav aria-label="Now try these" className="mt-4 grid gap-2.5 sm:grid-cols-2 md:gap-[18px] lg:grid-cols-4">
          {RULES.map(({ rule, background, color }) => {
            if (loading) return <div key={rule} data-loading className="min-h-[190px] bg-pale-light" />;
            const s = q.data?.find((x) => x.rule === rule && !showing(x));
            if (!s) return null;
            const [a, b] = [callName(short(s.batter)), callName(short(s.bowler))];
            return (
              <Link
                key={rule}
                href={matchupHref(s.batter, s.bowler)}
                className="bill flex min-w-0 flex-col justify-between gap-3.5 p-[18px] no-underline"
                style={{ background, color }}
              >
                <span>
                  <span className="font-display block text-[27px] leading-[1.1]">
                    {`${cap(a)} and ${b}`}
                  </span>
                  <span className="mt-2 block text-[17px] leading-[1.35] font-bold">{suggestionLine(s, a, b)}</span>
                </span>
                <span className="flex gap-2">
                  <Disc team={club(s.batter, s.batter_team)} size={44} />
                  <Disc team={club(s.bowler, s.bowler_team)} size={44} />
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
