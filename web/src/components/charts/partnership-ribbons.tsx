"use client";

/**
 * Every stand of an innings. Each batter's runs grow outward from the total in
 * the middle, all on one scale. The total counts extras, so it can be more
 * than the two batters added together.
 */
import { PlayerLink } from "@/components/player-link";
import { ordinal, plural } from "@/lib/format";
import { PAPER } from "@/lib/palette";

export type PartnershipBatter = {
  /** Cricsheet key, for the link. */
  key: string;
  name: string;
  runs: number;
  balls: number;
};

export type PartnershipRow = {
  wicket: number;
  batter1: PartnershipBatter;
  batter2: PartnershipBatter;
  runs: number;
  balls: number;
};

export function PartnershipRibbons({ rows, color }: { rows: readonly PartnershipRow[]; color: string }) {
  const most = Math.max(1, ...rows.flatMap((r) => [r.batter1.runs, r.batter2.runs]));
  return (
    <ol className="grid gap-[11px]">
      {rows.map((r) => (
        <li
          key={r.wicket}
          className="grid grid-cols-[minmax(0,1fr)_62px_minmax(0,1fr)] items-center gap-2.5"
        >
          <span className="sr-only">{ordinal(r.wicket)} wicket.</span>
          <Half batter={r.batter1} most={most} color={color} end />
          <div className="text-center leading-[1.05]">
            <span className="font-display text-[24px] leading-none">{r.runs}</span>
            <span className="block text-[13px] text-quiet">{plural(r.balls, "ball")}</span>
          </div>
          <Half batter={r.batter2} most={most} color={color} />
        </li>
      ))}
    </ol>
  );
}

function Half({
  batter: b,
  most,
  color,
  end = false,
}: {
  batter: PartnershipBatter;
  most: number;
  color: string;
  end?: boolean;
}) {
  return (
    <div className={`min-w-0 ${end ? "text-right" : ""}`}>
      <div className="text-[15px] leading-[1.2]">
        <PlayerLink name={b.key} className="link font-bold">
          {b.name}
        </PlayerLink>{" "}
        <strong className="font-extrabold">{b.runs}</strong> <span className="whitespace-nowrap text-quiet">off {b.balls}</span>
      </div>
      <div className={`mt-[3px] flex h-2.5 ${end ? "justify-end" : ""}`} style={{ background: PAPER.track }}>
        <span style={{ width: `${(100 * b.runs) / most}%`, background: color }} />
      </div>
    </div>
  );
}
