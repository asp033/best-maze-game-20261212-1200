// Tiny WebAudio synth: no audio files, every sound is a few oscillators.
// The context is created on the first user gesture, as browsers require.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.015); },
  bump() { tone(90, 0.09, 'square', 0.03, 0, 60); },
  gem() { tone(1180, 0.14, 'sine', 0.06); tone(1770, 0.2, 'sine', 0.045, 0.06); },
  torch() { tone(520, 0.18, 'triangle', 0.05, 0, 780); },
  key() {
    tone(880, 0.12, 'triangle', 0.07);
    tone(1174, 0.12, 'triangle', 0.07, 0.1);
    tone(1568, 0.26, 'triangle', 0.07, 0.2);
  },
  locked() { tone(220, 0.12, 'square', 0.04); tone(196, 0.16, 'square', 0.04, 0.11); },
  unlock() {
    tone(392, 0.14, 'triangle', 0.07);
    tone(587, 0.14, 'triangle', 0.07, 0.12);
    tone(784, 0.3, 'triangle', 0.08, 0.24);
  },
  caught() { tone(660, 0.35, 'sawtooth', 0.06, 0, 140); },
  alarm() { tone(980, 0.1, 'square', 0.025); tone(980, 0.1, 'square', 0.025, 0.14); },
  clear() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.07, i * 0.13));
  },
  lose() {
    [440, 349, 293, 220].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.18));
  },
  click() { tone(700, 0.06, 'triangle', 0.04); },
};
