import { describe, expect, it, vi } from "vitest";
import { createStore } from "../src/index";
import { hydratePersistedState } from "../src/persistence/hydration";
import { createIndexedDBStorageAdapter } from "../src/persistence/indexeddb";
import type { StorageAdapter } from "../src/types/public";

function createDbName(label: string): string {
  return `PocketStateTest_${label}_${Math.random().toString(36).slice(2, 10)}`;
}

describe("persistence", () => {
  it("persists state and rehydrates a new store instance", async () => {
    const adapter = createIndexedDBStorageAdapter<{ theme: string }>({
      dbName: createDbName("rehydrate")
    });

    const firstStore = createStore("prefs", {
      namespace: "test",
      initial: { theme: "light" },
      persist: { enabled: true, adapter }
    });

    await firstStore.ready();
    firstStore.setState((draft) => {
      draft.theme = "dark";
    });

    await vi.waitFor(async () => {
      const saved = await adapter.get("test:prefs");
      expect(saved?.state).toEqual({ theme: "dark" });
    });

    const secondStore = createStore("prefs", {
      namespace: "test",
      initial: { theme: "light" },
      persist: { enabled: true, adapter }
    });

    await secondStore.ready();
    expect(secondStore.getState()).toEqual({ theme: "dark" });
  });

  it("supports simple schema migration", async () => {
    const adapter = createIndexedDBStorageAdapter<{ count: number }>({
      dbName: createDbName("migration")
    });

    await adapter.set("test:migrated", {
      state: { count: 2 },
      version: 1,
      updatedAt: Date.now()
    });

    const store = createStore("migrated", {
      namespace: "test",
      initial: { count: 0 },
      persist: {
        enabled: true,
        adapter,
        version: 2,
        migrate: (state) => {
          const snapshot = state as { count: number };
          return { count: snapshot.count + 1 };
        }
      }
    });

    await store.ready();

    expect(store.getState()).toEqual({ count: 3 });

    await vi.waitFor(async () => {
      const saved = await adapter.get("test:migrated");
      expect(saved?.version).toBe(2);
      expect(saved?.state).toEqual({ count: 3 });
    });
  });

  it("recovers from storage errors without clobbering initial state", async () => {
    const onError = vi.fn();
    const adapter: StorageAdapter<{ count: number }> = {
      kind: "custom",
      async get() {
        throw new Error("boom");
      },
      async set() {
        return undefined;
      }
    };

    const store = createStore("safe", {
      initial: { count: 1 },
      persist: { enabled: true, adapter },
      onError
    });

    await store.ready();

    expect(store.getState()).toEqual({ count: 1 });
    expect(onError).toHaveBeenCalledWith(expect.any(Error), "hydrate");
    expect(store.getMeta().error).toBe("boom");
  });

  it("keeps current state when no migration is provided for mismatched versions", () => {
    const result = hydratePersistedState(
      { count: 0 },
      {
        state: { count: 5 },
        version: 2,
        updatedAt: Date.now()
      },
      3
    );

    expect(result).toEqual({
      state: { count: 0 },
      fromStorage: false,
      migrated: false,
      shouldPersist: false
    });
  });
});
