'use client';

import { useLayoutEffect } from 'react';

/**
 * Puts a class on `<html>` while the calling screen is up, for the few rules that reach the page
 * around it. Not `body:has(.my-screen)`: a `:has()` that high makes the browser check the whole
 * page again each time anything is added to it, about 20ms a time on a laptop.
 */
export function useRootClass(name: string, on = true) {
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    const n = (up.get(name) ?? 0) + 1;
    up.set(name, n);
    root.classList.add(name);
    return () => {
      const left = up.get(name)! - 1;
      up.set(name, left);
      if (!left) root.classList.remove(name);
    };
  }, [name, on]);
}

/** How many screens want each class: one may arrive before the last has gone. */
const up = new Map<string, number>();
