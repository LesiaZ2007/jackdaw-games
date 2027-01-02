'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import './shuffle.css';

const CARDS = 10;
const MS = 1150 + CARDS * 14 + 60;

/**
 * A pack shuffling itself over the stock pile. Put it inside the pile (which must be positioned)
 * and give it one card, back up; it draws ten of them, riffles once and goes away. It plays when
 * it first mounts with `on`, so key it by the round: joining halfway, or a refresh, shows nothing.
 * It covers the pile and takes no taps, and reduced motion leaves it out.
 */
export function Shuffle({
  on,
  card,
  middle = false,
}: {
  on: boolean;
  card: ReactNode;
  /** For a table with no pile: the pack shuffles in the middle of it, then is gone. */
  middle?: boolean;
}) {
  const [play, setPlay] = useState(on);
  useEffect(() => {
    if (!play) return;
    const id = window.setTimeout(() => setPlay(false), MS);
    return () => window.clearTimeout(id);
  }, [play]);
  if (!play) return null;
  return (
    <span className={middle ? 'jd-shuffle jd-shuffle--middle' : 'jd-shuffle'} aria-hidden="true">
      {Array.from({ length: CARDS }, (_, i) => (
        <span key={i} style={{ '--i': i, '--s': i % 2 ? 1 : -1 } as CSSProperties}>
          {card}
        </span>
      ))}
    </span>
  );
}
