'use client';

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * The simplified view: the game on screen is drawn with less, and nothing in it moves, for a phone
 * or a computer that can't keep up. The page turns it on for games that have one (GameUi.simple);
 * everything that heeds "less motion" heeds it too, and `data-simple` on the page is for CSS.
 */
const simpleNow = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.simple !== undefined;
const watchers = new Set<() => void>();

export function setSimpleView(on: boolean) {
  if (on === simpleNow()) return;
  if (on) document.documentElement.dataset.simple = '';
  else delete document.documentElement.dataset.simple;
  watchers.forEach((w) => w());
}
export const simpleView = simpleNow;

function watchSimple(onChange: () => void): () => void {
  watchers.add(onChange);
  return () => watchers.delete(onChange);
}
/** Live version of `simpleView`: re-renders when it's switched. */
export const useSimpleView = (): boolean =>
  useSyncExternalStore(watchSimple, simpleNow, () => false);

/**
 * True when the player asked their device for less motion, or this game for its simplified view.
 * False on the server.
 */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && (simpleNow() || !!window.matchMedia?.(QUERY).matches);
}

function subscribe(onChange: () => void): () => void {
  const done = watchSimple(onChange);
  if (typeof window === 'undefined' || !window.matchMedia) return done;
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => {
    done();
    mq.removeEventListener('change', onChange);
  };
}

/** Live version of `prefersReducedMotion`: re-renders when the setting changes. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}
