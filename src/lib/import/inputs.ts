import { unzipSync } from "fflate";

export const MAX_ACTIVITY_BYTES = 25 * 1024 * 1024;
const MAX_ZIP_DEPTH = 4;
const TOO_BIG = "Too large to open in the browser, so it was not read";
/** Everything inflated from one zip at once must fit in browser memory. */
const MAX_INFLATED_BYTES = 1.5 * 1024 * 1024 * 1024;

export type ActivityKind = "fit" | "gpx" | "tcx";
export type ImportItem =
  { name: string; kind: ActivityKind; bytes: Uint8Array } | { name: string; error: string };

const extOf = (name: string) => (name.split(".").pop() ?? "").toLowerCase();
const isActivityExt = (ext: string): ext is ActivityKind =>
  ext === "fit" || ext === "gpx" || ext === "tcx";

function isJunk(path: string): boolean {
  const base = path.split("/").pop() ?? path;
  return path.split("/").includes("__MACOSX") || base.startsWith("._") || base === ".DS_Store";
}

async function* fromZip(
  name: string,
  data: Uint8Array,
  depth: number,
  signal?: AbortSignal,
): AsyncGenerator<ImportItem> {
  const oversize: { name: string; error: string }[] = [];
  let entries: Record<string, Uint8Array>;
  let budget = MAX_INFLATED_BYTES;
  try {
    entries = unzipSync(data, {
      filter: (f) => {
        if (f.name.endsWith("/") || isJunk(f.name)) return false;
        const ext = extOf(f.name);
        if (isActivityExt(ext)) {
          if (f.originalSize > MAX_ACTIVITY_BYTES) {
            oversize.push({ name: f.name, error: "Larger than 25 MB, so it was not read" });
            return false;
          }
          budget -= f.originalSize;
          if (budget < 0) {
            oversize.push({ name: f.name, error: TOO_BIG });
            return false;
          }
          return true;
        }
        if (ext !== "zip") return false;
        budget -= f.originalSize;
        if (budget < 0) {
          oversize.push({ name: f.name, error: TOO_BIG });
          return false;
        }
        return true;
      },
    });
  } catch {
    yield { name, error: "Not a valid zip file" };
    return;
  }

  for (const entry of oversize) {
    yield { name: `${name}/${entry.name}`, error: entry.error };
  }
  for (const key of Object.keys(entries).sort()) {
    if (signal?.aborted) return;
    const ext = extOf(key);
    const full = `${name}/${key}`;
    if (ext === "zip") {
      if (depth + 1 > MAX_ZIP_DEPTH) yield { name: full, error: "Zip files are nested too deeply" };
      else yield* fromZip(full, entries[key], depth + 1, signal);
    } else if (isActivityExt(ext)) {
      yield { name: full, kind: ext, bytes: entries[key] };
    }
  }
}

/**
 * Turn the chosen files into activity files, opening zips (and zips inside zips) one at a time.
 * Junk (`__MACOSX`, `._*`, folders, other file types inside zips) is skipped silently; problems
 * come back as error items so one bad file never stops the rest.
 */
export async function* expandInputs(
  files: File[],
  signal?: AbortSignal,
): AsyncGenerator<ImportItem> {
  for (const file of files) {
    if (signal?.aborted) return;
    const ext = extOf(file.name);
    if (ext === "zip") {
      yield* fromZip(file.name, new Uint8Array(await file.arrayBuffer()), 0, signal);
    } else if (isActivityExt(ext)) {
      if (file.size > MAX_ACTIVITY_BYTES) {
        yield { name: file.name, error: "Larger than 25 MB, so it was not read" };
      } else {
        yield { name: file.name, kind: ext, bytes: new Uint8Array(await file.arrayBuffer()) };
      }
    } else {
      yield { name: file.name, error: "Unsupported file type (use .fit, .gpx, .tcx or .zip)" };
    }
  }
}
