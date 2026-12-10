import { AlertTriangle, CheckCircle2, HelpCircle, Info, type LucideIcon } from "lucide-react";

export type Verdict = "strong" | "solid" | "needs_attention" | "not_enough_data";

const CONFIG: Record<Verdict, { label: string; colour: string; Icon: LucideIcon }> = {
  strong: { label: "Strong run", colour: "text-strength", Icon: CheckCircle2 },
  solid: { label: "Solid run", colour: "text-ok", Icon: Info },
  needs_attention: { label: "Needs attention", colour: "text-watch", Icon: AlertTriangle },
  not_enough_data: { label: "Not enough data", colour: "text-muted", Icon: HelpCircle },
};

/** Pill with icon and text, so the verdict never relies on colour alone. */
export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const { label, colour, Icon } = CONFIG[verdict];
  return (
    <span
      className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-semibold ${colour}`}
    >
      <Icon aria-hidden size={16} strokeWidth={1.75} />
      {label}
    </span>
  );
}
