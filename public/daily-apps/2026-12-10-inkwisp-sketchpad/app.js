"use strict";

const byId = id => document.getElementById(id);
const sheet = byId("sheet");
const ctx = sheet.getContext("2d", { alpha: false });
function makeSurface() {
  const canvas = document.createElement("canvas");
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  return canvas.getContext("2d");
}
const preview = makeSurface();
const key = "inkwisp:2026-12-10:v1";
const palette = {
  Ink: "#202d39", Violet: "#6846ce", Sky: "#3087de", Lagoon: "#06897c",
  Moss: "#68933c", Lime: "#b7df43", Sun: "#ffce38", Orange: "#ed8028",
  Vermilion: "#e94b36", Rose: "#e35992", Cocoa: "#906249"
};
const sizes = { pen: 9, brush: 28, marker: 58, eraser: 46 };
const dialog = document.querySelector("dialog");
let tool = "pen";
let color = palette.Ink;
const initialLayer = () => ({ id: "base", name: "Layer 1", visible: true, opacity: 100, count: 0 });
let layers = [initialLayer()];
let selected = "base";
let past = [];
let future = [];
let storageReadable = true;
let active = null;
let owner = null;
let frame;
let cursor = [720, 540];

function useTool(name) {
  tool = name;
  for (const button of document.querySelectorAll("[data-tool]")) {
    const selected = button.dataset.tool === tool;
    button.setAttribute("aria-pressed", selected);
    const sample = button.querySelector("canvas").getContext("2d");
    sample.clearRect(0, 0, 144, 48);
    sample.strokeStyle = selected ? "#d2f39c" : "#273733";
    sample.lineCap = "round";
    sample.lineWidth = { pen: 4, brush: 13, marker: 23, eraser: 12 }[button.dataset.tool];
    sample.globalAlpha = button.dataset.tool === "marker" ? .6 : 1;
    sample.setLineDash(button.dataset.tool === "eraser" ? [11, 20] : []);
    sample.beginPath();
    sample.moveTo(16, 32);
    sample.bezierCurveTo(56, -20, 76, 70, 126, 15);
    sample.stroke();
  }
  byId("size").value = sizes[tool];
  byId("width").value = sizes[tool] + " px";
}

function useColor(hex) {
  color = hex;
  byId("color").value = color;
  for (const swatch of document.querySelectorAll("[data-ink]")) {
    swatch.setAttribute("aria-pressed", swatch.dataset.ink === color);
  }
  byId("color").parentElement.classList.toggle("active", !Object.values(palette).includes(color));
  if (tool === "eraser") useTool("pen");
}

for (const [name, ink] of Object.entries(palette)) {
  const swatch = document.createElement("button");
  swatch.setAttribute("aria-label", name);
  swatch.title = name;
  swatch.style.backgroundColor = ink;
  swatch.dataset.ink = ink;
  swatch.onclick = () => useColor(ink);
  byId("palette").insertBefore(swatch, byId("color").parentElement);
}
for (const button of document.querySelectorAll("[data-tool]")) {
  button.onclick = () => useTool(button.dataset.tool);
}
byId("color").oninput = event => useColor(event.target.value);
byId("size").oninput = event => {
  sizes[tool] = Number(event.target.value);
  byId("width").value = sizes[tool] + " px";
};

function paint(ctx, stroke) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  if (stroke.tool === "eraser") ctx.globalCompositeOperation = "destination-out";
  ctx.strokeStyle = ctx.fillStyle = stroke.color;
  ctx.globalAlpha = stroke.tool === "marker" ? .42 : 1;
  const points = stroke.points;
  ctx.lineWidth = stroke.width;
  ctx.beginPath();
  if (points.length === 2) {
    ctx.arc(points[0], points[1], stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length - 2; i += 2) {
      ctx.quadraticCurveTo(points[i], points[i + 1], (points[i] + points[i + 2]) / 2,
        (points[i + 1] + points[i + 3]) / 2);
    }
    ctx.lineTo(points.at(-2), points.at(-1));
    ctx.stroke();
  }
  ctx.restore();
}

function current() {
  return layers.find(item => item.id === selected);
}

function composite() {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  for (const item of layers) {
    const image = active && selected === item.id ? preview : item.image;
    if (!item.visible || !image) continue;
    ctx.globalAlpha = item.opacity / 100;
    ctx.drawImage(image.canvas, 0, 0);
  }
  ctx.globalAlpha = 1;
}

function update() {
  const count = layers.reduce((sum, item) => sum + item.count, 0);
  byId("count").textContent = count + (count === 1 ? " stroke" : " strokes");
  byId("clear").disabled = !count;
  byId("undo").disabled = !past.length;
  byId("redo").disabled = !future.length;
  byId("layer-count").textContent = layers.length === 1 ? "1 layer" : layers.length + " layers";
  byId("layer-name").value = current().name;
  byId("layer-opacity").value = current().opacity;
  byId("opacity-label").value = current().opacity + "%";
  byId("layer-up").disabled = layers.at(-1).id === selected;
  byId("layer-down").disabled = layers[0].id === selected;
  byId("layer-delete").disabled = layers.length === 1;
  const stack = byId("stack");
  const focused = stack.contains(document.activeElement) ? document.activeElement.id : "";
  stack.replaceChildren(...layers.slice().reverse().map(layerRow));
  if (focused) byId(focused)?.focus({ preventScroll: true });
}

