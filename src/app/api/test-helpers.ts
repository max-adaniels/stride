/** A thenable stand-in for a Supabase query builder: every chain method returns itself, awaiting yields `result`. */
export function fakeQuery(
  result: { data: unknown; error: unknown },
  calls?: [string, unknown[]][],
) {
  const q: Record<string, unknown> = {};
  for (const m of [
    "select",
    "eq",
    "or",
    "update",
    "insert",
    "maybeSingle",
    "single",
    "gte",
    "lte",
    "gt",
    "limit",
  ]) {
    q[m] = (...args: unknown[]) => {
      calls?.push([m, args]);
      return q;
    };
  }
  q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

export const jsonRequest = (url: string, body: unknown, method = "POST") =>
  new Request(`https://stride.test${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
