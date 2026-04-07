import type { StoreListener, StoreMeta } from "../types/public";

export class SubscriptionHub<T> {
  private readonly listeners = new Set<StoreListener<T>>();

  subscribe(listener: StoreListener<T>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  notify(
    state: T,
    meta: StoreMeta<T>,
    onError: (error: unknown) => void
  ): void {
    for (const listener of this.listeners) {
      try {
        listener(state, meta);
      } catch (error) {
        onError(error);
      }
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
