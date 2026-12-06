/* Elementos de interface e síntese de sons via Web Audio, sem arquivos de áudio externos. */
(function () {
  "use strict";

  const screens = Array.prototype.slice.call(document.querySelectorAll(".screen"));
  const toast = document.getElementById("toast");
  let toastTimer = 0;
  let audioContext = null;
  let muted = false;

  function showScreen(id) {
    screens.forEach(function (screen) {
      screen.classList.toggle("is-visible", screen.id === id);
    });
  }

  function hideScreens() {
    screens.forEach(function (screen) { screen.classList.remove("is-visible"); });
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value);
  }

  function notify(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("is-visible"); }, 1850);
  }

  function sound(kind) {
    if (muted) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audioContext) audioContext = new Audio();
    if (audioContext.state === "suspended") audioContext.resume();

    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const settings = kind === "launch"
      ? { start: 190, end: 70, duration: 0.2, wave: "sawtooth", volume: 0.12 }
      : kind === "pig"
        ? { start: 520, end: 920, duration: 0.24, wave: "sine", volume: 0.1 }
        : { start: 145, end: 55, duration: 0.12, wave: "triangle", volume: 0.09 };
    oscillator.type = settings.wave;
    oscillator.frequency.setValueAtTime(settings.start, now);
    oscillator.frequency.exponentialRampToValueAtTime(settings.end, now + settings.duration);
    gain.gain.setValueAtTime(settings.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + settings.duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + settings.duration);
  }

  document.getElementById("sound-toggle").addEventListener("click", function (event) {
    muted = !muted;
    event.currentTarget.classList.toggle("is-muted", muted);
    event.currentTarget.setAttribute("aria-label", muted ? "Ativar som" : "Desativar som");
    event.currentTarget.textContent = muted ? "♩" : "♫";
    if (!muted) sound("launch");
    notify(muted ? "Som desativado" : "Som ativado");
  });

  window.GameUI = Object.freeze({
    showScreen: showScreen,
    hideScreens: hideScreens,
    setText: setText,
    notify: notify,
    sound: sound
  });
}());
