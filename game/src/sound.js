// All of Sawah Cup's sounds are synthesised with WebAudio: a kick thump, a
// referee whistle and a crowd cheer. No sound files, no network, and the
// context is only created after the player's first gesture, so a staged
// screenshot never needs audio at all.

/** Lazily created AudioContext; null until the first sound is asked for. */
let context = null;

function audioContext() {
  if (context !== null) return context;
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/** A short tone that slides from `fromHz` to `toHz` over `seconds`. */
function tone(fromHz, toHz, seconds, gainValue, kind) {
  const ctx = audioContext();
  if (ctx === null) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const now = ctx.currentTime;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = kind;
  oscillator.frequency.setValueAtTime(fromHz, now);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), now + seconds);
  gain.gain.setValueAtTime(gainValue, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(now);
  oscillator.stop(now + seconds + 0.02);
}

/** A burst of filtered noise, the crowd rising when a goal goes in. */
function cheerNoise(seconds) {
  const ctx = audioContext();
  if (ctx === null) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const swell = Math.min(1, (i / ctx.sampleRate) * 4);
    const fade = 1 - i / length;
    data[i] = (Math.random() * 2 - 1) * 0.25 * swell * fade;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.value = 0.9;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}

/** The sound board the world calls: kick, whistle and goal cheer. */
export const sounds = {
  kick(power) {
    tone(170, 55, 0.12, 0.25 + 0.35 * power, 'sine');
  },
  pass() {
    tone(220, 90, 0.09, 0.2, 'triangle');
  },
  whistle(times) {
    for (let i = 0; i < times; i += 1) {
      const delay = i * 0.35;
      setTimeout(() => tone(2350, 2350, 0.28, 0.22, 'square'), delay * 1000);
    }
  },
  goalCheer() {
    cheerNoise(1.6);
    tone(523, 523, 0.18, 0.12, 'triangle');
    setTimeout(() => tone(659, 659, 0.18, 0.12, 'triangle'), 160);
    setTimeout(() => tone(784, 784, 0.3, 0.14, 'triangle'), 320);
  },
};
