export type ErrorContext =
  | "config"
  | "hydrate"
  | "persist"
  | "sync"
  | "action"
  | "subscriber";

export type StateUpdater<T> = T | ((draft: T) => T | void);

export type ActionHandler<T, TArgs extends unknown[] = unknown[]> = (
  state: T,
  ...args: TArgs
) => T | void;

export type StoreListener<T> = (state: T, meta: StoreMeta<T>) => void;

export interface HistoryOptions {
  enabled?: boolean;
  limit?: number;
}

export interface PersistedSnapshot<T> {
  state: T;
  version: number;
  updatedAt: number;
}

export interface StorageAdapter<T> {
  kind: string;
  get(key: string): Promise<PersistedSnapshot<T> | undefined>;
  set(key: string, value: PersistedSnapshot<T>): Promise<void>;
  remove?(key: string): Promise<void>;
}

export interface PersistOptions<T> {
  enabled?: boolean;
  key?: string;
  dbName?: string;
  storeName?: string;
  version?: number;
  migrate?: (storedState: unknown, fromVersion: number) => T;
  adapter?: StorageAdapter<T>;
}

export interface SyncMessage<T> {
  type: "state";
  storeKey: string;
  eventId: string;
  instanceId: string;
  timestamp: number;
  state: T;
}

export interface SyncTransport<T> {
  kind: string;
  post(message: SyncMessage<T>): void;
  subscribe(listener: (message: SyncMessage<T>) => void): () => void;
  close(): void;
}

export interface SyncOptions<T> {
  enabled?: boolean;
  channel?: string;
  dedupeLimit?: number;
  transport?: SyncTransport<T>;
}

export type StorageMode = "indexeddb" | "memory" | "custom" | "disabled";
export type SyncMode = "broadcast-channel" | "custom" | "disabled";
export type ChangeSource =
  | "initial"
  | "local"
  | "hydrate"
  | "sync"
  | "undo"
  | "redo";

export interface StoreMeta<T = unknown> {
  name: string;
  namespace: string;
  storageKey: string;
  instanceId: string;
  hydrated: boolean;
  persistEnabled: boolean;
  syncEnabled: boolean;
  historyEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  storageMode: StorageMode;
  syncMode: SyncMode;
  lastSource: ChangeSource;
  revision: number;
  error?: string;
  state?: T;
}

export interface CreateStoreOptions<T> {
  initial: T;
  namespace?: string;
  persist?: boolean | PersistOptions<T>;
  syncTabs?: boolean | SyncOptions<T>;
  history?: boolean | HistoryOptions;
  onError?: (error: unknown, context: ErrorContext) => void;
}

export interface Store<T> {
  getState(): T;
  getMeta(): StoreMeta<T>;
  setState(next: StateUpdater<T>): T;
  subscribe(listener: StoreListener<T>): () => void;
  action<TArgs extends unknown[]>(
    name: string,
    handler: ActionHandler<T, TArgs>
  ): Store<T>;
  run(name: string, ...args: unknown[]): T;
  ready(): Promise<void>;
  undo(): boolean;
  redo(): boolean;
  destroy(): void;
}