function layerRow(item) {
  const row = document.createElement("div");
  row.className = "layer-row";
  row.classList.toggle("chosen", item.id === selected);
  row.classList.toggle("muted", !item.visible);
  const choose = document.createElement("button");
  choose.className = "select-layer";
  choose.id = "select-" + item.id;
  choose.setAttribute("aria-pressed", String(item.id === selected));
  const thumbnail = document.createElement("canvas");
  thumbnail.width = 96;
  thumbnail.height = 72;
  thumbnail.setAttribute("aria-hidden", "true");
  if (item.image) thumbnail.getContext("2d").drawImage(item.image.canvas, 0, 0, 96, 72);
  const title = document.createElement("span");
  title.textContent = item.name;
  choose.append(thumbnail, title);
  choose.title = item.name;
  choose.onclick = () => {
    if (active) return;
    selected = item.id;
    save();
  };
  const eye = document.createElement("button");
  eye.id = "eye-" + item.id;
  eye.className = "eye";
  eye.title = (item.visible ? "Hide " : "Show ") + item.name;
  eye.setAttribute("aria-label", eye.title);
  if (item.id === selected) eye.dataset.testid = "layer-toggle";
  eye.onclick = () => commit({ type: "visible", id: item.id, value: !item.visible });
  row.append(choose, eye);
  return row;
}

function save() {
  update();
  if (!storageReadable) return;
  try {
    localStorage.setItem(key, JSON.stringify({ version: 2, past, future, selected }));
    byId("save").textContent = "Saved in this browser";
  } catch {
    byId("save").textContent = "Local save failed. Save a PNG to keep your work.";
  }
}

// Each history entry stores just the operation. Deleted layers and cleared
// strokes can be reconstructed by replay, without saving duplicate images.
function apply(change) {
  const index = layers.findIndex(item => item.id === change.id);
  const item = layers[index];
  switch (change.type) {
    case "stroke":
      item.image ??= makeSurface();
      paint(item.image, change.stroke);
      item.count++;
      break;
    case "add":
      layers.splice(change.index, 0, { ...initialLayer(), name: change.name, id: change.id });
      break;
    case "delete":
      layers.splice(index, 1);
      break;
    case "move":
      layers.splice(index, 1);
      layers.splice(change.index, 0, item);
      break;
    case "visible":
    case "opacity":
    case "name":
      item[change.type] = change.value;
      break;
    case "clear":
      for (const entry of layers) {
        entry.count = 0;
        entry.image = null;
      }
      break;
    default:
      throw new Error("Unknown drawing operation");
  }
}

function replay() {
  layers = [initialLayer()];
  for (const change of past) apply(change);
}

function commit(change) {
  if (active) return;
  change.before = selected;
  apply(change);
  if (change.type === "add") selected = change.id;
  if (change.type === "delete") selected = layers[Math.max(0, change.index - 1)].id;
  change.after = selected;
  past.push(change);
  future = [];
  composite();
  save();
}

byId("undo").onclick = () => {
  if (active || !past.length) return;
  const change = past.pop();
  future.push(change);
  replay();
  selected = change.before;
  composite();
  save();
};
byId("redo").onclick = () => {
  if (active || !future.length) return;
  const change = future.pop();
  apply(change);
  past.push(change);
  selected = change.after;
  composite();
  save();
};

byId("layer-add").onclick = () => {
  const names = new Set(layers.map(item => item.name));
  let number = layers.length + 1;
  while (names.has("Layer " + number)) number++;
  commit({ type: "add", id: crypto.randomUUID(), index: layers.indexOf(current()) + 1, name: "Layer " + number });
  byId("stack").querySelector(".chosen").scrollIntoView({ block: "nearest" });
};
byId("layer-name").onchange = event => {
  const name = event.target.value.trim();
  if (name && name !== current().name) commit({ type: "name", id: selected, value: name });
  event.target.value = current().name;
};
byId("layer-name").onkeydown = event => {
  if (event.key === "Escape") event.target.value = current().name;
  if (event.key === "Enter" || event.key === "Escape") event.target.blur();
};
byId("layer-opacity").oninput = event => {
  const layer = current();
  const opacity = layer.opacity;
  layer.opacity = Number(event.target.value);
  byId("opacity-label").value = layer.opacity + "%";
  composite();
  layer.opacity = opacity;
};
byId("layer-opacity").onchange = event => {
  const value = Number(event.target.value);
  if (value !== current().opacity) commit({ type: "opacity", id: selected, value });
};
function reorder(offset) {
  const index = layers.indexOf(current()) + offset;
  if (layers[index]) commit({ type: "move", id: selected, index });
}
byId("layer-up").onclick = () => reorder(1);
byId("layer-down").onclick = () => reorder(-1);

