'use client';

import { useSyncExternalStore } from 'react';

/**
 * The simplified view (packages/ui/src/motion.ts), picked once for every game that has one and
 * remembered by the device. `offered` is so that a slow device is asked about it only once.
 */
interface Simple {
  on: boolean;
  offered: boolean;
}
const KEY = 'jackdaw:simple';
const NEVER: Simple = { on: false, offered: false };
const watchers = new Set<() => void>();
let cached: Simple | undefined;

function read(): Simple {
  if (cached === undefined) {
    cached = NEVER;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) cached = { on: saved === 'on', offered: true };
    } catch {
      // Storage is blocked: the choice lasts as long as the page.
    }
  }
  return cached;
}
export function setSimple(on: boolean) {
  cached = { on, offered: true };
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // As above.
  }
  watchers.forEach((w) => w());
}
export const useSimple = (): Simple =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    read,
    () => NEVER,
  );

/** Under this many frames a second, a second was a slow one. */
const FEW = 24;
/** This many slow seconds out of the last `OF` mean the device can't keep up. */
const SLOW = 5;
const OF = 20;
/** Loading a game is slow everywhere, and so is coming back to it. */
const SETTLE_MS = 5000;

/**
 * Counts the frames drawn in each second. `frame` takes the time of every frame and says whether
 * the device is struggling; `rest` forgets what it saw, when nobody was looking.
 */
export function paceKeeper(start: number) {
  let from = start + SETTLE_MS;
  let frames = 0;
  let seconds: boolean[] = [];
  return {
    frame(t: number): boolean {
      if (t < from) return false;
      frames++;
      const took = t - from;
      if (took < 1000) return false;
      // Most of a minute without a frame is a computer that slept, not a slow one.
      if (took > 5000) this.rest(t);
      else {
        seconds = [...seconds, (frames / took) * 1000 < FEW].slice(-OF);
        from = t;
        frames = 0;
      }
      return seconds.filter(Boolean).length >= SLOW;
    },
    rest(t: number) {
      from = t + SETTLE_MS;
      frames = 0;
      seconds = [];
    },
  };
}
