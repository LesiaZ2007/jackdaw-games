'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SVGProps,
} from 'react';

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

// The arch is a picture, 900 square: seven stones on two piers with a jackdaw carved on each. These
// are the stones' corners and the middles of their faces, from left to right.
const HALF = [
  'M52 480L92 303L248 380L222 480z',
  'M92 303L204 150L317 298L248 380z',
  'M204 150L358 65L404 257L317 298z',
];
const mirror = (d: string) =>
  d.replace(/([ML])(\d+)/g, (_, c: string, x: string) => c + (897 - +x));
const STONES = [
  ...HALF,
  'M358 65Q449 38 541 65L496 257Q450 246 404 257z',
  ...[...HALF].reverse().map(mirror),
];
const MIDDLES = [
  [143, 412],
  [208, 280],
  [317, 192],
  [450, 155],
  [580, 192],
  [689, 280],
  [754, 412],
] as const;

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
      viewBox="36 40 826 672"
      preserveAspectRatio="xMidYMax meet"
      role="group"
      aria-label={label}
    >
      <path className="kst-door" d="M215 720V470a233 226 0 0 1 466 0V720z" />
      <image href="/games/keystone/arch.webp" width="900" height="900" className="kst-masonry" />
      {[...letters].map((c, i) => {
        const [x, y] = MIDDLES[i]!;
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
            <path d={STONES[i]} />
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
/** How much of the doorway a word may fill: it's 466 wide between the piers. */
const DOOR = 420;

/** Text in the doorway, as large as `size` and never so wide that it runs onto the stones. */
export function DoorText({ size, ...rest }: { size: number } & SVGProps<SVGTextElement>) {
  const ref = useRef<SVGTextElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.fontSize = `${size}px`;
    const wide = el.getComputedTextLength();
    if (wide > DOOR) el.style.fontSize = `${(size * DOOR) / wide}px`;
  });
  return <text ref={ref} {...rest} />;
}

/** The arch with its letters as dealt. */
export const inOrder = (letters: string): string =>
  letters.slice(1, 4) + letters[0]! + letters.slice(4);
