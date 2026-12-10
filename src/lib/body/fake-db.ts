/**
 * Test-only fake Supabase client: every query on a table answers in order from a queue of results,
 * and records its calls so tests can check filters and payloads.
 */
export type FakeResult = { data?: unknown; error?: unknown; count?: number | null };
export type FakeCall = [string, unknown[]];

const METHODS = [
  "select",
  "insert",
  "update",
  "upsert",
  "delete",
  "eq",
  "in",
  "not",
  "gte",
  "lte",
  "order",
  "limit",
  "range",
  "maybeSingle",
  "single",
];

export function makeFakeDb(queues: Record<string, FakeResult[]> = {}) {
  const calls: Record<string, FakeCall[][]> = {};
  const from = (table: string) => {
    const log: FakeCall[] = [];
    (calls[table] ??= []).push(log);
    const q: Record<string, unknown> = {};
    for (const m of METHODS) {
      q[m] = (...args: unknown[]) => {
        log.push([m, args]);
        return q;
      };
    }
    q.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve({ data: null, error: null, count: null, ...queues[table]?.shift() }).then(
        res,
        rej,
      );
    return q;
  };
  // Storage: storage.from(bucket).remove/list/download answer from the queue "storage:<method>".
  const bucket = () => {
    const b: Record<string, unknown> = {};
    for (const m of ["remove", "list", "download"]) {
      b[m] = (...args: unknown[]) => {
        const key = `storage:${m}`;
        (calls[key] ??= []).push([[m, args]]);
        return Promise.resolve({ data: null, error: null, ...queues[key]?.shift() });
      };
    }
    return b;
  };
  const storage = { from: bucket };
  return { db: { from, storage } as never, from, calls, storage };
}

export const called = (log: FakeCall[], m: string, ...args: unknown[]) =>
  log.some(([name, a]) => name === m && JSON.stringify(a) === JSON.stringify(args));

export const argsOf = (log: FakeCall[], m: string) => log.find(([name]) => name === m)?.[1];
