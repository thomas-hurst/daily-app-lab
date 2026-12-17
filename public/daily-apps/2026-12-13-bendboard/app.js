"use strict";

const { diagramBounds, nodeSize, drawDiagram, nodeAt, edgeAt } = (() => {
  const sizes = {
    pill: { width: 144, height: 54 },
    process: { width: 160, height: 64 },
    decision: { width: 158, height: 104 },
    note: { width: 168, height: 80 }
  };
  const palette = {
    mint: ["#D3F3E3", "#338765"], blue: ["#DCEBFF", "#4F78B5"],
    peach: ["#FFE2D3", "#C57348"], lilac: ["#EAE0FF", "#8968BA"],
    yellow: ["#FFF0BB", "#B78A26"], white: ["#FFFFFF", "#8390A3"]
  };
  const selectedInk = "#315DEE";
  const nodeSize = node => sizes[node.shape] || sizes.process;

  function box(node) {
    const { width, height } = nodeSize(node);
    return { left: node.x - width / 2, right: node.x + width / 2,
      top: node.y - height / 2, bottom: node.y + height / 2 };
  }

  function diagramBounds(nodes) {
    if (!nodes.length) return { x: -160, y: -100, width: 320, height: 200 };
    const bounds = nodes.map(box);
    const x = Math.min(...bounds.map(b => b.left)) - 54;
    const y = Math.min(...bounds.map(b => b.top)) - 54;
    return { x, y, width: Math.max(...bounds.map(b => b.right)) + 54 - x,
      height: Math.max(...bounds.map(b => b.bottom)) + 54 - y };
  }

  function nodeAt(nodes, x, y) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      const { width, height } = nodeSize(node);
      const dx = Math.abs(x - node.x), dy = Math.abs(y - node.y);
      if (dx > width / 2 || dy > height / 2) continue;
      if (node.shape === "decision" && dx / width + dy / height > .5) continue;
      if (node.shape === "pill" && Math.hypot(Math.max(0, dx - (width - height) / 2), dy) > height / 2) continue;
      if (node.shape === "note" && x - node.x - (y - node.y) > (width + height) / 2 - 19) continue;
      return node;
    }
  }

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function near(a, b, length) {
    const t = length / distance(a, b);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  // Each route starts and ends on the outline. Side routes can bypass a blocked
  // middle path or carry the return arrow between two mutually linked nodes.
  function ports(node) {
    const b = box(node);
    const inset = node.shape === "decision" ? 4 : 0;
    return {
      left: { x: b.left + inset, y: node.y }, right: { x: b.right - inset, y: node.y },
      top: { x: node.x, y: b.top + inset }, bottom: { x: node.x, y: b.bottom - inset }
    };
  }

  function crosses(p, q, b) {
    return Math.max(p.x, q.x) > b.left - 12 && Math.min(p.x, q.x) < b.right + 12 &&
      Math.max(p.y, q.y) > b.top - 12 && Math.min(p.y, q.y) < b.bottom + 12;
  }

  function route(a, b, blocks, used, previous) {
    const start = ports(a), end = ports(b);
    const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
    const east = dx > 0, south = dy > 0;
    const sx = east ? start.right : start.left, ex = east ? end.left : end.right;
    const sy = south ? start.bottom : start.top, ey = south ? end.top : end.bottom;
    const candidates = [];
    function add(points, extra = 0) {
      let score = extra + (points.length - 2) * 12;
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i];
        score += distance(p, q);
        for (const [node, bounds] of blocks) {
          if (node !== a && node !== b && crosses(p, q, bounds)) score += 2000;
        }
      }
      for (const port of [points[0], points.at(-1)]) {
        if (used.has(port.x + ":" + port.y)) score += 260;
      }
      candidates.push({ points, score });
    }
    function viaX(p, q, x) {
      add([p, { x, y: p.y }, { x, y: q.y }, q]);
    }
    function viaY(p, q, y) {
      add([p, { x: p.x, y }, { x: q.x, y }, q]);
    }
    const xGap = (ex.x - sx.x) * dx, yGap = (ey.y - sy.y) * dy;
    if (xGap >= 12) {
      if (!dy) add([sx, ex]);
      else if (xGap >= 32) viaX(sx, ex, (sx.x + ex.x) / 2);
    }
    if (yGap >= 12) {
      if (!dx) add([sy, ey]);
      else if (yGap >= 32) viaY(sy, ey, (sy.y + ey.y) / 2);
    }
    // Decisions fan out perpendicular to the main flow.
    const split = a.shape === "decision";
    const incoming = previous || b;
    const verticalFlow = Math.abs(incoming.y - a.y) >= Math.abs(incoming.x - a.x);
    if ((b.x - sx.x) * dx >= 16 && (ey.y - a.y) * dy >= 16) {
      add([sx, { x: b.x, y: a.y }, ey], split && verticalFlow ? -90 : 0);
    }
    if ((b.y - sy.y) * dy >= 16 && (ex.x - a.x) * dx >= 16) {
      add([sy, { x: a.x, y: b.y }, ex], split && !verticalFlow ? -90 : 0);
    }
    if (Math.abs(b.x - a.x) >= 22) {
      viaY(start.top, end.top, Math.min(start.top.y, end.top.y) - 30);
      viaY(start.bottom, end.bottom, Math.max(start.bottom.y, end.bottom.y) + 30);
    }
    if (Math.abs(b.y - a.y) >= 22) {
      viaX(start.right, end.right, Math.max(start.right.x, end.right.x) + 30);
      viaX(start.left, end.left, Math.min(start.left.x, end.left.x) - 30);
    }
    if (!candidates.length) {
      const x = Math.max(start.right.x, end.right.x) + 30;
      const y = Math.min(start.top.y, end.top.y) - 30;
      add([start.right, { x, y: a.y }, { x, y }, { x: b.x, y }, end.top]);
    }
    const best = candidates.reduce((current, next) => next.score < current.score ? next : current);
    for (const port of [best.points[0], best.points.at(-1)]) used.add(port.x + ":" + port.y);
    return best.points;
  }

  function links(doc) {
    const nodes = new Map(doc.nodes.map(n => [n.id, n]));
    const incoming = new Map(doc.edges.map(edge => [edge.to, nodes.get(edge.from)]));
    const blocks = new Map(doc.nodes.map(n => [n, box(n)]));
    const bounds = diagramBounds(doc.nodes);
    const used = new Set();
    const out = [];
    for (const edge of doc.edges) {
      const from = nodes.get(edge.from), to = nodes.get(edge.to);
      if (!from || !to) continue;
      const points = route(from, to, blocks, used, incoming.get(from.id));
      let label = null;
      if (edge.label) {
        let longest = 0;
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1], b = points[i], length = distance(a, b);
          if (length <= longest) continue;
          longest = length;
          const x = (a.x + b.x) / 2;
          // Labels on a return path must stay inside the export margin.
          const sideRoom = 2 * Math.min(x - bounds.x, bounds.x + bounds.width - x) - 4;
          const room = a.y === b.y ? Math.min(length - 16, sideRoom) : sideRoom;
          label = { x, y: (a.y + b.y) / 2 - (a.y === b.y && length < 44 ? 17 : 0),
            width: Math.max(28, Math.min(room, edge.label.length * 7.5 + 17, 108)) };
        }
      }
      out.push({ edge, points, label });
    }
    return out;
  }

  function edgeAt(doc, x, y, tolerance = 7) {
    for (const { edge, points, label } of links(doc).reverse()) {
      if (label && Math.abs(x - label.x) <= label.width / 2 && Math.abs(y - label.y) <= 12) return edge;
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i];
        const dx = Math.max(0, Math.min(p.x, q.x) - x, x - Math.max(p.x, q.x));
        const dy = Math.max(0, Math.min(p.y, q.y) - y, y - Math.max(p.y, q.y));
        if (Math.hypot(dx, dy) <= tolerance) return edge;
      }
    }
  }

  function drawLine(ctx, points, selected) {
    ctx.strokeStyle = ctx.fillStyle = selected ? selectedInk : "#57667C";
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i - 1], b = points[i], c = points[i + 1];
      const radius = Math.min(10, distance(a, b) / 2, distance(b, c) / 2);
      const before = near(b, a, radius), after = near(b, c, radius);
      ctx.lineTo(before.x, before.y);
      ctx.quadraticCurveTo(b.x, b.y, after.x, after.y);
    }
    const tip = points.at(-1), prev = points.at(-2);
    const base = near(tip, prev, 10);
    ctx.lineTo(base.x, base.y);
    ctx.stroke();
    const dx = (base.x - tip.x) / 2, dy = (base.y - tip.y) / 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(base.x - dy, base.y + dx);
    ctx.lineTo(base.x + dy, base.y - dx);
    ctx.closePath();
    ctx.fill();
  }

  function ellipsis(ctx, text, width) {
    if (ctx.measureText(text).width <= width) return text;
    const chars = Array.from(text);
    while (chars.length && ctx.measureText(chars.join("") + "…").width > width) chars.pop();
    return chars.join("").trimEnd() + "…";
  }

  function drawText(ctx, node, scale) {
    const diamond = node.shape === "decision";
    const maxLines = node.shape === "note" ? 3 : 2;
    const width = diamond ? 106 : nodeSize(node).width - 26;
    const size = Math.min(19, Math.max(15, 11 / scale));
    ctx.font = "600 " + size + "px system-ui, sans-serif";
    const words = node.label.trim().split(/\s+/);
    const lines = [""];
    for (const word of words) {
      const next = (lines.at(-1) + " " + word).trim();
      if (lines.at(-1) && lines.length < maxLines && ctx.measureText(next).width > width) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    ctx.fillStyle = "#202B3D";
    lines.forEach((line, i) => {
      const max = diamond && lines.length > 1 ? 91 : width;
      ctx.fillText(ellipsis(ctx, line, max), 0, 1 + (i - (lines.length - 1) / 2) * (size + 2));
    });
  }

  function outline(ctx, node, x, y) {
    ctx.beginPath();
    if (node.shape === "decision") {
      ctx.moveTo(-12, -y + 8);
      ctx.quadraticCurveTo(0, -y - 1, 12, -y + 8);
      ctx.lineTo(x - 10, -7);
      ctx.quadraticCurveTo(x + 1, 0, x - 10, 7);
      ctx.lineTo(12, y - 8);
      ctx.quadraticCurveTo(0, y + 1, -12, y - 8);
      ctx.lineTo(-x + 10, 7);
      ctx.quadraticCurveTo(-x - 1, 0, -x + 10, -7);
      ctx.closePath();
    } else if (node.shape === "note") {
      ctx.moveTo(-x, -y);
      ctx.lineTo(x - 19, -y);
      ctx.lineTo(x, -y + 19);
      ctx.lineTo(x, y);
      ctx.lineTo(-x, y);
      ctx.closePath();
    } else {
      ctx.roundRect(-x, -y, 2 * x, 2 * y, node.shape === "pill" ? y : 12);
    }
  }

  function drawDiagram(ctx, doc, options = {}) {
    ctx.save();
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const connectors = links(doc);
    for (const { edge, points } of connectors) drawLine(ctx, points, options.selected === edge.id);
    for (const { edge, label } of connectors) {
      if (!label) continue;
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = edge.id === options.selected ? selectedInk : "#D9DFE9";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(label.x - label.width / 2, label.y - 11, label.width, 22, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#424F65";
      ctx.font = (options.scale < .8 ? '600 15px' : '600 12px') + ' system-ui, sans-serif';
      ctx.fillText(ellipsis(ctx, edge.label, label.width - 9), label.x, label.y + .5);
    }
    for (const node of doc.nodes) {
      const [fill, line] = palette[node.color] || palette.white;
      const focus = options.selected === node.id || options.connecting === node.id;
      const { width, height } = nodeSize(node);
      ctx.save();
      ctx.translate(node.x, node.y);
      outline(ctx, node, width / 2, height / 2);
      ctx.strokeStyle = focus ? selectedInk : line;
      if (focus) {
        ctx.lineWidth = 10 / Math.max(.65, options.scale || 1);
        ctx.strokeStyle = "#315DEE30";
        ctx.stroke();
        ctx.strokeStyle = selectedInk;
      }
      ctx.lineWidth = focus ? 2.8 : 1.8;
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      if (node.shape === "note") {
        ctx.beginPath();
        ctx.moveTo(width / 2 - 19, -height / 2);
        ctx.lineTo(width / 2 - 19, -height / 2 + 19);
        ctx.lineTo(width / 2, -height / 2 + 19);
        ctx.fillStyle = "#253E5820";
        ctx.fill();
        ctx.stroke();
      }
      drawText(ctx, node, options.scale || 1);
      ctx.restore();
    }
    ctx.restore();
  }

  return { diagramBounds, nodeSize, drawDiagram, nodeAt, edgeAt };
})();


