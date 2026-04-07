import { createStore } from "pocketstate";

export type TaskFilter = "all" | "open" | "done";

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

export interface TaskState {
  items: TaskItem[];
  filter: TaskFilter;
}

export const taskStore = createStore<TaskState>("tasks", {
  namespace: "demo",
  initial: {
    items: [] as TaskItem[],
    filter: "all" as TaskFilter
  },
  persist: {
    enabled: true,
    version: 1
  },
  syncTabs: true,
  history: {
    enabled: true,
    limit: 40
  }
});

taskStore.action("addTask", (state, text: string) => {
  const trimmed = text.trim();

  if (!trimmed) {
    return;
  }

  state.items.unshift({
    id: crypto.randomUUID(),
    text: trimmed,
    done: false,
    createdAt: Date.now()
  });
});

taskStore.action("toggleTask", (state, id: string) => {
  const task = state.items.find((item) => item.id === id);
  if (task) {
    task.done = !task.done;
  }
});

taskStore.action("deleteTask", (state, id: string) => {
  state.items = state.items.filter((item) => item.id !== id);
});

taskStore.action("setFilter", (state, filter: TaskFilter) => {
  state.filter = filter;
});

taskStore.action("clearCompleted", (state) => {
  state.items = state.items.filter((item) => !item.done);
});

export function getVisibleTasks(state: TaskState): TaskItem[] {
  if (state.filter === "open") {
    return state.items.filter((item) => !item.done);
  }

  if (state.filter === "done") {
    return state.items.filter((item) => item.done);
  }

  return state.items;
}
