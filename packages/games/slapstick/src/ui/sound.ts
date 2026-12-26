/**
 * The pop-up book, heard: paper springing up, votes landing, a hop and a flop, made on the spot
 * (no sound files). With no AudioContext, or before the first tap, every call does nothing.
 */
export type Noise = 'pop' | 'page' | 'vote' | 'hop' | 'flop' | 'write';

const KEY = 'jackdaw:slapstick:quiet';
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
/** Two seconds of white noise, the same every time. */
function noise(ac: BaseAudioContext): AudioBuffer {
  let buffer = hiss.get(ac);
  if (!buffer) {
    buffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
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

/** Dies away to a murmur, then to nothing. */
function fade(gain: AudioParam, vol: number, end: number) {
  gain.exponentialRampToValueAtTime(vol * 0.03, end);
  gain.linearRampToValueAtTime(0, end + 0.08);
}

/** Noise through a filter that closes (or opens) as it dies away. */
function rush(
  ac: BaseAudioContext,
  out: AudioNode,
  at: number,
  s: { type: BiquadFilterType; from: number; to: number; rise: number; secs: number; vol: number },
) {
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  src.buffer = noise(ac);
  src.loop = true;
  filter.type = s.type;
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(s.from, at);
  filter.frequency.exponentialRampToValueAtTime(s.to, at + s.secs);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(s.vol, at + s.rise);
  fade(gain.gain, s.vol, at + s.secs);
  src.connect(filter).connect(gain).connect(out);
  // Never the same stretch twice running, so five stones are not one sound five times.
  src.start(at, (at * 7.3) % 1.5);
  src.stop(at + s.secs + 0.1);
}

/** A blow, or a ringing note: its pitch falls (or not) as it dies away. */
function thump(
  ac: BaseAudioContext,
  out: AudioNode,
  at: number,
  from: number,
  to: number,
  secs: number,
  vol: number,
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + secs);
  gain.gain.setValueAtTime(vol, at);
  fade(gain.gain, vol, at + secs);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + secs + 0.1);
}

/** One noise into `out`, starting at `at`. */
export function strike(ac: BaseAudioContext, out: AudioNode, kind: Noise, at: number) {
  const paper = (t: number, from: number, to: number, secs: number, vol: number) =>
    rush(ac, out, t, { type: 'bandpass', from, to, rise: 0.02, secs, vol });
  switch (kind) {
    case 'pop':
      paper(at, 900, 3200, 0.16, 0.2);
      thump(ac, out, at + 0.12, 240, 420, 0.09, 0.22);
      break;
    case 'page':
      paper(at, 700, 2600, 0.42, 0.2);
      thump(ac, out, at + 0.4, 150, 70, 0.12, 0.2);
      break;
    case 'vote':
      thump(ac, out, at, 620, 540, 0.08, 0.2);
      break;
    case 'write':
      paper(at, 3000, 4200, 0.12, 0.12);
      thump(ac, out, at + 0.1, 330, 300, 0.1, 0.18);
      break;
    case 'hop':
      thump(ac, out, at, 330, 660, 0.18, 0.2);
      thump(ac, out, at + 0.5, 390, 780, 0.2, 0.2);
      break;
    case 'flop':
      // A slide whistle down, then flat on the boards.
      thump(ac, out, at, 900, 240, 0.5, 0.1);
      thump(ac, out, at + 0.56, 130, 48, 0.2, 0.6);
      paper(at + 0.56, 1200, 300, 0.2, 0.3);
      thump(ac, out, at + 0.76, 110, 60, 0.1, 0.2);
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

/** Makes one noise now, or `wait` seconds from now. */
export function sound(kind: Noise, wait = 0) {
  if (!ac || !master || ac.state !== 'running' || isQuiet() || document.hidden) return;
  strike(ac, master, kind, ac.currentTime + 0.005 + wait);
}
