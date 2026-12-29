const SHAPES = {
  down: "0,0 10,0 5,8",
  up: "0,8 10,8 5,0",
  right: "0,0 8,5 0,10",
  left: "8,0 0,5 8,10",
};

/** A solid triangle. Neither font has arrows, so they are always drawn. */
export function Arrow({
  to = "down",
  size = 10,
  className = "",
}: {
  to?: keyof typeof SHAPES;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 10 10"
      className={`inline-block shrink-0 ${className}`}
    >
      <polygon points={SHAPES[to]} fill="currentColor" />
    </svg>
  );
}
