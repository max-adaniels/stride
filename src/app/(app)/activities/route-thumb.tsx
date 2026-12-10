import { MapPinOff } from "lucide-react";
import { routeThumbPath } from "@/lib/map/route-thumb";

const W = 96;
const H = 64;

/** 96 x 64 route preview drawn from the simplified route; a quiet placeholder when there is none. */
export function RouteThumb({ route }: { route: unknown }) {
  const points = routeThumbPath(route, W, H);
  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-2"
      style={{ width: W, height: H }}
    >
      {points ? (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Route preview">
          <polyline
            points={points}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <>
          <MapPinOff aria-hidden size={24} strokeWidth={1.75} className="text-muted" />
          <span className="sr-only">No route</span>
        </>
      )}
    </div>
  );
}
