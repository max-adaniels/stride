import type { Zone } from "@/lib/hr-zones";
import { formatDuration } from "@/lib/format";
import { ZONE_COLOURS } from "@/lib/map/colour-route";

/** Time in each heart-rate zone: a stacked bar plus a text list, so colour is never the only signal. */
export function ZoneBar({ seconds, zones }: { seconds: number[] | null; zones: Zone[] | null }) {
  if (!seconds || seconds.length !== 5) return null;
  const total = seconds.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;

  return (
    <section className="card space-y-4 p-4 md:p-6">
      <h2 className="text-xl md:text-[22px]">Time in heart-rate zones</h2>
      <div
        className="flex h-4 overflow-hidden rounded-full bg-surface-2"
        role="img"
        aria-label={`Time in zones: ${seconds.map((s, i) => `Z${i + 1} ${formatDuration(s)}`).join(", ")}`}
      >
        {/* The segments fill in from the left together (scaleX on this wrapper). */}
        <div data-zone-fill className="zone-fill flex h-full w-full">
          {seconds.map((s, i) => (
            <div
              key={i}
              style={{
                width: `${(s / total) * 100}%`,
                background: ZONE_COLOURS[(i + 1) as 1 | 2 | 3 | 4 | 5],
              }}
            />
          ))}
        </div>
      </div>
      {/* Phones: one row per zone (label, range, time). From md: five columns. */}
      <ul className="divide-y divide-border md:grid md:grid-cols-5 md:gap-3 md:divide-y-0">
        {seconds.map((s, i) => {
          const zone = zones?.find((z) => z.zone === i + 1);
          return (
            <li
              key={i}
              className="flex min-h-11 items-center gap-3 py-2 md:min-h-0 md:flex-col md:items-start md:gap-0 md:py-0"
            >
              <div className="flex w-10 items-center gap-2 text-sm font-semibold md:w-auto">
                <span
                  aria-hidden
                  className="size-3 rounded-sm"
                  style={{ background: ZONE_COLOURS[(i + 1) as 1 | 2 | 3 | 4 | 5] }}
                />
                {`Z${i + 1}`}
              </div>
              <div className="tnum flex-1 text-sm text-muted md:order-3 md:flex-none">
                {zone ? `${zone.minBpm}–${zone.maxBpm} bpm` : null}
              </div>
              <div className="tnum text-base font-semibold md:order-2">{formatDuration(s)}</div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
