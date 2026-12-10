import { SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function NotFoundState() {
  return (
    <section className="rounded-xl border border-border bg-surface p-8 text-center">
      <SearchX aria-hidden size={32} strokeWidth={1.75} className="mx-auto text-muted" />
      <h1 className="mt-3 text-xl">We couldn’t find that run</h1>
      <p className="mt-1 text-sm text-muted">It may have been deleted, or the link may be wrong.</p>
      <Button asChild variant="secondary" className="mt-4">
        <Link href="/activities">Back to Activities</Link>
      </Button>
    </section>
  );
}
