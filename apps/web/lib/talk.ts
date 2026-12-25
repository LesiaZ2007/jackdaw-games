'use client';

import { useSyncExternalStore } from 'react';

/**
 * Whether table talk stands beside the game on a laptop or is folded away to give the game its
 * room. The game decides (GameUi.roomy) until someone picks for themselves. The device remembers
 * folding it; opening it lasts for the visit, so the next game still starts with its room.
 */
export type Talk = 'docked' | 'folded';
const KEY = 'jackdaw:talk';
const watchers = new Set<() => void>();
let cached: Talk | null | undefined;

function read(): Talk | null {
  if (cached === undefined) {
    cached = null;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'folded') cached = saved;
    } catch {
      // Storage is blocked: the choice lasts as long as the page.
    }
  }
  return cached;
}
export function setTalk(to: Talk) {
  cached = to;
  try {
    if (to === 'folded') localStorage.setItem(KEY, to);
    else localStorage.removeItem(KEY);
  } catch {
    // As above.
  }
  watchers.forEach((w) => w());
}
export const useTalk = (): Talk | null =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    read,
    () => null,
  );
