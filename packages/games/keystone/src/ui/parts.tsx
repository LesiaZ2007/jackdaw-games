'use client';

import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';

export const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Minutes and seconds to the end. */
export function Clock({ until, now }: { until: number; now: () => number }) {
  const [left, setLeft] = useState(() => until - now());
  useEffect(() => {
    const t = setInterval(() => setLeft(until - now()), 250);
    return () => clearInterval(t);
  }, [until, now]);
  const s = Math.max(0, Math.ceil(left / 1000));
  return (
    <time className={`kst-clock${s <= 20 ? ' is-short' : ''}`} role="timer">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </time>
  );
}

// The arch, in a box 400 wide: seven stones round a half circle, on two piers.
const X = 200;
const Y = 214;
const OUT = 192;
const IN = 102;
const at = (r: number, turn: number) => {
  const a = Math.PI * (1 - turn / 7);
  return [(X + r * Math.cos(a)).toFixed(1), (Y - r * Math.sin(a)).toFixed(1)] as const;
};
const stone = (i: number) => {
  // The keystone stands out at both ends.
  const [out, inn] = i === 3 ? [OUT + 20, IN - 12] : [OUT, IN];
  const [a, b, c, d] = [at(out, i), at(out, i + 1), at(inn, i + 1), at(inn, i)];
  return i === 3
    ? `M${a}L${b}L${c}L${d}z`
    : `M${a}A${out} ${out} 0 0 1 ${b}L${c}A${inn} ${inn} 0 0 0 ${d}z`;
};
const middle = (i: number) => at(i === 3 ? 151 : 147, i + 0.5);

/** `letters` from left to right, the keystone fourth. `children` stand in the doorway. */
export function Arch({
  letters,
  onLetter,
  pressed,
  label,
  children,
}: {
  letters: string;
  onLetter?: (letter: string) => void;
  /** The stone that was pressed last, and how many times one was. */
  pressed?: { letter: string; n: number };
  label: string;
  children?: ReactNode;
}) {
  return (
    <svg
      className="kst-arch"
      viewBox="0 0 400 340"
      preserveAspectRatio="xMidYMax meet"
      role="group"
      aria-label={label}
    >
      <path
        className="kst-door"
        d={`M${X - IN - 4} 340V${Y}a${IN + 4} ${IN + 4} 0 0 1 ${2 * IN + 8} 0V340z`}
      />
      {[X - OUT, X + IN].map((x) => (
        <g key={x} className="kst-pier">
          <rect x={x} y={Y} width={OUT - IN} height={62} />
          <rect x={x - (x < X ? 6 : 0)} y={Y + 62} width={OUT - IN + 6} height={66} />
        </g>
      ))}
      {[...letters].map((c, i) => {
        const [x, y] = middle(i);
        const hit = pressed?.letter === c ? ` is-hit-${pressed.n % 2}` : '';
        return (
          <g
            key={i}
            className={`kst-stone${i === 3 ? ' is-key' : ''}${hit}`}
            {...(onLetter && {
              role: 'button',
              tabIndex: 0,
              'aria-label': i === 3 ? `${c.toUpperCase()}, the keystone` : c.toUpperCase(),
              // On the way down, so quick thumbs don't lose letters.
              onPointerDown: (e) => {
                e.preventDefault();
                if (e.button === 0) onLetter(c);
              },
              onClick: (e) => {
                if (e.detail === 0) onLetter(c);
              },
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                onLetter(c);
              },
            })}
          >
            <path d={stone(i)} />
            <text x={x} y={y} dy="0.36em" textAnchor="middle" aria-hidden={Boolean(onLetter)}>
              {c.toUpperCase()}
            </text>
          </g>
        );
      })}
      {children}
    </svg>
  );
}
/** The arch with its letters as dealt. */
export const inOrder = (letters: string): string =>
  letters.slice(1, 4) + letters[0]! + letters.slice(4);
