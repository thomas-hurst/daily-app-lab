"use strict";
const by = id => document.getElementById(id);
const input = by("files"), frames = by("frames"), canvas = by("sheet");
const status = by("status"), title = by("title"), paper = by("paper"), columns = by("columns");
const ctx = canvas.getContext("2d", { alpha: false });
const max = 6, photos = [];
const settingsKey = "draftco.contact-strip.settings.v1";
let busy = false;
const types = new Set(["image/jpeg","image/png","image/webp","image/avif","image/gif"]);
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey) || "{}");
  if (["1","2","3"].includes(saved.columns)) columns.value = saved.columns;
  if (["dark","light"].includes(saved.paper)) paper.value = saved.paper;
} catch {}
function announce(message) { status.textContent = message; }
function textFit(text, x, y, maxWidth) {
  let line = text;
  if (ctx.measureText(line).width > maxWidth) {
    const chars = Array.from(text);
    while (chars.length && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
    line = chars.join("") + "…";
  }
  ctx.fillText(line, x, y);
}
function draw() {
  by("count").textContent = photos.length + " / " + max;
  by("empty").hidden = photos.length > 0;
  canvas.hidden = photos.length === 0;
  by("save").disabled = busy || !photos.length;
  if (!photos.length) return;
  const cols = Math.min(Number(columns.value), photos.length);
  const W = 2400, margin = 104, gap = 42, top = 204, bottom = 100;
  const cellW = Math.floor((W - 2 * margin - (cols - 1) * gap) / cols);
  const cellH = Math.min(1360, Math.round(cellW * .88));
  const H = top + bottom + Math.ceil(photos.length / cols) * (cellH + 52)
    + (Math.ceil(photos.length / cols) - 1) * gap;
  const outputScale = Math.min(1, 4096 / H);
  canvas.width = Math.floor(W * outputScale);
  canvas.height = Math.floor(H * outputScale);
  ctx.scale(outputScale, outputScale);
  const light = paper.value === "light";
  const background = light ? "#f4ebd9" : "#202521";
  const ink = light ? "#2b3228" : "#f8efd7";
  const accent = light ? "#535f4c" : "#e4c58c";
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent;
  ctx.font = "600 29px monospace";
  ctx.fillText("CONTACT STRIP  /  " + String(photos.length).padStart(2, "0") + " FRAMES", margin, 72);
  ctx.fillStyle = ink;
  ctx.font = "78px Georgia, serif";
  textFit(title.value.trim() || "Roll 01", margin, 157, W - 2*margin);
  photos.forEach(({ bitmap }, i) => {
    const x = margin + (i % cols) * (cellW + gap);
    const y = top + Math.floor(i / cols) * (cellH + 52 + gap);
    ctx.fillStyle = light ? "#e3d9c6" : "#121814";
    ctx.fillRect(x, y, cellW, cellH);
    const inset = 15;
    const scale = Math.min((cellW-2*inset)/bitmap.width,(cellH-2*inset)/bitmap.height);
    const w = Math.round(bitmap.width*scale), h = Math.round(bitmap.height*scale);
    ctx.drawImage(bitmap,x+Math.round((cellW-w)/2),y+Math.round((cellH-h)/2),w,h);
    ctx.fillStyle = accent;
    ctx.font = "600 31px monospace";
    ctx.fillText(String(i+1).padStart(2,"0"),x,y+cellH+40);
  });
}
function render(focus) {
  frames.replaceChildren();
  photos.forEach((photo, index) => {
    const li = document.createElement("li");
    const thumb = document.createElement("img"); thumb.src = photo.url; thumb.alt = "";
    const name = document.createElement("span"); name.className="name"; name.textContent=photo.name;
    li.append(thumb,name);
    [["↑","Move earlier", -1],["↓","Move later", 1],["×","Remove", 0]].forEach(([mark,label,step]) => {
      const b = document.createElement("button"); b.type="button"; b.textContent=mark;
      b.setAttribute("aria-label", label + ": " + photo.name);
      b.title=label;
      b.disabled=(step===-1 && index===0)||(step===1 && index===photos.length-1);
      b.dataset.action=String(step);
      b.addEventListener("click", () => {
        if (step) {
          [photos[index+step],photos[index]]=[photos[index],photos[index+step]];
          render({i:index+step, action:step});
          announce("Moved " + photo.name + " to frame " + (index+step+1) + ".");
        } else {
          photos.splice(index,1);
          photo.bitmap.close();
              render({i:Math.min(index, photos.length-1), action:0});
          announce("Removed " + photo.name + ".");
        }
      });
      li.append(b);
    });
    frames.append(li);
  });
  if (focus) {
    const li=frames.children[focus.i];
    (li?.querySelector('button[data-action="'+focus.action+'"]:not(:disabled)') ||
     li?.querySelector('button:not(:disabled)') || input).focus();
  }
  draw();
}
async function decode(file) {
  if (!types.has(file.type) || file.size > 25 * 1024 * 1024) throw Error("Unsupported image");
  let bitmap = await createImageBitmap(file,{imageOrientation:"from-image"});
  if (Math.max(bitmap.width, bitmap.height)>2400) {
    const original=bitmap, scale=2400/Math.max(bitmap.width,bitmap.height);
    try {
      bitmap=await createImageBitmap(original, {resizeWidth:Math.max(1,Math.round(original.width*scale)),
        resizeHeight:Math.max(1,Math.round(original.height*scale)),resizeQuality:"high"});
    } finally { original.close(); }
  }
  const thumbnail=document.createElement("canvas");
  thumbnail.width=thumbnail.height=64;
  const scale=Math.min(64/bitmap.width,64/bitmap.height);
  const w=bitmap.width*scale,h=bitmap.height*scale;
  thumbnail.getContext("2d").drawImage(bitmap,(64-w)/2,(64-h)/2,w,h);
  return {name:file.name,bitmap,url:thumbnail.toDataURL("image/png")};
}
input.addEventListener("change", async () => {
  const files=Array.from(input.files);
  input.value="";
  if (busy || !files.length) return;
  busy=true; input.disabled=true; draw();
  announce("Opening photos…");
  let loaded=0, skipped=0, extra=0;
  for (const file of files) {
    if (photos.length >= max) { extra++; continue; }
    try { photos.push(await decode(file)); loaded++; }
    catch { skipped++; }
  }
  busy=false; input.disabled=false; render();
  announce((loaded ? loaded + " added. " : "") + (skipped ? skipped + " couldn’t open (supported formats, up to 25 MB each). " : "") + (extra ? "The sheet holds six photos. " : "") + photos.length + " of 6 frames.");
});
title.addEventListener("input",draw);
for (const control of [columns,paper]) control.addEventListener("change",() => {
  try { localStorage.setItem(settingsKey,JSON.stringify({columns:columns.value,paper:paper.value})); } catch {}
  draw();
});
by("save").addEventListener("click",() => {
  if (!photos.length || busy) return;
  canvas.toBlob(blob => {
    if (!blob) { announce("Couldn’t export the sheet. Try again."); return; }
    const url=URL.createObjectURL(blob), a=document.createElement("a");
    const filename=title.value.trim().replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase();
    a.href=url; a.download=(filename || "contact-strip")+".png";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    announce("PNG ready. Check your downloads.");
  },"image/png");
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
draw();