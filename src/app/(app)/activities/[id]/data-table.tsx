import type { ReactNode } from "react";
import { Disclosure } from "./disclosure";

/** Shared table frame: a collapsible card whose table scrolls inside its own box, with a sticky header and first column. */
export function DataTable({
  caption,
  heading,
  summary,
  defaultOpen = false,
  clearKmOnClose = false,
  columns,
  children,
}: {
  caption: string;
  heading: string;
  summary: string;
  defaultOpen?: boolean;
  clearKmOnClose?: boolean;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <Disclosure
      heading={heading}
      summary={summary}
      defaultOpen={defaultOpen}
      clearKmOnClose={clearKmOnClose}
    >
      {/* Capped height so the box scrolls on its own and the sticky header has room to stick. */}
      <div className="max-h-[70vh] overflow-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="tnum w-full min-w-[480px] border-collapse text-left text-base">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="border-b border-border">
              {columns.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={`h-12 whitespace-nowrap px-3 text-sm font-semibold text-muted ${
                    i === 0 ? "sticky left-0 bg-surface md:pl-6" : "text-right md:last:pr-6"
                  }`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </Disclosure>
  );
}

// Cells never wrap: on narrow screens the table scrolls sideways instead.
export const cellClass = "h-12 whitespace-nowrap px-3 text-right md:last:pr-6";
export const firstCellClass =
  "sticky left-0 h-12 whitespace-nowrap bg-inherit px-3 font-medium md:pl-6";

/** "1 lap", "3 laps". */
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