const el = id => document.getElementById(id);
const board = el("board");
const canvas = board.getContext("2d");
const storageKey = "bendboard:boards:v1";
const uid = () => crypto.randomUUID();
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const snap = value => Math.round(value / 10) * 10;
const narrow = matchMedia("(max-width: 720px), (max-height: 560px)");
const inks = {
  mint: "#d3f3e3", blue: "#dcebff", peach: "#ffe2d3",
  lilac: "#eae0ff", yellow: "#fff0bb", white: "#ffffff"
};
const kinds = {
  process: ["Step", "blue"], decision: ["Decision?", "yellow"],
  pill: ["Start / end", "mint"], note: ["Note", "peach"]
};

// Compact line icons use the same coordinate system at every display density.
const icons = {
  brand: "M3 5H10Q13 5 13 8V16Q13 19 16 19H21M8 11H4V19H8M17 5H21V13H17",
  select: "M5 3L20 13L13 14L9 21Z",
  hand: "M7 12V6a1.7 1.7 0 0 1 3.4 0V11V4a1.7 1.7 0 0 1 3.4 0V11V5.5a1.7 1.7 0 0 1 3.4 0V12V8a1.7 1.7 0 0 1 3.4 0V14C20.6 24 9 23 6 18L2.7 13q-1.3-3.8 2.1-2.4L7 13",
  arrow: "M3 18H8Q11 18 11 15V9Q11 6 14 6H21M17 2L21 6L17 10M3 16V20",
  process: "M5 5H19Q22 5 22 8V16Q22 19 19 19H5Q2 19 2 16V8Q2 5 5 5Z",
  decision: "M12 2L22 12L12 22L2 12Z",
  pill: "M8 6H16A6 6 0 1 1 16 18H8A6 6 0 1 1 8 6Z",
  note: "M4 3H15L20 8V21H4ZM15 3V8H20M8 12H16M8 16H13",
  plus: "M5 12H19M12 5V19", minus: "M5 12H19",
  fit: "M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
  download: "M12 3V15M7 10L12 15L17 10M4 15V20H20V15",
  expand: "M6 9L12 15L18 9", close: "M6 6L18 18M6 18L18 6",
  duplicate: "M8 8H20V20H8ZM4 16V4H16",
  delete: "M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17",
  undo: "M4 10H14Q21 10 20 19M10 4L4 10L10 16",
  redo: "M20 10H10Q3 10 4 19M14 4L20 10L14 16"
};
for (const control of document.querySelectorAll("[data-icon]")) {
  const icon = document.createElement("canvas");
  icon.width = icon.height = 72;
  icon.setAttribute("aria-hidden", "true");
  const pen = icon.getContext("2d");
  pen.scale(3, 3);
  pen.lineJoin = pen.lineCap = "round";
  const name = control.dataset.icon;
  pen.lineWidth = name === "brand" ? 2.6 : 1.8;
  pen.strokeStyle = name === "brand" || name === "download" ? "white" : name === "delete" ? "#b12a48" : "#253451";
  pen.stroke(new Path2D(icons[name]));
  control.append(icon);
}

