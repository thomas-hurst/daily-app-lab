const byId = id => document.getElementById(id);
const key = "paperkeep:board:v1";
const colors = ["butter", "peach", "mint", "sky"];
const editor = byId("body");
const board = byId("board");
const notice = byId("notice");
const swatches = document.querySelectorAll(".colors button");
const dialog = document.querySelector("dialog");
const promptField = byId("plan-prompt");
const reply = byId("plan-reply");
const copyStatus = byId("copy-status");
let notes = [];
let color = colors[0];
let editing = null;
let inTrash = false;
let storageReady = true;

function readBoard(source) {
  const data = JSON.parse(source);
  const seen = new Set();
  if (!Array.isArray(data)) throw new Error("Invalid board");
  return data.map(note => {
    if (!note || typeof note.id !== "string" || !note.id || seen.has(note.id) ||
        !colors.includes(note.color) || typeof note.list !== "boolean" ||
        typeof note.trashed !== "boolean" || typeof note.text !== "string" ||
        !note.text.trim() || !Array.isArray(note.done) ||
        !note.done.every(value => typeof value === "boolean")) {
      throw new Error("Invalid note");
    }
    seen.add(note.id);
    return note;
  });
}

try {
  notes = readBoard(localStorage.getItem(key) || "[]");
} catch {
  storageReady = false;
  notice.textContent = "Local storage is unavailable. Export a backup to keep your changes.";
}

function commit(message = "") {
  notice.textContent = message;
  try {
    if (!storageReady) throw new Error("Preserve unreadable storage");
    localStorage.setItem(key, JSON.stringify(notes));
  } catch {
    notice.textContent = "Changes are in this tab only. Export a backup before leaving.";
  }
}

function chooseColor(next) {
  color = next;
  byId("composer").className = "paper " + color;
  for (const swatch of swatches) {
    swatch.setAttribute("aria-pressed", String(swatch.classList.contains(color)));
  }
}

function edit(note) {
  editing = note?.id || null;
  editor.value = note?.text || "";
  byId("list").checked = note?.list || false;
  byId("add").textContent = note ? "Save changes" : "+ Add note";
  byId("cancel").hidden = !note;
  if (note) chooseColor(note.color);
  updateHint();
  editor.focus();
}

function updateHint() {
  editor.placeholder = byId("list").checked ? "One item per line…" : "Jot something down…";
}

function saveNote() {
  const text = editor.value.trim();
  if (!text) {
    notice.textContent = "Write a note first.";
    editor.focus();
    return;
  }
  const previous = notes.find(note => note.id === editing);
  const previousLines = previous?.text.split("\n") || [];
  const done = text.split("\n").map((line, index) =>
    line === previousLines[index] && previous.done[index] === true);
  const note = {
    id: editing || crypto.randomUUID(),
    color, text, done, list: byId("list").checked, trashed: false
  };
  notes = [note, ...notes.filter(row => row.id !== editing)];
  inTrash = false;
  byId("search").value = "";
  commit();
  edit(null);
  render();
}

function action(text, handler) {
  const button = document.createElement("button");
  button.textContent = text;
  button.addEventListener("click", handler);
  return button;
}

function card(note, index) {
  const article = document.createElement("article");
  article.className = "paper " + note.color;
  if (note.list) {
    note.text.split("\n").forEach((line, index) => {
      if (!line.trim()) return;
      const label = document.createElement("label");
      label.className = "item";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = Boolean(note.done[index]);
      check.disabled = note.trashed;
      check.onchange = () => {
        note.done[index] = check.checked;
        commit();
      };
      const caption = document.createElement("span");
      caption.textContent = line;
      label.append(check, caption);
      article.append(label);
    });
  } else {
    const text = document.createElement("p");
    text.className = "text";
    text.textContent = note.text;
    article.append(text);
  }
  const actions = document.createElement("div");
  actions.className = "actions";
  if (!note.trashed) actions.append(action("Edit", () => edit(note)));
  actions.append(action(note.trashed ? "Restore" : "Move to trash", () => {
    note.trashed = !note.trashed;
    if (note.id === editing) edit(null);
    commit(note.trashed ? "Moved to trash. You can restore it anytime." : "Restored to notes.");
    render();
  }));
  if (!note.trashed) {
    const plan = action("Plan with ChatGPT", () => openPlan(note));
    plan.className = "plan-action";
    plan.setAttribute("aria-haspopup", "dialog");
    if (index === 0) plan.dataset.testid = "plan-note";
    actions.append(plan);
  } else {
    actions.append(action("Delete", () => {
      if (!confirm("Permanently delete this note from this browser?")) return;
      notes = notes.filter(item => item.id !== note.id);
      commit("Note deleted.");
      render();
    }));
  }
  article.append(actions);
  return article;
}

