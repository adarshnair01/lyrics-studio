/** The project is saved in this browser (IndexedDB) so a reload loses nothing. */
import type { Line, Style } from "../types";

export interface SavedProject {
  version: 1;
  style: Style;
  lines: Line[];
  start: number;
  length: number;
  timedFor: string;
  step?: 1 | 2 | 3;
  /** The user changed the lyrics, so they are not replaced automatically. */
  edited?: boolean;
  media: { id: string; name: string; focus: { x: number; y: number } }[];
  song: { id: string; name: string } | null;
}

const NAME = "lyric-studio";
let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("files");
      request.result.createObjectStore("project");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

async function run<T>(store: "files" | "project", mode: IDBTransactionMode,
                      action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

export const loadProject = () =>
  run<SavedProject | undefined>("project", "readonly", (s) => s.get("current"));

export const loadFile = (id: string) => run<Blob | undefined>("files", "readonly", (s) => s.get(id));

/** Save the project, add any new files and drop the ones no longer used. */
export async function saveProject(project: SavedProject, files: Map<string, Blob>): Promise<void> {
  // Ask the browser not to evict saved work when disk space runs low.
  if (files.size) void navigator.storage?.persist?.();
  const stored = new Set((await run("files", "readonly", (s) => s.getAllKeys())) as string[]);
  for (const [id, blob] of files) {
    if (!stored.has(id)) await run("files", "readwrite", (s) => s.put(blob, id));
  }
  await run("project", "readwrite", (s) => s.put(project, "current"));
  for (const id of stored) {
    if (!files.has(id)) await run("files", "readwrite", (s) => s.delete(id));
  }
}

export async function clearProject(): Promise<void> {
  await run("project", "readwrite", (s) => s.clear());
  await run("files", "readwrite", (s) => s.clear());
}
