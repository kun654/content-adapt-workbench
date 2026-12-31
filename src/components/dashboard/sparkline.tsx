export function Sparkline({
  values,
  label,
  color = "var(--color-brand)",
  className,
}: {
  values: number[];
  label: string;
  color?: string;
  className?: string;
}) {
  const width = 120;
  const height = 34;
  const safeValues = values.length > 0 ? values : [0, 0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const span = max - min || 1;
  const coords = safeValues.map((value, index) => ({
    x: safeValues.length <= 1 ? width / 2 : (index / (safeValues.length - 1)) * width,
    y: height - 3 - ((value - min) / span) * (height - 6),
  }));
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
      className={className ?? "h-8 w-20"}
    >
      <title>{label}</title>
      {values.length > 0 ? (
        <>
          <path d={area} fill={color} fillOpacity="0.12" />
          <path
            d={line}
            fill="none"
            stroke={color}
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
