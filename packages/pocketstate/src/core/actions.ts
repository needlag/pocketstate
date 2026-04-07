import type { ActionHandler } from "../types/public";

export class ActionRegistry<T> {
  private readonly actions = new Map<string, ActionHandler<T>>();

  register<TArgs extends unknown[]>(
    name: string,
    handler: ActionHandler<T, TArgs>
  ): void {
    if (this.actions.has(name)) {
      throw new Error(`PocketState action "${name}" is already registered.`);
    }

    this.actions.set(name, handler as ActionHandler<T>);
  }

  get(name: string): ActionHandler<T> | undefined {
    return this.actions.get(name);
  }

  clear(): void {
    this.actions.clear();
  }
}