function sampleBoard() {
  const portrait = board.clientHeight > board.clientWidth;
  const nodes = [
    ["New idea", "pill", "mint", -480, 0],
    ["Write draft", "process", "blue", -240, 0],
    ["Approved?", "decision", "yellow", 0, 0],
    ["Schedule post", "process", "lilac", 260, -122],
    ["Published", "pill", "mint", 498, -122],
    ["Collect feedback", "process", "peach", 260, 122],
    ["Revise draft", "process", "blue", -240, 122]
  ].map(([label, shape, color, x, y]) => ({
    id: uid(), label, shape, color,
    x: portrait ? -y * 1.58 : x, y: portrait ? x * .72 : y
  }));
  const edges = [[0,1], [1,2], [2,3,"Yes"], [3,4], [2,5,"No"], [5,6], [6,1]]
    .map(([from, to, label = ""]) => ({ id: uid(), from: nodes[from].id, to: nodes[to].id, label }));
  return { id: uid(), name: "Content workflow", nodes, edges };
}

function validateFile(file) {
  const ids = new Set();
  function checkElement(item) {
    if (!item || typeof item.id !== "string" || !item.id || ids.has(item.id) ||
        typeof item.label !== "string" || item.label.length > 96) throw Error("Invalid item");
    ids.add(item.id);
  }
  if (!file || typeof file.name !== "string" || !file.name.trim() ||
      !Array.isArray(file.nodes) || !Array.isArray(file.edges)) throw Error("Invalid board");
  const nodes = file.nodes.map(item => {
    checkElement(item);
    const { id, shape, x, y, color, label } = item;
    if (!Object.hasOwn(inks, color) || !Object.hasOwn(kinds, shape) ||
        !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e8 || Math.abs(y) > 1e8) {
      throw Error("Invalid shape");
    }
    return { id, x, y, label, shape, color };
  });
  const nodeIds = new Set(ids);
  const edges = file.edges.map(item => {
    checkElement(item);
    const { id, from, to, label } = item;
    if (!nodeIds.has(from) || !nodeIds.has(to) || from === to) throw Error("Invalid arrow");
    return { id, from, to, label };
  });
  return { name: file.name.trim().slice(0, 72), nodes, edges };
}

