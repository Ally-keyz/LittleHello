type AudioKey = string;

const DB_NAME = "littlehello-mock-audio";
const STORE_NAME = "audio";
const DB_VERSION = 1;

const memory = new Map<AudioKey, Blob>();
let databasePromise: Promise<IDBDatabase | null> | null = null;

export const audioKeys = {
  gift: (giftId: string): string => `gift:${giftId}`,
  reply: (replyId: string): string => `reply:${replyId}`,
};

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(STORE_NAME)) {
            database.createObjectStore(STORE_NAME);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return databasePromise;
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Audio storage failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Audio storage was aborted."));
  });
}

/**
 * Mock audio persistence: blobs live in IndexedDB (so gift links opened in a
 * new tab in the same browser can still play) with an in-memory fallback for
 * private windows or test environments. Phase 2–3 move audio to the API/S3.
 */
export async function putMockAudio(key: string, blob: Blob): Promise<void> {
  memory.set(key, blob);
  try {
    const database = await openDatabase();
    if (!database) {
      return;
    }
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(blob, key);
    await transactionDone(transaction);
  } catch {
    // Keep the in-memory copy; audio for this tab still works.
  }
}

export async function getMockAudio(key: string): Promise<Blob | null> {
  const cached = memory.get(key);
  if (cached) {
    return cached;
  }
  try {
    const database = await openDatabase();
    if (!database) {
      return null;
    }
    const blob = await new Promise<Blob | null>((resolve) => {
      const transaction = database.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => {
        const value: unknown = request.result;
        resolve(value instanceof Blob ? value : null);
      };
      request.onerror = () => resolve(null);
    });
    if (blob) {
      memory.set(key, blob);
    }
    return blob;
  } catch {
    return null;
  }
}

export async function deleteMockAudio(keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    memory.delete(key);
  }
  try {
    const database = await openDatabase();
    if (!database) {
      return;
    }
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    for (const key of keys) {
      store.delete(key);
    }
    await transactionDone(transaction);
  } catch {
    // Memory was already cleared; nothing else to do in mock mode.
  }
}

export async function deleteGiftAudio(giftId: string, replyIds: readonly string[]): Promise<void> {
  await deleteMockAudio([audioKeys.gift(giftId), ...replyIds.map((replyId) => audioKeys.reply(replyId))]);
}

/** Test helper: clears the in-memory cache (IndexedDB remains for the browser profile). */
export function clearMockAudioMemory(): void {
  memory.clear();
}
