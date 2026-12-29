/**
 * How a batter got out, or how a bowler took wickets: one bar for each way,
 * with the count and its share of the total.
 */
import { Bar } from "@/components/poster/marks";
import { CHART } from "@/lib/palette";

export type DismissalRow = { kind: string; n: number };

type Props = {
  rows: DismissalRow[];
  /** Bar fill color. */
  color?: string;
};

export function DismissalBar({ rows, color = CHART.red }: Props) {
  if (rows.length === 0) return null;
  const total = rows.reduce((s, r) => s + r.n, 0);
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <ul className="grid gap-[9px]">
      {rows.map((r) => (
        <li
          key={r.kind}
          className="grid grid-cols-[minmax(0,110fr)_minmax(0,200fr)_84px] items-center gap-2.5 text-[15px] leading-[1.2]"
        >
          <span className="min-w-0 font-bold">{r.kind}</span>
          <Bar share={r.n / max} color={color} />
          <span className="text-right font-extrabold tabular-nums">
            {r.n}
            <span className="font-semibold text-quiet">
              {" "}
              {total > 0 ? Math.round((r.n / total) * 100) : 0}%
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
