"use strict";

const get = id => document.getElementById(id);
const key = "roundloom:v1";
const inputs = [...document.querySelectorAll(".stepper input")];
const clock = document.querySelector(".clock");
const dial = document.querySelector(".dial");
let plan = { work: 30, rest: 10, rounds: 6 };
let saved = [];
let sound = true;
let audio;
let timer;
let startTime;
let elapsed = 0;
let state = "ready";
let lastPhase = "";

function validPlan(item) {
  return inputs.every(input => Number.isInteger(item?.[input.id]) &&
    item[input.id] >= Number(input.min) && item[input.id] <= Number(input.max));
}

function persist() {
  try {
    localStorage.setItem(key, JSON.stringify({ plan, saved, sound }));
  } catch {
    get("notice").textContent = "Storage is unavailable. Changes will last for this session only.";
  }
}

try {
  const data = JSON.parse(localStorage.getItem(key));
  if (validPlan(data?.plan)) plan = data.plan;
  if (Array.isArray(data?.saved)) {
    saved = data.saved.filter(item => validPlan(item) && typeof item.name === "string");
  }
  sound = data?.sound !== false;
} catch {
  get("notice").textContent = "Saved settings could not be read on this device.";
}

function format(seconds) {
  const pad = n => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ":" : "") + pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
}

function prepareSound() {
  if (!sound) return;
  try {
    audio ||= new AudioContext();
    audio.resume().catch(soundProblem);
  } catch {
    soundProblem();
  }
}

function soundProblem() {
  get("notice").textContent = "Audio is unavailable. Follow the phase shown on the dial.";
}

function cue(phase) {
  if (!audio || !sound) return;
  const tones = phase === "Done" ? [660, 880, 1100] : phase === "Work" ? [880, 880] : [440];
  try {
    tones.forEach((frequency, index) => {
      const start = audio.currentTime + index * 0.15;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.14);
    });
  } catch {
    soundProblem();
  }
}

function showSound() {
  get("sound").setAttribute("aria-pressed", String(sound));
  get("sound-name").textContent = sound ? "Sound on" : "Sound off";
}

get("sound").onclick = () => {
  sound = !sound;
  showSound();
  persist();
  prepareSound();
  if (sound) cue("Rest");
};

function display(id, text) {
  if (get(id).textContent !== text) get(id).textContent = text;
}

function render() {
  const cycle = plan.work + plan.rest;
  const total = cycle * plan.rounds - plan.rest;
  if (state === "running") elapsed = (performance.now() - startTime) / 1000;
  if (elapsed >= total) {
    elapsed = total;
    state = "done";
    clearInterval(timer);
  }
  const round = Math.min(plan.rounds, Math.floor(elapsed / cycle) + 1);
  const offset = elapsed - (round - 1) * cycle;
  const resting = offset >= plan.work && round < plan.rounds;
  const phase = resting ? "Rest" : "Work";
  const remaining = (resting ? cycle : plan.work) - offset;
  const label = { ready: "Ready", running: phase, paused: "Paused", done: "Done" }[state];
  const transition = round + phase;
  if (state === "running" && lastPhase !== transition) cue(phase);
  if (state === "done" && lastPhase !== "done") cue("Done");
  lastPhase = state === "running" ? transition : state;
  const next = resting || !plan.rest ? "Work" : "Rest";
  const upcoming = round === plan.rounds ? "Finish" : next;
  const note = { ready: "Next · Work", running: "Next · " + upcoming,
    paused: phase + " interval", done: "Workout complete" }[state];
  clock.dataset.phase = label;
  dial.style.setProperty("--fill", 100 * remaining / (resting ? plan.rest : plan.work) + "%");
  display("time", format(Math.ceil(remaining)));
  display("phase", label);
  display("next", note);
  display("round", "Round " + round + " of " + plan.rounds);
  display("total", format(total) + " total");
  display("left", format(Math.ceil(total - elapsed)) + " left");
  display("action", { ready: "Start", running: "Pause", paused: "Resume", done: "Restart" }[state]);
  get("start").classList.toggle("running", state === "running");
  get("editor").disabled = state === "running" || state === "paused";
  display("hint", get("editor").disabled ? "Reset to edit intervals." : "Rest only between rounds.");
}

function reset() {
  clearInterval(timer);
  elapsed = 0;
  state = "ready";
  render();
}
get("reset").onclick = reset;
get("start").onclick = () => {
  if (state === "running") {
    render();
    clearInterval(timer);
    if (state === "done") return;
    state = "paused";
  } else {
    if (state === "done") elapsed = 0;
    prepareSound();
    startTime = performance.now() - elapsed * 1000;
    state = "running";
    timer = setInterval(render, 50);
  }
  render();
};
document.addEventListener("visibilitychange", render);

function setValue(input, raw, commit) {
  const value = Math.max(+input.min, Math.min(+input.max, Math.round(raw)));
  if (commit) input.value = value;
  plan[input.id] = value;
  persist();
  reset();
}

function showPlan() {
  inputs.forEach(input => { input.value = plan[input.id]; });
  reset();
}

for (const input of inputs) {
  input.oninput = () => {
    if (Number.isFinite(input.valueAsNumber)) setValue(input, input.valueAsNumber, false);
  };
  input.onblur = () => setValue(input, Number(input.value || plan[input.id]), true);
  input.previousElementSibling.onclick = () => setValue(input, plan[input.id] - 1, true);
  input.nextElementSibling.onclick = () => setValue(input, plan[input.id] + 1, true);
}

function showRoutines() {
  get("count").textContent = saved.length;
  get("saved").replaceChildren();
  saved.forEach((routine, index) => {
    const row = document.createElement("li");
    const load = document.createElement("button");
    const info = document.createElement("small");
    const remove = document.createElement("button");
    load.textContent = routine.name;
    info.textContent = routine.work + "s work · " + routine.rest + "s rest · " + routine.rounds + " rounds";
    load.append(info);
    load.onclick = () => {
      plan = { work: routine.work, rest: routine.rest, rounds: routine.rounds };
      showPlan();
      persist();
      get("routines").open = false;
      get("start").focus();
    };
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", "Delete " + routine.name);
    remove.onclick = () => {
      saved.splice(index, 1);
      persist();
      showRoutines();
    };
    row.append(load, remove);
    get("saved").append(row);
  });
}
get("save").onsubmit = event => {
  event.preventDefault();
  const name = get("name").value.trim();
  if (!name) return;
  saved.unshift({ name, ...plan });
  get("name").value = "";
  persist();
  showRoutines();
};
showPlan();
showSound();
showRoutines();
