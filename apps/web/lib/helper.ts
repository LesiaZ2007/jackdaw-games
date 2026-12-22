'use client';

import { useSyncExternalStore } from 'react';

/**
 * The first-time helper, per game and per device: whether it's on, and whether the tour has been
 * seen. It's off until someone asks for it, and nothing about it is sent anywhere.
 */
export interface HelperState {
  on: boolean;
  toured: boolean;
}

const KEY = 'jackdaw:helper';
const OFF: HelperState = { on: false, toured: false };
const listeners = new Set<() => void>();
let cached: Record<string, HelperState> | null = null;

function read(): Record<string, HelperState> {
  if (cached) return cached;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    cached = saved && typeof saved === 'object' ? (saved as Record<string, HelperState>) : {};
  } catch {
    cached = {};
  }
  return cached;
}

export function setHelper(gameId: string, next: Partial<HelperState>) {
  cached = { ...read(), [gameId]: { ...(read()[gameId] ?? OFF), ...next } };
  try {
    localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  for (const l of listeners) l();
}

export function useHelper(gameId: string): HelperState {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => read()[gameId] ?? OFF,
    () => OFF,
  );
}
