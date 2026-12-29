"use client";

import { heat, mix, PAPER, PHASE } from "@/lib/palette";
import { count } from "@/lib/format";
import { teamColor } from "@/lib/teams";
import { Ring } from "@/components/poster";
import { ALL_TEAMS } from "./team-filter";
import { PHASES, type PhaseName } from "./season-sql";

export type PhaseMeasure = {
  label: string;
  value: (phase: PhaseName) => number | null;
  digits: number;
  /** Lower figures are the good ones, so they get the darker shade. */
  lowIsGood?: boolean;
};

/**
 * Three measures in each phase, shaded within its column, and a ring with the
 * total split by phase. For one team both take shades of that team's colour.
 */
export function PhaseView({
  team,
  measures,
  totals,
  unit,
  title,
}: {
  team: string;
  measures: readonly PhaseMeasure[];
  totals: Record<PhaseName, number>;
  /** What the ring counts, such as "runs". */
  unit: string;
  /** Over the ring. */
  title: string;
}) {
  const one = team === ALL_TEAMS ? null : teamColor(team);
  const low = one ? mix(one, PAPER.white, 0.82) : undefined;
  const shades = one
    ? { powerplay: one, middle: mix(one, PAPER.white, 0.45), death: mix(one, PAPER.white, 0.76) }
    : PHASE;
  const total = PHASES.reduce((a, p) => a + totals[p.key], 0);

  return (
    <div>
      <table className="w-full table-fixed border-collapse text-[15px]">
        <caption className="sr-only">{measures.map((m) => m.label).join(", ")} in each phase</caption>
        <thead>
          <tr className="bg-pale text-sm leading-[1.2] font-extrabold">
            <th scope="col" className="w-[31%] p-2 text-left">
              Phase
            </th>
            {measures.map((m) => (
              <th key={m.label} scope="col" className="p-2 text-center">
                {m.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PHASES.map((p) => (
            <tr key={p.key} className="border-b border-hairline last:border-b-0">
              <th scope="row" className="px-2 py-[9px] text-left leading-[1.25] font-extrabold">
                {p.label}
                <span className="block text-sm font-medium text-quiet">{p.overs}</span>
              </th>
              {measures.map((m) => {
                const v = m.value(p.key);
                if (v == null) {
                  return (
                    <td key={m.label} className="text-center text-quiet">
                      –
                    </td>
                  );
                }
                const all = PHASES.map((q) => m.value(q.key)).filter((x): x is number => x != null);
                const [min, max] = [Math.min(...all), Math.max(...all)];
                const place = m.lowIsGood ? max + min - v : v;
                return (
                  <td
                    key={m.label}
                    className="font-display border-b-2 border-l-2 border-white px-1 py-[9px] text-center text-[25px] leading-[1.3]"
                    style={heat(place, min - (max - min) * 0.35, max, one ?? undefined, low)}
                  >
                    {v.toFixed(m.digits)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="font-display pt-[18px] pb-2 text-[21px] leading-[1.2]">{title}</h3>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="mx-auto w-[180px] md:w-[190px]">
          <Ring
            label={`${title}: ${PHASES.map((p) => `${p.label} ${count(totals[p.key])}`).join(", ")}`}
            centre={count(total)}
            under={unit}
            parts={PHASES.map((p) => ({ value: totals[p.key], color: shades[p.key] }))}
          />
        </div>
        <ul className="grid flex-[1_1_170px] gap-3">
          {PHASES.map((p) => (
            <li key={p.key} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className={`size-4 shrink-0 ${one ? "border border-ink/20" : ""}`}
                style={{ background: shades[p.key] }}
              />
              <span className="text-[15px] leading-[1.25] font-bold">{p.label}</span>
              <span className="ml-auto text-right">
                <span className="font-display text-[26px] leading-none">{count(totals[p.key])}</span>{" "}
                <span className="text-sm text-quiet">
                  {total > 0 ? `${Math.round((100 * totals[p.key]) / total)}%` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