let storageOk = true;
function loadLibrary() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const data = JSON.parse(raw);
      if (data.version !== 1) throw Error("Unknown version");
      const boards = data.boards.map(item => ({ id: item.id, ...validateFile(item) }));
      if (boards.length && boards.some(item => item.id === data.active)) return { boards, active: data.active };
      throw Error("Missing active board");
    }
  } catch {
    storageOk = false;
  }
  const first = sampleBoard();
  return { boards: [first], active: first.id };
}
const library = loadLibrary();
let doc = library.boards.find(item => item.id === library.active);
let selected = null;
let mode = "select";
const past = [];
const future = [];
const view = { x: 0, y: 0, scale: 1 };
const shape = () => doc.nodes.find(item => item.id === selected);
const selection = () => shape() || doc.edges.find(item => item.id === selected);
let noticeTimer;
function notify(message, sticky = false) {
  clearTimeout(noticeTimer);
  el("notice").textContent = message;
  el("notice").hidden = !message;
  if (!sticky) noticeTimer = setTimeout(() => el("notice").hidden = true, 3500);
}

function save() {
  const status = el("status");
  try {
    if (!storageOk) throw Error("Storage unavailable");
    localStorage.setItem(storageKey, JSON.stringify({ version: 1, ...library }));
    status.classList.remove("warning");
    status.textContent = "Saved in this browser";
  } catch {
    status.classList.add("warning");
    status.textContent = "Unsaved changes";
    notify("Browser storage unavailable. Export your board before leaving.", true);
  }
}

