import { z } from "@/lib/zod";
import { recheckBatch } from "@/lib/analysis/recheck";
import { requireOwner } from "@/lib/auth/require-owner";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({ afterId: z.string().uuid().nullable() });

/** Re-checks one batch of the signed-in owner's runs; the caller repeats until nextAfterId is null. */
export async function POST(req: Request) {
  const owner = await requireOwner();
  if (!owner.ok) return owner.response;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  try {
    const result = await recheckBatch(
      createSupabaseAdminClient(),
      owner.userId,
      parsed.data.afterId,
    );
    return Response.json(result);
  } catch {
    return Response.json({ error: "Could not re-check runs" }, { status: 500 });
  }
}
