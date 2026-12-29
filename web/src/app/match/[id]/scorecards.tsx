"use client";

import { Fragment, type CSSProperties, type ReactNode } from "react";
import { PlayerLink } from "@/components/player-link";
import { DataTable, Disc, Note, Sheet, Tag, type Column } from "@/components/poster";
import { ballsToOvers, listWords, plural } from "@/lib/format";
import { PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { ballNumber, isLegal, isOut, type Innings } from "./match-data";

export type BatRow = {
  innings: number;
  team: string;
  batter: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  dismissal: string | null;
  batting_position: number;
};

export type BowlRow = {
  innings: number;
  team: string;
  bowler: string;
  overs: number;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  dots: number;
};

export const isNotOut = (dismissal: string | null) =>
  !dismissal || /^(not out|retired hurt|retired not out)$/i.test(dismissal);

function PlayerCell({ name, impact, children }: { name: string; impact: boolean; children?: ReactNode }) {
  return (
    <span className="block text-left">
      <PlayerLink name={name} className="link font-bold" />
      {impact && (
        <>
          {" "}
          <Tag color="teal" small>
            Impact
          </Tag>
        </>
      )}
      {children && <span className="block text-[13px] leading-[1.25] font-medium text-quiet">{children}</span>}
    </span>
  );
}

const big = (n: number) => <span className="text-[17px] font-extrabold">{n}</span>;

/** Phones get slightly smaller names, so most stay on one line. */
const PHONE_CELL: CSSProperties = { fontSize: 14.5 };
const withCells = <T,>(columns: Column<T>[], style: CSSProperties): Column<T>[] =>
  columns.map((c) => ({ ...c, cellStyle: () => style }));

export function BattingSheet({
  team,
  score,
  rows,
  innings,
  impact,
}: {
  team: string;
  score: string | null;
  rows: readonly BatRow[];
  innings: Innings;
  impact: ReadonlySet<string>;
}) {
  const phone = usePhone();
  const { resolve } = usePlayerNames();
  const columns: Column<BatRow>[] = [
    {
      key: "batter",
      label: "Batter",
      width: phone ? "48%" : "47%",
      cell: (r) => (
        <PlayerCell name={r.batter} impact={impact.has(r.batter)}>
          <Dismissal text={r.dismissal} resolve={resolve} />
        </PlayerCell>
      ),
    },
    { key: "runs", label: "Runs", align: "right", width: "11%", cell: (r) => big(r.runs) },
    { key: "balls", label: "Balls", align: "right", width: "10%", cell: (r) => r.balls },
    { key: "fours", label: phone ? "4s" : "Fours", hint: "Fours", align: "right", width: phone ? "8%" : "10%", cell: (r) => r.fours },
    { key: "sixes", label: phone ? "6s" : "Sixes", hint: "Sixes", align: "right", width: phone ? "8%" : "9%", cell: (r) => r.sixes },
    {
      key: "rate",
      label: phone ? "Rate" : "Strike rate",
      hint: "Strike rate: runs for every 100 balls",
      align: "right",
      width: "12%",
      cell: (r) => (r.balls > 0 ? r.strike_rate.toFixed(phone ? 0 : 2) : "–"),
    },
  ];
  return (
    <Sheet
      title={`${teamCity(team)} batting`}
      right={
        <span className="flex items-center gap-2">
          <span className="font-display text-[22px] leading-none text-glow md:text-[26px]">
            {score?.replace(/\/10$/, "")}
          </span>
          <Disc team={team} size={phone ? 30 : 34} />
        </span>
      }
    >
      <DataTable
        caption={`${team} batting`}
        pin="batter"
        rows={rows}
        columns={withCells(columns, { paddingBlock: 6, ...(phone && PHONE_CELL) })}
        rowKey={(r) => r.batter}
        highlight={(r) => isNotOut(r.dismissal)}
      />
      <Extras innings={innings} />
    </Sheet>
  );
}

/** Extras are in the total but in nobody's score. */
function Extras({ innings }: { innings: Innings }) {
  const sum = (key: "wides" | "noballs" | "byes" | "legbyes" | "penalty") =>
    innings.balls.reduce((a, d) => a + d[key], 0);
  const kinds: [number, string][] = [
    [sum("wides"), "wide"],
    [sum("noballs"), "no-ball"],
    [sum("byes"), "bye"],
    [sum("legbyes"), "leg bye"],
    [sum("penalty"), "penalty run"],
  ];
  const total = kinds.reduce((a, [n]) => a + n, 0);
  if (innings.balls.length === 0) return null;
  return (
    <Note>
      {total === 0
        ? "No extras."
        : `Extras: ${total} (${listWords(kinds.filter(([n]) => n > 0).map(([n, word]) => plural(n, word)))}).`}
    </Note>
  );
}

const MAIDENS: Column<BowlRow> = {
  key: "maidens",
  label: "Maidens",
  align: "right",
  width: "12%",
  cell: (r) => r.maidens,
};
const DOTS: Column<BowlRow> = { key: "dots", label: "Dots", align: "right", width: "9%", cell: (r) => r.dots };

/** The two bowling columns a phone has no room for, one team after the other. */
export function DotsAndMaidens({ teams }: { teams: readonly { team: string; rows: readonly BowlRow[] }[] }) {
  const bowler: Column<BowlRow> = {
    key: "bowler",
    label: "Bowler",
    width: "60%",
    cell: (r) => <PlayerLink name={r.bowler} className="link font-bold" />,
  };
  return (
    <div className="grid gap-6">
      {teams.map(({ team, rows }) => (
        <div key={team}>
          <h3 className="mb-2 text-[17px] font-extrabold">{teamCity(team)}</h3>
          <DataTable
            caption={`Dot balls and maidens by ${team} bowlers`}
            pin="bowler"
            rows={rows}
            columns={[bowler, DOTS, MAIDENS]}
            rowKey={(r) => r.bowler}
          />
        </div>
      ))}
    </div>
  );
}

export function BowlingSheet({
  team,
  rows,
  impact,
}: {
  team: string;
  rows: readonly BowlRow[];
  impact: ReadonlySet<string>;
}) {
  const phone = usePhone();
  const wickets: Column<BowlRow> = {
    key: "wickets",
    label: "Wickets",
    align: "right",
    width: phone ? "17%" : "12%",
    cell: (r) => big(r.wickets),
  };
  const runs: Column<BowlRow> = { key: "runs", label: "Runs", align: "right", width: phone ? "12%" : "10%", cell: (r) => r.runs };
  const overs: Column<BowlRow> = {
    key: "overs",
    label: "Overs",
    align: "right",
    width: phone ? "14%" : "11%",
    cell: (r) => r.overs.toFixed(1),
  };
  const economy: Column<BowlRow> = {
    key: "economy",
    label: "Economy",
    hint: "Runs for each over",
    align: "right",
    width: phone ? "17%" : "12%",
    cell: (r) => r.economy.toFixed(2),
  };
  const bowler: Column<BowlRow> = {
    key: "bowler",
    label: "Bowler",
    width: phone ? "40%" : "34%",
    cell: (r) => <PlayerCell name={r.bowler} impact={impact.has(r.bowler)} />,
  };
  const columns = phone
    ? [bowler, wickets, runs, overs, economy]
    : [
        bowler,
        overs,
        MAIDENS,
        runs,
        wickets,
        economy,
        DOTS,
      ];
  return (
    <Sheet title={`${teamCity(team)} bowling`} right={<Disc team={team} size={34} />}>
      <DataTable
        caption={`${team} bowling`}
        pin="bowler"
        rows={rows}
        columns={phone ? withCells(columns, PHONE_CELL) : columns}
        rowKey={(r) => r.bowler}
      />
    </Sheet>
  );
}

/**
 * "c JC Buttler b Arshad Khan" with both names spelled out and linked. The
 * data has eight ways of being out, and each puts its names in fixed places.
 */
function Dismissal({ text, resolve }: { text: string | null; resolve: (key: string) => string }) {
  if (!text) return "not out";
  const link = (key: string) => (
    <PlayerLink name={key} className="link">
      {resolve(key)}
    </PlayerLink>
  );
  const runOut = /^run out \((.*)\)$/.exec(text);
  if (runOut) {
    const fielders = runOut[1].split(", ").filter(Boolean);
    if (fielders.length === 0) return "run out";
    return (
      <>
        run out (
        {fielders.map((f, i) => (
          <Fragment key={i}>
            {i > 0 && ", "}
            {link(f)}
          </Fragment>
        ))}
        )
      </>
    );
  }
  const parts = /^(?:(c & b|lbw b|hit wicket b|b) (.+)|(c|st) (.+) b (.+))$/.exec(text);
  if (!parts) return text;
  if (parts[1]) {
    return (
      <>
        {parts[1] === "c & b" ? "c and b" : parts[1]} {link(parts[2])}
      </>
    );
  }
  return (
    <>
      {parts[3]} {link(parts[4])} b {link(parts[5])}
    </>
  );
}

/** When each wicket fell, for the fold under the running score. */
export function FallOfWickets({ innings, color }: { innings: Innings; color: string }) {
  const falls: { total: number; wicket: number; player: string | null; over: string }[] = [];
  let total = 0;
  for (const d of innings.balls) {
    total += d.total_runs;
    if (isOut(d)) {
      falls.push({
        total,
        wicket: falls.length + 1,
        player: d.player_out,
        over: ballsToOvers((d.over - 1) * 6 + Math.min(6, isLegal(d) ? ballNumber(d) : ballNumber(d) - 1)),
      });
    }
  }
  if (innings.balls.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3 className="border-b-4 pb-1 text-[17px] font-extrabold" style={{ borderColor: color }}>
        {teamCity(innings.team)} wickets
      </h3>
      {falls.length === 0 ? (
        <p className="mt-2 text-[15px] font-semibold">No wickets fell.</p>
      ) : (
        <ol className="text-[15px]">
          {falls.map((f) => (
            <li
              key={f.wicket}
              className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-baseline gap-2.5 border-b py-1.5"
              style={{ borderColor: PAPER.hairline }}
            >
              <strong className="font-extrabold tabular-nums">
                {f.total}/{f.wicket}
              </strong>
              <PlayerLink name={f.player} className="link font-semibold" />
              <span className="text-quiet tabular-nums">{f.over} overs</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