function refresh() {
  const item = selection();
  const node = shape();
  el("inspector").hidden = !item || mode !== "select";
  el("label").value = item?.label || "";
  el("type").hidden = el("colors").hidden = el("duplicate").hidden = !node;
  if (node) {
    el("type").value = node.shape;
    for (const button of el("colors").children) {
      button.setAttribute("aria-pressed", String(button.dataset.color === node.color));
    }
  }
  el("title").textContent = doc.name;
  document.title = doc.name + " · Bendboard";
  el("undo").disabled = !past.length;
  el("redo").disabled = !future.length;
  el("empty").hidden = doc.nodes.length !== 0;
  el("shape-count").textContent = doc.nodes.length + (doc.nodes.length === 1 ? " shape" : " shapes");
  el("edge-count").textContent = doc.edges.length + (doc.edges.length === 1 ? " link" : " links");
  el("spoken").textContent = item ? (node ? "Selected shape " : "Selected link ") + item.label : "";
  for (const button of document.querySelectorAll("[data-mode]")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
  board.style.cursor = mode === "connect" ? "crosshair" : "grab";
  render();
}

function snapshot() {
  return { nodes: structuredClone(doc.nodes), edges: structuredClone(doc.edges), selected };
}

function commit(before) {
  past.push(before);
  if (past.length > 80) past.shift();
  future.length = 0;
  refresh();
  save();
}

function restore(from, to) {
  if (!from.length) return;
  const next = from.pop();
  to.push(snapshot());
  doc.nodes = next.nodes;
  doc.edges = next.edges;
  selected = next.selected;
  mode = "select";
  notify("");
  refresh();
  save();
}

function frameArea() {
  const compact = narrow.matches;
  const left = compact ? 5 : 86;
  const top = compact ? 68 : 14;
  return {
    x: left, y: top, width: board.clientWidth - left - (compact ? 5 : 24),
    height: Math.max(120, board.clientHeight - top - (compact ? 58 : 70))
  };
}

function fit() {
  const bounds = diagramBounds(doc.nodes);
  const area = frameArea();
  view.scale = Math.min(1.25, area.width / bounds.width, area.height / bounds.height);
  if (!doc.nodes.length) view.scale = 1;
  view.x = area.x + area.width / 2 - (bounds.x + bounds.width / 2) * view.scale;
  view.y = area.y + area.height / 2 - (bounds.y + bounds.height / 2) * view.scale;
  render();
}

function world({ x, y }) {
  return { x: (x - view.x) / view.scale, y: (y - view.y) / view.scale };
}

function zoomTo(scale, point = { x: board.clientWidth / 2, y: board.clientHeight / 2 }) {
  const anchor = world(point);
  view.scale = clamp(scale, .025, 3.5);
  view.x = point.x - anchor.x * view.scale;
  view.y = point.y - anchor.y * view.scale;
  render();
}

function render() {
  const w = board.clientWidth, h = board.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  if (board.width !== Math.round(w * ratio) || board.height !== Math.round(h * ratio)) {
    board.width = Math.round(w * ratio);
    board.height = Math.round(h * ratio);
  }
  canvas.setTransform(ratio, 0, 0, ratio, 0, 0);
  canvas.clearRect(0, 0, w, h);
  let gap = 20 * view.scale;
  while (gap < 13) gap *= 2;
  canvas.fillStyle = "#ced6e3";
  canvas.beginPath();
  for (let x = view.x % gap; x < w; x += gap) {
    for (let y = view.y % gap; y < h; y += gap) {
      canvas.moveTo(x + 1, y);
      canvas.arc(x, y, 1, 0, 2 * Math.PI);
    }
  }
  canvas.fill();
  canvas.translate(view.x, view.y);
  canvas.scale(view.scale, view.scale);
  drawDiagram(canvas, doc, { selected, scale: view.scale });
  el("zoom").textContent = Math.round(view.scale * 100) + "%";
}

function reveal(node) {
  if (!node) return;
  const area = frameArea();
  const margin = 45;
  const top = narrow.matches ? area.y : area.y + 62;
  const bottom = area.y + area.height - (narrow.matches ? 102 : 0);
  const x = node.x * view.scale + view.x;
  const y = node.y * view.scale + view.y;
  const xPad = Math.min(area.width / 2, 95 * view.scale);
  view.x += clamp(x, area.x + xPad, area.x + area.width - xPad) - x;
  view.y += clamp(y, top + margin, Math.max(top + margin, bottom - margin)) - y;
  render();
}

function freeSpot(origin) {
  const vertical = board.clientHeight > board.clientWidth;
  const center = world({ x: board.clientWidth / 2, y: board.clientHeight / 2 });
  const source = origin || center;
  const offsets = [[1,0],[0,1],[0,-1],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]];
  if (!origin) offsets.unshift([0,0]);
  for (let radius = 1; ; radius++) {
    for (const [a, b] of offsets) {
      const x = snap(source.x + (vertical ? b : a) * radius * 230);
      const y = snap(source.y + (vertical ? a : b) * radius * 142);
      if (doc.nodes.every(n => Math.abs(n.x - x) > 183 || Math.abs(n.y - y) > 113)) return { x, y };
    }
  }
}

function link(from, to) {
  if (from === to || doc.edges.some(edge => edge.from === from && edge.to === to)) return false;
  doc.edges.push({ id: uid(), from, to, label: "" });
  return true;
}

function add(kind, duplicate = false, position = null) {
  const before = snapshot();
  const source = shape();
  const [label, color] = kinds[kind];
  const node = { label, color, shape: kind, ...(duplicate ? source : {}), id: uid(),
    ...(position || freeSpot(source)) };
  doc.nodes.push(node);
  if (source && !duplicate && !position) link(source.id, node.id);
  selected = node.id;
  mode = "select";
  notify("");
  commit(before);
  reveal(node);
}

function removeSelection() {
  if (!selection()) return;
  const before = snapshot();
  doc.nodes = doc.nodes.filter(node => node.id !== selected);
  doc.edges = doc.edges.filter(edge => ![edge.id, edge.from, edge.to].includes(selected));
  selected = null;
  mode = "select";
  notify("");
  commit(before);
}

function change(property, value) {
  const item = selection();
  if (!item || item[property] === value) return;
  const before = snapshot();
  item[property] = value;
  commit(before);
}

