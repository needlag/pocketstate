import type {
  CreateStoreOptions,
  ErrorContext,
  PersistOptions,
  StorageAdapter,
  SyncOptions,
  SyncTransport
} from "./public";

export interface NormalizedPersistOptions<T> {
  enabled: boolean;
  key: string;
  dbName: string;
  storeName: string;
  version: number;
  migrate?: PersistOptions<T>["migrate"];
  adapter?: StorageAdapter<T>;
}

export interface NormalizedSyncOptions<T> {
  enabled: boolean;
  channel: string;
  dedupeLimit: number;
  transport?: SyncTransport<T>;
}

export interface NormalizedHistoryOptions {
  enabled: boolean;
  limit: number;
}

export interface NormalizedStoreOptions<T>
  extends Omit<CreateStoreOptions<T>, "persist" | "syncTabs" | "history"> {
  namespace: string;
  persist: NormalizedPersistOptions<T>;
  sync: NormalizedSyncOptions<T>;
  history: NormalizedHistoryOptions;
  onError?: (error: unknown, context: ErrorContext) => void;
}

export interface IndexedDBAdapterOptions<T> {
  dbName: string;
  storeName: string;
  adapter?: StorageAdapter<T>;
}
