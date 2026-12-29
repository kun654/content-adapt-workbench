import { Label } from "@/components/ui/label";

export type TrackOption = { id: string; name: string };

export const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3.5 py-2 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20";

export function TrackSelect({
  id,
  tracks,
  label,
  emptyLabel,
}: {
  id: string;
  tracks: TrackOption[];
  label: string;
  emptyLabel: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} name="trackId" defaultValue="" className={SELECT_CLASS}>
        <option value="">{emptyLabel}</option>
        {tracks.map((track) => (
          <option key={track.id} value={track.id}>
            {track.name}
          </option>
        ))}
      </select>
    </div>
  );
}
