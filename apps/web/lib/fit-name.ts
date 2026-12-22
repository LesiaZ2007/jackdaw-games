import type { CSSProperties } from 'react';

/** The length of a name's longest word, for a title that shrinks rather than split a word. */
export const longestWord = (name: string) =>
  Math.max(1, ...name.split(/[\s-]+/).map((w) => w.length));

/** Style for a title whose CSS caps its size at 100cqw / (var(--word) * its letter width). */
export const fitName = (name: string) => ({ '--word': longestWord(name) }) as CSSProperties;
