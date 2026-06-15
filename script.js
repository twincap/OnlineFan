const app = document.querySelector(".app-shell");
const powerButton = document.querySelector("#powerButton");
const soundButton = document.querySelector("#soundButton");
const powerState = document.querySelector("#powerState");
const countdown = document.querySelector("#countdown");
const soundState = document.querySelector("#soundState");
const designName = document.querySelector("#designName");
const speedButtons = [...document.querySelectorAll("[data-speed]")];
const timerButtons = [...document.querySelectorAll("[data-minutes]")];
const designButtons = [...document.querySelectorAll("[data-design-choice]")];

const designLabels = {
  aero: "에어로",
  mono: "모노",
  sunset: "선셋",
  forest: "포레스트",
};

const state = {
  isOn: false,
  speed: 3,
  design: "aero",
  timerMinutes: 0,
  timerEndsAt: null,
  timerId: null,
  soundEnabled: false,
};

const fanAudio = {
  context: null,
  source: null,
  filter: null,
  gain: null,
  buffer: null,
};

function updateFanMotion() {
  const spinDurations = {
    1: 1.55,
    2: 1.16,
    3: 0.82,
    4: 0.52,
    5: 0.32,
  };
  const windDurations = {
    1: 3.4,
    2: 2.9,
    3: 2.35,
    4: 1.85,
    5: 1.35,
  };
  const windOpacity = {
    1: 0.32,
    2: 0.44,
    3: 0.56,
    4: 0.7,
    5: 0.84,
  };
  const windSpread = {
    1: 0.72,
    2: 0.92,
    3: 1.08,
    4: 1.26,
    5: 1.48,
  };

  app.dataset.speed = String(state.speed);
  app.style.setProperty("--spin-duration", `${spinDurations[state.speed]}s`);
  app.style.setProperty("--wind-duration", `${windDurations[state.speed]}s`);
  app.style.setProperty("--wind-size", state.speed);
  app.style.setProperty("--wind-opacity", windOpacity[state.speed]);
  app.style.setProperty("--wind-spread", windSpread[state.speed]);
}

function createNoiseBuffer(context) {
  const seconds = 1.5;
  const frameCount = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, frameCount, context.sampleRate);
  const output = buffer.getChannelData(0);
  let last = 0;

  for (let i = 0; i < frameCount; i += 1) {
    const white = Math.random() * 2 - 1;
    last = last * 0.86 + white * 0.14;
    output[i] = last * 0.72 + white * 0.08;
  }

  return buffer;
}

function ensureAudioGraph() {
  if (!fanAudio.context) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return false;
    }
    fanAudio.context = new AudioContextClass();
    fanAudio.buffer = createNoiseBuffer(fanAudio.context);
    fanAudio.filter = fanAudio.context.createBiquadFilter();
    fanAudio.filter.type = "lowpass";
    fanAudio.gain = fanAudio.context.createGain();
    fanAudio.gain.gain.value = 0;
    fanAudio.filter.connect(fanAudio.gain);
    fanAudio.gain.connect(fanAudio.context.destination);
  }

  return true;
}

function stopFanSound() {
  if (fanAudio.source) {
    try {
      fanAudio.source.stop();
    } catch {
      // The source may already have been stopped by the browser.
    }
    fanAudio.source.disconnect();
    fanAudio.source = null;
  }

  if (fanAudio.gain && fanAudio.context) {
    fanAudio.gain.gain.cancelScheduledValues(fanAudio.context.currentTime);
    fanAudio.gain.gain.setTargetAtTime(0, fanAudio.context.currentTime, 0.04);
  }
}

async function startFanSound() {
  if (!state.soundEnabled || !state.isOn || !ensureAudioGraph()) {
    return;
  }

  if (fanAudio.context.state === "suspended") {
    await fanAudio.context.resume();
  }

  if (!fanAudio.source) {
    const source = fanAudio.context.createBufferSource();
    source.buffer = fanAudio.buffer;
    source.loop = true;
    source.connect(fanAudio.filter);
    source.start();
    fanAudio.source = source;
  }

  updateFanSound();
}

