"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { useHover } from "./hover-context";

/**
 * A card whose body opens and closes from a button inside its h2 (the WAI-ARIA disclosure
 * pattern), so the heading stays in the page outline. Closed content stays in the DOM.
 * The summary line is the button's description, not part of its name, so the heading list
 * reads just the heading.
 */
export function Disclosure({
  heading,
  summary,
  defaultOpen = false,
  clearKmOnClose = false,
  children,
}: {
  heading: string;
  summary: string;
  defaultOpen?: boolean;
  /** Clear the map's selected kilometre on close, so a hidden pressed button can't leave it stuck. */
  clearKmOnClose?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { setSelectedKm } = useHover();
  const bodyId = useId();
  const summaryId = useId();
  const toggle = () => {
    if (open && clearKmOnClose) setSelectedKm(null);
    setOpen(!open);
  };
  return (
    <section className="card overflow-hidden">
      <h2 className="text-xl md:text-[22px]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          aria-describedby={summaryId}
          onClick={toggle}
          className="group/disclosure flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-primary md:px-6"
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span>{heading}</span>
            <span
              id={summaryId}
              aria-hidden
              className="tnum font-sans text-sm font-normal text-muted"
            >
              {summary}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="shrink-0 text-muted transition-transform duration-[var(--dur-base)] ease-[var(--ease-out)] group-aria-expanded/disclosure:rotate-180"
          />
        </button>
      </h2>
      {/* The row grows from 0fr to 1fr; the body is hidden for real once it has closed. */}
      <div
        className="disclosure-rows grid"
        data-open={open}
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div
          id={bodyId}
          className="disclosure-body min-h-0 overflow-hidden"
          style={{ visibility: open ? "visible" : "hidden" }}
        >
          <div className="border-t border-border">{children}</div>
        </div>
      </div>
    </section>
  );
}
