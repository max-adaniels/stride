import { z } from "@/lib/zod";
import { recheckBatch } from "@/lib/analysis/recheck";
import { requireUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({ afterId: z.string().uuid().nullable() });

/** Re-checks one batch of the signed-in user's runs; the caller repeats until nextAfterId is null. */
export async function POST(req: Request) {
  const user = await requireUser("analyse");
  if (!user.ok) return user.response;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  try {
    const result = await recheckBatch(
      createSupabaseAdminClient(),
      user.userId,
      parsed.data.afterId,
    );
    return Response.json(result);
  } catch {
    return Response.json({ error: "Could not re-check runs" }, { status: 500 });
  }
}
