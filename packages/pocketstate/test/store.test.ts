import { describe, expect, it, vi } from "vitest";
import { createStore } from "../src/index";

describe("createStore", () => {
  it("applies default config and notifies subscribers on updates", async () => {
    const store = createStore("counter", {
      initial: { count: 0 }
    });

    await store.ready();

    expect(store.getMeta()).toMatchObject({
      hydrated: true,
      persistEnabled: false,
      syncEnabled: false,
      historyEnabled: false,
      storageMode: "disabled"
    });

    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.setState((draft) => {
      draft.count += 1;
    });

    expect(store.getState()).toEqual({ count: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(
      { count: 1 },
      expect.objectContaining({ revision: 1, lastSource: "local" })
    );

    unsubscribe();
    store.destroy();
  });

  it("supports value-based updates", async () => {
    const store = createStore("value-update", {
      initial: { count: 0 }
    });

    await store.ready();
    store.setState({ count: 4 });

    expect(store.getState().count).toBe(4);
  });

  it("registers and runs named actions", async () => {
    const store = createStore("tasks", {
      initial: { items: [] as string[] }
    });

    store.action("add", (state, item: string) => {
      state.items.push(item);
    });

    await store.ready();
    store.run("add", "ship");

    expect(store.getState()).toEqual({ items: ["ship"] });
  });

  it("throws on duplicate or missing actions", () => {
    const store = createStore("actions", {
      initial: { count: 0 }
    });

    store.action("increment", (state) => {
      state.count += 1;
    });

    expect(() =>
      store.action("increment", (state) => {
        state.count += 1;
      })
    ).toThrow('PocketState action "increment" is already registered.');

    expect(() => store.run("missing")).toThrow(
      'PocketState action "missing" is not registered.'
    );
  });
});
