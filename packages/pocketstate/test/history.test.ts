import { describe, expect, it } from "vitest";
import { createStore } from "../src/index";

describe("history", () => {
  it("supports undo and redo", async () => {
    const store = createStore("history-demo", {
      initial: { count: 0 },
      history: true
    });

    await store.ready();

    store.setState((draft) => {
      draft.count = 1;
    });
    store.setState((draft) => {
      draft.count = 2;
    });

    expect(store.undo()).toBe(true);
    expect(store.getState().count).toBe(1);
    expect(store.redo()).toBe(true);
    expect(store.getState().count).toBe(2);
  });

  it("respects the history size limit", async () => {
    const store = createStore("history-limit", {
      initial: { count: 0 },
      history: {
        enabled: true,
        limit: 2
      }
    });

    await store.ready();

    store.setState((draft) => {
      draft.count = 1;
    });
    store.setState((draft) => {
      draft.count = 2;
    });
    store.setState((draft) => {
      draft.count = 3;
    });

    expect(store.undo()).toBe(true);
    expect(store.getState().count).toBe(2);
    expect(store.undo()).toBe(true);
    expect(store.getState().count).toBe(1);
    expect(store.undo()).toBe(false);
  });

  it("does not record redundant snapshots", async () => {
    const store = createStore("history-dedupe", {
      initial: { count: 0 },
      history: true
    });

    await store.ready();

    store.setState((draft) => {
      draft.count = 0;
    });

    expect(store.undo()).toBe(false);
  });
});
