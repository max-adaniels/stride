import { appIcon } from "@/lib/app-icon";

/** The manifest's icons, drawn once at build time. */
const ICONS: Record<string, () => Response> = {
  "192.png": () => appIcon(192, { radius: 0.22 }),
  "512.png": () => appIcon(512, { radius: 0.22 }),
  // Full-bleed teal; the mark stays inside the central 80 % that every launcher keeps.
  "maskable-512.png": () => appIcon(512, { inset: 0.62 }),
};

export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  return Object.keys(ICONS).map((name) => ({ name }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const draw = ICONS[(await params).name];
  return draw ? draw() : new Response("Not found", { status: 404 });
}
