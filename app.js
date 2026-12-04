(() => {
  const MODES = {
    work: {
      label: "Work",
      status: "Focus",
      durationSeconds: 25 * 60,
    },
    break: {
      label: "Break",
      status: "Rest",
      durationSeconds: 5 * 60,
    },
  };

  const cardEl = document.querySelector(".timer-card");
  const modeButtons = document.querySelectorAll(".mode-btn");
  const statusLabelEl = document.getElementById("status-label");
  const timeDisplayEl = document.getElementById("time-display");
  const toggleBtn = document.getElementById("toggle-btn");
  const resetBtn = document.getElementById("reset-btn");
  const sessionCountEl = document.getElementById("session-count");
  const soundToggleBtn = document.getElementById("sound-toggle");
  const progressCircle = document.getElementById("progress-circle");

  const radius = progressCircle.r.baseVal.value;
  const circumference = 2 * Math.PI * radius;
  progressCircle.style.strokeDasharray = `${circumference}`;
  progressCircle.style.strokeDashoffset = "0";

  let currentMode = "work";
  let remainingSeconds = MODES.work.durationSeconds;
  let isRunning = false;
  let endTimestamp = null;
  let intervalId = null;
  let completedSessions = 0;
  let chimeEnabled = true;
  let audioCtx = null;

  function ensureAudioContext() {
    if (!chimeEnabled) return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playGentleChime() {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Soft major-sixth / octave bell intervals for a calm finish
    const notes = [
      { freq: 523.25, start: 0, duration: 1.4, gain: 0.14 },     // C5
      { freq: 659.25, start: 0.22, duration: 1.5, gain: 0.12 },  // E5
      { freq: 783.99, start: 0.44, duration: 1.8, gain: 0.1 },   // G5
    ];

    notes.forEach(({ freq, start, duration, gain }) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);

      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * 2, now + start);
      overtoneGain.gain.setValueAtTime(0.15, now + start);

      env.gain.setValueAtTime(0.0001, now + start);
      env.gain.linearRampToValueAtTime(gain, now + start + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(ctx.destination);

      osc.start(now + start);
      overtone.start(now + start);
      osc.stop(now + start + duration + 0.05);
      overtone.stop(now + start + duration + 0.05);
    });
  }

  function formatTime(totalSeconds) {
    const clamped = Math.max(0, Math.ceil(totalSeconds));
    const minutes = Math.floor(clamped / 60);
    const seconds = clamped % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function updateDisplay() {
    const modeConfig = MODES[currentMode];
    const formatted = formatTime(remainingSeconds);

    timeDisplayEl.textContent = formatted;
    statusLabelEl.textContent = modeConfig.status;
    document.title = `${formatted} · ${modeConfig.label} — Pomodoro`;

    const progress = 1 - remainingSeconds / modeConfig.durationSeconds;
    const offset = circumference * Math.min(1, Math.max(0, progress));
    progressCircle.style.strokeDashoffset = `${offset}`;

    toggleBtn.textContent = isRunning ? "Pause" : "Start";
    cardEl.dataset.mode = currentMode;

    modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === currentMode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    sessionCountEl.textContent =
      completedSessions === 1
        ? "1 session completed"
        : `${completedSessions} sessions completed`;
  }

  function stopTimer() {
    isRunning = false;
    endTimestamp = null;
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function handleTimerComplete() {
    stopTimer();
    playGentleChime();

    if (currentMode === "work") {
      completedSessions += 1;
      currentMode = "break";
    } else {
      currentMode = "work";
    }

    remainingSeconds = MODES[currentMode].durationSeconds;
    updateDisplay();
  }

  function tick() {
    if (!isRunning || endTimestamp === null) return;
    const msLeft = endTimestamp - Date.now();
    remainingSeconds = Math.max(0, msLeft / 1000);

    if (remainingSeconds <= 0) {
      handleTimerComplete();
      return;
    }

    updateDisplay();
  }

  function startTimer() {
    if (isRunning) return;
    ensureAudioContext();
    isRunning = true;
    endTimestamp = Date.now() + remainingSeconds * 1000;
    intervalId = setInterval(tick, 250);
    updateDisplay();
  }

  function pauseTimer() {
    if (!isRunning) return;
    tick();
    stopTimer();
    updateDisplay();
  }

  function resetTimer() {
    stopTimer();
    remainingSeconds = MODES[currentMode].durationSeconds;
    updateDisplay();
  }

  function switchMode(mode) {
    if (!MODES[mode] || mode === currentMode) return;
    stopTimer();
    currentMode = mode;
    remainingSeconds = MODES[mode].durationSeconds;
    updateDisplay();
  }

  toggleBtn.addEventListener("click", () => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  resetBtn.addEventListener("click", resetTimer);

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchMode(btn.dataset.mode));
  });

  soundToggleBtn.addEventListener("click", () => {
    chimeEnabled = !chimeEnabled;
    soundToggleBtn.textContent = chimeEnabled ? "Chime: On" : "Chime: Off";
    soundToggleBtn.setAttribute("aria-pressed", String(chimeEnabled));
    if (chimeEnabled) {
      ensureAudioContext();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.target.tagName === "BUTTON") return;
    if (event.code === "Space") {
      event.preventDefault();
      if (isRunning) {
        pauseTimer();
      } else {
        startTimer();
      }
    } else if (event.key.toLowerCase() === "r") {
      resetTimer();
    }
  });

  updateDisplay();
})();
