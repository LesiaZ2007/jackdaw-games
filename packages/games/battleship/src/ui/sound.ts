/**
 * The guns, the splashes and the explosions, made on the spot (no sound files). With no
 * AudioContext, or before the first tap, every call does nothing.
 */
export type Noise = 'gun' | 'far' | 'splash' | 'hit' | 'sunk';

const KEY = 'jackdaw:battleship:quiet';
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
  // Never the same stretch twice running, so a salvo isn't one sound five times.
  src.start(at, (at * 7.3) % 1.5);
  src.stop(at + s.secs + 0.1);
}

/** The blow under a bang. */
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
  const low = { type: 'lowpass', rise: 0.004 } as const;
  switch (kind) {
    case 'gun':
      thump(ac, out, at, 170, 42, 0.28, 0.5);
      rush(ac, out, at, { ...low, from: 3200, to: 180, secs: 0.4, vol: 0.5 });
      break;
    case 'far':
      thump(ac, out, at, 95, 38, 0.4, 0.22);
      rush(ac, out, at, { ...low, from: 700, to: 110, secs: 0.6, vol: 0.25 });
      break;
    case 'splash':
      thump(ac, out, at, 130, 60, 0.12, 0.16);
      rush(ac, out, at, {
        type: 'bandpass',
        from: 700,
        to: 2400,
        rise: 0.05,
        secs: 0.75,
        vol: 0.34,
      });
      break;
    case 'hit':
      rush(ac, out, at, {
        type: 'highpass',
        from: 1800,
        to: 900,
        rise: 0.002,
        secs: 0.09,
        vol: 0.4,
      });
      thump(ac, out, at, 125, 30, 0.55, 0.7);
      rush(ac, out, at, { ...low, from: 2400, to: 90, secs: 1.1, vol: 0.8 });
      break;
    case 'sunk':
      strike(ac, out, 'hit', at);
      thump(ac, out, at + 0.16, 80, 24, 1.1, 0.6);
      rush(ac, out, at + 0.16, { ...low, from: 1200, to: 60, secs: 2.4, vol: 0.7 });
      break;
  }
}

/** What the compressor takes off the top is given back here. */
const LOUD = 1.35;
let ac: AudioContext | null = null;
let master: AudioNode | null = null;

/** Call from a tap or a key press: browsers keep audio locked until then. */
export function wakeSound() {
  if (isQuiet() || typeof AudioContext === 'undefined') return;
  try {
    if (!ac) {
      ac = new AudioContext();
      // A salvo is five bangs on top of each other: this keeps them from crackling.
      const press = ac.createDynamicsCompressor();
      const gain = ac.createGain();
      gain.gain.value = LOUD;
      press.connect(gain).connect(ac.destination);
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
