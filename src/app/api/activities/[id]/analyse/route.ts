import { isUuid } from "@/lib/activities/detail";
import { analyseAndSave } from "@/lib/analysis/server";
import { requireUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Re-checks one run for the signed-in user and saves the result. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("analyse");
  if (!user.ok) return user.response;

  const { id } = await params;
  if (!isUuid(id)) return Response.json({ error: "Not found" }, { status: 404 });

  const result = await analyseAndSave(createSupabaseAdminClient(), user.userId, id);
  if (result.ok) return Response.json({ verdict: result.verdict });
  if (result.reason === "not_found") return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ error: "Could not check this run" }, { status: 500 });
}
