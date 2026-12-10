import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { ComparePageData } from "@/lib/comparison/compare-page";
import { METRIC_LABEL, formatMetricValue, shortDate } from "@/lib/comparison/format";
import type { MetricRow, RunSummary } from "@/lib/comparison/types";
import { formatDistanceKm } from "@/lib/format";
import { OverlayChart } from "./overlay-chart";

const input =
  "mt-1 h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-ink";
const card =
  "rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6";

const ERROR: Record<NonNullable<ComparePageData["error"]>, string> = {
  not_found: "That run could not be found.",
  same_run: "Pick two different runs.",
};

const optionText = (r: RunSummary) =>
  `${r.name}, ${shortDate(r.startedAt)} · ${formatDistanceKm(r.distanceM)}`;

const value = (r: MetricRow, v: number | null) =>
  v == null ? "not recorded" : formatMetricValue(r.metric, v);

function Picker({
  id,
  label,
  selected,
  groups,
}: {
  id: "a" | "b";
  label: string;
  selected: string;
  groups: { label: string; runs: RunSummary[] }[];
}) {
  return (
    <div>
      <label htmlFor={`pick-${id}`} className="text-sm font-medium">
        {label}
      </label>
      <select id={`pick-${id}`} name={id} defaultValue={selected} className={input}>
        <option value="">Choose a run</option>
        {groups
          .filter((g) => g.runs.length > 0)
          .map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {optionText(r)}
                </option>
              ))}
            </optgroup>
          ))}
      </select>
    </div>
  );
}

/** The /compare page body: pickers, then the comparison once two runs are chosen. */
export function CompareView({ data }: { data: ComparePageData }) {
  const { a, b, recent, suggestions } = data;
  // The chosen runs stay pickable even when they are older than the recent list.
  const withChosen = [a, b].filter(
    (r): r is RunSummary => r != null && !recent.some((x) => x.id === r.id),
  );
  const all = [...recent, ...withChosen];
  const suggested = new Set(suggestions.map((r) => r.id));
  const others = all.filter((r) => r.id !== a?.id && !suggested.has(r.id));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl md:text-[28px]">Compare runs</h1>
        {data.state !== "both" && <p className="mt-1 text-muted">Pick two runs to compare.</p>}
      </header>

      {data.error && <p className="font-medium text-problem">{ERROR[data.error]}</p>}
      {data.state === "one" && suggestions.length === 0 && (
        <p className="text-muted">No similar earlier runs to suggest. Pick any run below.</p>
      )}

      <form
        action="/compare"
        method="get"
        className={`grid gap-3 sm:grid-cols-[1fr_1fr_auto] ${card}`}
      >
        <Picker
          id="a"
          label="Run A"
          selected={a?.id ?? ""}
          groups={[{ label: "Recent runs", runs: all }]}
        />
        <Picker
          id="b"
          label="Run B"
          selected={b?.id ?? ""}
          groups={[
            { label: "Similar runs", runs: suggestions },
            { label: "Recent runs", runs: others },
          ]}
        />
        <div className="flex items-end">
          <Button type="submit">Compare</Button>
        </div>
      </form>

      {data.state === "both" && a && b && (
        <>
          <section aria-labelledby="compare-result" className={`space-y-4 ${card}`}>
            <h2 id="compare-result" className="text-lg">
              Result
            </h2>
            <ul className="space-y-1 text-sm">
              {[
                { tag: "Run A", run: a },
                { tag: "Run B", run: b },
              ].map(({ tag, run }) => (
                <li key={tag}>
                  <span className="text-muted">{tag}: </span>
                  <Link className="underline" href={`/activities/${run.id}`}>
                    {run.name}
                  </Link>
                  <span className="text-muted">
                    , {shortDate(run.startedAt)} · {formatDistanceKm(run.distanceM)}
                  </span>
                </li>
              ))}
            </ul>
            {data.differentSport && (
              <p className="font-medium text-watch">
                These are different sports, so the comparison is rough.
              </p>
            )}
            {data.summary && <p className="text-base font-medium">{data.summary}</p>}
            <div className="overflow-x-auto">
              <table className="tnum w-full text-left text-sm">
                <caption className="sr-only">Run A against run B</caption>
                <thead className="text-muted">
                  <tr>
                    <th scope="col" className="py-1 pr-4 font-medium">
                      Metric
                    </th>
                    <th scope="col" className="py-1 pr-4 font-medium">
                      Run A
                    </th>
                    <th scope="col" className="py-1 pr-4 font-medium">
                      Run B
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Difference
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.metric} className="border-t border-border">
                      <th scope="row" className="py-1.5 pr-4 font-medium">
                        {METRIC_LABEL[r.metric]}
                      </th>
                      <td className="py-1.5 pr-4">{value(r, r.thisValue)}</td>
                      <td className="py-1.5 pr-4">{value(r, r.otherValue)}</td>
                      <td className="py-1.5">{r.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <OverlayChart
            a={{ name: a.name, splits: data.splitsA }}
            b={{ name: b.name, splits: data.splitsB }}
          />
        </>
      )}
    </div>
  );
}
