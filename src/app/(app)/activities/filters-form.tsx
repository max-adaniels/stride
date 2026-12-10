import Link from "next/link";
import { Button } from "@/components/ui/button";
import { RUN_TYPES, type ActivityFilters } from "@/lib/activities/filters";

const input =
  "mt-1 h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-ink";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Plain GET form: works without client JavaScript and keeps filters in the URL. */
export function FiltersForm({ initial }: { initial: ActivityFilters }) {
  return (
    <form
      action="/activities"
      method="get"
      className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <Field id="q" label="Search">
        <input id="q" name="q" type="search" defaultValue={initial.q ?? ""} className={input} />
      </Field>
      <Field id="from" label="From">
        <input
          id="from"
          name="from"
          type="date"
          defaultValue={initial.from ?? ""}
          className={input}
        />
      </Field>
      <Field id="to" label="To">
        <input id="to" name="to" type="date" defaultValue={initial.to ?? ""} className={input} />
      </Field>
      <Field id="runType" label="Run type">
        <select id="runType" name="runType" defaultValue={initial.runType ?? ""} className={input}>
          <option value="">Any</option>
          {RUN_TYPES.map((t) => (
            <option key={t} value={t}>
              {t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
      </Field>
      <Field id="minKm" label="Min distance (km)">
        <input
          id="minKm"
          name="minKm"
          inputMode="decimal"
          defaultValue={initial.minKm ?? ""}
          className={input}
        />
      </Field>
      <Field id="maxKm" label="Max distance (km)">
        <input
          id="maxKm"
          name="maxKm"
          inputMode="decimal"
          defaultValue={initial.maxKm ?? ""}
          className={input}
        />
      </Field>
      <Field id="source" label="Source">
        <select id="source" name="source" defaultValue={initial.source ?? ""} className={input}>
          <option value="">Any</option>
          <option value="file">Imported file</option>
          <option value="manual">Manual</option>
        </select>
      </Field>
      <div className="flex items-end gap-2">
        <Button type="submit">Apply</Button>
        <Button asChild variant="ghost">
          <Link href="/activities">Clear filters</Link>
        </Button>
      </div>
    </form>
  );
}
