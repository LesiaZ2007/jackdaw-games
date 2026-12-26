'use client';

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useTheme } from '@jackdaw/ui';
import type { SlapstickTableView } from '../rules';
import { isQuiet, onQuiet, setQuiet, sound, wakeSound } from './sound';
import type { Animal } from './words';

/** The pop-up book, cut out of paper: its sky, hills and stage, and whatever stands up on it. */

export const cx = (...names: (string | false | null | undefined)[]) =>
  names.filter(Boolean).join(' ');
export const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** The root's classes: the day's colors, or the night's. */
export function useBookLook(extra?: string): string {
  const theme = useTheme();
  return cx('slp', theme === 'dark' && 'slp--dark', extra);
}

/** Phones put sound to sleep behind other apps, so any tap or key wakes it. */
export function useWakeSound() {
  useEffect(() => {
    const on = ['pointerup', 'keydown'] as const;
    on.forEach((e) => window.addEventListener(e, wakeSound, true));
    return () => on.forEach((e) => window.removeEventListener(e, wakeSound, true));
  }, []);
}

/** True once `ms` have passed since the server's time `at`; at once after a late refresh. */
export function usePassed(at: number | null, ms: number, now: () => number): boolean {
  const [due, setDue] = useState<number | null>(() =>
    at !== null && now() - at >= ms ? at : null,
  );
  useEffect(() => {
    if (at === null) return;
    const id = setTimeout(() => setDue(at), Math.max(0, at + ms - now()));
    return () => clearTimeout(id);
  }, [at, ms, now]);
  return at !== null && due === at;
}

/** Votes land one by one over this long, then the lines are judged. */
export const VOTES_MS = 1100;
/** A player's own result waits for the fall. */
export const MOMENT_MS = 2900;

/** Paper springing up, votes landing, the hop and the flop. */
export function useBookSounds(t: SlapstickTableView, judged: boolean) {
  const { phase, step } = t;
  const votes =
    t.reveal?.how === 'votes' ? t.reveal.entries.reduce((n, e) => n + e.voters.length, 0) : 0;
  const falls = Boolean(t.reveal && !t.final && votes > 0);
  useEffect(() => {
    if (phase === 'write' || phase === 'scores') sound('page');
    else if (phase === 'vote') sound('pop', 0.2);
    else for (let i = 0; i < votes; i++) sound('vote', (i * VOTES_MS) / 1000 / votes);
    // Once per step: the counts can't change within one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step]);
  useEffect(() => {
    if (!judged || votes === 0) return;
    sound('hop');
    if (falls) sound('flop', 0.15);
  }, [judged, votes, falls]);
}

/** Turns this device's paper noises off and on. */
export function SoundButton() {
  const quiet = useSyncExternalStore(onQuiet, isQuiet, () => false);
  return (
    <button
      type="button"
      className="slp-sound"
      aria-pressed={!quiet}
      aria-label="Sound"
      title={quiet ? 'Sound off' : 'Sound on'}
      onClick={() => {
        setQuiet(!quiet);
        wakeSound();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" className="slp-sound__horn" />
        {quiet ? (
          <path d="M15.5 9.5l5 5m0-5l-5 5" />
        ) : (
          <path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />
        )}
      </svg>
    </button>
  );
}

/** A strip of cut paper as wide as its place: a wavy top, a cream cut edge, a flat shade. */
export function Strip({ tops, className }: { tops: number[]; className: string }) {
  const step = 1000 / (tops.length - 1);
  let d = `M0 160V${tops[0]}`;
  tops.slice(1).forEach((y, i) => {
    const m = (i + 0.5) * step;
    d += `C${m} ${tops[i]} ${m} ${y} ${(i + 1) * step} ${y}`;
  });
  d += 'V160Z';
  return (
    <svg
      className={cx('slp-strip', className)}
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={d} className="slp-strip__shade" transform="translate(0 -5)" />
      <path d={d} className="slp-strip__paper" />
    </svg>
  );
}

function Tree({ className }: { className: string }) {
  return (
    <svg className={cx('slp-tree', className)} viewBox="0 0 40 90" aria-hidden="true">
      <path className="slp-tree__trunk" d="M18 60h5v30h-5z" />
      <path
        className="slp-tree__top"
        d="M20 3C36 26 38 44 34 58 30 72 10 72 6 58 2 44 5 26 20 3Z"
      />
    </svg>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <svg className={cx('slp-cloud', className)} viewBox="0 0 120 50" aria-hidden="true">
      <path d="M12 46a14 14 0 0 1 4-27 22 22 0 0 1 40-8 18 18 0 0 1 32 8 14 14 0 0 1 18 27Z" />
    </svg>
  );
}

/** The open book: sky and far hills on the page, and the stage folded down in front of it. */
export function Book({ children }: { children?: ReactNode }) {
  return (
    <div className="slp-book">
      <div className="slp-page">
        <span className="slp-sun" />
        <Cloud className="slp-cloud--a" />
        <Cloud className="slp-cloud--b" />
        <Strip tops={[48, 14, 53, 7, 42, 20]} className="slp-strip--far" />
      </div>
      <div className="slp-floor">
        <div className="slp-up slp-up--mid">
          <Strip tops={[42, 12, 32, 64, 26, 7, 42]} className="slp-strip--mid" />
          <Tree className="slp-tree--a" />
          <Tree className="slp-tree--b" />
        </div>
        {children}
        <div className="slp-up slp-up--near">
          <Strip tops={[58, 16, 64, 24, 70, 18, 56]} className="slp-strip--near" />
        </div>
      </div>
    </div>
  );
}

export const artOf = (id: string) => `/games/slapstick/${id}.webp`;

/** One animal, turned to look `toward` (the way it was engraved unless it has to turn). */
export function Beast({ animal, toward }: { animal: Animal; toward: 'left' | 'right' }) {
  return (
    <span className={cx('slp-beast', `slp-beast--${animal.id}`)}>
      <img
        src={artOf(animal.id)}
        alt=""
        draggable={false}
        className={animal.looks === toward ? undefined : 'is-turned'}
      />
    </span>
  );
}

/** A figure standing on the stage, with or without a sign. */
export function Side({
  side,
  animal,
  fate,
  children,
}: {
  side: 'l' | 'r';
  animal: Animal;
  fate?: 'won' | 'lost' | null;
  children?: ReactNode;
}) {
  return (
    <div className={cx('slp-up slp-side', `slp-side--${side}`, fate && `is-${fate}`)}>
      <Beast animal={animal} toward={side === 'l' ? 'right' : 'left'} />
      {children}
    </div>
  );
}

/** How big a line is set: longer ones smaller, and so is one with a long word, to keep it whole. */
export function lineSize(text: string): 'a' | 'b' | 'c' {
  const word = Math.max(...text.split(/[\s-]+/).map((w) => w.length));
  if (text.length <= 24 && word <= 10) return 'a';
  return text.length <= 42 && word <= 12 ? 'b' : 'c';
}
