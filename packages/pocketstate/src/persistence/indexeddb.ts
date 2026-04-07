import type {
  PersistedSnapshot,
  StorageAdapter
} from "../types/public";

export interface IndexedDBStorageConfig {
  dbName?: string;
  storeName?: string;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function openDatabase(dbName: string, storeName: string): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to open IndexedDB."));
  });
}

export function createMemoryStorageAdapter<T>(): StorageAdapter<T> {
  const memory = new Map<string, PersistedSnapshot<T>>();

  return {
    kind: "memory",
    async get(key) {
      return memory.get(key);
    },
    async set(key, value) {
      memory.set(key, value);
    },
    async remove(key) {
      memory.delete(key);
    }
  };
}

export function createIndexedDBStorageAdapter<T>(
  config: IndexedDBStorageConfig = {}
): StorageAdapter<T> {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available in this environment.");
  }

  const dbName = config.dbName ?? "PocketStateDB";
  const storeName = config.storeName ?? "pocketstate";
  const databasePromise = openDatabase(dbName, storeName);

  return {
    kind: "indexeddb",
    async get(key) {
      const database = await databasePromise;
      const transaction = database.transaction(storeName, "readonly");
      const store = transaction.objectStore(storeName);
      return requestToPromise(store.get(key));
    },
    async set(key, value) {
      const database = await databasePromise;
      const transaction = database.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      await requestToPromise(store.put(value, key));
    },
    async remove(key) {
      const database = await databasePromise;
      const transaction = database.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      await requestToPromise(store.delete(key));
    }
  };
}
