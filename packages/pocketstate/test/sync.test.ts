import { describe, expect, it, vi } from "vitest";
import { createStore } from "../src/index";
import { EventDeduper } from "../src/sync/events";
import type { SyncMessage, SyncTransport } from "../src/types/public";

function createMockBus<T>() {
  const listeners = new Set<(message: SyncMessage<T>) => void>();
  let postCount = 0;

  return {
    createTransport(): SyncTransport<T> {
      return {
        kind: "mock",
        post(message) {
          postCount += 1;
          for (const listener of listeners) {
            listener(message);
          }
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        close() {
          return undefined;
        }
      };
    },
    postCount() {
      return postCount;
    }
  };
}

describe("sync", () => {
  it("syncs changes across stores without rebroadcasting remote updates", async () => {
    const bus = createMockBus<{ count: number }>();

    const left = createStore("shared", {
      initial: { count: 0 },
      namespace: "sync-test",
      syncTabs: {
        enabled: true,
        transport: bus.createTransport()
      }
    });

    const right = createStore("shared", {
      initial: { count: 0 },
      namespace: "sync-test",
      syncTabs: {
        enabled: true,
        transport: bus.createTransport()
      }
    });

    await Promise.all([left.ready(), right.ready()]);

    left.setState((draft) => {
      draft.count = 3;
    });

    await vi.waitFor(() => {
      expect(right.getState()).toEqual({ count: 3 });
    });

    expect(bus.postCount()).toBe(1);
  });

  it("deduplicates repeated sync event ids", () => {
    const deduper = new EventDeduper(2);

    expect(deduper.remember("evt-1")).toBe(true);
    expect(deduper.remember("evt-1")).toBe(false);
    expect(deduper.remember("evt-2")).toBe(true);
    expect(deduper.remember("evt-3")).toBe(true);
    expect(deduper.remember("evt-1")).toBe(true);
  });
});
