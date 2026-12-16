import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  OctagonAlert,
  Dot,
  type LucideIcon,
} from "lucide-react";
import { VerdictBadge, type Verdict } from "@/components/verdict-badge";
import { formatCadence, formatDuration, formatHr, formatPace } from "@/lib/format";
import type { FindingRow } from "@/lib/activities/detail";
import { step } from "@/lib/stagger";
import { CheckRunButton } from "./check-run-button";

export type PanelFinding = FindingRow;
export type PanelNotAssessed = { area: string; reason: string };

type Kind = FindingRow["kind"];

const KIND: Record<Kind, { label: string; colour: string; Icon: LucideIcon }> = {
  problem: { label: "Problem", colour: "text-problem", Icon: OctagonAlert },
  watch: { label: "Watch", colour: "text-watch", Icon: AlertTriangle },
  strength: { label: "Strength", colour: "text-strength", Icon: CheckCircle2 },
  ok: { label: "OK", colour: "text-ok", Icon: Info },
  info: { label: "Info", colour: "text-muted", Icon: Dot },
};

const GROUPS: { heading: string; kinds: Kind[] }[] = [
  { heading: "What to improve", kinds: ["problem", "watch"] },
  { heading: "What went well", kinds: ["strength"] },
  { heading: "Worth knowing", kinds: ["ok", "info"] },
];

/** Formats one evidence value by the shape of its key name. */
export function formatEvidenceValue(key: string, value: unknown): string {
  if (typeof value !== "number") return String(value);
  if (/pace/i.test(key)) return formatPace(value);
  if (/Hr$/.test(key)) return formatHr(value);
  if (/percent/i.test(key)) return `${value}%`;
  if (/Spm$/.test(key)) return formatCadence(value);
  if (/Seconds$/.test(key)) return formatDuration(value);
  if (/[a-z]M$/.test(key)) return `${(value / 1000).toFixed(2)} km`;
  if (/Points$/.test(key)) return `${value} points`;
  return String(value);
}

/** "driftPercent" becomes "Drift", "firstHalfPace" becomes "First half pace". */
export function evidenceLabel(key: string): string {
  const words = key
    .replace(/(Percent|Spm|Seconds|SPerKm|Points)$/, "")
    .replace(/([a-z])M$/, "$1")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([a-z])([0-9])/g, "$1 $2")
    .replace(/([0-9])([a-z])/g, "$1 $2")
    .toLowerCase();
  const label = words.trim() || key;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function byPriority(a: FindingRow, b: FindingRow): number {
  return a.priority - b.priority || a.rule_code.localeCompare(b.rule_code);
}

function evidenceEntries(evidence: FindingRow["evidence"]): [string, unknown][] {
  if (evidence == null || typeof evidence !== "object" || Array.isArray(evidence)) return [];
  return Object.entries(evidence).filter(([, v]) => v != null);
}

function FindingItem({ finding, index }: { finding: FindingRow; index: number }) {
  const { label, colour, Icon } = KIND[finding.kind];
  const evidence = evidenceEntries(finding.evidence);
  return (
    <li className="reveal relative space-y-1.5 pl-4" style={step(index)}>
      <span
        data-finding-bar
        aria-hidden="true"
        className={`finding-bar absolute inset-y-0.5 left-0 w-1 rounded-full ${colour}`}
      />
      <p className={`flex items-center gap-1.5 text-sm font-semibold ${colour}`}>
        <Icon aria-hidden size={16} strokeWidth={1.75} />
        {label}
      </p>
      <h4 className="text-base font-semibold">{finding.title}</h4>
      <p className="text-sm">{finding.explanation}</p>
      {evidence.length > 0 && (
        <dl className="tnum flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {evidence.map(([key, value]) => (
            <div key={key} className="flex gap-1.5">
              <dt>{evidenceLabel(key)}</dt>
              <dd className="font-semibold text-ink">{formatEvidenceValue(key, value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {finding.suggestion && <p className="text-sm">{finding.suggestion}</p>}
    </li>
  );
}

/** The run's check result: verdict, grouped findings and what could not be assessed. */
export function CoachingPanel({
  activityId,
  verdict,
  findings,
  notAssessed,
  analysed,
  stale,
}: {
  activityId: string;
  verdict: Verdict | null;
  findings: FindingRow[];
  notAssessed: PanelNotAssessed[];
  analysed: boolean;
  stale: boolean;
}) {
  const needsEffortFix = notAssessed.some((n) => n.area === "effort");
  // Findings reveal in reading order across the groups.
  const groups = GROUPS.map((g) => ({
    ...g,
    items: findings.filter((f) => g.kinds.includes(f.kind)).sort(byPriority),
  }));
  const firstIndex = groups.map((_, i) =>
    groups.slice(0, i).reduce((n, g) => n + g.items.length, 0),
  );
  return (
    <section aria-labelledby="coaching-heading" className="card space-y-5 p-4 md:p-6">
      <h2 id="coaching-heading" className="text-xl md:text-[22px]">
        Coaching
      </h2>

      {!analysed ? (
        <div className="space-y-3">
          <p className="text-muted">Not checked yet</p>
          <CheckRunButton activityId={activityId} label="Check this run" />
        </div>
      ) : (
        <>
          {verdict && <VerdictBadge verdict={verdict} />}
          {stale && (
            <div className="space-y-2">
              <p className="text-sm text-muted">
                Stride&apos;s checks have changed since this run was checked.
              </p>
              <CheckRunButton activityId={activityId} label="Check again" />
            </div>
          )}
          {groups.map(({ heading, kinds, items }, g) => {
            if (items.length === 0) return null;
            const id = `coaching-${kinds[0]}`;
            return (
              <section key={heading} aria-labelledby={id} className="space-y-3">
                <h3 id={id} className="text-base font-bold">
                  {heading}
                </h3>
                <ul className="space-y-4">
                  {items.map((f, i) => (
                    <FindingItem key={f.rule_code} finding={f} index={firstIndex[g] + i} />
                  ))}
                </ul>
              </section>
            );
          })}
          {notAssessed.length > 0 && (
            <p className="text-sm text-muted">
              Not assessed: {notAssessed.map((n) => `${n.area} (${n.reason})`).join(", ")}
              {needsEffortFix && (
                <>
                  {" · "}
                  <Link className="underline" href={`/activities/${activityId}/edit`}>
                    Edit
                  </Link>
                </>
              )}
            </p>
          )}
        </>
      )}
    </section>
  );
}