function render() {
  const query = byId("search").value.trim().toLowerCase();
  const rows = notes.filter(note => note.trashed === inTrash && note.text.toLowerCase().includes(query));
  byId("count").textContent = inTrash ? "Trash (" + rows.length + ")" :
    rows.length + (rows.length === 1 ? " note" : " notes");
  byId("trash").textContent = inTrash ? "Back to notes" : "Trash";
  byId("empty").textContent = rows.length ? "" : query ? "No matching notes." :
    inTrash ? "Trash is empty." : "";
  board.replaceChildren(...rows.map(card));
}

for (const swatch of swatches) swatch.onclick = () => chooseColor(swatch.className);
byId("list").onchange = updateHint;
byId("add").onclick = saveNote;
byId("cancel").onclick = () => edit(null);
editor.onkeydown = event => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    saveNote();
  }
};
byId("search").oninput = render;
byId("trash").onclick = () => {
  inTrash = !inTrash;
  byId("search").value = "";
  render();
};
function openPanel(name) {
  byId("backup-panel").hidden = name !== "backup";
  byId("plan-panel").hidden = name !== "plan";
  dialog.setAttribute("aria-labelledby", name + "-title");
  dialog.showModal();
  dialog.scrollTop = 0;
}

function openPlan(note) {
  const source = note.list ? note.text.split("\n").map((line, index) =>
    line.trim() ? "- [" + (note.done[index] ? "x" : " ") + "] " + line : ""
  ).join("\n") : note.text;
  promptField.value = "Turn this note into a short, practical checklist. Use one task per line, "
    + "keep completed tasks marked [x], and omit the introduction.\n\n" + source;
  byId("plan-copy").disabled = false;
  reply.value = "";
  copyStatus.textContent = "";
  previewTasks();
  openPanel("plan");
}

byId("plan-copy").onclick = async () => {
  const text = promptField.value;
  try {
    await navigator.clipboard.writeText(text);
    if (promptField.value === text) copyStatus.textContent = "Prompt copied.";
  } catch {
    if (promptField.value !== text) return;
    promptField.select();
    copyStatus.textContent = "Prompt selected. Use your device’s Copy command.";
  }
};
promptField.oninput = () => {
  copyStatus.textContent = "";
  byId("plan-copy").disabled = !promptField.value.trim();
};

function parseTasks() {
  const tasks = [];
  reply.value.split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || /^(?:#{1,6}\s|```)/.test(trimmed)) return;
    const item = trimmed.replace(/^(?:[-*+•–—]|\d+[.)])(?:\s+|$)/, "");
    const text = item.replace(/^\[[ xX]\]\s*/, "").trim();
    if (text) tasks.push({ index, text, done: /^\[[xX]\]/.test(item) });
  });
  return tasks;
}

function previewTasks() {
  const tasks = parseTasks();
  byId("plan-add").disabled = !tasks.length;
  byId("plan-preview").hidden = !tasks.length;
  byId("task-total").textContent = tasks.length + (tasks.length === 1 ? " task" : " tasks");
  byId("tasks").replaceChildren(...tasks.map(task => {
    const row = document.createElement("label");
    row.className = "item";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = task.done;
    check.onchange = () => {
      const lines = reply.value.split("\n");
      lines[task.index] = (check.checked ? "- [x] " : "- [ ] ") + task.text;
      reply.value = lines.join("\n");
    };
    const caption = document.createElement("span");
    caption.textContent = task.text;
    row.append(check, caption);
    return row;
  }));
}

reply.oninput = previewTasks;
byId("plan-add").onclick = () => {
  const tasks = parseTasks();
  if (!tasks.length) return;
  notes.unshift({
    id: crypto.randomUUID(), color: "mint", list: true, trashed: false,
    text: tasks.map(task => task.text).join("\n"), done: tasks.map(task => task.done)
  });
  byId("search").value = "";
  commit("New checklist added.");
  dialog.close();
  render();
  board.querySelector("input").focus();
};
byId("plan-close").onclick = () => dialog.close();
dialog.onclose = () => {
  if (dialog.open) return;
  promptField.value = "";
  reply.value = "";
  byId("tasks").replaceChildren();
};
byId("files").onclick = () => openPanel("backup");
byId("close").onclick = () => dialog.close();
byId("download").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(notes, null, 2)], { type: "application/json" }));
  link.download = "paperkeep-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  dialog.close();
};
byId("open").onclick = () => byId("file").click();
byId("file").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const incoming = readBoard(await file.text());
    const known = new Set(notes.map(note => note.id));
    const added = incoming.filter(note => !known.has(note.id));
    notes = [...added, ...notes];
    commit(added.length + (added.length === 1 ? " note imported." : " notes imported."));
    byId("search").value = "";
    inTrash = false;
    render();
  } catch {
    notice.textContent = "Choose a valid Paperkeep JSON backup. Your board is unchanged.";
  } finally {
    dialog.close();
    event.target.value = "";
  }
};
render();
