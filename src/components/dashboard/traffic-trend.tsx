import type { TrafficDailyPoint } from "@/lib/traffic/summary";

export function TrafficTrend({
  points,
  label,
}: {
  points: TrafficDailyPoint[];
  label: string;
}) {
  const width = 140;
  const height = 36;
  const max = Math.max(1, ...points.map((point) => point.views));
  const coords = points.map((point, index) => {
    const x = points.length <= 1 ? width / 2 : (index / (points.length - 1)) * width;
    const y = height - 2 - (point.views / max) * (height - 6);
    return { x, y };
  });
  const line = coords
    .map((coord, index) => `${index === 0 ? "M" : "L"}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(" ");
  const area =
    coords.length > 0
      ? `${line} L${coords[coords.length - 1].x.toFixed(1)} ${height} L${coords[0].x.toFixed(1)} ${height} Z`
      : "";

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      className="h-9 w-full overflow-visible"
    >
      <title>{label}</title>
      {coords.length > 0 ? (
        <>
          <path d={area} fill="var(--color-brand-soft)" />
          <path
            d={line}
            fill="none"
            stroke="var(--color-brand)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      ) : null}
    </svg>
  );
}
