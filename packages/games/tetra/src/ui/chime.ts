/** Small synthesized glass sounds. With no AudioContext every call does nothing. */
let ac: AudioContext | null = null;

/** Call from a tap or a key press: browsers keep audio locked until then. */
export function unlockChime() {
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
  } catch {
    ac = null;
  }
}

function ring(freq: number, dur: number, vol: number, delay = 0, type: OscillatorType = 'sine') {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A struck glass: a note and two of its uneven overtones. */
function glass(freq: number, vol: number, delay = 0) {
  ring(freq, 0.5, vol, delay);
  ring(freq * 2.76, 0.22, vol * 0.4, delay);
  ring(freq * 5.4, 0.1, vol * 0.2, delay);
}

const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

export const chime = {
  land: () => ring(150, 0.07, 0.07, 0, 'triangle'),
  turn: () => ring(1500, 0.03, 0.012),
  hold: () => glass(660, 0.03),
  /** One note a row, climbing with the chain. */
  clear: (lines: number, chain: number) => {
    for (let i = 0; i < lines; i++)
      glass(SCALE[Math.min(SCALE.length - 1, Math.max(0, chain) + i * 2)]!, 0.06, i * 0.055);
  },
  rubble: () => {
    ring(82, 0.22, 0.12, 0, 'triangle');
    ring(61, 0.3, 0.1, 0.05, 'triangle');
  },
  out: () => [392, 311, 233].forEach((f, i) => glass(f, 0.06, i * 0.14)),
};