function editLabel() {
  el("label").focus();
  el("label").select();
}

el("label").onchange = event => change("label", event.target.value.trim());
el("label").onkeydown = event => {
  if (event.key === "Escape") event.target.value = selection()?.label || "";
  if (event.key === "Enter" || event.key === "Escape") board.focus({ preventScroll: true });
};
el("type").onchange = event => change("shape", event.target.value);
for (const [color, hex] of Object.entries(inks)) {
  const button = document.createElement("button");
  button.className = "swatch";
  button.dataset.color = color;
  button.style.setProperty("--fill", hex);
  button.setAttribute("aria-label", color);
  button.title = color;
  button.onclick = () => change("color", color);
  el("colors").append(button);
}
for (const button of document.querySelectorAll("[data-shape]")) {
  button.onclick = () => add(button.dataset.shape);
}
el("duplicate").onclick = () => add(shape().shape, true);
el("delete").onclick = removeSelection;
el("undo").onclick = () => restore(past, future);
el("redo").onclick = () => restore(future, past);
el("zoom-in").onclick = () => zoomTo(view.scale * 1.25);
el("zoom-out").onclick = () => zoomTo(view.scale / 1.25);
el("zoom").onclick = () => zoomTo(1);
el("fit").onclick = fit;

function setMode(next) {
  mode = next;
  if (next !== "connect" || !shape()) selected = null;
  if (mode === "connect") notify(selected ? "Choose the destination shape." : "Choose a source and destination shape.", true);
  else notify("");
  refresh();
}
for (const button of document.querySelectorAll("[data-mode]")) {
  button.onclick = () => setMode(mode === button.dataset.mode ? "select" : button.dataset.mode);
}

function connectTo(node) {
  if (!node) return setMode("select");
  if (!shape()) {
    selected = node.id;
    notify("Choose the destination shape.", true);
    refresh();
    return;
  }
  const before = snapshot();
  if (!link(selected, node.id)) {
    notify("Choose a different destination or a new link.");
    return;
  }
  selected = doc.edges.at(-1).id;
  mode = "select";
  notify("");
  commit(before);
}

const pointers = new Map();
let drag = null;
let pinch = null;
let holdingSpace = false;
function pointerPosition(event) {
  const rect = board.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
function pinchInfo() {
  const [a, b] = pointers.values();
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
}

board.onpointerdown = event => {
  if (event.button !== 0 && event.button !== 1) return;
  board.focus({ preventScroll: true });
  board.setPointerCapture(event.pointerId);
  const screen = pointerPosition(event);
  pointers.set(event.pointerId, screen);
  if (pointers.size >= 2) {
    if (drag?.before) commit(drag.before);
    drag = null;
    const center = pinchInfo();
    pinch = { anchor: world(center), ratio: view.scale / center.distance };
    return;
  }
  const p = world(screen);
  const node = nodeAt(doc.nodes, p.x, p.y);
  if (mode === "connect") return connectTo(node);
  const pan = mode === "pan" || holdingSpace || event.button === 1;
  if (!pan) {
    selected = node?.id || edgeAt(doc, p.x, p.y, 9 / view.scale)?.id || null;
    refresh();
  }
  const moving = pan ? null : node;
  drag = { start: screen, node: moving, x: moving?.x ?? view.x, y: moving?.y ?? view.y };
  board.style.cursor = "grabbing";
};

board.onpointermove = event => {
  const screen = pointerPosition(event);
  if (!pointers.has(event.pointerId)) {
    const p = world(screen);
    if (mode === "select") board.style.cursor = nodeAt(doc.nodes, p.x, p.y) ? "move" : "grab";
    return;
  }
  pointers.set(event.pointerId, screen);
  if (pinch && pointers.size >= 2) {
    const center = pinchInfo();
    view.scale = clamp(pinch.ratio * center.distance, .025, 3.5);
    view.x = center.x - pinch.anchor.x * view.scale;
    view.y = center.y - pinch.anchor.y * view.scale;
  } else if (drag) {
    const dx = screen.x - drag.start.x, dy = screen.y - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.node) {
      drag.before ??= snapshot();
      drag.node.x = snap(drag.x + dx / view.scale);
      drag.node.y = snap(drag.y + dy / view.scale);
    } else {
      view.x = drag.x + dx;
      view.y = drag.y + dy;
    }
  }
  render();
};

function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (drag?.before) commit(drag.before);
  if (drag?.node && !drag.moved) reveal(drag.node);
  drag = null;
  if (pointers.size < 2) pinch = null;
  board.style.cursor = mode === "connect" ? "crosshair" : "grab";
}
board.onpointerup = board.onpointercancel = board.onlostpointercapture = endPointer;
board.ondblclick = event => {
  if (mode !== "select") return;
  const p = world(pointerPosition(event));
  if (!selection()) add("process", false, { x: snap(p.x), y: snap(p.y) });
  editLabel();
};
board.addEventListener("wheel", event => {
  event.preventDefault();
  zoomTo(view.scale * Math.exp(-clamp(event.deltaY * .002, -.5, .5)), pointerPosition(event));
}, { passive: false });