function updateFanSound() {
  if (!fanAudio.context || !fanAudio.gain || !fanAudio.filter) {
    return;
  }

  const now = fanAudio.context.currentTime;
  const volumeBySpeed = {
    1: 0.015,
    2: 0.022,
    3: 0.032,
    4: 0.043,
    5: 0.056,
  };
  const filterBySpeed = {
    1: 520,
    2: 680,
    3: 860,
    4: 1080,
    5: 1320,
  };
  const targetGain = state.soundEnabled && state.isOn ? volumeBySpeed[state.speed] : 0;

  fanAudio.gain.gain.cancelScheduledValues(now);
  fanAudio.filter.frequency.cancelScheduledValues(now);
  fanAudio.gain.gain.setTargetAtTime(targetGain, now, 0.05);
  fanAudio.filter.frequency.setTargetAtTime(filterBySpeed[state.speed], now, 0.08);
}

function updateSoundButton() {
  soundButton.classList.toggle("is-selected", state.soundEnabled);
  soundButton.setAttribute("aria-pressed", String(state.soundEnabled));
  soundButton.setAttribute("aria-label", state.soundEnabled ? "선풍기 소리 끄기" : "선풍기 소리 켜기");
  soundState.textContent = state.soundEnabled ? "소리 켜짐" : "소리 꺼짐";
  app.classList.toggle("sound-on", state.soundEnabled && state.isOn);
}

function updatePower() {
  app.classList.toggle("is-on", state.isOn);
  powerButton.setAttribute("aria-pressed", String(state.isOn));
  powerState.textContent = state.isOn ? `켜짐 ${state.speed}단` : "꺼짐";
  updateSoundButton();
  if (state.isOn) {
    startFanSound();
  } else {
    stopFanSound();
  }
}

function updateSpeedButtons() {
  speedButtons.forEach((button) => {
    const isSelected = Number(button.dataset.speed) === state.speed;
    button.classList.toggle("is-selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
}

function setSpeed(speed) {
  state.speed = speed;
  if (!state.isOn) {
    state.isOn = true;
  }
  updateFanMotion();
  updateSpeedButtons();
  updatePower();
  updateFanSound();
}

function clearTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
  }
  state.timerId = null;
  state.timerEndsAt = null;
  state.timerMinutes = 0;
}

function updateTimerButtons() {
  timerButtons.forEach((button) => {
    const isSelected = Number(button.dataset.minutes) === state.timerMinutes;
    button.classList.toggle("is-selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
}

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function updateCountdown() {
  if (!state.timerEndsAt) {
    countdown.textContent = "타이머 없음";
    return;
  }

  const remaining = state.timerEndsAt - Date.now();

  if (remaining <= 0) {
    clearTimer();
    state.isOn = false;
    updatePower();
    updateTimerButtons();
    countdown.textContent = "타이머 종료";
    return;
  }

  countdown.textContent = `${formatRemaining(remaining)} 남음`;
}

function setTimer(minutes) {
  clearTimer();
  state.timerMinutes = minutes;

  if (minutes > 0) {
    state.isOn = true;
    state.timerEndsAt = Date.now() + minutes * 60 * 1000;
    state.timerId = setInterval(updateCountdown, 1000);
  }

  updatePower();
  updateTimerButtons();
  updateCountdown();
}

function setDesign(design) {
  state.design = design;
  app.dataset.design = design;
  designName.textContent = designLabels[design];
  designButtons.forEach((button) => {
    const isSelected = button.dataset.designChoice === design;
    button.classList.toggle("is-selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
}

powerButton.addEventListener("click", () => {
  state.isOn = !state.isOn;
  updatePower();
});

soundButton.addEventListener("click", async () => {
  state.soundEnabled = !state.soundEnabled;
  updateSoundButton();

  if (state.soundEnabled) {
    await startFanSound();
  } else {
    stopFanSound();
  }
});

speedButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setSpeed(Number(button.dataset.speed));
  });
});

timerButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setTimer(Number(button.dataset.minutes));
  });
});

designButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setDesign(button.dataset.designChoice);
  });
});

updateFanMotion();
updateSpeedButtons();
updateTimerButtons();
setDesign(state.design);
updatePower();
updateCountdown();
updateSoundButton();
