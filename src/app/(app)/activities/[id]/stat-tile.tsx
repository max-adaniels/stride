import { CountUp, type CountFormat } from "@/components/count-up";

/** "7:30 /km" becomes ["7:30", "/km"]; values without a unit come back whole. */
function splitUnit(value: string): [string, string | null] {
  const m = /^(.*\d)\s(\S+)$/.exec(value);
  return m ? [m[1], m[2]] : [value, null];
}

/**
 * Headline stat: label over a display number, with its unit set small as the brief asks.
 * With `count`, the number counts up from zero when the page opens.
 */
export function StatTile({
  label,
  value,
  count,
}: {
  label: string;
  value: string;
  count?: { value: number | null; format: CountFormat };
}) {
  const [num, unit] = splitUnit(value);
  return (
    <div className="card min-w-0 p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tnum mt-1">
        <span className="font-display whitespace-nowrap text-[28px] leading-[1.2] lg:text-[32px] xl:text-[40px]">
          <span className="display-size">
            {count ? <CountUp value={count.value} format={count.format} part="number" /> : num}
          </span>
        </span>
        {unit && (
          <>
            {" "}
            <span className="text-sm font-semibold text-muted">{unit}</span>
          </>
        )}
      </dd>
    </div>
  );
}

/** Secondary stat for the quieter row under the headline tiles. */
export function SmallStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tnum text-lg font-semibold">{value}</dd>
    </div>
  );
}
