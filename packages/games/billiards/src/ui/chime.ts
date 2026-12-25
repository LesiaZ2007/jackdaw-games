/** Small synthesized table sounds. With no AudioContext every call does nothing. */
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

function tap(freq: number, end: number, dur: number, vol: number, type: OscillatorType, delay = 0) {
  if (!ac || ac.state !== 'running' || vol < 0.001) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(end, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** How loud a hit is, from its speed in units a second. */
const loud = (hard: number, top: number) => Math.min(1, hard / 3500) ** 0.7 * top;

export const chime = {
  cue: (power: number) => tap(900, 260, 0.05, 0.04 + power / 12_000, 'triangle'),
  ball: (hard: number) => {
    tap(2300, 1500, 0.035, loud(hard, 0.16), 'triangle');
    tap(4100, 3000, 0.018, loud(hard, 0.05), 'sine');
  },
  rail: (hard: number) => tap(170, 80, 0.09, loud(hard, 0.2), 'sine'),
  pot: () => {
    tap(240, 90, 0.12, 0.16, 'triangle');
    tap(1300, 700, 0.03, 0.05, 'triangle', 0.09);
    tap(1100, 600, 0.03, 0.03, 'triangle', 0.17);
  },
};
