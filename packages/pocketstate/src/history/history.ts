import { deepClone } from "../utils/deepClone";
import { stableEqual } from "../utils/stableEqual";

export class HistoryController<T> {
  private readonly past: T[] = [];
  private readonly future: T[] = [];

  constructor(private readonly limit: number) {}

  record(previous: T, next: T): void {
    if (stableEqual(previous, next)) {
      return;
    }

    this.past.push(deepClone(previous));

    if (this.past.length > this.limit) {
      this.past.shift();
    }

    this.future.length = 0;
  }

  undo(current: T): T | undefined {
    const previous = this.past.pop();
    if (previous === undefined) {
      return undefined;
    }

    this.future.push(deepClone(current));
    return deepClone(previous);
  }

  redo(current: T): T | undefined {
    const next = this.future.pop();
    if (next === undefined) {
      return undefined;
    }

    this.past.push(deepClone(current));

    if (this.past.length > this.limit) {
      this.past.shift();
    }

    return deepClone(next);
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  clear(): void {
    this.past.length = 0;
    this.future.length = 0;
  }
}
