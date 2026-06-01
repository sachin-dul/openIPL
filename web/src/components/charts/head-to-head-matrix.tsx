import Link from "next/link";
import { teamShort } from "@/lib/teams";
import { TeamBadge } from "@/components/team-badge";

// All matrix cells share these dimensions — including the top-left and the
// header rows/columns — so the grid stays a clean square regardless of which
// season is rendered.
const CELL_W = 78;
const CELL_H = 56;

/**
 * Head-to-head matrix: rows are home teams, columns are visiting teams. Each
 * cell shows the winner short code on top and the margin underneath, tinted
 * blue when the home team won and red when the visitor did. Yellow marks a
 * match abandoned without result; grey marks the diagonal and pairings that
 * didn't play in this season's format.
 *
 * Home/away assignment uses each team's most-played venue(s) of the season;
 * matches at a true neutral ground (rare — e.g. 2009 SA, 2020 UAE) fall back
 * to whichever side has more home venues at that ground, then to team_1.
 *
 * Playoffs sit in a strip below the matrix because the home/away axis no
 * longer applies (neutral venues, single-leg ties).
 */

export type MatchRow = {
  team_1: string;
  team_2: string;
  venue: string;
  winner: string | null;
  win_by_runs: number | null;
  win_by_wickets: number | null;
  result: string | null;
  match_stage: string | null;
  cricsheet_match_id: number | null;
  date: string;
  team_1_score: string | null;
  team_2_score: string | null;
};

type Props = {
  teams: string[]; // canonical team names, ordered as we want to display them
  matches: MatchRow[]; // every match in the season (league + playoffs)
};

type Cell =
  | { kind: "diagonal" }
  | { kind: "empty" }
  | {
      kind: "result";
      winnerShort: string | null; // null when abandoned
      margin: string;
      homeWon: boolean | null; // null when abandoned/tie-unresolved
      cricsheetId: number | null;
    };

export function HeadToHeadMatrix({ teams, matches }: Props) {
  const homeVenuesByTeam = inferHomeVenues(matches, teams);
  const league = matches.filter(
    (m) => (m.match_stage ?? "league").toLowerCase() === "league",
  );
  const playoffs = matches.filter((m) => {
    const s = (m.match_stage ?? "").toLowerCase();
    return s !== "" && s !== "league" && s !== "league_replayed";
  });

  // Build the matrix: cells[home][visitor]. If a cell is already filled when
  // a second match maps to it (venue inference ambiguity), fall back to the
  // mirror cell so we never silently drop a leg.
  const cells: Record<string, Record<string, Cell>> = {};
  for (const home of teams) {
    cells[home] = {};
    for (const visitor of teams) {
      cells[home][visitor] = home === visitor ? { kind: "diagonal" } : { kind: "empty" };
    }
  }
  for (const m of league) {
    const preferredHome = pickHome(m, homeVenuesByTeam);
    const preferredVisitor = preferredHome === m.team_1 ? m.team_2 : m.team_1;
    if (!cells[preferredHome] || !cells[preferredHome][preferredVisitor]) continue;
    const target = cells[preferredHome][preferredVisitor];
    if (target.kind === "result") {
      // Slot taken — drop into the mirror cell instead.
      const mirror = cells[preferredVisitor]?.[preferredHome];
      if (mirror && mirror.kind === "empty") {
        cells[preferredVisitor][preferredHome] = buildResultCell(m, preferredVisitor, preferredHome);
      }
      continue;
    }
    cells[preferredHome][preferredVisitor] = buildResultCell(m, preferredHome, preferredVisitor);
  }

  return (
    <div className="flex flex-col gap-6 w-full min-w-0">
      <div className="w-full min-w-0">
        <MatrixTable teams={teams} cells={cells} />
        <Legend />
      </div>
      {playoffs.length > 0 && <PlayoffBracket playoffs={playoffs} />}
    </div>
  );
}

