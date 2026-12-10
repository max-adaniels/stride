import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shows or hides the parts of the route inside the owner's privacy zones, for this visit only. */
export function PrivacyToggle({ id, revealed }: { id: string; revealed: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button asChild variant="secondary">
        <Link href={revealed ? `/activities/${id}` : `/activities/${id}?reveal=1`}>
          {revealed ? "Hide private areas" : "Show full route"}
        </Link>
      </Button>
      <p className="text-sm text-muted">
        {revealed ? "Showing the full route." : "Parts inside your privacy zones are hidden."}
      </p>
    </div>
  );
}
