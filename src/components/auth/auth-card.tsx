import Link from "next/link";

/** The centred card every sign-in page uses: the Stride wordmark, the page heading, then the form. */
export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-6 text-center shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
        <div className="mb-4 flex justify-center text-3xl">
          <span className="sr-only">Stride</span>
          <span className="font-heading font-extrabold" aria-hidden>
            Stride
            <span className="ml-0.5 inline-block size-2 rounded-full bg-primary" />
          </span>
        </div>
        <h1 className="text-xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** "Check your email" panel shown after an email has gone out. */
export function CheckEmail({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-4 text-left">
      <h2 className="text-lg">Check your email</h2>
      <p className="mt-2 text-muted">{children}</p>
      <p className="mt-4 text-sm">
        <Link href="/login" className="underline underline-offset-2">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

/** A message for the whole form. */
export function FormMessage({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-3 text-sm text-problem">
      {message}
    </p>
  );
}

/** Props that tie an input to its error text from <Field>. */
export function errorProps(id: string, error?: string) {
  return error ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};
}
