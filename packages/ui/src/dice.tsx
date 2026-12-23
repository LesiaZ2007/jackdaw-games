'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { prefersReducedMotion } from './motion';
import './dice.css';

/** How to turn the cube so each number faces you. Opposite sides add up to seven. */
const FACING: Record<number, readonly [x: number, y: number]> = {
  1: [0, 0],
  2: [-90, 0],
  3: [0, -90],
  4: [0, 90],
  5: [90, 0],
  6: [0, 180],
};
const SIDES = [1, 2, 3, 4, 5, 6] as const;

/** How far a die turns before it stops: different for every throw and die, same on every screen. */
function spinOf(roll: number, i: number): readonly [x: number, y: number, z: number] {
  const k = Math.abs(roll * 53 + i * 97);
  const way = (n: number) => ((k >> n) & 1 ? 1 : -1);
  return [way(0) * (480 + (k % 170)), way(1) * (400 + ((k * 7) % 190)), way(2) * (90 + (k % 80))];
}

/**
 * A thrown die: a real cube that flies in, tumbles, bounces twice and stops flat on `value`.
 * It fills its parent, which needs a set width and height. `face` draws one side in the game's
 * own style, so a die that has stopped looks just like the game's flat one. Give it a `key`
 * that changes with every throw. With reduced motion it's simply there.
 */
export function RollingDie({
  value,
  face,
  roll,
  i = 0,
  ms = 1000,
  from,
  show = false,
  className,
}: {
  value: number;
  face: (n: number) => ReactNode;
  /** Counts throws, so no two tumble alike. */
  roll: number;
  /** Which die of the throw; each lands a beat after the one before. */
  i?: number;
  ms?: number;
  /** Where it's thrown from, in die widths. [0, 0] tumbles on the spot. */
  from?: readonly [x: number, y: number];
  /** A big showing: it stops at an angle with three sides in view, then turns flat. */
  show?: boolean;
  className?: string;
}) {
  const [sx, sy, sz] = spinOf(roll, i);
  const [bx, by] = FACING[value] ?? FACING[1]!;
  const [fx, fy] = from ?? [-1.8 - i * 0.2, -0.8];
  return (
    <span
      className={['jd-throw', show && 'jd-throw--show', className].filter(Boolean).join(' ')}
      style={
        {
          '--sx': `${sx}deg`,
          '--sy': `${sy}deg`,
          '--sz': `${sz}deg`,
          '--bx': `${bx}deg`,
          '--by': `${by}deg`,
          '--fx': fx,
          '--fy': fy,
          '--ms': `${ms}ms`,
          '--wait': `${i * 70}ms`,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <span className="jd-throw__path">
        <span className="jd-throw__shadow" />
        <span className="jd-throw__hop">
          <span className="jd-throw__cube">
            {SIDES.map((n) => (
              <span
                key={n}
                className={`jd-throw__side jd-throw__side--${n}${n === value ? ' is-up' : ''}`}
              >
                {face(n)}
              </span>
            ))}
          </span>
        </span>
      </span>
    </span>
  );
}

type Matrix = readonly [number, number, number, number, number, number, number, number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const turnX = (d: number): Matrix => {
  const [c, s] = [Math.cos(rad(d)), Math.sin(rad(d))];
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const turnY = (d: number): Matrix => {
  const [c, s] = [Math.cos(rad(d)), Math.sin(rad(d))];
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const turnZ = (d: number): Matrix => {
  const [c, s] = [Math.cos(rad(d)), Math.sin(rad(d))];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
const times = (a: Matrix, b: Matrix) =>
  [0, 1, 2].flatMap((r) =>
    [0, 1, 2].map((c) => a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[c + 3]! + a[r * 3 + 2]! * b[c + 6]!),
  ) as unknown as Matrix;

/**
 * The same throw for a die drawn inside an SVG board, where CSS has no third dimension: every
 * side is laid out flat with a matrix. `face` draws a side round 0,0, `size` across.
 */
export function RollingSvgDie({
  value,
  face,
  size,
  roll,
  i = 0,
  ms = 1000,
}: {
  value: number;
  face: (n: number) => ReactNode;
  size: number;
  roll: number;
  i?: number;
  ms?: number;
}) {
  const root = useRef<SVGGElement>(null);
  useEffect(() => {
    const g = root.current;
    if (!g || prefersReducedMotion()) return;
    const sides = [...g.children] as SVGGElement[];
    const [sx, sy, sz] = spinOf(roll, i);
    const [bx, by] = FACING[value] ?? FACING[1]!;
    const base = times(turnX(bx), turnY(by));
    // Each side's own turn undoes the one that shows it.
    const laid = SIDES.map((n) => times(turnY(-FACING[n]![1]), turnX(-FACING[n]![0])));
    const start = performance.now() + i * 70;
    let frame = 0;
    const draw = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      const left = (1 - t) ** 2.6;
      const m = times(times(times(turnX(sx * left), turnY(sy * left)), turnZ(sz * left)), base);
      const slide = (1 - t) ** 2;
      const hop = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.6;
      g.setAttribute(
        'transform',
        `translate(${(-size * 2 * slide).toFixed(2)} ${(-size * 1.1 * hop).toFixed(2)})`,
      );
      sides.forEach((side, k) => {
        const f = times(m, laid[k]!);
        const seen = t === 1 ? SIDES[k] === value : f[8] > 0.01;
        side.style.display = seen ? '' : 'none';
        const h = size / 2;
        side.setAttribute(
          'transform',
          `matrix(${[f[0], f[3], f[1], f[4], f[2] * h, f[5] * h].map((x) => x.toFixed(4)).join(' ')})`,
        );
      });
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value, size, roll, i, ms]);
  return (
    <g ref={root}>
      {SIDES.map((n) => (
        <g key={n} style={n === value ? undefined : { display: 'none' }}>
          {face(n)}
        </g>
      ))}
    </g>
  );
}