function distinctName(requested) {
  const base = requested.trim().slice(0, 72) || "Untitled board";
  const names = new Set(library.boards.map(item => item.name.toLowerCase()));
  let candidate = base;
  for (let i = 2; names.has(candidate.toLowerCase()); i++) {
    const suffix = " " + i;
    candidate = base.slice(0, 72 - suffix.length) + suffix;
  }
  return candidate;
}

function openBoard(next) {
  el("library").close();
  doc = next;
  library.active = doc.id;
  past.length = future.length = 0;
  setMode("select");
  fit();
  save();
}

function addBoard(source) {
  const next = { ...source, id: uid(), name: distinctName(source.name) };
  library.boards.unshift(next);
  openBoard(next);
}

el("projects").onclick = () => {
  el("board-name").value = doc.name;
  el("import-error").hidden = true;
  el("board-list").replaceChildren(...library.boards.map(item => {
    const button = document.createElement("button");
    button.textContent = item.name;
    button.setAttribute("aria-pressed", String(item === doc));
    button.onclick = () => openBoard(item);
    return button;
  }));
  el("library").showModal();
};
el("new-board").onclick = () => addBoard({ name: "Untitled board", nodes: [], edges: [] });
el("copy-board").onclick = () => addBoard({ ...structuredClone(doc), name: doc.name + " copy" });
el("remove-board").onclick = () => {
  if (!confirm("Delete “" + doc.name + "” from this browser? This cannot be undone.")) return;
  library.boards.splice(library.boards.indexOf(doc), 1);
  if (library.boards.length) openBoard(library.boards[0]);
  else addBoard({ name: "Untitled board", nodes: [], edges: [] });
};

function libraryError(message) {
  el("import-error").textContent = message;
  el("import-error").hidden = false;
}
el("rename").onclick = () => {
  const name = el("board-name").value.trim();
  if (!name) return libraryError("Give the board a name.");
  if (library.boards.some(item => item !== doc && item.name.toLowerCase() === name.toLowerCase())) {
    return libraryError("That name is in use. Choose a different one.");
  }
  doc.name = name;
  el("library").close();
  refresh();
  save();
};
el("board-name").onkeydown = event => {
  if (event.key === "Enter") el("rename").click();
};
el("open-file").onclick = () => el("import").click();
el("import").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";
  try {
    const data = JSON.parse(await file.text());
    if (data?.version !== 1) throw Error("Unknown version");
    const imported = validateFile(data);
    if (el("library").open) addBoard(imported);
  } catch {
    libraryError("Choose a valid Bendboard JSON file. Your boards are unchanged.");
  }
};

function download(blob, extension) {
  if (!blob) return notify("Image export failed. Save an editable board instead.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = (doc.name.replace(/[^\p{L}\p{N} -]+/gu, "").trim() || "Bendboard") + "." + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
el("export").onclick = () => {
  el("download-png").disabled = !doc.nodes.length;
  el("downloads").showModal();
};
el("download-json").onclick = () => {
  const file = { version: 1, name: doc.name, nodes: doc.nodes, edges: doc.edges };
  download(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }), "json");
  el("downloads").close();
};
el("download-png").onclick = () => {
  el("downloads").close();
  const bounds = diagramBounds(doc.nodes);
  const scale = Math.min(2, 6000 / Math.max(bounds.width, bounds.height),
    Math.sqrt(15000000 / (bounds.width * bounds.height)));
  const output = document.createElement("canvas");
  output.width = Math.ceil(bounds.width * scale);
  output.height = Math.ceil(bounds.height * scale);
  const ctx = output.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, output.width, output.height);
  ctx.scale(scale, scale);
  ctx.translate(-bounds.x, -bounds.y);
  drawDiagram(ctx, doc);
  output.toBlob(blob => download(blob, "png"), "image/png");
};
el("help").onclick = () => el("guide").showModal();
for (const button of document.querySelectorAll("[data-close]")) {
  button.onclick = () => button.closest("dialog").close();
}

function parseOutline(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""))
    .filter(s => s && !s.startsWith("```"));
  if (!lines.length) return null;
  const nodes = [], edges = [];
  const named = new Map();
  const next = new Map();
  const destinations = new Set();
  function makeNode(label) {
    if (!label || label.length > 96) throw Error("Use 1–96 characters per step.");
    const node = { id: uid(), label, shape: "process", color: "blue", x: 0, y: 0 };
    nodes.push(node);
    next.set(node, new Set());
    return node;
  }
  function resolveStep(name) {
    if (!named.has(name)) named.set(name, makeNode(name));
    return named.get(name);
  }
  function addEdge(a, b, label = "") {
    if (a === b) throw Error("Use distinct names at each end of a link.");
    if (label.length > 96) throw Error("Link labels can have up to 96 characters.");
    if (next.get(a).has(b)) return;
    next.get(a).add(b);
    destinations.add(b);
    edges.push({ id: uid(), from: a.id, to: b.id, label });
  }
  const arrow = /\s*(?:->|→)\s*/;
  if (lines.some(line => arrow.test(line))) {
    for (const line of lines) {
      const [connection, ...parts] = line.split("|");
      const pair = connection.trim().split(arrow);
      if (pair.length !== 2) throw Error("Use one link per line, like Draft → Review.");
      addEdge(resolveStep(pair[0]), resolveStep(pair[1]), parts.join("|").trim());
    }
  } else {
    let previous;
    for (const line of lines) {
      const node = makeNode(line);
      if (previous) addEdge(previous, node);
      previous = node;
    }
  }

  // Assign each step once so cycles and shared destinations can be laid out.
  const depths = new Map();
  const columns = [];
  const roots = nodes.filter(node => !destinations.has(node));
  for (const root of [...roots, ...nodes]) {
    if (depths.has(root)) continue;
    const queue = [root];
    depths.set(root, 0);
    for (const node of queue) {
      const depth = depths.get(node);
      columns[depth] ??= [];
      columns[depth].push(node);
      const targets = next.get(node);
      if (targets.size > 1 || node.label.endsWith("?")) {
        node.shape = "decision";
        node.color = "yellow";
      } else if (!targets.size || node === root) {
        node.shape = "pill";
        node.color = "mint";
      }
      for (const target of targets) {
        if (depths.has(target)) continue;
        depths.set(target, depth + 1);
        queue.push(target);
      }
    }
  }
  const vertical = board.clientHeight > board.clientWidth;
  columns.forEach((group, depth) => group.forEach((node, index) => {
    const lane = index - (group.length - 1) / 2;
    node.x = vertical ? lane * 220 : depth * 258;
    node.y = vertical ? depth * 162 : lane * 166;
    if (index && node.shape === "process") node.color = "lilac";
  }));
  return { name: nodes[0].label.slice(0, 72), nodes, edges };
}

