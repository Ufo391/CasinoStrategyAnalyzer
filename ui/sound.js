// Short sound effects, generated with the Web Audio API (no audio files needed).
// Browsers only allow audio after a user action, so unlock() is called from the click on "Drehen".
import * as settings from './settings-store.js';

let ctx = null;

function context() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Call inside a click handler so that sounds may play a moment later. */
export function unlock() {
  context();
}

function note(ac, out, { freq, start, duration, type = 'triangle', gain = 0.5, slideTo = null }) {
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(env).connect(out);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function output(ac, volume) {
  const master = ac.createGain();
  master.gain.value = volume;
  master.connect(ac.destination);
  return master;
}

/** Rising major arpeggio with a bright final note (about 0.5 s). */
export function playWin(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const t = ac.currentTime + 0.01;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, i) => note(ac, out, { freq, start: t + i * 0.075, duration: i === 3 ? 0.38 : 0.16, gain: 0.45 }));
  note(ac, out, { freq: 2093, start: t + 0.225, duration: 0.3, type: 'sine', gain: 0.12 }); // sparkle
}

/** Two falling, muted tones (about 0.5 s). */
export function playLoss(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.connect(out);
  const t = ac.currentTime + 0.01;
  note(ac, filter, { freq: 392, start: t, duration: 0.2, type: 'sawtooth', gain: 0.35 });
  note(ac, filter, { freq: 311.13, start: t + 0.18, duration: 0.34, type: 'sawtooth', gain: 0.35, slideTo: 261.63 });
}

/** Plays the sound for a spin result in manual mode, if sounds are switched on. */
export function playForPayout(payout) {
  if (!settings.get().soundEnabled) return;
  if (payout > 0) playWin();
  else if (payout < 0) playLoss();
}
