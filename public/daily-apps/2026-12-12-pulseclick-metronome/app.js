(() => {
  const STORAGE_KEY = "pulseclick-metronome::2026-12-12-pulseclick-metronome";
  const DEFAULTS = {
    tempo: 120,
    signature: "4/4",
    subdivisions: "1",
    sound: "click",
    accent: 75,
    volume: 70
  };

  const SOUND_PRESETS = {
    click: {
      waveform: "square",
      regularFreq: 880,
      accentFreq: 1320,
      subdivisionFreq: 1040,
      regularFilter: 3000,
      accentFilter: 4500,
      decay: 0.045,
      gain: 0.12
    },
    wood: {
      waveform: "triangle",
      regularFreq: 540,
      accentFreq: 860,
      subdivisionFreq: 640,
      regularFilter: 1800,
      accentFilter: 2800,
      decay: 0.055,
      gain: 0.14
    },
    soft: {
      waveform: "sine",
      regularFreq: 760,
      accentFreq: 1100,
      subdivisionFreq: 900,
      regularFilter: 1400,
      accentFilter: 2200,
      decay: 0.07,
      gain: 0.1
    }
  };

  const els = {
    startButton: document.getElementById("start-button"),
    playbackStatus: document.querySelector('[data-testid="playback-status"]'),
    tempoInput: document.getElementById("tempo-input"),
    tapButton: document.getElementById("tap-button"),
    timeSignature: document.getElementById("time-signature"),
    subdivisions: document.getElementById("subdivisions"),
    soundSelect: document.getElementById("sound-select"),
    accentStrength: document.getElementById("accent-strength"),
    accentOutput: document.getElementById("accent-output"),
    volume: document.getElementById("volume"),
    volumeOutput: document.getElementById("volume-output"),
    beatDots: document.getElementById("beat-dots"),
    progressFill: document.getElementById("progress-fill"),
    measureLabel: document.getElementById("measure-label")
  };

  const state = loadState();
  let isPlaying = false;
  let audioContext = null;
  let masterGain = null;
  let schedulerId = null;
  let nextStepTime = 0;
  let stepIndex = 0;
  let scheduledTimers = [];
  let tapTimes = [];

  init();

  function init() {
    applyStateToUI();
    renderMeasureDots();
    setMeasureVisual(0, false, false, 0, true);
    updateStatus();
    bindEvents();
  }

  function bindEvents() {
    els.startButton.addEventListener("click", togglePlayback);
    els.tapButton.addEventListener("click", handleTapTempo);

    els.tempoInput.addEventListener("change", commitTempoFromInput);
    els.tempoInput.addEventListener("blur", commitTempoFromInput);
    els.tempoInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commitTempoFromInput();
        els.tempoInput.blur();
      }
    });

    els.timeSignature.addEventListener("change", () => {
      state.signature = els.timeSignature.value;
      renderMeasureDots();
      setMeasureVisual(stepIndex, false, false, 0, true);
      persistState();
    });

    els.subdivisions.addEventListener("change", () => {
      state.subdivisions = els.subdivisions.value;
      persistState();
    });

    els.soundSelect.addEventListener("change", () => {
      state.sound = els.soundSelect.value;
      persistState();
    });

    els.accentStrength.addEventListener("input", () => {
      state.accent = clampNumber(els.accentStrength.value, 0, 100, DEFAULTS.accent);
      els.accentOutput.textContent = `${state.accent}%`;
      persistState();
    });

    els.volume.addEventListener("input", () => {
      state.volume = clampNumber(els.volume.value, 0, 100, DEFAULTS.volume);
      els.volumeOutput.textContent = `${state.volume}%`;
      if (masterGain) {
        masterGain.gain.setValueAtTime(state.volume / 100, audioContext.currentTime);
      }
      persistState();
    });

    document.addEventListener("keydown", handleGlobalKeydown);
    window.addEventListener("pagehide", stopSchedulerOnly);
  }

  function loadState() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      stored = null;
    }

    return {
      tempo: sanitizeTempo(stored?.tempo ?? DEFAULTS.tempo),
      signature: sanitizeSignature(stored?.signature ?? DEFAULTS.signature),
      subdivisions: sanitizeSubdivisions(stored?.subdivisions ?? DEFAULTS.subdivisions),
      sound: sanitizeSound(stored?.sound ?? DEFAULTS.sound),
      accent: clampNumber(stored?.accent ?? DEFAULTS.accent, 0, 100, DEFAULTS.accent),
      volume: clampNumber(stored?.volume ?? DEFAULTS.volume, 0, 100, DEFAULTS.volume)
    };
  }

  function applyStateToUI() {
    els.tempoInput.value = String(state.tempo);
    els.timeSignature.value = state.signature;
    els.subdivisions.value = state.subdivisions;
    els.soundSelect.value = state.sound;
    els.accentStrength.value = String(state.accent);
    els.volume.value = String(state.volume);
    els.accentOutput.textContent = `${state.accent}%`;
    els.volumeOutput.textContent = `${state.volume}%`;
    els.startButton.textContent = "Start";
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage failures.
    }
    updateStatus();
  }

  function updateStatus() {
    els.playbackStatus.textContent = `${isPlaying ? "Playing" : "Stopped"} • ${state.tempo} BPM`;
  }

  function sanitizeTempo(value) {
    return clampNumber(value, 30, 300, DEFAULTS.tempo);
  }

  function sanitizeSignature(value) {
    const allowed = new Set(["2/4", "3/4", "4/4", "5/4", "6/8", "7/8", "9/8", "12/8"]);
    return allowed.has(value) ? value : DEFAULTS.signature;
  }

  function sanitizeSubdivisions(value) {
    const allowed = new Set(["1", "2", "3", "4"]);
    return allowed.has(value) ? value : DEFAULTS.subdivisions;
  }

  function sanitizeSound(value) {
    return Object.prototype.hasOwnProperty.call(SOUND_PRESETS, value) ? value : DEFAULTS.sound;
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number.parseFloat(value);
    if (!Number.isFinite(number)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function getSignatureParts() {
    const [beats, note] = state.signature.split("/").map((piece) => Number.parseInt(piece, 10));
    return {
      beatsPerMeasure: Number.isFinite(beats) && beats > 0 ? beats : 4,
      noteValue: Number.isFinite(note) && note > 0 ? note : 4
    };
  }

  function getStepInfo() {
    const { beatsPerMeasure, noteValue } = getSignatureParts();
    const subdivisions = Math.max(1, Number.parseInt(state.subdivisions, 10) || 1);
    const beatSeconds = (60 / state.tempo) * (4 / noteValue);
    const stepSeconds = beatSeconds / subdivisions;
    return {
      beatsPerMeasure,
      noteValue,
      subdivisions,
      beatSeconds,
      stepSeconds,
      stepsPerMeasure: beatsPerMeasure * subdivisions
    };
  }

  function renderMeasureDots() {
    const { beatsPerMeasure } = getSignatureParts();
    els.beatDots.innerHTML = "";
    els.beatDots.style.gridTemplateColumns = `repeat(${Math.max(1, beatsPerMeasure)}, minmax(0, 1fr))`;

    for (let i = 0; i < beatsPerMeasure; i += 1) {
      const item = document.createElement("li");
      item.setAttribute("data-beat", String(i));
      els.beatDots.appendChild(item);
    }

    els.measureLabel.textContent = `1 of ${beatsPerMeasure}`;
  }

  function setMeasureVisual(step, isAccent, isSubdivision, progressRatio, immediate = false) {
    const dots = Array.from(els.beatDots.children);
    const { beatsPerMeasure, subdivisions } = getStepInfo();
    const beatIndex = Math.floor(step / subdivisions) % beatsPerMeasure;

    dots.forEach((dot, index) => {
      dot.classList.toggle("is-active", index === beatIndex);
      dot.classList.toggle("is-accent", index === beatIndex && isAccent);
    });

    els.measureLabel.textContent = `${beatIndex + 1} of ${beatsPerMeasure}`;
    els.progressFill.style.width = `${Math.max(0, Math.min(100, progressRatio * 100))}%`;

    if (!immediate) {
      if (isSubdivision && !isAccent) {
        clearDotClassesAfter(beatIndex, 95, false, true);
      } else {
        clearDotClassesAfter(beatIndex, isAccent ? 180 : 120, false, false);
      }
    }
  }

  function clearDotClassesAfter(index, delay, keepActive, keepAccent) {
    const dot = els.beatDots.children[index];
    if (!dot) {
      return;
    }

    window.setTimeout(() => {
      if (!keepActive) {
        dot.classList.remove("is-active");
      }
      if (!keepAccent) {
        dot.classList.remove("is-accent");
      }
    }, delay);
  }

  function ensureAudio() {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioContext.createGain();
      masterGain.gain.value = state.volume / 100;
      masterGain.connect(audioContext.destination);
    }
    return audioContext.resume();
  }

  async function togglePlayback() {
    if (isPlaying) {
      stopPlayback();
      return;
    }

    try {
      await ensureAudio();
    } catch {
      return;
    }

    isPlaying = true;
    els.startButton.textContent = "Stop";
    updateStatus();

    const { stepSeconds } = getStepInfo();
    nextStepTime = audioContext.currentTime + 0.06;
    stepIndex = 0;
    scheduleStep(nextStepTime, true);
    schedulerId = window.setInterval(scheduleAhead, 25);
    // If tempo or meter changes during playback, the scheduler adapts on the next pass.
    void stepSeconds;
  }

  function stopPlayback() {
    isPlaying = false;
    els.startButton.textContent = "Start";
    updateStatus();
    stopSchedulerOnly();
    setMeasureVisual(0, false, false, 0, true);
  }

  function stopSchedulerOnly() {
    if (schedulerId !== null) {
      window.clearInterval(schedulerId);
      schedulerId = null;
    }
    scheduledTimers.forEach((timer) => window.clearTimeout(timer));
    scheduledTimers = [];
  }

  function scheduleAhead() {
    if (!isPlaying || !audioContext) {
      return;
    }

    const horizon = audioContext.currentTime + 0.15;
    while (nextStepTime < horizon) {
      scheduleStep(nextStepTime, false);
      const info = getStepInfo();
      nextStepTime += info.stepSeconds;
      stepIndex = (stepIndex + 1) % info.stepsPerMeasure;
    }
  }

  function scheduleStep(time, immediate) {
    const info = getStepInfo();
    const beatIndex = Math.floor(stepIndex / info.subdivisions) % info.beatsPerMeasure;
    const subdivisionIndex = stepIndex % info.subdivisions;
    const isBeat = subdivisionIndex === 0;
    const isAccent = isBeat && beatIndex === 0;
    const progressRatio = stepIndex / info.stepsPerMeasure;

    playClick(time, isAccent, !isBeat);

    const delay = Math.max(0, (time - (audioContext ? audioContext.currentTime : 0)) * 1000);
    const timer = window.setTimeout(() => {
      setMeasureVisual(stepIndex, isAccent, !isBeat, progressRatio, immediate);
    }, delay);
    scheduledTimers.push(timer);
    if (scheduledTimers.length > 200) {
      scheduledTimers = scheduledTimers.slice(-120);
    }
  }

  function playClick(time, isAccent, isSubdivision) {
    if (!audioContext || !masterGain) {
      return;
    }

    const preset = SOUND_PRESETS[state.sound] ?? SOUND_PRESETS.click;
    const oscillator = audioContext.createOscillator();
    const clickGain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();

    const accentAmount = state.accent / 100;
    const level = state.volume / 100;
    const peakBase = preset.gain * level;
    const peak = isSubdivision
      ? peakBase * 0.58
      : peakBase * (isAccent ? (1 + accentAmount * 2.2) : (0.95 + accentAmount * 0.18));
    const frequency = isSubdivision
      ? preset.subdivisionFreq
      : isAccent
        ? preset.accentFreq + accentAmount * 60
        : preset.regularFreq;
    const filterFrequency = isAccent ? preset.accentFilter : preset.regularFilter;

    oscillator.type = preset.waveform;
    oscillator.frequency.setValueAtTime(frequency, time);

    filter.type = isSubdivision ? "bandpass" : "highpass";
    filter.frequency.setValueAtTime(filterFrequency, time);
    filter.Q.setValueAtTime(isAccent ? 1.2 : 0.9, time);

    clickGain.gain.setValueAtTime(0.0001, time);
    clickGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.003);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, time + preset.decay);

    oscillator.connect(filter);
    filter.connect(clickGain);
    clickGain.connect(masterGain);

    oscillator.start(time);
    oscillator.stop(time + preset.decay + 0.03);
  }

  function commitTempoFromInput() {
    const nextTempo = sanitizeTempo(els.tempoInput.value);
    state.tempo = nextTempo;
    els.tempoInput.value = String(nextTempo);
    persistState();
  }

  function handleTapTempo() {
    const now = performance.now();
    tapTimes.push(now);
    tapTimes = tapTimes.slice(-5);

    if (tapTimes.length >= 2) {
      const intervals = [];
      for (let i = 1; i < tapTimes.length; i += 1) {
        intervals.push(tapTimes[i] - tapTimes[i - 1]);
      }
      const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
      if (Number.isFinite(average) && average > 0) {
        state.tempo = sanitizeTempo(60000 / average);
        els.tempoInput.value = String(state.tempo);
        persistState();
      }
    }

    window.clearTimeout(handleTapTempo.resetTimer);
    handleTapTempo.resetTimer = window.setTimeout(() => {
      tapTimes = [];
    }, 1500);
  }

  function handleGlobalKeydown(event) {
    const target = event.target;
    const isEditable = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable;

    if (event.code === "Space" && !isEditable) {
      event.preventDefault();
      togglePlayback();
      return;
    }

    if (event.key === "Enter" && target === els.tempoInput) {
      event.preventDefault();
      commitTempoFromInput();
      return;
    }

    if (isEditable && target !== els.tempoInput) {
      return;
    }

    const step = event.shiftKey ? 10 : 1;

    if (event.key === "ArrowUp" || event.key === "ArrowRight") {
      event.preventDefault();
      setTempo(state.tempo + step);
    }

    if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
      event.preventDefault();
      setTempo(state.tempo - step);
    }
  }

  function setTempo(value) {
    const nextTempo = sanitizeTempo(value);
    state.tempo = nextTempo;
    els.tempoInput.value = String(nextTempo);
    persistState();
  }
})();