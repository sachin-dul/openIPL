"use client";

import { Dropdown } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { teamCity } from "@/lib/teams";

export const ALL_TEAMS = "all";

/** "All teams", then every team of the season with its logo. */
export function TeamFilter({
  teams,
  value,
  onChange,
  label,
  dark = false,
  align = "right",
}: {
  teams: readonly string[];
  value: string;
  onChange: (team: string) => void;
  label: string;
  dark?: boolean;
  /** Which edge the list opens from. */
  align?: "left" | "right";
}) {
  return (
    <Dropdown
      dark={dark}
      align={align}
      label={label}
      value={value}
      onChange={onChange}
      options={[
        { value: ALL_TEAMS, label: "All teams" },
        ...teams.map((t) => ({
          value: t,
          label: teamCity(t),
          icon: <TeamBadge team={t} size={22} />,
        })),
      ]}
    />
  );
}

/** The teams in a set of rows, by city name. */
export function teamsIn(rows: readonly { team: string }[]): string[] {
  return [...new Set(rows.map((r) => r.team))].sort((a, b) => teamCity(a).localeCompare(teamCity(b)));
}
