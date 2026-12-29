"use client";

import { useId, useMemo, useState } from "react";
import { DataTable, Tag, type Column } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { count, fixed } from "@/lib/format";
import { CHART, PAINT } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import { SORTS, type SortDir, type SortKey } from "./findings";
import {
  batAverage, batRate, bowlAverage, economy, franchiseOf, franchisesOf, roleName, type PlayerRow,
} from "./players-query";

/** "+3 more" opens a short list of every team, over the scrolling table. */
function MoreTeams({ teams, player }: { teams: string[]; player: string }) {
  const id = useId();
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`All ${teams.length} teams ${player} has played for`}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt({
            left: Math.min(box.left, window.innerWidth - 270),
            top: Math.min(box.bottom + 4, window.innerHeight - 40 - teams.length * 34),
          });
        }}
        className="-my-2 min-h-11 cursor-pointer text-sm whitespace-nowrap text-quiet md:my-0 md:min-h-7 hover:text-red hover:underline"
      >
        +{teams.length - 1} more
      </button>
      <div
        id={id}
        popover="auto"
        className="m-0 w-[262px] border-2 border-ink bg-white px-3.5 py-2.5 text-ink"
        style={at ? { inset: "auto", left: at.left, top: at.top } : undefined}
      >
        <ul className="grid gap-1.5">
          {at &&
            teams.map((t) => (
              <li key={t} className="flex items-center gap-2.5 text-[15px] leading-tight font-bold">
                <TeamBadge team={t} size={24} />
                {t}
              </li>
            ))}
        </ul>
      </div>
    </>
  );
}

export function PlayersTable({
  rows,
  sort,
  onSort,
  resolve,
}: {
  rows: PlayerRow[];
  sort: { key: SortKey; direction: SortDir };
  onSort: (sort: { key: string; direction: SortDir }) => void;
  resolve: (raw: string) => string;
}) {
  const phone = usePhone();
  const columns = useMemo<Column<PlayerRow>[]>(() => {
    const strong = (key: SortKey, text: string) =>
      sort.key === key ? <span className="font-extrabold">{text}</span> : text === fixed(null) ? <span className="text-quiet">{fixed(null)}</span> : text;
    const figure = (
      key: SortKey,
      label: string,
      value: (r: PlayerRow) => number | null,
      text: (r: PlayerRow) => string,
      hint?: string,
    ): Column<PlayerRow> => ({
      key, label, hint, align: "right", sort: value, first: SORTS[key].first,
      cell: (r) => strong(key, text(r)),
    });
    return [
      {
        key: "player",
        label: "Player",
        width: "20%",
        sort: (r) => r.player,
        first: "asc",
        cell: (r) => (
          <PlayerLink name={r.player} className="link block leading-[1.25] font-extrabold max-md:whitespace-nowrap">
            {resolve(r.player)}
          </PlayerLink>
        ),
      },
      {
        key: "team",
        label: "Team",
        width: "10%",
        cell: (r) => {
          const teams = franchisesOf(r);
          return (
            <span className="flex items-center gap-1.5">
              {r.team && <TeamBadge team={franchiseOf(r.team)} size={26} />}
              {teams.length > 1 && <MoreTeams teams={teams} player={resolve(r.player)} />}
            </span>
          );
        },
      },
      ...(sort.key === "teams"
        ? [figure("teams", "Teams", (r) => franchisesOf(r).length, (r) => String(franchisesOf(r).length))]
        : []),
      {
        key: "role",
        label: "Role",
        cell: (r) => (
          <span className="whitespace-nowrap" title={r.bowling_kind && r.wkts > 0 ? `Bowls ${r.bowling_kind}` : undefined}>
            {roleName(r.role)}
          </span>
        ),
      },
      ...(sort.key === "seasons" ? [figure("seasons", "Seasons", (r) => r.seasons, (r) => String(r.seasons))] : []),
      figure("mat", "Matches", (r) => r.mat, (r) => count(r.mat), "Matches they batted or bowled in"),
      figure("runs", "Runs", (r) => r.runs, (r) => count(r.runs)),
      figure("bat_avg", phone ? "Batting average" : "Average", batAverage, (r) => fixed(batAverage(r)), "Runs for each time out"),
      figure("bat_sr", "Strike rate", batRate, (r) => fixed(batRate(r)), "Runs per 100 balls faced"),
      figure("wkts", "Wickets", (r) => r.wkts, (r) => (r.wkts > 0 ? count(r.wkts) : fixed(null))),
      figure("bowl_avg", phone ? "Bowling average" : "Average", bowlAverage, (r) => fixed(bowlAverage(r)), "Runs given away for each wicket"),
      figure("bowl_econ", "Economy", economy, (r) => fixed(economy(r), 2), "Runs given away in each over"),
      figure(
        "peak", "Best year", (r) => r.peak_year, (r) => (r.peak_year ? String(r.peak_year) : fixed(null)),
        "The season with the most runs and wickets together, counting a wicket as 20 runs",
      ),
      {
        key: "caps",
        label: "Caps",
        hint: "Orange Cap for the most runs in a season, Purple Cap for the most wickets",
        cell: (r) => (
          <span className="flex gap-1">
            {r.oc_count ? <Tag color="marigold">Orange{r.oc_count > 1 ? ` ${r.oc_count}` : ""}</Tag> : null}
            {r.pc_count ? <Tag color="violet">Purple{r.pc_count > 1 ? ` ${r.pc_count}` : ""}</Tag> : null}
          </span>
        ),
      },
    ];
  }, [phone, sort.key, resolve]);

  return (
    <div className="[&_table]:text-sm!">
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.player}
        caption="Career figures for IPL players"
        pin="player"
        sort={sort}
        onSort={onSort}
        minWidth={phone ? 910 : 932}
        dense
        groups={[
          { label: "Batting", keys: ["runs", "bat_avg", "bat_sr"], color: PAINT.marigold },
          { label: "Bowling", keys: ["wkts", "bowl_avg", "bowl_econ"], color: CHART.teal },
        ]}
      />
    </div>
  );
}
