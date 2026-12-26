/**
 * Stone on stone, and a bell, made on the spot (no sound files). With no AudioContext, or before
 * the first tap, every call does nothing.
 */
export type Noise = 'set' | 'tap' | 'take' | 'check' | 'crown' | 'mate' | 'fall';

const KEY = 'jackdaw:chess:quiet';
const watchers = new Set<() => void>();
let quiet: boolean | undefined;

export function isQuiet(): boolean {
  if (quiet === undefined) {
    quiet = false;
    try {
      quiet = localStorage.getItem(KEY) === '1';
    } catch {
      // Storage is blocked: the choice lasts as long as the page.
    }
  }
  return quiet;
}
export function setQuiet(next: boolean) {
  quiet = next;
  try {
    localStorage.setItem(KEY, next ? '1' : '0');
  } catch {
    // As above.
  }
  watchers.forEach((w) => w());
}
export function onQuiet(changed: () => void) {
  watchers.add(changed);
  return () => {
    watchers.delete(changed);
  };
}

const hiss = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ac: BaseAudioContext): AudioBuffer {
  let buffer = hiss.get(ac);
  if (!buffer) {
    buffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = buffer.getChannelData(0);
    let x = 1;
    for (let i = 0; i < data.length; i++) {
      x = (x * 48271) % 2147483647;
      data[i] = (x / 2147483647) * 2 - 1;
    }
    hiss.set(ac, buffer);
  }
  return buffer;
}

function ring(
  ac: BaseAudioContext,
  out: AudioNode,
  at: number,
  hz: number,
  secs: number,
  vol: number,
) {
  const osc = ac.createOscillator(),
    gain = ac.createGain();
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(vol, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + secs);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + secs + 0.02);
}

/** One stone put against another: a dry tick with the block's own note under it. */
function knock(ac: BaseAudioContext, out: AudioNode, at: number, hz: number, vol: number) {
  const src = ac.createBufferSource(),
    filter = ac.createBiquadFilter(),
    gain = ac.createGain();
  src.buffer = noise(ac);
  filter.type = 'bandpass';
  filter.frequency.value = hz * 3.4;
  filter.Q.value = 1.1;
  gain.gain.setValueAtTime(vol * 0.9, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
  src.connect(filter).connect(gain).connect(out);
  src.start(at, (at * 7.3) % 0.8);
  src.stop(at + 0.06);
  ring(ac, out, at, hz, 0.11, vol * 0.55);
  ring(ac, out, at, hz * 2.63, 0.05, vol * 0.25);
}

/** A tower bell some way off. */
function bell(
  ac: BaseAudioContext,
  out: AudioNode,
  at: number,
  hz: number,
  secs: number,
  vol: number,
) {
  for (const [part, loud, long] of [
    [0.5, 0.5, 1],
    [1, 1, 0.8],
    [1.19, 0.55, 0.6],
    [1.5, 0.35, 0.5],
    [2, 0.6, 0.45],
    [2.74, 0.25, 0.25],
    [3.76, 0.14, 0.14],
  ] as const)
    ring(ac, out, at, hz * part, secs * long, vol * loud * 0.4);
}

export function strike(ac: BaseAudioContext, out: AudioNode, kind: Noise, at: number) {
  switch (kind) {
    case 'tap':
      knock(ac, out, at, 520, 0.22);
      break;
    case 'set':
      knock(ac, out, at, 430, 0.42);
      break;
    case 'take':
      knock(ac, out, at, 640, 0.5);
      knock(ac, out, at + 0.24, 360, 0.4);
      knock(ac, out, at + 0.33, 470, 0.2);
      break;
    case 'check':
      bell(ac, out, at, 392, 1.5, 0.22);
      break;
    case 'crown':
      [523, 659, 784].forEach((hz, i) => bell(ac, out, at + i * 0.11, hz, 1.3, 0.14));
      break;
    case 'mate':
      bell(ac, out, at, 196, 3.6, 0.36);
      break;
    case 'fall':
      knock(ac, out, at, 210, 0.75);
      knock(ac, out, at + 0.13, 330, 0.3);
      knock(ac, out, at + 0.21, 290, 0.16);
      break;
  }
}

let ac: AudioContext | null = null;
let master: AudioNode | null = null;

/** Call from a tap or a key press: browsers keep audio locked until then. */
export function wakeSound() {
  if (isQuiet() || typeof AudioContext === 'undefined') return;
  try {
    if (!ac) {
      ac = new AudioContext();
      const press = ac.createDynamicsCompressor();
      press.connect(ac.destination);
      master = press;
      noise(ac);
    }
    if (ac.state !== 'running') void ac.resume().catch(() => {});
  } catch {
    ac = null;
  }
}

export function sound(kind: Noise) {
  if (!ac || !master || ac.state !== 'running' || isQuiet() || document.hidden) return;
  strike(ac, master, kind, ac.currentTime + 0.005);
}
