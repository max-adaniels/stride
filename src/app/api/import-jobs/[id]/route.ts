import { z } from "@/lib/zod";
import { requireOwner } from "@/lib/auth/require-owner";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const count = z.number().int().min(0).max(1_000_000);
const bodySchema = z.object({
  status: z.enum(["done", "cancelled", "failed"]),
  imported: count,
  duplicates: count,
  failed: count,
  totalFiles: count,
  results: z
    .array(
      z.object({
        file: z.string().max(500),
        status: z.enum(["imported", "duplicate", "failed"]),
        activityId: z.string().max(100).optional(),
        reason: z.string().max(500).optional(),
        originalSaved: z.boolean().optional(),
      }),
    )
    .max(5000),
});

/** Finish an import job: store counts and per-file results. Only the owner's own job can be changed. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner();
  if (!owner.ok) return owner.response;

  const { id } = await ctx.params;
  const idCheck = z.uuid().safeParse(id);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!idCheck.success || !parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const b = parsed.data;

  const { data, error } = await createSupabaseAdminClient()
    .from("import_jobs")
    .update({
      status: b.status,
      imported: b.imported,
      duplicates: b.duplicates,
      failed: b.failed,
      total_files: b.totalFiles,
      results: b.results,
      finished_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", owner.userId)
    .select("id");
  if (error) return Response.json({ error: "Could not update the import" }, { status: 500 });
  if (!data || data.length === 0) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ ok: true });
}
