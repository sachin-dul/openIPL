/**
 * Diverging ("tornado") bars for each partnership. The center axis splits
 * batter 1 (left) from batter 2 (right); each half grows outward in proportion
 * to the batter's contribution, scaled against the largest individual
 * contribution in the innings. Total partnership runs and balls — including
 * extras — sit on the far right. Batter names are clickable links; an "★"
 * marks an impact-substitute batter.
 */

import { PlayerLink } from "@/components/player-link";

export type PartnershipBatter = {
  /** Canonical player key — used in the link URL. */
  key: string;
  /** Display name (already resolved and shortened). */
  display: string;
  /** Came on as an impact-player substitute in this match. */
  impact: boolean;
  /** Runs this batter scored during the partnership. */
  runs: number;
  /** Balls this batter faced during the partnership. */
  balls: number;
};

export type PartnershipRow = {
  wicket: number;
  batter1: PartnershipBatter;
  batter2: PartnershipBatter;
  /** Total partnership runs — includes extras. */
  runs: number;
  /** Total balls in the partnership (legal deliveries). */
  balls: number;
};

type Props = {
  rows: PartnershipRow[];
  color?: string;
};

const SIDE_BAR_WIDTH = 92; // px — per side, fixed so both half-axes line up

export function PartnershipRibbons({
  rows,
  color = "var(--color-ipl-accent)",
}: Props) {
  if (rows.length === 0) return null;
  const maxSide = Math.max(
    ...rows.flatMap((r) => [r.batter1.runs, r.batter2.runs]),
    1,
  );

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {rows.map((r) => {
        const b1Pct = (r.batter1.runs / maxSide) * 100;
        const b2Pct = (r.batter2.runs / maxSide) * 100;
        return (
          <div
            key={r.wicket}
            className="flex items-center gap-1.5 text-[12px]"
          >
            {/* Left side — name & numbers right-aligned, bar grows leftward */}
            <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
              <span className="truncate text-right text-[11px]">
                <BatterLabel b={r.batter1} />
              </span>
              <div
                className="h-[14px] flex justify-end shrink-0 bg-ipl-line2/40 rounded-l-[3px] overflow-hidden"
                style={{ width: SIDE_BAR_WIDTH }}
              >
                <div
                  className="h-full rounded-l-[3px]"
                  style={{ width: `${b1Pct}%`, background: color }}
                  title={`${r.batter1.display}: ${r.batter1.runs}(${r.batter1.balls})`}
                />
              </div>
            </div>

            {/* Center — wicket number sits on the axis */}
            <span
              className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-ipl-surface border border-ipl-line text-[10px] font-mono font-semibold text-ipl-sub tabular-nums"
              title={`Wicket ${r.wicket}`}
            >
              {r.wicket}
            </span>

            {/* Right side — bar grows rightward, name & numbers left-aligned */}
            <div className="flex-1 flex items-center gap-2 min-w-0">
              <div
                className="h-[14px] shrink-0 bg-ipl-line2/40 rounded-r-[3px] overflow-hidden"
                style={{ width: SIDE_BAR_WIDTH }}
              >
                <div
                  className="h-full rounded-r-[3px]"
                  style={{
                    width: `${b2Pct}%`,
                    background: color,
                    opacity: 0.65,
                  }}
                  title={`${r.batter2.display}: ${r.batter2.runs}(${r.batter2.balls})`}
                />
              </div>
              <span className="truncate text-[11px]">
                <BatterLabel b={r.batter2} />
              </span>
            </div>

            <span className="font-mono w-7 text-right font-semibold shrink-0">
              {r.runs}
            </span>
            <span className="font-mono text-ipl-sub w-9 text-[11px] shrink-0">
              {r.balls}b
            </span>
          </div>
        );
      })}
    </div>
  );
}

function BatterLabel({ b }: { b: PartnershipBatter }) {
  return (
    <span className="whitespace-nowrap inline-flex items-baseline gap-1">
      <PlayerLink name={b.key} className="hover:text-ipl-accent text-ipl-ink">
        {b.display}
        {b.impact && (
          <span
            className="ml-0.5 align-super text-[8px] font-bold"
            style={{ color: "var(--color-ipl-impact)" }}
            title="Impact Player"
          >
            ★
          </span>
        )}
      </PlayerLink>
      <span className="font-mono text-[10px] text-ipl-sub tabular-nums">
        {b.runs}
        <span className="text-ipl-soft">({b.balls})</span>
      </span>
    </span>
  );
}
