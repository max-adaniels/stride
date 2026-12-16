import { z } from "@/lib/zod";
import { requireUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  ext: z.enum(["fit", "gpx", "tcx"]),
});

/** A signed upload URL for the original file, inside the signed-in user's own folder of the private bucket. */
export async function POST(req: Request) {
  const user = await requireUser("import");
  if (!user.ok) return user.response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const path = `${user.userId}/${parsed.data.sha256}.${parsed.data.ext}`;
  const { data, error } = await createSupabaseAdminClient()
    .storage.from("fit-originals")
    .createSignedUploadUrl(path, { upsert: true });
  if (error || !data)
    return Response.json({ error: "Could not prepare the upload" }, { status: 500 });
  return Response.json({ path, token: data.token });
}
