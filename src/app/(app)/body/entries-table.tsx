"use client";

import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import type { BodyEntry } from "@/lib/body/types";
import { deleteMeasurement } from "./actions";
import { MeasurementForm } from "./measurement-form";

const PAGE = 50;

function dateText(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Entries newest first, 50 at a time, each with Edit (in place) and Delete (confirmed). */
export function EntriesTable({ entries, today }: { entries: BodyEntry[]; today: string }) {
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Entries already here when the table opened; anything logged later slides in.
  const [initial] = useState(() => new Set(entries.map((e) => e.id)));

  async function remove(id: string) {
    const result = await deleteMeasurement(id);
    setConfirming(null);
    setFailed(result.ok ? null : id);
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table aria-label="Entries" className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">
                Date
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Weight
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Body fat
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Resting heart rate
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Note
              </th>
              <th scope="col" className="py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.slice(0, shown).map((e) => (
              <Fragment key={e.id}>
                <tr className={`border-t border-border${initial.has(e.id) ? "" : " entry-new"}`}>
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {dateText(e.measuredOn)}
                  </th>
                  <td className="tnum py-2 pr-3">{e.weightKg.toFixed(1)} kg</td>
                  <td className="tnum py-2 pr-3">
                    {e.bodyFatPct == null ? "–" : `${e.bodyFatPct.toFixed(1)}%`}
                  </td>
                  <td className="tnum py-2 pr-3">
                    {e.restingHr == null ? "–" : `${e.restingHr} bpm`}
                  </td>
                  <td className="py-2 pr-3">{e.note ?? ""}</td>
                  <td className="py-2">
                    {confirming === e.id ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <span>Delete this entry?</span>
                        <Button variant="secondary" onClick={() => remove(e.id)}>
                          Delete
                        </Button>
                        <Button variant="secondary" onClick={() => setConfirming(null)}>
                          Cancel
                        </Button>
                      </span>
                    ) : (
                      <span className="flex gap-2">
                        <Button
                          variant="secondary"
                          aria-label={`Edit ${dateText(e.measuredOn)}`}
                          onClick={() => setEditing(editing === e.id ? null : e.id)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          aria-label={`Delete ${dateText(e.measuredOn)}`}
                          onClick={() => setConfirming(e.id)}
                        >
                          Delete
                        </Button>
                      </span>
                    )}
                    {failed === e.id && (
                      <p role="alert" className="mt-1 text-problem">
                        Could not delete. Try again.
                      </p>
                    )}
                  </td>
                </tr>
                {editing === e.id && (
                  <tr>
                    <td colSpan={6} className="pb-4">
                      <MeasurementForm today={today} entry={e} onDone={() => setEditing(null)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {entries.length > shown && (
        <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>
          Show more
        </Button>
      )}
    </div>
  );
}
