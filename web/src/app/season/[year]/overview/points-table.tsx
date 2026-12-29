import Link from "next/link";
import { DataTable, Figure, FormSquares, Named, type Column } from "@/components/poster";
import { numberWord, signed } from "@/lib/format";
import { usePhone } from "@/lib/use-phone";
import { played, same, stageOf, teamHref, victor, type SeasonMatch, type SuperOvers } from "./season-data";

export type TableRow = {
  position: number;
  team: string;
  played: number;
  won: number;
  lost: number;
  no_result: number;
  net_run_rate: number;
  points: number;
};

export const tableSql = (year: number) => `
  SELECT position, team, played, won, lost, no_result, net_run_rate, points
    FROM points_table WHERE season = ${year} ORDER BY position`;

type Row = TableRow & { form: string };

const COLUMNS: Column<Row>[] = [
  {
    key: "position",
    label: "#",
    hint: "Place in the table",
    width: "5%",
    sort: (r) => r.position,
    first: "asc",
    cell: (r) => <span className="font-extrabold">{r.position}</span>,
  },
  {
    key: "team",
    label: "Team",
    width: "34%",
    sort: (r) => r.team,
    first: "asc",
    cell: (r) => (
      <Link href={teamHref(r.team)} className="link block max-w-[210px] py-[3px] md:py-0">
        <Named team={r.team} size={30}>
          {r.team}
        </Named>
      </Link>
    ),
  },
  { key: "played", label: "Played", width: "8%", align: "right", sort: (r) => r.played, cell: (r) => r.played },
  { key: "won", label: "Won", width: "7%", align: "right", sort: (r) => r.won, cell: (r) => r.won },
  { key: "lost", label: "Lost", width: "7%", align: "right", sort: (r) => r.lost, cell: (r) => r.lost },
  {
    key: "none",
    label: "No result",
    hint: "Washed out, one point each",
    align: "right",
    width: "8%",
    sort: (r) => r.no_result,
    cell: (r) => r.no_result,
  },
  {
    key: "rate",
    label: "Run rate",
    hint: "Net run rate: runs scored an over, less runs given away an over",
    align: "right",
    width: "10%",
    sort: (r) => r.net_run_rate,
    cell: (r) => <span className="whitespace-nowrap">{signed(r.net_run_rate)}</span>,
  },
  {
    key: "points",
    label: "Points",
    align: "right",
    width: "8%",
    sort: (r) => r.points,
    cell: (r) => <Figure>{r.points}</Figure>,
  },
  {
    key: "form",
    label: "Last five",
    hint: "Their last five matches of the season, playoffs included. The latest is underlined.",
    align: "right",
    width: "17%",
    cell: (r) => <FormSquares form={r.form} />,
  },
];

/** On a phone the points stand right after the team, before the table scrolls. */
const PHONE_COLUMNS = [
  ...COLUMNS.slice(0, 2),
  ...COLUMNS.filter((c) => c.key === "points"),
  ...COLUMNS.slice(2).filter((c) => c.key !== "points"),
];

export function PointsTable({
  rows,
  matches,
  through,
  nextRound,
  superOver,
}: {
  rows: TableRow[];
  /** Every match of the season, in order. */
  matches: SeasonMatch[];
  /** Teams that reached the playoffs. Empty until they start. */
  through: string[];
  /** What they reached: there were no qualifiers before 2011. */
  nextRound: "playoffs" | "semi-finals";
  superOver: SuperOvers;
}) {
  const list = rows.map((r) => ({ ...r, form: formOf(matches, r.team, superOver) }));
  const phone = usePhone();
  return (
    <DataTable
      rows={list}
      columns={phone ? PHONE_COLUMNS : COLUMNS}
      rowKey={(r) => r.team}
      caption={`Points table, league matches only.${
        through.length > 0
          ? ` The ${numberWord(through.length)} shaded teams went through to the ${nextRound}.`
          : ""
      }`}
      pin="team"
      highlight={(r) => through.some((t) => same(t, r.team))}
      minWidth={640}
    />
  );
}

/** Last five matches of the season with the playoffs, oldest first. A super over counts as won or lost. */
function formOf(matches: SeasonMatch[], team: string, superOver: SuperOvers): string {
  return matches
    .filter((m) => stageOf(m) !== "replayed" && played(m, team))
    .slice(-5)
    .map((m) => {
      const winner = victor(m, superOver);
      return winner == null ? "N" : same(winner, team) ? "W" : "L";
    })
    .join("");
}
