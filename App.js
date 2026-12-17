// app.js - Focus List with History
// Two arrays hold ALL data:
//   tasks   = current tasks        { id, text, done, doneAt }
//   history = finished/removed     { id, text, status: "done" | "deleted", doneAt, endedAt }
// Events change the arrays -> save() writes both to localStorage -> render() redraws.

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text; // textContent: user text can't inject HTML
  return n;
}

// ---------- Storage ----------
function load(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    if (!Array.isArray(d)) return [];
    return d.filter((t) => t && typeof t.id === "number" && typeof t.text === "string");
  } catch (e) { return []; } // corrupted data -> start empty
}
function save() {
  try {
    localStorage.setItem("tasks", JSON.stringify(tasks));
    localStorage.setItem("history", JSON.stringify(history));
  } catch (e) { /* storage full or blocked: app still works */ }
}

let tasks = load("tasks").map((t) => ({ id: t.id, text: t.text, done: Boolean(t.done), doneAt: t.doneAt || null }));
let history = load("history").filter((h) => h.status === "done" || h.status === "deleted");
let filter = "all", view = "tasks";

const EMPTY = { all: "No tasks yet. Add your first one above.", active: "Nothing left to do.", done: "No completed tasks yet." };

// ---------- Helpers ----------
function moveToHistory(task, status) {
  history.unshift({ id: task.id, text: task.text, status: status, doneAt: task.doneAt || null, endedAt: Date.now() });
}
const dayKey = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
function dayLabel(k) {
  const diff = Math.round((dayKey(Date.now()) - k) / 864e5);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return new Date(k).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
const timeOf = (ts) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const whenOf = (h) => (h.status === "done" && h.doneAt) || h.endedAt;

// ---------- Render: tasks ----------
function taskItem(t) {
  const li = el("li", t.done ? "task done" : "task");
  li.dataset.id = t.id;
  const label = el("label", "check");
  const box = el("input"); box.type = "checkbox"; box.checked = t.done; box.dataset.action = "toggle";
  label.append(box, el("span", "text", t.text));
  const del = el("button", "icon-btn x danger", "\u00d7");
  del.type = "button"; del.dataset.action = "delete";
  del.setAttribute("aria-label", "Delete task: " + t.text);
  li.append(label, del);
  return li;
}

function renderTasks() {
  const visible = tasks.filter((t) => filter === "all" || (filter === "done" ? t.done : !t.done));
  $("list").textContent = "";
  visible.forEach((t) => $("list").append(taskItem(t)));

  const total = tasks.length, doneN = tasks.filter((t) => t.done).length, left = total - doneN;
  const pct = total ? Math.round((doneN / total) * 100) : 0;
  $("count").textContent = total && !left ? "All done" : left + " left";
  $("pct").textContent = pct + "%";
  $("arc").style.strokeDashoffset = 100 - pct;
  $("ring").setAttribute("aria-label", pct + "% complete");
  $("archive").disabled = doneN === 0;
  $("empty").hidden = visible.length > 0;
  $("empty").textContent = total ? EMPTY[filter] : EMPTY.all;
  document.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.filter === filter));
}

// ---------- Render: history ----------
function renderChart() {
  const stamps = tasks.filter((t) => t.done && t.doneAt).map((t) => t.doneAt)
    .concat(history.filter((h) => h.status === "done").map(whenOf));
  const today = dayKey(Date.now()), days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); days.push(d.getTime()); }
  const counts = days.map((k) => stamps.filter((s) => dayKey(s) === k).length);
  const max = Math.max(1, ...counts);
  $("chart").textContent = "";
  days.forEach((k, i) => {
    const bar = el("div", counts[i] ? "bar" : "bar zero");
    const fill = el("i"); fill.style.height = Math.round((counts[i] / max) * 70) + "%";
    bar.append(el("b", "", counts[i]), fill, el("span", "", new Date(k).toLocaleDateString(undefined, { weekday: "short" })));
    $("chart").append(bar);
  });
}

