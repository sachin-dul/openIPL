"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { FRANCHISES } from "@/lib/franchises";
import { teamShort } from "@/lib/teams";
import { roleName } from "./players-query";

export type Filters = {
  team: string | null;
  /** "ever" also counts teams a player has left. */
  scope: "now" | "ever";
  status: "Active" | "Retired" | null;
  nationality: "Indian" | "Overseas" | null;
  country: string | null;
  role: string | null;
  style: "Spin" | "Pace" | null;
  minSeasons: number | null;
  search: string;
};

/** The address keys, unchanged from the old page so saved links still work. */
export type FilterKey = "team" | "tscope" | "status" | "nat" | "country" | "role" | "style" | "min" | "q";
export type Change = Partial<Record<FilterKey, string | null>>;

const ROLES = ["Batsman", "Bowler", "All-rounder", "Wicket-keeper"];

const oneOf = <T extends string>(v: string | null, options: readonly T[]): T | null =>
  options.find((o) => o === v) ?? null;

export function readFilters(params: { get(key: string): string | null }): Filters {
  const min = Number(params.get("min"));
  const team = params.get("team");
  return {
    // Old links can carry "Delhi Daredevils", which is Delhi Capitals now.
    team: FRANCHISES.find((f) => team != null && f.allNames.includes(team))?.name ?? null,
    scope: params.get("tscope") === "ever" ? "ever" : "now",
    status: oneOf(params.get("status"), ["Active", "Retired"]),
    nationality: oneOf(params.get("nat"), ["Indian", "Overseas"]),
    country: params.get("country"),
    role: oneOf(params.get("role"), ROLES),
    style: oneOf(params.get("style"), ["Spin", "Pace"]),
    minSeasons: Number.isInteger(min) && min > 1 ? min : null,
    search: params.get("q") ?? "",
  };
}

const FLAGS: Record<string, string> = {
  India: "india", Australia: "australia", "South Africa": "south-africa", "New Zealand": "new-zealand",
  England: "england", "Sri Lanka": "sri-lanka", "West Indies": "west-indies", Pakistan: "pakistan",
  Afghanistan: "afghanistan", Bangladesh: "bangladesh", Zimbabwe: "zimbabwe", Namibia: "namibia",
  Malaysia: "malaysia", Portugal: "portugal", Nepal: "nepal", Kenya: "kenya", Ireland: "ireland",
};

function Flag({ country }: { country: string }) {
  const file = FLAGS[country];
  if (!file) return <span className="w-6 shrink-0" />;
  /* eslint-disable @next/next/no-img-element */
  return (
    <img
      src={`/flags/${file}.svg`}
      alt=""
      width={24}
      height={16}
      className="h-4 w-6 shrink-0 border border-hairline object-cover"
    />
  );
}

