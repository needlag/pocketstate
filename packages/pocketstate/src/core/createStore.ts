import type { CreateStoreOptions, Store } from "../types/public";
import { normalizeStoreOptions, PocketStateStore } from "./store";

export function createStore<T>(
  name: string,
  options: CreateStoreOptions<T>
): Store<T> {
  return new PocketStateStore(name, normalizeStoreOptions(name, options));
}
