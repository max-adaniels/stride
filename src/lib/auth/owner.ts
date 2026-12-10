const normalise = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** True only when both values are non-blank and match, ignoring case and surrounding spaces. */
export function isOwnerEmail(
  email: string | null | undefined,
  ownerEmail: string | undefined,
): boolean {
  const owner = normalise(ownerEmail);
  if (owner === "") return false;
  return normalise(email) === owner;
}
