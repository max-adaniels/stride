/** Text input styling shared by forms. */
export const inputClass =
  "mt-1 h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-ink";

/** A labelled form field with its error under it. */
export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