function confirmAction(title, description, confirmText, action) {
  if (active) return;
  byId("confirm-title").textContent = title;
  byId("confirm-description").textContent = description;
  dialog.querySelector('[value="clear"]').textContent = confirmText;
  dialog.returnValue = "";
  dialog.onclose = () => {
    if (dialog.returnValue === "clear") action();
  };
  dialog.showModal();
}
byId("layer-delete").onclick = () => {
  if (layers.length <= 1) return;
  confirmAction("Delete this layer?", "Undo can restore “" + current().name + "” and its strokes.", "Delete layer",
    () => commit({ type: "delete", id: selected, index: layers.indexOf(current()) }));
};
byId("clear").onclick = () => {
  confirmAction("Clear this sketch?", "This clears all layers. You can bring the sketch back with Undo.", "Clear paper",
    () => commit({ type: "clear" }));
};
byId("export").onclick = () => {
  sheet.toBlob(blob => {
    if (!blob) {
      byId("save").textContent = "Could not create PNG. Try again.";
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "inkwisp-" + Date.now() + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }, "image/png");
};

function render() {
  frame = null;
  preview.clearRect(0, 0, sheet.width, sheet.height);
  if (current().image) preview.drawImage(current().image.canvas, 0, 0);
  paint(preview, active);
  composite();
}
function start(id, point) {
  if (!current().visible || !current().opacity) {
    byId("save").textContent = current().visible ? "Raise layer opacity to draw" : "Show this layer to draw";
    return;
  }
  owner = id;
  active = { tool, color, width: sizes[tool], points: [...point] };
  render();
}
function extend([x, y]) {
  const points = active.points;
  if (points.at(-2) === x && points.at(-1) === y) return;
  points.push(x, y);
  if (!frame) frame = requestAnimationFrame(render);
}
function finish(id) {
  if (!active || id !== owner) return;
  cancelAnimationFrame(frame);
  frame = null;
  const stroke = active;
  active = owner = null;
  commit({ type: "stroke", id: selected, stroke });
}
function position(event) {
  const rect = sheet.getBoundingClientRect();
  return [Math.round((event.clientX - rect.left) * sheet.width / rect.width),
    Math.round((event.clientY - rect.top) * sheet.height / rect.height)];
}
sheet.onpointerdown = event => {
  if (active || event.button !== 0) return;
  byId("cursor").hidden = true;
  sheet.setPointerCapture(event.pointerId);
  start(event.pointerId, position(event));
};
sheet.onpointermove = event => {
  if (owner !== event.pointerId) return;
  const samples = event.getCoalescedEvents?.() || [];
  for (const point of samples) extend(position(point));
  extend(position(event));
};
sheet.onpointerup = event => {
  if (owner === event.pointerId) extend(position(event));
  finish(event.pointerId);
};
sheet.onlostpointercapture = sheet.onpointercancel = event => finish(event.pointerId);
function showCursor() {
  const marker = byId("cursor");
  marker.hidden = false;
  marker.style.left = cursor[0] / sheet.width * 100 + "%";
  marker.style.top = cursor[1] / sheet.height * 100 + "%";
}
sheet.onfocus = () => { if (!active) showCursor(); };
sheet.onblur = () => {
  finish("keyboard");
  byId("cursor").hidden = true;
};
sheet.onkeydown = event => {
  const moves = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (event.code === "Space") {
    event.preventDefault();
    showCursor();
    if (!active) start("keyboard", cursor);
  } else if (Object.hasOwn(moves, event.key)) {
    event.preventDefault();
    const distance = event.shiftKey ? 32 : 8;
    cursor = moves[event.key].map((step, i) =>
      Math.max(0, Math.min(i ? sheet.height : sheet.width, cursor[i] + step * distance)));
    showCursor();
    if (owner === "keyboard") extend(cursor);
  }
};
sheet.onkeyup = event => { if (event.code === "Space") finish("keyboard"); };
document.addEventListener("keydown", event => {
  if (dialog.open || event.target === byId("layer-name") || !(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === "z" || key === "y") {
    event.preventDefault();
    byId(key === "y" || event.shiftKey ? "redo" : "undo").click();
  }
});

useTool(tool);
useColor(color);
function importStroke(stroke) {
  const change = stroke === null ? { type: "clear" } : { type: "stroke", id: "base", stroke };
  return { ...change, before: "base", after: "base" };
}
try {
  const state = JSON.parse(localStorage.getItem(key));
  if (state) {
    if (state.version === 2) {
      past = state.past;
      future = state.future;
      selected = state.selected;
    } else {
      past = state.strokes.map(importStroke);
      future = state.future.map(importStroke);
    }
    replay();
    if (!current() || !Array.isArray(future)) throw new Error("Invalid layer data");
    byId("save").textContent = "Saved in this browser";
  }
} catch {
  storageReadable = false;
  layers = [initialLayer()];
  selected = "base";
  past = [];
  future = [];
  byId("save").textContent = "Could not load a local sketch. Save a PNG to keep your work.";
}
composite();
update();
