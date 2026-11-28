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

/** Rising major arpeggio with a bright final note (etwa 0,5 s). */
export function playWin(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const t = ac.currentTime + 0.01;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, i) => note(ac, out, { freq, start: t + i * 0.075, duration: i === 3 ? 0.38 : 0.16, gain: 0.45 }));
  note(ac, out, { freq: 2093, start: t + 0.225, duration: 0.3, type: 'sine', gain: 0.12 }); // sparkle
}

/** Two falling, muted tones (etwa 0,5 s). */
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

let noiseBuffer = null;
function noise(ac) {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ac.sampleRate) {
    noiseBuffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.12), ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    // Fixed pseudo-random pattern, the sound is the same every time.
    let x = 12345;
    for (let i = 0; i < data.length; i++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (x / 0x3fffffff) - 1;
    }
  }
  return noiseBuffer;
}

function burst(ac, out, { start, duration, type, freq, q = 1, gain }) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const env = ac.createGain();
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter).connect(env).connect(out);
  src.start(start);
  src.stop(start + duration + 0.02);
}

/** Short "clack" of a chip landing on the felt (etwa 0,1 s). */
export function playPlace(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const t = ac.currentTime + 0.005;
  burst(ac, out, { start: t, duration: 0.05, type: 'bandpass', freq: 3200, q: 1.2, gain: 0.9 });
  note(ac, out, { freq: 1700, start: t, duration: 0.06, type: 'triangle', gain: 0.18, slideTo: 1100 });
  burst(ac, out, { start: t + 0.045, duration: 0.035, type: 'bandpass', freq: 2600, q: 1.5, gain: 0.35 }); // small bounce
}

/** Soft, rising "swoosh" when chips are taken off (about 0.15 s). */
export function playRemove(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const t = ac.currentTime + 0.005;
  burst(ac, out, { start: t, duration: 0.12, type: 'lowpass', freq: 1400, gain: 0.5 });
  note(ac, out, { freq: 420, start: t, duration: 0.13, type: 'sine', gain: 0.22, slideTo: 760 });
}

/** Start einer Berechnung: zwei kurze, aufsteigende Töne (about 0.25 s). */
export function playStart(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const t = ac.currentTime + 0.01;
  note(ac, out, { freq: 587.33, start: t, duration: 0.1, type: 'triangle', gain: 0.35 }); // D5
  note(ac, out, { freq: 880, start: t + 0.09, duration: 0.16, type: 'triangle', gain: 0.35 }); // A5
}

/** Abbruch oder Fehler: kurzer, fallender, gedämpfter Ton (etwa 0,3 s). */
export function playAbort(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1100;
  filter.connect(out);
  const t = ac.currentTime + 0.01;
  note(ac, filter, { freq: 440, start: t, duration: 0.28, type: 'square', gain: 0.2, slideTo: 220 });
}

/** Berechnung fertig: kleine Fanfare, drei Töne und ein heller Klang (etwa 0,7 s). */
export function playDone(volume = settings.get().soundVolume) {
  const ac = context();
  if (!ac || volume <= 0) return;
  const out = output(ac, volume);
  const t = ac.currentTime + 0.01;
  note(ac, out, { freq: 659.25, start: t, duration: 0.12, gain: 0.35 }); // E5
  note(ac, out, { freq: 783.99, start: t + 0.1, duration: 0.12, gain: 0.35 }); // G5
  note(ac, out, { freq: 1318.51, start: t + 0.2, duration: 0.45, gain: 0.4 }); // E6
  note(ac, out, { freq: 1975.53, start: t + 0.2, duration: 0.5, type: 'sine', gain: 0.1 }); // B6, Glanz
}

/**
 * Sound für Simulator und Optimizer, wenn Soundeffekte eingeschaltet sind:
 * 'start', 'abort' (auch bei Fehlern) oder 'done'. Beim Start im Klick aufrufen, dann darf der
 * Browser später auch den Fertig-Sound abspielen.
 */
export function playEvent(kind) {
  if (!settings.get().soundEnabled) return;
  unlock();
  if (kind === 'start') playStart();
  else if (kind === 'abort') playAbort();
  else if (kind === 'done') playDone();
}

/** Plays the sound for a spin result in manual mode, if sounds are switched on. */
export function playForPayout(payout) {
  if (!settings.get().soundEnabled) return;
  if (payout > 0) playWin();
  else if (payout < 0) playLoss();
}

/** Sound for placing ('place') or removing ('remove') chips in manual mode, if sounds are switched on. */
export function playChip(kind) {
  if (!settings.get().soundEnabled) return;
  unlock();
  if (kind === 'place') playPlace();
  else playRemove();
}
