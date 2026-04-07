import { ActionRegistry } from "./actions";
import { SubscriptionHub } from "./subscriptions";
import { HistoryController } from "../history/history";
import {
  createIndexedDBStorageAdapter,
  createMemoryStorageAdapter
} from "../persistence/indexeddb";
import { hydratePersistedState } from "../persistence/hydration";
import { createBroadcastTransport } from "../sync/broadcast";
import { EventDeduper } from "../sync/events";
import type {
  ActionHandler,
  ChangeSource,
  CreateStoreOptions,
  ErrorContext,
  PersistedSnapshot,
  StateUpdater,
  Store,
  StoreMeta,
  SyncMessage
} from "../types/public";
import type {
  NormalizedHistoryOptions,
  NormalizedPersistOptions,
  NormalizedStoreOptions,
  NormalizedSyncOptions
} from "../types/internal";
import { deepClone } from "../utils/deepClone";
import { createId } from "../utils/ids";
import { stableEqual } from "../utils/stableEqual";

const DEFAULT_NAMESPACE = "pocketstate";
const DEFAULT_DB_NAME = "PocketStateDB";
const DEFAULT_STORE_NAME = "pocketstate";
const DEFAULT_HISTORY_LIMIT = 50;
const DEFAULT_DEDUPE_LIMIT = 200;

interface CommitOptions {
  source: ChangeSource;
  skipHistory?: boolean;
  skipPersist?: boolean;
  skipSync?: boolean;
  forceNotify?: boolean;
}

function normalizePersistOptions<T>(
  name: string,
  namespace: string,
  persist: CreateStoreOptions<T>["persist"]
): NormalizedPersistOptions<T> {
  if (!persist) {
    return {
      enabled: false,
      key: `${namespace}:${name}`,
      dbName: DEFAULT_DB_NAME,
      storeName: DEFAULT_STORE_NAME,
      version: 1
    };
  }

  if (persist === true) {
    return {
      enabled: true,
      key: `${namespace}:${name}`,
      dbName: DEFAULT_DB_NAME,
      storeName: DEFAULT_STORE_NAME,
      version: 1
    };
  }

  return {
    enabled: persist.enabled ?? true,
    key: persist.key ?? `${namespace}:${name}`,
    dbName: persist.dbName ?? DEFAULT_DB_NAME,
    storeName: persist.storeName ?? DEFAULT_STORE_NAME,
    version: persist.version ?? 1,
    migrate: persist.migrate,
    adapter: persist.adapter
  };
}

function normalizeSyncOptions<T>(
  name: string,
  namespace: string,
  syncTabs: CreateStoreOptions<T>["syncTabs"]
): NormalizedSyncOptions<T> {
  if (!syncTabs) {
    return {
      enabled: false,
      channel: `${namespace}:${name}`,
      dedupeLimit: DEFAULT_DEDUPE_LIMIT
    };
  }

  if (syncTabs === true) {
    return {
      enabled: true,
      channel: `${namespace}:${name}`,
      dedupeLimit: DEFAULT_DEDUPE_LIMIT
    };
  }

  return {
    enabled: syncTabs.enabled ?? true,
    channel: syncTabs.channel ?? `${namespace}:${name}`,
    dedupeLimit: syncTabs.dedupeLimit ?? DEFAULT_DEDUPE_LIMIT,
    transport: syncTabs.transport
  };
}

function normalizeHistoryOptions(
  history: CreateStoreOptions<unknown>["history"]
): NormalizedHistoryOptions {
  if (!history) {
    return {
      enabled: false,
      limit: DEFAULT_HISTORY_LIMIT
    };
  }

  if (history === true) {
    return {
      enabled: true,
      limit: DEFAULT_HISTORY_LIMIT
    };
  }

  return {
    enabled: history.enabled ?? true,
    limit: history.limit ?? DEFAULT_HISTORY_LIMIT
  };
}

export function normalizeStoreOptions<T>(
  name: string,
  options: CreateStoreOptions<T>
): NormalizedStoreOptions<T> {
  if (!name.trim()) {
    throw new Error("PocketState store name must be a non-empty string.");
  }

  const namespace = options.namespace?.trim() || DEFAULT_NAMESPACE;
  const persist = normalizePersistOptions(name, namespace, options.persist);
  const sync = normalizeSyncOptions(name, namespace, options.syncTabs);
  const history = normalizeHistoryOptions(options.history);

  if (!Number.isInteger(persist.version) || persist.version < 1) {
    throw new Error("PocketState persist.version must be a positive integer.");
  }

  if (!Number.isInteger(history.limit) || history.limit < 1) {
    throw new Error("PocketState history.limit must be a positive integer.");
  }

  if (!Number.isInteger(sync.dedupeLimit) || sync.dedupeLimit < 1) {
    throw new Error("PocketState syncTabs.dedupeLimit must be a positive integer.");
  }

  return {
    ...options,
    namespace,
    persist,
    sync,
    history
  };
}