let parsedBoard = null;
function previewOutline() {
  parsedBoard = null;
  try {
    parsedBoard = parseOutline(el("outline-text").value);
    el("preview").textContent = parsedBoard
      ? parsedBoard.nodes.length + " shapes · " + parsedBoard.edges.length + " links" : "";
  } catch (error) {
    el("preview").textContent = error.message;
  }
  el("make-board").disabled = !parsedBoard;
}
el("from-text").onclick = el("text-board").onclick = () => {
  el("library").close();
  el("copy-state").hidden = true;
  el("outline").showModal();
  el("outline-text").focus();
};
el("outline-text").oninput = previewOutline;
el("example").onclick = () => {
  el("outline-text").value = "New order -> In stock?\nIn stock? -> Pack order | Yes\nIn stock? -> Restock | No\nRestock -> Pack order\nPack order -> Ship";
  previewOutline();
};
el("copy-prompt").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("prompt").value);
    el("copy-state").textContent = "Prompt copied.";
  } catch {
    el("prompt").select();
    el("copy-state").textContent = "Prompt selected. Use your device’s copy command.";
  }
  el("copy-state").hidden = false;
};
el("make-board").onclick = () => {
  if (!parsedBoard) return;
  el("outline").close();
  addBoard(parsedBoard);
  el("outline-text").value = "";
  previewOutline();
};

function focusNext(event) {
  const items = [...doc.nodes, ...doc.edges];
  const index = items.findIndex(item => item.id === selected);
  const next = index < 0 && event.shiftKey ? items.length - 1 : index + (event.shiftKey ? -1 : 1);
  if (!items[next]) return;
  event.preventDefault();
  mode = "select";
  selected = items[next].id;
  refresh();
  reveal(shape());
}

document.addEventListener("keydown", event => {
  if (event.target.matches("input,select,textarea") || document.querySelector("dialog[open]") || drag) return;
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if (key === "z" || key === "y") {
      event.preventDefault();
      el(event.shiftKey || key === "y" ? "redo" : "undo").click();
    } else if (key === "d" && shape()) {
      event.preventDefault();
      el("duplicate").click();
    }
    return;
  }
  if (event.altKey) return;
  if (key === "tab" && event.target === board) return focusNext(event);
  if (key === " " && event.target === board) {
    event.preventDefault();
    holdingSpace = true;
    return;
  }
  if (key === "enter" && selected && event.target === board) {
    event.preventDefault();
    mode = "select";
    refresh();
    editLabel();
    return;
  }
  const arrow = { arrowup: [0,-1], arrowdown: [0,1], arrowleft: [-1,0], arrowright: [1,0] };
  if (shape() && Object.hasOwn(arrow, key)) {
    event.preventDefault();
    const before = snapshot();
    const step = event.shiftKey ? 50 : 10;
    shape().x += arrow[key][0] * step;
    shape().y += arrow[key][1] * step;
    commit(before);
    reveal(shape());
    return;
  }
  if (event.repeat) return;
  if (key === "delete" || key === "backspace") {
    event.preventDefault();
    removeSelection();
  }
  if (key === "escape" || key === "v") setMode("select");
  if (key === "h") setMode("pan");
  if (key === "c") setMode("connect");
  if (key === "f") fit();
  if (key === "+" || key === "=") el("zoom-in").click();
  if (key === "-") el("zoom-out").click();
  if (key === "?") el("help").click();
  if (/^[1-4]$/.test(key)) add(Object.keys(kinds)[Number(key) - 1]);
});
window.addEventListener("keyup", event => { if (event.key === " ") holdingSpace = false; });
window.addEventListener("blur", () => { holdingSpace = false; });
window.addEventListener("pagehide", () => {
  if (document.activeElement === el("label")) el("label").blur();
});
new ResizeObserver(fit).observe(board);
fit();
refresh();
save();
