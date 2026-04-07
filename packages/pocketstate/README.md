# PocketState

Local-first state for modern web apps.

PocketState is a framework-agnostic TypeScript library for browser state that should survive refreshes, sync across tabs, and keep undo/redo history without adding a backend or locking you into React.

## Install

```bash
npm install pocketstate
```

## Example

```ts
import { createStore } from "pocketstate";

const tasks = createStore("tasks", {
  initial: { items: [] as string[] },
  persist: true,
  syncTabs: true,
  history: true
});

tasks.action("addTask", (state, text: string) => {
  state.items.push(text);
});

await tasks.ready();
tasks.run("addTask", "Ship PocketState");
```

See the repository root `README.md` for architecture, the demo app, and roadmap notes.