/** One line of a list you can filter by, with how many players it leaves. */
function Row({
  on,
  onClick,
  icon,
  label,
  count,
}: {
  on: boolean;
  onClick: () => void;
  icon?: ReactNode;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex min-h-11 w-full cursor-pointer items-center gap-[9px] px-2.5 py-0.5 text-left text-[15px] leading-tight focus-visible:-outline-offset-4 md:min-h-[34px] md:px-5 ${
        on ? "bg-marigold font-extrabold" : "font-semibold hover:bg-pale-light"
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1">{label}</span>
      {count != null && (
        <span className={`tabular-nums ${on ? "" : "text-quiet"}`}>{count}</span>
      )}
    </button>
  );
}

function Group({ title, inset = true, children }: { title: string; inset?: boolean; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="px-2.5 pt-4 pb-[5px] text-base leading-[1.2] font-extrabold md:px-5">{title}</legend>
      <div className={inset ? "px-2.5 md:px-5" : ""}>{children}</div>
    </fieldset>
  );
}

function Chips({
  options,
  value,
  onChange,
}: {
  options: readonly { value: string | null; label: string }[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button
          key={o.label}
          on={o.value === value}
          onClick={() => onChange(o.value)}
          className="px-2.5! text-sm! md:min-h-[34px]"
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}

const SHOWN_COUNTRIES = 8;

export type Counts = { all: number; teams: [string, number][]; countries: [string, number][] };

/** The white panel beside the table, and the whole screen on phones. */
export function FilterPanel({
  filters: f,
  counts,
  onChange,
}: {
  filters: Filters;
  counts: Counts;
  onChange: (change: Change) => void;
}) {
  const [allCountries, setAllCountries] = useState(false);
  const chosen = counts.countries.findIndex(([c]) => c === f.country);
  const open = allCountries || chosen >= SHOWN_COUNTRIES;
  const countries = open ? counts.countries : counts.countries.slice(0, SHOWN_COUNTRIES);
  const hidden = counts.countries.length - SHOWN_COUNTRIES;
  return (
    <div className="pb-4">
      <Group title="Team" inset={false}>
        <div className="px-2.5 md:px-5">
          <Chips
            options={[
              { value: "ever", label: "Ever" },
              { value: "now", label: "Currently" },
            ]}
            value={f.scope}
            onChange={(v) => onChange({ tscope: v === "ever" ? "ever" : null })}
          />
          <p className="mt-2 mb-1 text-sm leading-[1.35] text-quiet">
            {f.scope === "ever"
              ? "Players are listed under every team they've played for."
              : "Players are listed under their current team, or their last one if they've retired."}
          </p>
        </div>
        <Row on={f.team == null} onClick={() => onChange({ team: null })} label="All teams" count={counts.all} />
        {counts.teams.map(([team, n]) => (
          <Row
            key={team}
            on={f.team === team}
            onClick={() => onChange({ team: f.team === team ? null : team })}
            icon={<TeamBadge team={team} size={22} />}
            label={team}
            count={n}
          />
        ))}
      </Group>
      <Group title="Playing now">
        <Chips
          options={[
            { value: null, label: "All" },
            { value: "Active", label: "Active" },
            { value: "Retired", label: "Retired" },
          ]}
          value={f.status}
          onChange={(v) => onChange({ status: v })}
        />
      </Group>
      <Group title="Nationality">
        <Chips
          options={[
            { value: null, label: "All" },
            { value: "Indian", label: "Indian" },
            { value: "Overseas", label: "Overseas" },
          ]}
          value={f.nationality}
          onChange={(v) => onChange({ nat: v })}
        />
      </Group>
      <Group title="Country" inset={false}>
        <Row on={f.country == null} onClick={() => onChange({ country: null })} label="All countries" />
        {countries.map(([country, n]) => (
          <Row
            key={country}
            on={f.country === country}
            onClick={() => onChange({ country: f.country === country ? null : country })}
            icon={<Flag country={country} />}
            label={country}
            count={n}
          />
        ))}
        {hidden > 0 && chosen < SHOWN_COUNTRIES && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setAllCountries(!open)}
            className="mt-1.5 min-h-11 cursor-pointer px-2.5 text-[15px] font-extrabold text-red underline underline-offset-3 focus-visible:-outline-offset-4 md:min-h-[34px] md:px-5"
          >
            {open ? "Fewer countries" : `${hidden} more ${hidden === 1 ? "country" : "countries"}`}
          </button>
        )}
      </Group>
      <Group title="Role">
        <Chips
          options={[{ value: null, label: "All" }, ...ROLES.map((r) => ({ value: r, label: roleName(r) }))]}
          value={f.role}
          onChange={(v) => onChange({ role: v })}
        />
      </Group>
      <Group title="Bowling style">
        <Chips
          options={[
            { value: null, label: "All" },
            { value: "Spin", label: "Spin" },
            { value: "Pace", label: "Pace" },
          ]}
          value={f.style}
          onChange={(v) => onChange({ style: v })}
        />
      </Group>
      <Group title="Seasons played">
        <Chips
          options={[
            { value: null, label: "All" },
            ...[5, 10, 15].map((n) => ({ value: String(n), label: `${n}+` })),
          ]}
          value={f.minSeasons == null ? null : String(f.minSeasons)}
          onChange={(v) => onChange({ min: v })}
        />
      </Group>
    </div>
  );
}

/** What is narrowing the list, each with a way to drop it. */
export function ActiveFilters({
  filters: f,
  ask,
  onChange,
  onClear,
}: {
  filters: Filters;
  /** The chosen question's condition, such as "At least 100 overs bowled". */
  ask: { label: string; onDrop: () => void } | null;
  onChange: (change: Change) => void;
  onClear: () => void;
}) {
  const chips: { label: string; onDrop: () => void }[] = [];
  const add = (label: string | null, change: Change) => {
    if (label) chips.push({ label, onDrop: () => onChange(change) });
  };
  if (ask) chips.push(ask);
  add(f.search.trim() ? `"${f.search.trim()}"` : null, { q: null });
  add(f.team && (f.scope === "ever" ? `${teamShort(f.team)}, ever` : `${teamShort(f.team)}, currently`), {
    team: null,
    tscope: null,
  });
  add(f.status, { status: null });
  add(f.nationality, { nat: null });
  add(f.country, { country: null });
  add(f.role && roleName(f.role), { role: null });
  add(f.style, { style: null });
  add(f.minSeasons ? `${f.minSeasons} seasons or more` : null, { min: null });
  if (chips.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.label}
          type="button"
          onClick={c.onDrop}
          aria-label={`Remove ${c.label}`}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 bg-pale px-3 text-[15px] font-bold hover:bg-marigold md:min-h-[34px]"
        >
          {c.label}
          <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="2.4">
            <path d="M1 1 9 9M9 1 1 9" />
          </svg>
        </button>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 cursor-pointer px-1 text-[15px] font-extrabold text-red underline underline-offset-3 md:min-h-[34px]"
        >
          Clear all
        </button>
      )}
    </div>
  );
}