function historyItem(h) {
  const li = el("li", "hist"); li.dataset.id = h.id;
  const info = el("div", "info");
  const meta = el("small", "", timeOf(whenOf(h)));
  const tag = el("span", h.status === "done" ? "tag" : "tag deleted", h.status === "done" ? "Completed" : "Deleted");
  info.append(el("span", "text", h.text), tag, meta);
  const restore = el("button", "icon-btn", "Restore"); restore.type = "button"; restore.dataset.action = "restore";
  const gone = el("button", "icon-btn x danger", "\u00d7"); gone.type = "button"; gone.dataset.action = "remove";
  gone.setAttribute("aria-label", "Remove from history forever: " + h.text);
  li.append(info, restore, gone);
  return li;
}

function renderHistory() {
  renderChart();
  const sorted = history.slice().sort((a, b) => whenOf(b) - whenOf(a));
  const groups = new Map();
  sorted.forEach((h) => { const k = dayKey(whenOf(h)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h); });
  $("histList").textContent = "";
  groups.forEach((items, k) => {
    const g = el("div", "group"); g.append(el("h3", "", dayLabel(k)));
    const ul = el("ul", "list"); items.forEach((h) => ul.append(historyItem(h)));
    g.append(ul); $("histList").append(g);
  });
  const doneN = history.filter((h) => h.status === "done").length;
  $("histInfo").textContent = doneN + " completed, " + (history.length - doneN) + " deleted";
  $("wipe").disabled = history.length === 0;
  $("histEmpty").hidden = history.length > 0;
}

function render() {
  $("badge").textContent = history.length;
  $("tasksView").hidden = view !== "tasks";
  $("historyView").hidden = view !== "history";
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  renderTasks();
  if (view === "history") renderHistory();
}

// ---------- Events ----------
$("form").addEventListener("submit", (e) => {
  e.preventDefault(); // handles Add click AND Enter key
  const text = $("text").value.trim();
  if (!text) { $("error").textContent = "Type a task first."; $("text").focus(); return; }
  tasks.push({ id: Date.now(), text: text, done: false, doneAt: null });
  $("text").value = ""; $("error").textContent = "";
  save(); render(); $("text").focus();
});
$("text").addEventListener("input", () => { $("error").textContent = ""; });

// Event delegation on the task list: delete moves the task to history (not gone forever)
$("list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action='delete']");
  if (!btn) return;
  const id = Number(btn.closest("li").dataset.id);
  const task = tasks.find((t) => t.id === id);
  if (task) moveToHistory(task, "deleted");
  tasks = tasks.filter((t) => t.id !== id);
  save(); render();
});
$("list").addEventListener("change", (e) => {
  if (e.target.dataset.action !== "toggle") return;
  const id = Number(e.target.closest("li").dataset.id);
  tasks.forEach((t) => { if (t.id === id) { t.done = e.target.checked; t.doneAt = t.done ? Date.now() : null; } });
  save(); render();
});

// Archive: completed tasks leave the list but are kept in history
$("archive").addEventListener("click", () => {
  tasks.filter((t) => t.done).forEach((t) => moveToHistory(t, "done"));
  tasks = tasks.filter((t) => !t.done);
  save(); render();
});

// History actions
$("histList").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const id = Number(btn.closest("li").dataset.id);
  const item = history.find((h) => h.id === id);
  if (!item) return;
  if (btn.dataset.action === "restore") tasks.push({ id: item.id, text: item.text, done: false, doneAt: null });
  history = history.filter((h) => h.id !== id); // restore and remove both leave history
  save(); render();
});
$("wipe").addEventListener("click", () => {
  if (history.length && confirm("Permanently delete all history?")) { history = []; save(); render(); }
});

document.querySelector(".filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-filter]");
  if (b) { filter = b.dataset.filter; render(); }
});
document.querySelector(".tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-view]");
  if (b) { view = b.dataset.view; render(); }
});

render();