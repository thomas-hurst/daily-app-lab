"use strict";

const tracks = ["white", "pink", "brown"];
const storageKey = "stillgrain-mixer:v1";
const defaults = { white: 22, pink: 40, brown: 18, timer: 0 };
const settings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
  for (const id of tracks) {
    if (Number.isInteger(saved[id]) && saved[id] >= 0 && saved[id] <= 100) settings[id] = saved[id];
  }
  if ([0, 15, 30, 60].includes(saved.timer)) settings.timer = saved.timer;
} catch { /* Storage may be unavailable in private browsers. */ }

const playback = document.querySelector("[data-testid=playback]");
const statusText = document.querySelector("[data-testid=playback-status]");
const timer = document.querySelector("#timer");
const timerHelp = document.querySelector("#timer-help");
const problem = document.querySelector("#problem");
const canvas = document.querySelector("#signal");
const pen = canvas.getContext("2d");
const channelGains = {};
const masterLevel = 0.42;
let context, master, analyser, trace;
let playing = false;
let deadline = 0;
let clock = 0;
let frame = 0;

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* The mix still works in memory. */ }
}

function makeNoiseBuffer(id) {
  const rate = context.sampleRate;
  const length = rate * 7;
  const overlap = Math.floor(rate * .08);
  const samples = new Float32Array(length + overlap);
  let previous = 0, p0 = 0, p1 = 0, p2 = 0;
  let energy = 0;
  for (let index = 0; index < samples.length; index++) {
    const white = Math.random() * 2 - 1;
    let value = white;
    if (id === "pink") {
      p0 = .99765 * p0 + white * .099046;
      p1 = .963 * p1 + white * .2965164;
      p2 = .57 * p2 + white * 1.0526913;
      value = p0 + p1 + p2 + white * .1848;
    } else if (id === "brown") {
      previous = (previous + .02 * white) / 1.02;
      value = previous;
    }
    samples[index] = value;
    energy += value * value;
  }
  const buffer = context.createBuffer(1, length, rate);
  const out = buffer.getChannelData(0);
  const scale = .19 / Math.sqrt(energy / samples.length);
  for (let index = 0; index < length; index++) {
    let value = samples[index + overlap];
    if (index >= length - overlap) {
      // Crossfade into the material immediately preceding the start of the loop.
      const offset = index - (length - overlap);
      const angle = (offset + 1) / overlap * Math.PI / 2;
      value = value * Math.cos(angle) + samples[offset] * Math.sin(angle);
    }
    out[index] = Math.max(-1, Math.min(1, value * scale));
  }
  return buffer;
}

function connectAudio() {
  master = context.createGain();
  master.gain.value = 0;
  analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  trace = new Uint8Array(analyser.fftSize);
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.ratio.value = 12;
  master.connect(limiter).connect(analyser).connect(context.destination);
  for (const id of tracks) {
    const source = context.createBufferSource();
    source.buffer = makeNoiseBuffer(id);
    source.loop = true;
    const level = context.createGain();
    level.gain.value = settings[id] / 100;
    source.connect(level).connect(master);
    channelGains[id] = level;
    source.start();
  }
}

function draw() {
  if (!pen) return;
  const width = canvas.width, height = canvas.height;
  pen.clearRect(0, 0, width, height);
  pen.beginPath();
  pen.lineWidth = 2;
  pen.strokeStyle = "#e0f7b3";
  if (playing) analyser.getByteTimeDomainData(trace);
  for (let x = 0; x < width; x++) {
    const sample = playing ? (trace[Math.floor(x * trace.length / width)] - 128) / 128 : 0;
    const y = height / 2 - Math.max(-1, Math.min(1, sample * 6)) * (height * .45);
    if (x === 0) pen.moveTo(x, y);
    else pen.lineTo(x, y);
  }
  pen.stroke();
}

function paintLoop() {
  draw();
  if (playing && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    frame = requestAnimationFrame(paintLoop);
  }
}

function refreshTimer() {
  if (!deadline || !playing) {
    timerHelp.textContent = "Choose when the mix fades out.";
    return;
  }
  const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  if (!remaining) { void pause(); return; }
  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, "0");
  timerHelp.textContent = "Fades out in " + minutes + ":" + seconds;
}

function setTimer() {
  clearInterval(clock);
  deadline = playing && settings.timer ? Date.now() + settings.timer * 60000 : 0;
  if (playing) {
    const now = context.currentTime;
    const gain = master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(masterLevel, now + .16);
    if (deadline) {
      const end = now + settings.timer * 60;
      gain.setValueAtTime(masterLevel, end - 1);
      gain.linearRampToValueAtTime(0, end);
      clock = setInterval(refreshTimer, 500);
    }
  }
  refreshTimer();
}

function showState() {
  document.body.toggleAttribute("data-playing", playing);
  statusText.textContent = playing ? "Playing" : "Paused";
  document.querySelector("#play-label").textContent = playing ? "Pause mix" : "Play mix";
  playback.setAttribute("aria-pressed", String(playing));
  cancelAnimationFrame(frame);
  paintLoop();
}

async function pause() {
  if (!playing) return;
  playing = false;
  playback.disabled = true;
  setTimer();
  showState();
  try {
    if (context.state === "running") {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + .12);
      await new Promise(resolve => setTimeout(resolve, 140));
      await context.suspend();
    }
  } finally { playback.disabled = false; }
}

playback.addEventListener("click", async () => {
  if (playing) { await pause(); return; }
  playback.disabled = true;
  problem.hidden = true;
  try {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error("Audio unavailable");
      context = new Audio();
    }
    await context.resume();
    if (!master) connectAudio();
    playing = true;
    setTimer();
    showState();
  } catch {
    problem.textContent = "Audio could not start. Check that sound is allowed in this browser, then try again.";
    problem.hidden = false;
  } finally { playback.disabled = false; }
});

for (const id of tracks) {
  const input = document.getElementById(id);
  const level = document.getElementById(id + "-level");
  input.value = String(settings[id]);
  function showLevel() {
    level.textContent = input.value + "%";
    input.setAttribute("aria-valuetext", input.value + " percent");
  }
  showLevel();
  input.addEventListener("input", () => {
    settings[id] = Number(input.value);
    if (channelGains[id]) channelGains[id].gain.setTargetAtTime(settings[id] / 100, context.currentTime, .035);
    showLevel();
    persist();
  });
}
timer.value = String(settings.timer);
timer.addEventListener("change", () => {
  settings.timer = Number(timer.value);
  persist();
  setTimer();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && playing) refreshTimer();
});
showState();
