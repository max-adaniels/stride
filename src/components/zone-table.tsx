import type { Zone } from "@/lib/hr-zones";
import { zoneColors } from "@/lib/tokens";

/** Five zone bands. Colour is decoration only: each row also carries its label and bpm range as text. */
export function ZoneTable({ zones, reason }: { zones: Zone[] | null; reason?: string }) {
  if (!zones) return <p className="text-sm text-muted">{reason}</p>;
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Heart-rate zones</caption>
      <thead>
        <tr className="text-left text-muted">
          <th scope="col" className="py-1 font-medium">
            Zone
          </th>
          <th scope="col" className="py-1 font-medium">
            Range
          </th>
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.zone} className="border-t border-border">
            <th scope="row" className="py-2 text-left font-semibold">
              <span
                aria-hidden
                className="mr-2 inline-block size-3 rounded-sm align-middle"
                style={{ backgroundColor: zoneColors[z.zone] }}
              />
              {z.label}
            </th>
            <td className="tnum py-2">
              {z.minBpm}-{z.maxBpm} bpm
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
