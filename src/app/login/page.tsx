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
    <main className="grid min-h-dvh place-items-center px-4">
      <ClearSavedPages />
      <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-6 text-center shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
        <div className="mb-4 flex justify-center text-3xl">
          <span className="sr-only">Stride</span>
          <span className="font-heading font-extrabold" aria-hidden>
            Stride
            <span className="ml-0.5 inline-block size-2 rounded-full bg-primary" />
          </span>
        </div>
        <h1 className="text-xl">Sign in</h1>
        <LoginForm error={error} />
      </div>
    </main>
  );
}
