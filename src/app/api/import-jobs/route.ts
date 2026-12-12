import { z } from "@/lib/zod";
import { requireOwner } from "@/lib/auth/require-owner";

const bodySchema = z.object({ method: z.enum(["watch_folder", "zip", "files"]) });

/** Start an import job (status "running") for the signed-in owner. */
export async function POST(req: Request) {
  const owner = await requireOwner();
  if (!owner.ok) return owner.response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const { data, error } = await owner.supabase
    .from("import_jobs")
    .insert({ user_id: owner.userId, method: parsed.data.method })
    .select("id")
    .single();
  if (error || !data)
    return Response.json({ error: "Could not start the import" }, { status: 500 });
  return Response.json({ jobId: data.id });
}