export class PocketStateStore<T> implements Store<T> {
  private readonly instanceId = createId("tab");
  private readonly subscriptions = new SubscriptionHub<T>();
  private readonly actions = new ActionRegistry<T>();
  private readonly history: HistoryController<T> | undefined;
  private readonly deduper: EventDeduper;
  private readonly readyPromise: Promise<void>;

  private state: T;
  private meta: StoreMeta<T>;
  private storage = undefined as NormalizedPersistOptions<T>["adapter"];
  private sync = undefined as NormalizedSyncOptions<T>["transport"];
  private unsubscribeSync?: () => void;
  private persistQueue = Promise.resolve();
  private hasLocalChangesBeforeHydration = false;
  private destroyed = false;

  constructor(
    private readonly name: string,
    private readonly options: NormalizedStoreOptions<T>
  ) {
    this.state = deepClone(options.initial);
    this.history = options.history.enabled
      ? new HistoryController<T>(options.history.limit)
      : undefined;
    this.deduper = new EventDeduper(options.sync.dedupeLimit);
    this.meta = {
      name,
      namespace: options.namespace,
      storageKey: options.persist.key,
      instanceId: this.instanceId,
      hydrated: !options.persist.enabled,
      persistEnabled: options.persist.enabled,
      syncEnabled: false,
      historyEnabled: options.history.enabled,
      canUndo: false,
      canRedo: false,
      storageMode: options.persist.enabled ? "memory" : "disabled",
      syncMode: "disabled",
      lastSource: "initial",
      revision: 0
    };

    this.readyPromise = this.initialize();
  }

  getState(): T {
    return this.state;
  }

  getMeta(): StoreMeta<T> {
    return {
      ...this.meta
    };
  }

  setState(next: StateUpdater<T>): T {
    const resolvedState = this.resolveUpdater(next);
    return this.commitState(resolvedState, { source: "local" });
  }

  subscribe(listener: (state: T, meta: StoreMeta<T>) => void): () => void {
    if (this.destroyed) {
      return () => undefined;
    }

    return this.subscriptions.subscribe(listener);
  }

  action<TArgs extends unknown[]>(
    actionName: string,
    handler: ActionHandler<T, TArgs>
  ): Store<T> {
    this.actions.register(actionName, handler);
    return this;
  }

  run(actionName: string, ...args: unknown[]): T {
    const action = this.actions.get(actionName);

    if (!action) {
      throw new Error(`PocketState action "${actionName}" is not registered.`);
    }

    try {
      const draft = deepClone(this.state);
      const result = action(draft, ...args);
      const nextState = result === undefined ? draft : (result as T);
      return this.commitState(nextState, { source: "local" });
    } catch (error) {
      this.reportError(error, "action");
      throw error;
    }
  }

  ready(): Promise<void> {
    return this.readyPromise;
  }

  undo(): boolean {
    if (!this.history) {
      return false;
    }

    const nextState = this.history.undo(this.state);
    if (nextState === undefined) {
      return false;
    }

    this.commitState(nextState, {
      source: "undo",
      skipHistory: true
    });
    return true;
  }

  redo(): boolean {
    if (!this.history) {
      return false;
    }

    const nextState = this.history.redo(this.state);
    if (nextState === undefined) {
      return false;
    }

    this.commitState(nextState, {
      source: "redo",
      skipHistory: true
    });
    return true;
  }

  destroy(): void {
    this.destroyed = true;
    this.unsubscribeSync?.();
    this.sync?.close();
    this.actions.clear();
    this.subscriptions.clear();
  }

  private async initialize(): Promise<void> {
    let shouldPersistHydratedState = false;

    if (this.options.persist.enabled) {
      this.setupStorage();

      try {
        const snapshot = await this.storage?.get(this.options.persist.key);
        const result = hydratePersistedState(
          this.state,
          snapshot,
          this.options.persist.version,
          this.options.persist.migrate
        );

        if (!this.hasLocalChangesBeforeHydration && result.fromStorage) {
          this.commitState(result.state, {
            source: "hydrate",
            skipHistory: true,
            skipPersist: true,
            skipSync: true
          });
        }

        shouldPersistHydratedState = result.shouldPersist;
      } catch (error) {
        this.reportError(error, "hydrate");
      }
    }

    if (this.options.sync.enabled) {
      this.setupSync();
    }

    this.meta.hydrated = true;
    this.emit();

    if (
      this.options.persist.enabled &&
      (shouldPersistHydratedState || this.hasLocalChangesBeforeHydration)
    ) {
      await this.persistCurrentState();
    }

    if (this.options.sync.enabled && this.hasLocalChangesBeforeHydration) {
      this.broadcastCurrentState();
    }
  }

