export type FileLike = { name: string; size: number; lastModified: number };

export const fileKey = (f: FileLike) => `${f.name}:${f.size}:${f.lastModified}`;

/** Files whose name, size and modified time have not been imported before. */
export function filterNewFiles<T extends FileLike>(files: T[], seen: Set<string>): T[] {
  return files.filter((f) => !seen.has(fileKey(f)));
}

/** Keys to remember after an import: imported and duplicate files, but not failed ones (retry next time). */
export function seenKeysFor(
  files: FileLike[],
  results: { file: string; status: string; reason?: string }[],
): string[] {
  // A file that is not an activity never will be, so it is not read again either.
  const done = new Set(
    results
      .filter((r) => r.status !== "failed" || r.reason === "Not an activity file")
      .map((r) => r.file),
  );
  return files.filter((f) => done.has(f.name)).map(fileKey);
}

// --- File System Access API (Chromium desktop only) ---

type EntryHandle = {
  kind: "file" | "directory";
  name: string;
  getFile?: () => Promise<File>;
  values?: () => AsyncIterable<EntryHandle>;
};
export type DirHandle = EntryHandle & {
  values: () => AsyncIterable<EntryHandle>;
  requestPermission?: (o: { mode: "read" }) => Promise<"granted" | "denied" | "prompt">;
};

type PickerWindow = { showDirectoryPicker?: (o?: object) => Promise<DirHandle> };

export function supportsDirectoryPicker(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

export async function pickWatchFolder(): Promise<DirHandle> {
  const picker = (window as unknown as PickerWindow).showDirectoryPicker;
  if (!picker) throw new Error("Folder picking is not supported in this browser");
  return picker.call(window, { id: "stride-watch", mode: "read" });
}

async function findActivityFolder(dir: DirHandle, depth: number): Promise<DirHandle | null> {
  if (depth > 2) return null;
  for await (const entry of dir.values()) {
    if (entry.kind !== "directory" || !entry.values) continue;
    if (entry.name.toLowerCase() === "activity") return entry as DirHandle;
    if (depth === 0 && entry.name.toLowerCase() === "garmin") {
      const found = await findActivityFolder(entry as DirHandle, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/** Every .fit file in the folder and its sub-folders. */
export async function listActivityFiles(dir: DirHandle): Promise<File[]> {
  // On a watch drive the runs live in GARMIN/Activity; the other folders hold non-activity files.
  const root = await findActivityFolder(dir, 0);
  if (root) dir = root;
  const out: File[] = [];
  const walk = async (d: { values: () => AsyncIterable<EntryHandle> }) => {
    for await (const entry of d.values()) {
      if (entry.kind === "directory" && entry.values)
        await walk({ values: entry.values.bind(entry) });
      else if (entry.kind === "file" && /\.fit$/i.test(entry.name) && entry.getFile) {
        out.push(await entry.getFile());
      }
    }
  };
  await walk(dir);
  return out;
}

// --- IndexedDB: remembered folder handle and seen files (never sent to the server) ---

const DB_NAME = "stride-import";
const STORE = "kv";
const MAX_SEEN = 20000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function rememberHandle(handle: DirHandle): Promise<void> {
  await idbSet("handle", handle);
}

export async function loadHandle(): Promise<DirHandle | null> {
  try {
    return (await idbGet<DirHandle>("handle")) ?? null;
  } catch {
    return null;
  }
}

export async function loadSeen(): Promise<Set<string>> {
  try {
    return new Set((await idbGet<string[]>("seen")) ?? []);
  } catch {
    return new Set();
  }
}

export async function markSeen(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const seen = [...(await loadSeen()), ...keys];
  await idbSet("seen", seen.slice(-MAX_SEEN));
}
