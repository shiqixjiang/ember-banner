// Ember Banner — synthesized WebAudio effects. No audio files, no network.
// Everything is oscillators + filtered noise; M toggles mute.
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('ember-banner-muted') === '1'; } catch { /* private mode */ }

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('ember-banner-muted', muted ? '1' : '0'); } catch { /* ignore */ }
  return muted;
}

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, freq = 900, delay = 0 } = {}) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(c.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: 'triangle', gain: 0.06 }),
  move: () => { noise(0.09, { gain: 0.05, freq: 500 }); tone(220, 0.08, { type: 'triangle', gain: 0.04 }); },
  cancel: () => tone(330, 0.09, { type: 'triangle', gain: 0.05, slide: -120 }),
  swing: () => noise(0.14, { gain: 0.09, freq: 1600 }),
  hit: () => { noise(0.16, { gain: 0.14, freq: 700 }); tone(140, 0.16, { type: 'square', gain: 0.06, slide: -60 }); },
  crit: () => { noise(0.22, { gain: 0.16, freq: 1100 }); tone(880, 0.2, { type: 'sawtooth', gain: 0.05, slide: -500 }); },
  miss: () => noise(0.12, { gain: 0.06, freq: 2200 }),
  fire: () => { noise(0.4, { gain: 0.16, freq: 420 }); tone(90, 0.4, { type: 'sawtooth', gain: 0.05, slide: 160 }); },
  heal: () => { tone(523, 0.16, { type: 'sine', gain: 0.08 }); tone(659, 0.18, { delay: 0.09, gain: 0.08 }); tone(784, 0.24, { delay: 0.18, gain: 0.08 }); },
  shield: () => tone(392, 0.22, { type: 'triangle', gain: 0.09, slide: 130 }),
  poison: () => tone(300, 0.25, { type: 'sawtooth', gain: 0.04, slide: -180 }),
  death: () => { tone(220, 0.4, { type: 'triangle', gain: 0.1, slide: -150 }); noise(0.3, { gain: 0.07, freq: 300 }); },
  levelup: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { delay: i * 0.09, type: 'triangle', gain: 0.09 })),
  turn: () => { tone(440, 0.12, { type: 'triangle', gain: 0.07 }); tone(587, 0.16, { delay: 0.1, type: 'triangle', gain: 0.07 }); },
  enemyTurn: () => { tone(233, 0.16, { type: 'triangle', gain: 0.08 }); tone(175, 0.22, { delay: 0.12, type: 'triangle', gain: 0.08 }); },
  victory: () => [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, { delay: i * 0.14, type: 'triangle', gain: 0.1 })),
  defeat: () => [392, 370, 349, 262].forEach((f, i) => tone(f, 0.42, { delay: i * 0.2, type: 'triangle', gain: 0.09 })),
};
