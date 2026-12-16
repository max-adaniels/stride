import { AuthCard } from "@/components/auth/auth-card";
import { ClearSavedPages } from "@/components/offline/clear-saved-pages";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <AuthCard title="Sign in">
      <ClearSavedPages />
      <LoginForm error={error} />
    </AuthCard>
  );
}