  private setupStorage(): void {
    if (this.options.persist.adapter) {
      this.storage = this.options.persist.adapter;
      this.meta.storageMode =
        this.options.persist.adapter.kind === "indexeddb"
          ? "indexeddb"
          : this.options.persist.adapter.kind === "memory"
            ? "memory"
            : "custom";
      return;
    }

    try {
      this.storage = createIndexedDBStorageAdapter<T>({
        dbName: this.options.persist.dbName,
        storeName: this.options.persist.storeName
      });
      this.meta.storageMode = "indexeddb";
    } catch (error) {
      this.storage = createMemoryStorageAdapter<T>();
      this.meta.storageMode = "memory";
      this.reportError(error, "persist");
    }
  }

  private setupSync(): void {
    const transport =
      this.options.sync.transport ??
      createBroadcastTransport<T>(this.options.sync.channel);

    if (!transport) {
      this.meta.syncEnabled = false;
      this.meta.syncMode = "disabled";
      return;
    }

    this.sync = transport;
    this.meta.syncEnabled = true;
    this.meta.syncMode =
      transport.kind === "broadcast-channel" ? "broadcast-channel" : "custom";

    this.unsubscribeSync = transport.subscribe((message) => {
      if (message.type !== "state") {
        return;
      }

      if (message.storeKey !== this.options.persist.key) {
        return;
      }

      if (message.instanceId === this.instanceId) {
        return;
      }

      if (!this.deduper.remember(message.eventId)) {
        return;
      }

      this.commitState(message.state, {
        source: "sync",
        skipSync: true
      });
    });
  }

  private resolveUpdater(next: StateUpdater<T>): T {
    if (typeof next !== "function") {
      return deepClone(next);
    }

    const draft = deepClone(this.state);
    const result = (next as (draft: T) => T | void)(draft);
    return result === undefined ? draft : result;
  }

  private commitState(nextState: T, options: CommitOptions): T {
    if (this.destroyed) {
      return this.state;
    }

    if (!this.meta.hydrated && options.source !== "hydrate") {
      this.hasLocalChangesBeforeHydration = true;
    }

    if (stableEqual(this.state, nextState)) {
      if (options.forceNotify) {
        this.emit();
      }
      return this.state;
    }

    const previousState = this.state;
    if (this.history && !options.skipHistory) {
      this.history.record(previousState, nextState);
    }

    this.state = deepClone(nextState);
    this.meta.lastSource = options.source;
    this.meta.revision += 1;
    this.updateHistoryMeta();
    this.emit();

    if (!options.skipPersist && this.storage) {
      void this.persistCurrentState();
    }

    if (!options.skipSync && this.sync) {
      this.broadcastCurrentState();
    }

    return this.state;
  }

  private updateHistoryMeta(): void {
    this.meta.canUndo = this.history?.canUndo() ?? false;
    this.meta.canRedo = this.history?.canRedo() ?? false;
  }

  private emit(): void {
    this.updateHistoryMeta();
    const meta = this.getMeta();
    this.subscriptions.notify(this.state, meta, (error) =>
      this.reportError(error, "subscriber")
    );
  }

  private persistCurrentState(): Promise<void> {
    if (!this.storage) {
      return Promise.resolve();
    }

    const snapshot: PersistedSnapshot<T> = {
      state: deepClone(this.state),
      version: this.options.persist.version,
      updatedAt: Date.now()
    };

    this.persistQueue = this.persistQueue
      .then(async () => {
        await this.storage?.set(this.options.persist.key, snapshot);
      })
      .catch((error) => {
        this.reportError(error, "persist");
      });

    return this.persistQueue;
  }

  private broadcastCurrentState(): void {
    if (!this.sync) {
      return;
    }

    const message: SyncMessage<T> = {
      type: "state",
      storeKey: this.options.persist.key,
      eventId: createId("evt"),
      instanceId: this.instanceId,
      timestamp: Date.now(),
      state: deepClone(this.state)
    };

    this.deduper.remember(message.eventId);

    try {
      this.sync.post(message);
    } catch (error) {
      this.reportError(error, "sync");
    }
  }

  private reportError(error: unknown, context: ErrorContext): void {
    this.meta.error =
      error instanceof Error ? error.message : "Unknown PocketState error.";

    if (this.options.onError) {
      this.options.onError(error, context);
      return;
    }

    if (typeof console !== "undefined") {
      console.error(`[PocketState:${context}]`, error);
    }
  }
}