function MatrixTable({
  teams,
  cells,
}: {
  teams: string[];
  cells: Record<string, Record<string, Cell>>;
}) {
  // Fixed table layout + a colgroup pin every column to CELL_W, so headers and
  // body cells match exactly even when team short codes are different widths.
  return (
    <div className="overflow-x-auto sleek-scroll w-full min-w-0">
      <table className="text-[11px] border-collapse" style={{ tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: CELL_W }} />
          {teams.map((t) => (
            <col key={t} style={{ width: CELL_W }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ height: CELL_H }}>
            <th className="p-0 align-middle text-[10px] text-ipl-sub leading-tight font-medium border-b border-r border-ipl-line bg-ipl-bg2">
              <div className="px-1.5 leading-[1.2] text-left">
                <div>Visitor →</div>
                <div>Home ↓</div>
              </div>
            </th>
            {teams.map((t) => (
              <th
                key={t}
                className="p-0 border-b border-r border-ipl-line bg-ipl-bg2 text-center"
              >
                <HeaderCellContent team={t} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {teams.map((home) => (
            <tr key={home} style={{ height: CELL_H }}>
              <th
                className="p-0 border-b border-r border-ipl-line bg-ipl-bg2 text-center"
                scope="row"
              >
                <HeaderCellContent team={home} />
              </th>
              {teams.map((visitor) => {
                const cell = cells[home][visitor];
                return (
                  <td
                    key={visitor}
                    className="border-b border-r border-ipl-line2 p-0"
                    style={{ background: cellBg(cell) }}
                  >
                    <CellRender cell={cell} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HeaderCellContent({ team }: { team: string }) {
  return (
    <div className="flex items-center justify-center gap-1.5 px-1">
      <TeamBadge team={team} size={20} />
      <span className="font-mono font-semibold text-[10px] text-ipl-ink">
        {teamShort(team)}
      </span>
    </div>
  );
}

/** Background tint for a cell. The td paints the tint so the fill reaches
 *  every border; the inner content is transparent. */
function cellBg(cell: Cell): string {
  if (cell.kind === "diagonal") return CELL_BG.diagonal;
  if (cell.kind === "empty") return CELL_BG.empty;
  if (cell.homeWon === null) return CELL_BG.abandoned;
  return cell.homeWon ? CELL_BG.homeWin : CELL_BG.visitorWin;
}

function CellRender({ cell }: { cell: Cell }) {
  if (cell.kind === "diagonal" || cell.kind === "empty") {
    return <div className="w-full h-full" />;
  }
  const inner = (
    <div className="w-full h-full flex flex-col items-center justify-center text-center leading-tight">
      {cell.winnerShort && (
        <div className="font-mono font-bold text-[12px] text-ipl-ink">
          {cell.winnerShort}
        </div>
      )}
      <div
        className={
          "font-mono text-[10px] text-ipl-sub " + (cell.winnerShort ? "mt-0.5" : "")
        }
      >
        {cell.margin}
      </div>
    </div>
  );
  if (cell.cricsheetId != null) {
    return (
      <Link
        href={`/match/${cell.cricsheetId}`}
        className="block w-full h-full hover:brightness-95 transition"
      >
        {inner}
      </Link>
    );
  }
  return inner;
}

// Shared cell tints so the legend and the matrix stay in sync. Blue + orange
// is colorblind-safe (deuteranopia/protanopia) and avoids the win/loss
// emotional weight of red.
const CELL_BG = {
  homeWin: "rgba(56, 116, 203, 0.20)", // soft blue
  visitorWin: "rgba(232, 138, 38, 0.24)", // soft orange
  abandoned: "rgba(245, 200, 80, 0.30)", // pale amber
  diagonal: "rgba(160, 158, 150, 0.30)",
  empty: "rgba(160, 158, 150, 0.10)",
};

function Legend() {
  const items: { label: string; bg: string }[] = [
    { label: "Home team won", bg: CELL_BG.homeWin },
    { label: "Visitor team won", bg: CELL_BG.visitorWin },
    { label: "Match abandoned", bg: CELL_BG.abandoned },
    { label: "Did not play", bg: CELL_BG.empty },
  ];
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-3 px-1">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5 text-[10px] text-ipl-sub">
          <span
            className="inline-block w-3 h-3 rounded-sm border border-ipl-line"
            style={{ background: i.bg }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------
   PLAYOFF BRACKET — "Road to the Final"

   Modern format (2011+): Qualifier 1, Eliminator, Qualifier 2, Final.
   Classic format (2008–2010): Semi Final 1, Semi Final 2, Final.
   Anything we can't slot into either format falls back to a vertical card
   list so the data is never silently dropped.
   -------------------------------------------------------------------------- */

function PlayoffBracket({ playoffs }: { playoffs: MatchRow[] }) {
  const stages = new Map<string, MatchRow>();
  for (const m of [...playoffs].sort((a, b) => a.date.localeCompare(b.date))) {
    const s = (m.match_stage ?? "").toLowerCase();
    if (s.startsWith("qualifier 1")) stages.set("q1", m);
    else if (s.startsWith("elimin")) stages.set("elim", m);
    else if (s.startsWith("qualifier 2")) stages.set("q2", m);
    else if (s === "final") stages.set("final", m);
    else if (s.startsWith("semi") && !stages.has("sf1")) stages.set("sf1", m);
    else if (s.startsWith("semi")) stages.set("sf2", m);
  }
  const q1 = stages.get("q1");
  const elim = stages.get("elim");
  const q2 = stages.get("q2");
  const fin = stages.get("final");
  const sf1 = stages.get("sf1");
  const sf2 = stages.get("sf2");
  const modern = !!(q1 || elim || q2);
  const classic = !modern && !!(sf1 || sf2);

  return (
    <div className="w-full min-w-0">
      <div className="flex items-center gap-2 mb-4">
        <RoadIcon />
        <span className="text-[11px] uppercase tracking-[0.1em] font-bold text-ipl-ink">
          Road to the Final
        </span>
      </div>
      {modern ? (
        <ModernBracket q1={q1} elim={elim} q2={q2} fin={fin} />
      ) : classic ? (
        <ClassicBracket sf1={sf1} sf2={sf2} fin={fin} />
      ) : (
        <div className="flex flex-col gap-3 max-w-xs">
          {playoffs.map((m) => (
            <RoadMatchCard
              key={m.cricsheet_match_id ?? `${m.match_stage}-${m.date}`}
              m={m}
              stage={playoffStageLabel(m.match_stage)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RoadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 14 L8 2 L13 14" stroke="var(--color-ipl-orange)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 10 H11" stroke="var(--color-ipl-orange)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ModernBracket({
  q1,
  elim,
  q2,
  fin,
}: {
  q1?: MatchRow;
  elim?: MatchRow;
  q2?: MatchRow;
  fin?: MatchRow;
}) {
  const q1Winner = q1?.winner ?? null;
  const q1Loser = q1?.winner
    ? q1.winner === q1.team_1 ? q1.team_2 : q1.team_1
    : null;
  const elimWinner = elim?.winner ?? null;
  const q2Winner = q2?.winner ?? null;
  const q2Pending = !q2 ? { team_1: q1Loser, team_2: elimWinner } : undefined;
  const finalPending = !fin
    ? { team_1: q1Winner, team_2: q2Winner }
    : undefined;

  return (
    <>
      {/* Mobile: vertical list */}
      <MobileBracketList
        stages={[
          { m: q1, stage: "Qualifier 1" },
          { m: elim, stage: "Eliminator" },
          { m: q2, stage: "Qualifier 2", pending: q2Pending },
          { m: fin, stage: "Final", pending: finalPending },
        ]}
        winner={fin?.winner ?? null}
      />
      {/* Desktop: horizontal bracket */}
      <div className="hidden md:block overflow-x-auto sleek-scroll -mx-1 px-1">
        <div
          className="grid items-center"
          style={{
            gridTemplateColumns: "minmax(200px,1fr) 36px minmax(200px,1fr) 36px minmax(200px,1fr) 36px auto",
            gridTemplateRows: "auto 28px auto",
            gap: "0",
          }}
        >
          {/* Row 1: Q1 (col 1) — connector — Q2 slot empty — connector — Final slot empty */}
          <div style={{ gridColumn: 1, gridRow: 1 }}>
            <RoadMatchCard m={q1} stage="Qualifier 1" />
          </div>
          {/* Row 3: Eliminator (col 1) */}
          <div style={{ gridColumn: 1, gridRow: 3 }}>
            <RoadMatchCard m={elim} stage="Eliminator" />
          </div>
          {/* Q2 spans row 2 of col 3 but we center it vertically across rows */}
          <div style={{ gridColumn: 3, gridRow: "1 / 4" }} className="flex items-center">
            <RoadMatchCard m={q2} stage="Qualifier 2" pending={q2Pending} />
          </div>
          {/* Final at col 5, centered */}
          <div style={{ gridColumn: 5, gridRow: "1 / 4" }} className="flex items-center">
            <RoadMatchCard m={fin} stage="Final" pending={finalPending} isFinal />
          </div>
          {/* Champion at col 7, centered */}
          <div style={{ gridColumn: 7, gridRow: "1 / 4" }} className="flex items-center">
            {fin?.winner ? <Champion winner={fin.winner} /> : <ChampionPlaceholder />}
          </div>

          {/* Connectors: Q1 + Elim → Q2 (Y-bracket) */}
          <svg style={{ gridColumn: 2, gridRow: "1 / 4" }} className="w-full h-full" preserveAspectRatio="none">
            {/* Horizontal from Q1 */}
            <line x1="0%" y1="25%" x2="100%" y2="25%" stroke="var(--color-ipl-line)" strokeWidth="1" />
            {/* Horizontal from Elim */}
            <line x1="0%" y1="75%" x2="100%" y2="75%" stroke="var(--color-ipl-line)" strokeWidth="1" />
            {/* Vertical joining Q1 and Elim lines */}
            <line x1="100%" y1="25%" x2="100%" y2="75%" stroke="var(--color-ipl-line)" strokeWidth="1" />
            {/* Horizontal stub to Q2 at midpoint */}
            <line x1="100%" y1="50%" x2="100%" y2="50%" stroke="var(--color-ipl-line)" strokeWidth="1" />
          </svg>

          {/* Connector Q2 → Final */}
          <svg style={{ gridColumn: 4, gridRow: "1 / 4" }} className="w-full h-full" preserveAspectRatio="none">
            <line x1="0%" y1="50%" x2="100%" y2="50%" stroke="var(--color-ipl-line)" strokeWidth="1" />
          </svg>

          {/* Connector Final → Champion */}
          <svg style={{ gridColumn: 6, gridRow: "1 / 4" }} className="w-full h-full" preserveAspectRatio="none">
            <line x1="0%" y1="50%" x2="100%" y2="50%" stroke="var(--color-ipl-line)" strokeWidth="1" />
          </svg>
        </div>
      </div>
    </>
  );
}

function ClassicBracket({
  sf1,
  sf2,
  fin,
}: {
  sf1?: MatchRow;
  sf2?: MatchRow;
  fin?: MatchRow;
}) {
  const finalPending = !fin
    ? { team_1: sf1?.winner ?? null, team_2: sf2?.winner ?? null }
    : undefined;
  return (
    <>
      <MobileBracketList
        stages={[
          { m: sf1, stage: "Semi Final 1" },
          { m: sf2, stage: "Semi Final 2" },
          { m: fin, stage: "Final", pending: finalPending },
        ]}
        winner={fin?.winner ?? null}
      />
      <div className="hidden md:block overflow-x-auto sleek-scroll -mx-1 px-1">
        <div
          className="grid items-center"
          style={{
            gridTemplateColumns: "minmax(200px,1fr) 36px minmax(200px,1fr) 36px auto",
            gridTemplateRows: "auto 28px auto",
          }}
        >
          <div style={{ gridColumn: 1, gridRow: 1 }}>
            <RoadMatchCard m={sf1} stage="Semi Final 1" />
          </div>
          <div style={{ gridColumn: 1, gridRow: 3 }}>
            <RoadMatchCard m={sf2} stage="Semi Final 2" />
          </div>
          <div style={{ gridColumn: 3, gridRow: "1 / 4" }} className="flex items-center">
            <RoadMatchCard m={fin} stage="Final" pending={finalPending} isFinal />
          </div>
          <div style={{ gridColumn: 5, gridRow: "1 / 4" }} className="flex items-center">
            {fin?.winner ? <Champion winner={fin.winner} /> : <ChampionPlaceholder />}
          </div>
          {/* Connectors: SF1 + SF2 → Final */}
          <svg style={{ gridColumn: 2, gridRow: "1 / 4" }} className="w-full h-full" preserveAspectRatio="none">
            <line x1="100%" y1="25%" x2="100%" y2="75%" stroke="var(--color-ipl-line)" strokeWidth="1" />
            <line x1="50%" y1="50%" x2="100%" y2="50%" stroke="var(--color-ipl-line)" strokeWidth="1" />
            <line x1="0%" y1="25%" x2="100%" y2="25%" stroke="var(--color-ipl-line)" strokeWidth="1" />
            <line x1="0%" y1="75%" x2="100%" y2="75%" stroke="var(--color-ipl-line)" strokeWidth="1" />
          </svg>
          {/* Final → Champion */}
          <svg style={{ gridColumn: 4, gridRow: "1 / 4" }} className="w-full h-full" preserveAspectRatio="none">
            <line x1="0%" y1="50%" x2="100%" y2="50%" stroke="var(--color-ipl-line)" strokeWidth="1" />
          </svg>
        </div>
      </div>
    </>
  );
}

type PendingTeams = { team_1: string | null; team_2: string | null };

function MobileBracketList({
  stages,
  winner,
}: {
  stages: { m?: MatchRow; stage: string; pending?: PendingTeams }[];
  winner: string | null;
}) {
  return (
    <div className="md:hidden flex flex-col gap-3">
      {stages.map(({ m, stage, pending }, i) => {
        if (m) return <RoadMatchCard key={i} m={m} stage={stage} />;
        if (pending && (pending.team_1 || pending.team_2))
          return <RoadMatchCard key={i} stage={stage} pending={pending} />;
        return null;
      })}
      {winner && (
        <div className="self-start mt-1">
          <Champion winner={winner} />
        </div>
      )}
    </div>
  );
}

/**
 * "Road to the Final" style match card. Shows stage label, two team rows with
 * logos + names + scores, winner highlighted with accent background stripe.
 */
function RoadMatchCard({
  m,
  stage,
  pending,
  isFinal,
}: {
  m?: MatchRow;
  stage: string;
  pending?: PendingTeams;
  isFinal?: boolean;
}) {
  const stageColor = isFinal
    ? "text-[var(--color-ipl-orange)]"
    : "text-ipl-sub";
  const borderColor = isFinal
    ? "border-[var(--color-ipl-orange)]/40"
    : "border-ipl-line";

  if (!m) {
    if (pending && (pending.team_1 || pending.team_2)) {
      return (
        <div className={`w-full border border-dashed ${borderColor} rounded-lg bg-ipl-bg2/40 overflow-hidden`}>
          <div className={`text-[9px] uppercase tracking-[0.08em] font-bold ${stageColor} px-3 pt-2 pb-1`}>
            {stage}
          </div>
          <div className="flex flex-col">
            <RoadPendingRow team={pending.team_1} />
            <div className="h-px bg-ipl-line/50" />
            <RoadPendingRow team={pending.team_2} />
          </div>
        </div>
      );
    }
    return (
      <div className={`w-full border border-dashed ${borderColor} rounded-lg bg-ipl-bg2/40 overflow-hidden`}>
        <div className={`text-[9px] uppercase tracking-[0.08em] font-bold ${stageColor} px-3 pt-2 pb-1`}>
          {stage}
        </div>
        <div className="px-3 pb-2.5 text-[11px] text-ipl-soft">TBD</div>
      </div>
    );
  }

  const t1 = m.team_1;
  const t2 = m.team_2;
  const winner = m.winner ?? "";
  const t1Won = winner === t1;
  const t2Won = winner === t2;
  const margin = formatMargin(m);

  const inner = (
    <div className={`w-full border ${borderColor} rounded-lg bg-ipl-bg2 overflow-hidden hover:bg-ipl-bg2/80 transition`}>
      <div className={`text-[9px] uppercase tracking-[0.08em] font-bold ${stageColor} px-3 pt-2 pb-1`}>
        {stage}
      </div>
      <div className="flex flex-col">
        <RoadTeamRow
          team={t1}
          score={m.team_1_score}
          won={t1Won}
          lost={t2Won}
        />
        <div className="h-px bg-ipl-line/50 mx-2" />
        <RoadTeamRow
          team={t2}
          score={m.team_2_score}
          won={t2Won}
          lost={t1Won}
        />
      </div>
      {margin && (
        <div className="px-3 pb-1.5 pt-0.5 text-[9px] text-ipl-sub font-medium">
          {winner ? `${teamShort(winner)} won by ${margin}` : margin}
        </div>
      )}
    </div>
  );

  if (m.cricsheet_match_id != null) {
    return (
      <Link href={`/match/${m.cricsheet_match_id}`} className="block w-full">
        {inner}
      </Link>
    );
  }
  return inner;
}

function RoadTeamRow({
  team,
  score,
  won,
  lost,
}: {
  team: string;
  score: string | null;
  won: boolean;
  lost: boolean;
}) {
  return (
    <div
      className={
        "flex items-center gap-2 px-3 py-1.5 " +
        (won
          ? "bg-[var(--color-ipl-orange)]/10"
          : "")
      }
    >
      <TeamBadge team={team} size={18} />
      <span
        className={
          "text-[12px] truncate flex-1 " +
          (won
            ? "font-bold text-ipl-ink"
            : lost
              ? "text-ipl-sub"
              : "text-ipl-ink")
        }
      >
        {teamShort(team)}
      </span>
      {score && (
        <span
          className={
            "font-mono text-[11px] tabular-nums " +
            (won ? "font-bold text-ipl-ink" : lost ? "text-ipl-sub" : "text-ipl-ink")
          }
        >
          {score}
        </span>
      )}
      {won && (
        <span className="text-[var(--color-ipl-orange)] text-[10px] font-bold" aria-label="winner">●</span>
      )}
    </div>
  );
}

function RoadPendingRow({ team }: { team: string | null }) {
  if (!team) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5">
        <span className="text-[11px] text-ipl-soft italic">TBD</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 px-3 py-1.5">
      <TeamBadge team={team} size={18} />
      <span className="text-[12px] text-ipl-sub truncate">{teamShort(team)}</span>
    </div>
  );
}

function Champion({ winner }: { winner: string }) {
  return (
    <div className="inline-flex flex-col items-center gap-1.5 px-4 py-3 rounded-lg border border-[var(--color-ipl-orange)]/40 bg-[var(--color-ipl-orange)]/10">
      <ChampionTrophy />
      <span className="text-[8px] uppercase tracking-[0.1em] font-bold text-[var(--color-ipl-orange)]">
        Champion
      </span>
      <span className="flex items-center gap-1.5">
        <TeamBadge team={winner} size={22} />
        <span className="font-bold text-[13px] text-ipl-ink">{teamShort(winner)}</span>
      </span>
    </div>
  );
}

function ChampionPlaceholder() {
  return (
    <div className="inline-flex flex-col items-center gap-1.5 px-4 py-3 rounded-lg border border-dashed border-ipl-line bg-ipl-bg2/40">
      <ChampionTrophy muted />
      <span className="text-[8px] uppercase tracking-[0.1em] font-bold text-ipl-soft">
        Champion TBD
      </span>
    </div>
  );
}

function ChampionTrophy({ muted = false }: { muted?: boolean }) {
  const color = muted ? "var(--color-ipl-soft)" : "var(--color-ipl-orange)";
  return (
    <svg width="28" height="28" viewBox="0 0 14 14" aria-hidden>
      <path
        d="M4 2 H10 V6 Q10 8.5 7 8.5 Q4 8.5 4 6 Z"
        stroke={color}
        strokeWidth="1.2"
        fill={muted ? "transparent" : `${color}33`}
      />
      <path d="M4 3 L2 3 Q2 5 4 5.5" stroke={color} strokeWidth="1.2" fill="none" />
      <path d="M10 3 L12 3 Q12 5 10 5.5" stroke={color} strokeWidth="1.2" fill="none" />
      <rect x="6" y="8.5" width="2" height="2.5" fill={color} />
      <rect x="4.5" y="11" width="5" height="1.2" rx="0.4" fill={color} />
    </svg>
  );
}

function buildResultCell(m: MatchRow, home: string, visitor: string): Cell {
  const result = (m.result ?? "").toLowerCase();
  if (result === "no result") {
    return {
      kind: "result",
      winnerShort: null,
      margin: "Match abandoned",
      homeWon: null,
      cricsheetId: m.cricsheet_match_id,
    };
  }
  const winner = m.winner ?? "";
  const homeWon = winner === home ? true : winner === visitor ? false : null;
  return {
    kind: "result",
    winnerShort: winner ? teamShort(winner) : null,
    margin: formatMargin(m),
    homeWon,
    cricsheetId: m.cricsheet_match_id,
  };
}

function formatMargin(m: MatchRow): string {
  const result = (m.result ?? "").toLowerCase();
  if (result === "no result") return "Match abandoned";
  if (result === "tie" && !m.winner) return "Tied";
  if (result === "tie" && m.winner) return "Super Over";
  if ((m.win_by_runs ?? 0) > 0)
    return `${m.win_by_runs} run${m.win_by_runs === 1 ? "" : "s"}`;
  if ((m.win_by_wickets ?? 0) > 0)
    return `${m.win_by_wickets} wicket${m.win_by_wickets === 1 ? "" : "s"}`;
  return "";
}

function playoffStageLabel(s: string | null): string {
  if (!s) return "";
  const n = s.trim().toLowerCase();
  if (n.startsWith("qualifier 1")) return "Qualifier 1";
  if (n.startsWith("qualifier 2")) return "Qualifier 2";
  if (n.startsWith("elimin")) return "Eliminator";
  if (n.startsWith("semi")) return "Semi Final";
  if (n.includes("3rd")) return "3rd Place";
  if (n === "final") return "Final";
  return s;
}

/** Per-team home venues for the season: any venue where the team played ≥3
 *  matches, capped at the team's top 2 most-frequent venues. Anything below
 *  the threshold is treated as neutral. */
function inferHomeVenues(
  matches: MatchRow[],
  teams: string[],
): Map<string, Set<string>> {
  const counts = new Map<string, Map<string, number>>();
  for (const t of teams) counts.set(t, new Map());
  for (const m of matches) {
    if ((m.match_stage ?? "league").toLowerCase() !== "league") continue;
    for (const t of [m.team_1, m.team_2]) {
      const byTeam = counts.get(t);
      if (!byTeam) continue;
      byTeam.set(m.venue, (byTeam.get(m.venue) ?? 0) + 1);
    }
  }
  const out = new Map<string, Set<string>>();
  for (const [t, byVenue] of counts.entries()) {
    const ranked = [...byVenue.entries()]
      .filter(([, c]) => c >= 3)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2);
    out.set(t, new Set(ranked.map(([v]) => v)));
  }
  return out;
}

function pickHome(
  m: MatchRow,
  homeVenuesByTeam: Map<string, Set<string>>,
): string {
  const t1Home = homeVenuesByTeam.get(m.team_1)?.has(m.venue) ?? false;
  const t2Home = homeVenuesByTeam.get(m.team_2)?.has(m.venue) ?? false;
  if (t1Home && !t2Home) return m.team_1;
  if (t2Home && !t1Home) return m.team_2;
  // Both or neither claim the venue. Fall back to team_1 (batting-first proxy).
  return m.team_1;
}
