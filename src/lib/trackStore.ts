import type { StoredTrack } from "../types";

const DB_NAME = "scenering_music_studio";
const DB_VERSION = 2;
const STORE_NAME = "tracks";
const PREFS_STORE = "preferences";
const DIR_HANDLE_KEY = "download_directory_handle";
const GPU_URL_KEY = "scenering_gpu_server_url";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(PREFS_STORE)) {
        db.createObjectStore(PREFS_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open local track library."));
  });
}

export async function listStoredTracks(): Promise<StoredTrack[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as StoredTrack[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error ?? new Error("Failed to read track library."));
    });
  } catch {
    return [];
  }
}

export async function saveStoredTrack(track: StoredTrack): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(track);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save track locally."));
  });
}

export async function deleteStoredTrack(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to delete track."));
  });
}

export async function loadDownloadFolderHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve) => {
      const tx = db.transaction(PREFS_STORE, "readonly");
      const req = tx.objectStore(PREFS_STORE).get(DIR_HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveDownloadFolderHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PREFS_STORE, "readwrite");
    tx.objectStore(PREFS_STORE).put(handle, DIR_HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save folder location."));
  });
}

export async function clearDownloadFolderHandle(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(PREFS_STORE, "readwrite");
      tx.objectStore(PREFS_STORE).delete(DIR_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export function loadSavedGpuUrl(): string {
  try {
    return localStorage.getItem(GPU_URL_KEY) || "";
  } catch {
    return "";
  }
}

export function saveGpuUrl(url: string): void {
  try {
    if (url.trim()) {
      localStorage.setItem(GPU_URL_KEY, url.trim());
    } else {
      localStorage.removeItem(GPU_URL_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}
