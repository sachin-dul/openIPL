"use client";

import Link from "next/link";
import { useDuckQuery } from "@/lib/use-duck-query";
import {
  FRANCHISES,
  activeYearsLabel,
  franchiseColor,
  type Franchise,
} from "@/lib/franchises";
import { TeamBadge } from "@/components/team-badge";
import { PageHead } from "@/components/page-head";

type TitleRow = { winner: string };

export function TeamsContent() {
  // One query: list every Final winner so we can count titles per franchise.
  const titlesQ = useDuckQuery<TitleRow>(
    `SELECT winner FROM matches WHERE match_stage = 'Final' AND winner IS NOT NULL`,
  );
  const titlesByCode = countTitles(titlesQ.status === "success" ? titlesQ.data : []);

  const active = FRANCHISES.filter((f) => !f.isDefunct);
  const past = FRANCHISES.filter((f) => f.isDefunct);

  return (
    <div>
      <PageHead title="Teams" sub="Every IPL franchise, current and past." />

      <Section title="Active">
        <Grid>
          {active.map((f) => (
            <FranchiseCard key={f.code} franchise={f} titles={titlesByCode.get(f.code) ?? 0} />
          ))}
        </Grid>
      </Section>

      <Section title="Past">
        <Grid>
          {past.map((f) => (
            <FranchiseCard key={f.code} franchise={f} titles={titlesByCode.get(f.code) ?? 0} />
          ))}
        </Grid>
      </Section>
    </div>
  );
}

function countTitles(rows: TitleRow[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const f = FRANCHISES.find((fr) => fr.allNames.includes(r.winner));
    if (!f) continue;
    m.set(f.code, (m.get(f.code) ?? 0) + 1);
  }
  return m;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 first:mt-0">
      <div className="text-[11px] uppercase font-semibold tracking-[0.1em] text-ipl-sub mb-2">
        {title}
      </div>
      {children}
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
      {children}
    </div>
  );
}

function FranchiseCard({ franchise, titles }: { franchise: Franchise; titles: number }) {
  const color = franchiseColor(franchise);
  return (
    <Link
      href={`/team/${franchise.code}`}
      className="rounded-[10px] border border-ipl-line bg-ipl-surface px-3.5 py-3 flex items-center gap-3 hover:border-ipl-line2 transition-colors"
      style={{
        background: `linear-gradient(135deg, ${color}14 0%, var(--color-ipl-surface) 55%)`,
      }}
    >
      <div
        className="w-[52px] h-[52px] rounded-full flex items-center justify-center shrink-0"
        style={{ background: `${color}1c`, boxShadow: `inset 0 0 0 1px ${color}33` }}
      >
        <TeamBadge team={franchise.name} size={40} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-semibold text-ipl-ink truncate">{franchise.name}</div>
        <div className="text-[10px] text-ipl-sub font-mono mt-0.5">
          {activeYearsLabel(franchise)}
        </div>
        <div className="text-[10px] mt-0.5" style={{ color }}>
          {titles > 0 ? `${titles} title${titles === 1 ? "" : "s"}` : "—"}
        </div>
      </div>
    </Link>
  );
}
