import { PAINT, PAPER } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";

export type RadarAxis = {
  key: string;
  label: string;
  /** On phones, where "Right-arm pace" would run off the side. */
  short?: string;
  /** 0 at the centre, 1 at the edge. Null when there's too little to go on. */
  value: number | null;
  /** The figure itself, printed under the label. */
  figure: string;
  hint?: string;
};

/**
 * One player's figures around a circle, each printed beside its corner.
 * Corners without enough balls keep their label and get no dot.
 */
export function RadarChart({
  axes,
  color,
  label,
}: {
  axes: RadarAxis[];
  color: string;
  /** What the chart shows, for screen readers. */
  label: string;
}) {
  const phone = usePhone();
  const [width, height, radius] = phone ? [330, 262, 76] : [440, 284, 96];
  const [cx, cy] = [width / 2, 138];
  const at = (i: number, r: number): [number, number] => {
    const a = (2 * Math.PI * i) / axes.length;
    return [cx + radius * r * Math.sin(a), cy - radius * r * Math.cos(a)];
  };
  const points = (list: [number, number][]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const dots = axes.flatMap((a, i) => (a.value == null ? [] : [at(i, Math.max(0.04, Math.min(1, a.value)))]));
  return (
    <svg
      role="img"
      aria-label={`${label}. ${axes.map((a) => `${a.label}: ${a.figure}`).join(", ")}.`}
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block h-auto w-full"
      style={{ maxWidth: width + 40 }}
    >
      {[0.25, 0.5, 0.75, 1].map((g) => (
        <polygon key={g} points={points(axes.map((a, i) => at(i, g)))} fill="none" stroke={PAPER.hairline} />
      ))}
      {axes.map((a, i) => {
        const [x, y] = at(i, 1);
        return <line key={a.key} x1={cx} y1={cy} x2={x} y2={y} stroke={PAPER.hairline} />;
      })}
      {dots.length > 1 && (
        <polygon points={points(dots)} fill={color} fillOpacity={0.28} stroke={color} strokeWidth={2.5} />
      )}
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={4.5} fill={color} />
      ))}
      {axes.map((a, i) => {
        const [x, y] = at(i, 1.2);
        const anchor = Math.abs(x - cx) < 12 ? "middle" : x > cx ? "start" : "end";
        // A dot at the very top would touch the figure over it.
        const lift = i === 0 && (a.value ?? 0) > 0.93 ? 6 : 0;
        return (
          <text key={a.key} x={x} y={y - lift} textAnchor={anchor} fontSize={14}>
            {a.hint && <title>{a.hint}</title>}
            <tspan fontWeight={800} fill={PAINT.ink}>{phone ? (a.short ?? a.label) : a.label}</tspan>
            <tspan x={x} dy={16} fontWeight={700} fill={PAPER.quiet}>{a.figure}</tspan>
          </text>
        );
      })}
    </svg>
  );
}
