import { redirect } from "next/navigation";
import { loadComparePage } from "@/lib/comparison/compare-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CompareView } from "./compare-view";

export const metadata = { title: "Compare" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const data = await loadComparePage(supabase, auth.user.id, one(params.a), one(params.b));
  return <CompareView data={data} />;
}
