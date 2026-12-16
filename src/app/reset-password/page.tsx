import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { RECOVERY_COOKIE } from "@/lib/auth/recovery-cookie";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Set a new password" };

/** Reachable only from a reset link (which sets the recovery cookie); otherwise ask for a new link. */
export default async function ResetPasswordPage() {
  if (!(await cookies()).get(RECOVERY_COOKIE)) redirect("/forgot-password");
  return (
    <AuthCard title="Set a new password">
      <ResetForm />
    </AuthCard>
  );
}
