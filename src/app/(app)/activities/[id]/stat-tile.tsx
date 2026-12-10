/** "7:30 /km" becomes ["7:30", "/km"]; values without a unit come back whole. */
function splitUnit(value: string): [string, string | null] {
  const m = /^(.*\d)\s(\S+)$/.exec(value);
  return m ? [m[1], m[2]] : [value, null];
}

/** Headline stat: label over a display number, with its unit set small as the brief asks. */
export function StatTile({ label, value }: { label: string; value: string }) {
  const [num, unit] = splitUnit(value);
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tnum mt-1">
        <span className="whitespace-nowrap font-heading text-[28px] font-extrabold leading-[1.2] lg:text-[32px] xl:text-[40px]">
          {num}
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
