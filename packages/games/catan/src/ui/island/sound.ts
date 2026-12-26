/**
 * Building the island, heard: hammers, paving stones, the robber's boots, cards and waves, made
 * on the spot (no sound files). With no AudioContext, or before the first tap, every call does
 * nothing.
 */
export type Noise =
  'house' | 'city' | 'road' | 'ship' | 'knight' | 'robber' | 'pirate' | 'shine' | 'dice' | 'card';

const KEY = 'jackdaw:catan:quiet';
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
  const click = { type: 'bandpass', rise: 0.002 } as const;
  const tap = (t: number, vol = 0.4) => {
    thump(ac, out, t, 420, 190, 0.07, vol);
    rush(ac, out, t, { ...click, from: 2600, to: 1300, secs: 0.05, vol: vol * 0.8 });
  };
  const stone = (t: number, n: number) => {
    thump(ac, out, t, 300 + ((n * 37) % 70), 150, 0.06, 0.3);
    rush(ac, out, t, { ...click, from: 1500 + ((n * 211) % 500), to: 700, secs: 0.07, vol: 0.34 });
  };
  const boot = (t: number, vol: number) => {
    thump(ac, out, t, 110, 45, 0.16, vol);
    rush(ac, out, t, {
      type: 'lowpass',
      rise: 0.004,
      from: 600,
      to: 120,
      secs: 0.16,
      vol: vol / 2,
    });
  };
  const wave = (t: number) =>
    rush(ac, out, t, { type: 'bandpass', from: 500, to: 1300, rise: 0.25, secs: 0.9, vol: 0.2 });
  switch (kind) {
    case 'house':
      tap(at + 0.32, 0.25);
      tap(at + 0.62);
      tap(at + 0.78, 0.5);
      break;
    case 'city':
      [0.4, 0.62, 0.84, 1.06].forEach((t, n) => tap(at + t, 0.28 + n * 0.07));
      thump(ac, out, at + 1.3, 523, 523, 0.5, 0.13);
      thump(ac, out, at + 1.42, 784, 784, 0.7, 0.13);
      break;
    case 'road':
      [0, 1, 2, 3, 4].forEach((n) => stone(at + 0.12 + n * 0.13, n));
      break;
    case 'ship':
    case 'pirate':
      wave(at);
      break;
    case 'knight':
      rush(ac, out, at, {
        type: 'highpass',
        from: 5000,
        to: 2600,
        rise: 0.004,
        secs: 0.3,
        vol: 0.13,
      });
      thump(ac, out, at + 0.02, 1500, 1480, 0.35, 0.08);
      break;
    case 'robber':
      boot(at + 0.3, 0.3);
      boot(at + 0.6, 0.35);
      boot(at + 0.95, 0.8);
      break;
    case 'shine':
      [659, 784, 988, 1319].forEach((f, n) => thump(ac, out, at + n * 0.1, f, f, 0.45, 0.12));
      break;
    case 'dice':
      [0, 0.09, 0.2, 0.27, 0.42].forEach((t, n) => tap(at + t, 0.3 - n * 0.03));
      break;
    case 'card':
      rush(ac, out, at, {
        type: 'bandpass',
        from: 2400,
        to: 4200,
        rise: 0.03,
        secs: 0.13,
        vol: 0.16,
      });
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
