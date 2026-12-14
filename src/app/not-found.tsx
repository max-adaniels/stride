import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Any address that matches no page. Same look as the missing-run screen. */
export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl p-6">
      <section className="rounded-xl border border-border bg-surface p-8 text-center">
        <SearchX aria-hidden size={32} strokeWidth={1.75} className="mx-auto text-muted" />
        <h1 className="mt-3 text-xl">We couldn’t find that page</h1>
        <p className="mt-1 text-sm text-muted">The link may be wrong or out of date.</p>
        <Button asChild variant="secondary" className="mt-4">
          <Link href="/">Go to the Dashboard</Link>
        </Button>
      </section>
    </main>
  );
}
