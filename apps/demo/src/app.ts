import { getVisibleTasks, taskStore, type TaskFilter, type TaskState } from "./pocketstate-demo";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit"
  }).format(timestamp);
}

function filterButton(filter: TaskFilter, active: TaskFilter): string {
  const pressed = filter === active;
  return `
    <button
      class="filter-chip ${pressed ? "filter-chip--active" : ""}"
      data-filter="${filter}"
      aria-pressed="${pressed}"
      type="button"
    >
      ${filter}
    </button>
  `;
}

function renderTaskList(state: TaskState): string {
  const visibleTasks = getVisibleTasks(state);

  if (visibleTasks.length === 0) {
    return `
      <div class="empty-state">
        <h3>No tasks in this view</h3>
        <p>Try adding one above, switching filters, or reopening the app after a refresh.</p>
      </div>
    `;
  }

  return `
    <ul class="task-list">
      ${visibleTasks
        .map(
          (task) => `
            <li class="task-row ${task.done ? "task-row--done" : ""}">
              <label class="task-check">
                <input
                  type="checkbox"
                  data-toggle-id="${task.id}"
                  ${task.done ? "checked" : ""}
                />
                <span></span>
              </label>
              <div class="task-body">
                <span class="task-text">${escapeHtml(task.text)}</span>
                <span class="task-meta">Created ${formatTime(task.createdAt)}</span>
              </div>
              <button class="ghost-button" data-delete-id="${task.id}" type="button">
                Delete
              </button>
            </li>
          `
        )
        .join("")}
    </ul>
  `;
}

function render(root: HTMLElement, draftValue: string): void {
  const state = taskStore.getState();
  const meta = taskStore.getMeta();
  const total = state.items.length;
  const completed = state.items.filter((item) => item.done).length;
  const visible = getVisibleTasks(state).length;
  const onlineStatus = navigator.onLine ? "Online" : "Offline";

  root.innerHTML = `
    <main class="shell">
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">Local-first state for modern web apps</p>
          <h1>PocketState Tasks</h1>
          <p class="lede">
            This demo persists task state to IndexedDB, syncs changes across tabs, and keeps undo/redo history in memory.
          </p>
        </div>
        <div class="hero-panel">
          <div class="badge-row">
            <span class="badge">${meta.hydrated ? "Hydrated" : "Hydrating..."}</span>
            <span class="badge">${meta.syncEnabled ? "Cross-tab sync on" : "Cross-tab sync unavailable"}</span>
            <span class="badge">${onlineStatus}</span>
          </div>
          <dl class="stats-grid">
            <div>
              <dt>Store</dt>
              <dd>${meta.name}</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>${meta.storageMode}</dd>
            </div>
            <div>
              <dt>Tab</dt>
              <dd>${meta.instanceId.slice(0, 10)}</dd>
            </div>
            <div>
              <dt>Revision</dt>
              <dd>${meta.revision}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section class="workspace">
        <form id="task-form" class="composer">
          <label class="composer-label" for="task-input">New task</label>
          <div class="composer-row">
            <input
              id="task-input"
              name="task"
              type="text"
              value="${escapeHtml(draftValue)}"
              placeholder="Add a task, refresh, then open another tab."
              autocomplete="off"
            />
            <button class="primary-button" type="submit">Add task</button>
          </div>
        </form>

        <div class="toolbar">
          <div class="filter-row">
            ${filterButton("all", state.filter)}
            ${filterButton("open", state.filter)}
            ${filterButton("done", state.filter)}
          </div>
          <div class="action-row">
            <button class="ghost-button" id="undo-button" type="button" ${meta.canUndo ? "" : "disabled"}>
              Undo
            </button>
            <button class="ghost-button" id="redo-button" type="button" ${meta.canRedo ? "" : "disabled"}>
              Redo
            </button>
            <button class="ghost-button" id="clear-button" type="button" ${completed ? "" : "disabled"}>
              Clear completed
            </button>
          </div>
        </div>

        <div class="summary-strip">
          <span>${total} total</span>
          <span>${visible} visible</span>
          <span>${completed} completed</span>
          <span>Last update: ${meta.lastSource}</span>
        </div>

        ${renderTaskList(state)}
      </section>

      <section class="insights">
        <article class="card">
          <h2>What this proves</h2>
          <ul class="bullet-list">
            <li>Refresh the page and your tasks remain.</li>
            <li>Open a second tab and changes mirror almost immediately.</li>
            <li>Use undo and redo to walk local task history.</li>
            <li>After the first load, the service worker keeps the demo available offline.</li>
          </ul>
        </article>
        <article class="card">
          <h2>How to test it</h2>
          <ol class="bullet-list ordered">
            <li>Add a few tasks, refresh, and confirm they rehydrate automatically.</li>
            <li>Open the demo in a second tab and toggle or delete a task in either tab.</li>
            <li>Use your browser devtools to switch the network offline after the app has loaded once.</li>
            <li>Click undo and redo to confirm history stays intuitive after normal edits.</li>
          </ol>
        </article>
      </section>
    </main>
  `;
}

export function mountApp(root: HTMLElement): void {
  let draftValue = "";
  const update = () => render(root, draftValue);

  taskStore.subscribe(update);
  window.addEventListener("online", update);
  window.addEventListener("offline", update);

  render(root, draftValue);
  void taskStore.ready().then(update);

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.id !== "task-input") {
      return;
    }

    draftValue = target.value;
  });

  root.addEventListener("submit", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLFormElement) || target.id !== "task-form") {
      return;
    }

    event.preventDefault();
    const draft = new FormData(target).get("task");
    const nextDraft = String(draft ?? "");

    if (!nextDraft.trim()) {
      return;
    }

    draftValue = "";
    taskStore.run("addTask", nextDraft);
  });

  root.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const button = target.closest("button");
    if (!(button instanceof HTMLButtonElement)) {
      return;
    }

    if (button.dataset.filter) {
      taskStore.run("setFilter", button.dataset.filter as TaskFilter);
      return;
    }

    if (button.dataset.deleteId) {
      taskStore.run("deleteTask", button.dataset.deleteId);
      return;
    }

    if (button.id === "undo-button") {
      taskStore.undo();
      return;
    }

    if (button.id === "redo-button") {
      taskStore.redo();
      return;
    }

    if (button.id === "clear-button") {
      taskStore.run("clearCompleted");
    }
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement) ||
      target.type !== "checkbox" ||
      !target.dataset.toggleId
    ) {
      return;
    }

    taskStore.run("toggleTask", target.dataset.toggleId);
  });
}
