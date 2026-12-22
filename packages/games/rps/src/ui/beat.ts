import { useEffect, useState } from 'react';

const reduced = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The reveal beat for a round that resolves while this screen is open (never one from before a
 * refresh). `count` is the public number of rounds played so far. The step runs:
 * 0 idle, 1 to 3 the chant (rock, paper, scissors), 4 everyone's throws, 5 the verdict,
 * 6 the next round. With reduced motion there is no chant: it jumps to 5.
 */
export function useRevealBeat(count: number): number {
  const [seen, setSeen] = useState(count);
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  // Adjusting state while rendering (the same pattern as the kit's useMoment).
  if (count !== seen) {
    setSeen(count);
    if (count > seen) {
      setStep(reduced() ? 5 : 1);
      setRun((r) => r + 1);
    } else {
      setStep(0);
    }
  }
  useEffect(() => {
    if (run === 0) return;
    const plan: Array<[number, number]> = reduced()
      ? [[4500, 6]]
      : [
          [420, 2],
          [840, 3],
          [1300, 4],
          [2100, 5],
          [5000, 6],
        ];
    const timers = plan.map(([ms, s]) => window.setTimeout(() => setStep(s), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [run]);
  return step;
}

/** The round just played is on the screen. */
export const revealing = (step: number) => step >= 1 && step < 6;
/** And its throws are out. */
export const flipped = (step: number) => step >= 4 && step < 6;
