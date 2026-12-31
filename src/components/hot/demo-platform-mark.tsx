import { demoPlatformOf } from "./hot-logic";
import type { DemoHotPlatformId } from "./demo-hot-data";

export function DemoPlatformMark({
  platform,
  size = "sm",
}: {
  platform: DemoHotPlatformId;
  size?: "sm" | "md";
}) {
  const item = demoPlatformOf(platform);
  return (
    <span
      aria-hidden="true"
      className={
        size === "md"
          ? "inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] text-[8px] font-bold text-white"
          : "inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px] text-[7.5px] font-bold text-white"
      }
      style={{ backgroundColor: item.color }}
    >
      {item.mark}
    </span>
  );
}
