/** The Garmin activity id from a Connect export file name like `12345678901_ACTIVITY.fit`. */
export function parseGarminActivityId(fileName: string): number | null {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const m = /^(\d+)_ACTIVITY\.fit$/i.exec(base);
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
