'use client';

import { useEffect, useRef } from 'react';
import { useTheme } from '@jackdaw/ui';

/**
 * The chart itself, drawn as old sea charts are: covered squares join up into one stippled
 * sandbar, and fine lines ring its coast. Opened squares wash away outward from the tap. A second
 * canvas over the squares, a little larger than the board, holds sand, spray and blasts.
 */
export interface SeaProps {
  cols: number;
  rows: number;
  /** The squares still covered, in reading order as drawn. */
  land: boolean[];
  /** Squares where a mine went off, for the scorch they leave. */
  scars?: number[];
  /** What just changed, in milliseconds from now. A new object starts it. */
  wash?: Wash;
}
export interface Wash {
  /** Opened squares, and when each goes under. */
  sink: Record<number, number>;
  /** Mines going off, and when. The first of them is full size when `big`. */
  blasts: { cell: number; at: number; big: boolean }[];
  /** Flags going in (sand thrown up) or coming out (the flag flies off). */
  puffs?: { cell: number; out: boolean }[];
}

const SINK = 300;
const BLAST = 1250;
const PUFF = 420;
/** Squares of room around the board for a blast to rise into. */
export const ROOM = 2;

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const out = (p: number) => 1 - (1 - p) ** 3;
const clamp = (p: number) => Math.max(0, Math.min(1, p));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The coast around every covered square, with rounded, slightly uneven corners. */
function coast(cols: number, rows: number, land: (x: number, y: number) => boolean, c: number) {
  // Past the edge of the chart, the land carries on, so no coast is drawn along the frame.
  const at = (x: number, y: number) =>
    land(Math.max(0, Math.min(cols - 1, x)), Math.max(0, Math.min(rows - 1, y)));
  type Edge = { x: number; y: number; dx: number; dy: number };
  const from = new Map<string, Edge[]>();
  const add = (x: number, y: number, dx: number, dy: number) => {
    const k = `${x},${y}`;
    from.set(k, [...(from.get(k) ?? []), { x, y, dx, dy }]);
  };
  for (let y = -1; y <= rows; y++)
    for (let x = -1; x <= cols; x++) {
      if (!at(x, y)) continue;
      if (y < 0 || !at(x, y - 1)) add(x, y, 1, 0);
      if (x >= cols || !at(x + 1, y)) add(x + 1, y, 0, 1);
      if (y >= rows || !at(x, y + 1)) add(x + 1, y + 1, -1, 0);
      if (x < 0 || !at(x - 1, y)) add(x, y + 1, 0, -1);
    }
  const path = new Path2D();
  for (const list of from.values())
    while (list.length) {
      const corners: [number, number][] = [];
      let e = list.pop()!;
      const first = e;
      for (;;) {
        const nx = e.x + e.dx;
        const ny = e.y + e.dy;
        if (nx === first.x && ny === first.y) {
          if (e.dx !== first.dx || e.dy !== first.dy) corners.push([nx, ny]);
          break;
        }
        const next = from.get(`${nx},${ny}`)!;
        // Where two squares touch at a corner, keep to the same one: they're separate islands.
        const turn = next.findIndex((n) => n.dx === -e.dy && n.dy === e.dx);
        const [to] = next.splice(Math.max(0, turn), 1);
        if (to!.dx !== e.dx || to!.dy !== e.dy) corners.push([nx, ny]);
        e = to!;
      }
      const pts = corners.map(([x, y]) => {
        const k = x * 31 + y * 57;
        return [(x + (hash(k) - 0.5) * 0.07) * c, (y + (hash(k + 9) - 0.5) * 0.07) * c] as const;
      });
      const [a, b] = [pts.at(-1)!, pts[0]!];
      path.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length]!;
        path.arcTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, c * 0.27);
      });
      path.closePath();
    }
  return path;
}

type Ink = Record<
  | 'sand'
  | 'sand-hi'
  | 'sand-lo'
  | 'sand-dot'
  | 'water'
  | 'water-line'
  | 'ink'
  | 'foam'
  | 'accent'
  | 'smoke',
  string
>;
const INKS = [
  'sand',
  'sand-hi',
  'sand-lo',
  'sand-dot',
  'water',
  'water-line',
  'ink',
  'foam',
  'accent',
  'smoke',
] as const;

function drawSea(g: CanvasRenderingContext2D, p: SeaProps, c: number, ink: Ink, t: number) {
  const { cols, rows } = p;
  const sink = p.wash?.sink ?? {};
  // A square stays part of the land until its turn to go under.
  const dry = p.land.map((on, i) => on || (sink[i] !== undefined && t < sink[i]!));
  const fine = Math.max(1, c / 40);
  g.fillStyle = ink.water;
  g.fillRect(0, 0, cols * c, rows * c);

  // Squares on open water, faint, for counting.
  g.beginPath();
  for (let x = 1; x < cols; x++) {
    g.moveTo(x * c, 0);
    g.lineTo(x * c, rows * c);
  }
  for (let y = 1; y < rows; y++) {
    g.moveTo(0, y * c);
    g.lineTo(cols * c, y * c);
  }
  g.strokeStyle = ink['water-line'];
  g.lineWidth = fine;
  g.stroke();

  const shore = coast(cols, rows, (x, y) => dry[y * cols + x]!, c);
  g.lineJoin = 'round';
  // The lines that ring a coast on an old chart: wide strokes, each hollowed by the next.
  for (const reach of [0.27, 0.19, 0.12]) {
    g.lineWidth = c * reach * 2;
    g.strokeStyle = ink['water-line'];
    g.stroke(shore);
    g.lineWidth = c * reach * 2 - fine * 2.2;
    g.strokeStyle = ink.water;
    g.stroke(shore);
  }

  // The bank under the sand, then the sand.
  g.save();
  g.translate(0, c * 0.085);
  g.fillStyle = ink['sand-lo'];
  g.fill(shore);
  g.lineWidth = fine * 1.4;
  g.strokeStyle = ink.ink;
  g.stroke(shore);
  g.restore();
  g.fillStyle = ink['sand-lo'];
  g.fill(shore);
  g.save();
  g.clip(shore);
  dry.forEach((on, i) => {
    if (!on) return;
    const x = (i % cols) * c;
    const y = Math.floor(i / cols) * c;
    const gap = fine * 0.9;
    g.fillStyle = ink['sand-hi'];
    g.beginPath();
    g.roundRect(x + gap, y + gap, c - gap * 2, c - gap * 2, c * 0.13);
    g.fill();
    g.fillStyle = ink.sand;
    g.beginPath();
    g.roundRect(x + gap, y + gap + c * 0.045, c - gap * 2, c - gap * 2 - c * 0.045, c * 0.13);
    g.fill();
    g.fillStyle = ink['sand-dot'];
    for (let k = 0; k < 13; k++) {
      const s = i * 13 + k;
      const r = c * (0.012 + 0.014 * hash(s + 5));
      g.beginPath();
      g.arc(x + c * (0.1 + 0.8 * hash(s)), y + c * (0.13 + 0.77 * hash(s + 71)), r, 0, 7);
      g.fill();
    }
  });
  g.restore();
  g.lineWidth = fine * 1.5;
  g.strokeStyle = ink.ink;
  g.stroke(shore);

  // Squares going under: the sand shrinks into the water inside a ring of foam.
  for (const [cell, at] of Object.entries(sink)) {
    const i = Number(cell);
    const k = (t - at) / SINK;
    if (k < 0 || k >= 1) continue;
    const x = ((i % cols) + 0.5) * c;
    const y = (Math.floor(i / cols) + 0.5) * c;
    const half = (c / 2) * (1 - out(k));
    g.globalAlpha = 1 - k * 0.6;
    g.fillStyle = ink.sand;
    g.beginPath();
    g.roundRect(x - half, y - half, half * 2, half * 2, half * (0.3 + 0.7 * k));
    g.fill();
    g.globalAlpha = 1 - k;
    g.lineWidth = c * 0.09 * (1 - k) + 0.5;
    g.strokeStyle = ink.foam;
    g.beginPath();
    g.arc(x, y, c * (0.2 + 0.36 * out(k)), 0, 7);
    g.stroke();
    g.globalAlpha = 1;
  }

  // Scorched, broken water where a mine went off.
  for (const i of p.scars ?? []) {
    const x = ((i % cols) + 0.5) * c;
    const y = (Math.floor(i / cols) + 0.5) * c;
    star(g, x, y, c * 0.47, c * 0.33, 11, i);
    g.fillStyle = ink.accent;
    g.fill();
    g.lineWidth = fine * 1.5;
    g.strokeStyle = ink.ink;
    g.stroke();
  }
}

function star(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  far: number,
  near: number,
  points: number,
  seed: number,
) {
  g.beginPath();
  for (let k = 0; k < points * 2; k++) {
    const r = k % 2 ? near : far * (0.82 + 0.18 * hash(seed + k));
    const a = (k / points) * Math.PI + seed;
    g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  g.closePath();
}

/** One mine: a flash, rings running out, a column of water, and what it throws up. */
function drawBlast(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  c: number,
  ink: Ink,
  t: number,
  seed: number,
) {
  const line = Math.max(1, c / 26);
  g.lineJoin = 'round';
  for (const late of [0, 110]) {
    const k = clamp((t - late) / 620);
    if (k <= 0 || k >= 1) continue;
    g.globalAlpha = 1 - k;
    g.lineWidth = c * 0.13 * (1 - k) + 0.5;
    g.strokeStyle = ink.foam;
    g.beginPath();
    g.ellipse(x, y, c * 2.5 * out(k), c * 2 * out(k), 0, 0, 7);
    g.stroke();
  }
  g.globalAlpha = 1;

  // Smoke hangs behind the water.
  for (let i = 0; i < 6; i++) {
    const k = clamp((t - 150 - i * 45) / 850);
    if (k <= 0 || k >= 1) continue;
    g.globalAlpha = 0.6 * (1 - k);
    g.fillStyle = ink.smoke;
    g.beginPath();
    g.arc(
      x + c * (hash(seed + i) - 0.5) * (0.7 + k),
      y - c * (0.3 + 1.5 * out(k)),
      c * (0.18 + 0.24 * k),
      0,
      7,
    );
    g.fill();
  }
  g.globalAlpha = 1;

  const rise = clamp((t - 60) / 760);
  if (rise > 0 && rise < 1) {
    const high = c * 1.75 * Math.sin(Math.PI * rise ** 0.62);
    const wide = c * (0.3 + 0.12 * rise);
    // Fingers of water fanning out of one root, each ending in a drop.
    const fingers = [-0.62, -0.3, 0, 0.27, 0.58];
    const column = new Path2D();
    column.ellipse(x, y, wide * 1.5, wide * 0.5, 0, 0, 7);
    fingers.forEach((lean, i) => {
      const tall = high * (1 - Math.abs(lean) * 0.75) * (0.86 + 0.28 * hash(seed + i * 17));
      const tx = x + lean * c * (0.75 + 0.6 * rise);
      const ty = y - tall;
      const foot = x + lean * wide * 1.1;
      const r = c * (0.1 - 0.06 * Math.abs(lean));
      column.moveTo(foot - wide * 0.75, y);
      column.quadraticCurveTo(foot - wide * 0.32, y - tall * 0.45, tx - r * 0.85, ty);
      column.lineTo(tx + r * 0.85, ty);
      column.quadraticCurveTo(foot + wide * 0.5, y - tall * 0.45, foot + wide * 0.75, y);
      column.closePath();
      column.moveTo(tx + r, ty);
      column.arc(tx, ty, r, 0, 7);
    });
    g.globalAlpha = rise > 0.8 ? (1 - rise) * 5 : 1;
    g.lineWidth = line * 2;
    g.strokeStyle = ink.smoke;
    g.stroke(column);
    g.fillStyle = ink.foam;
    g.fill(column);
    // Lines running up through it.
    g.strokeStyle = ink['water-line'];
    g.lineWidth = line;
    g.beginPath();
    for (const s of [-0.5, 0, 0.45]) {
      g.moveTo(x + s * wide, y - high * 0.04);
      g.quadraticCurveTo(x + s * wide * 0.8, y - high * 0.3, x + s * wide * 1.3, y - high * 0.55);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  // Spray and lumps of sand, thrown up and pulled back down.
  for (let i = 0; i < 20; i++) {
    const life = 620 + 480 * hash(seed + i * 3);
    const k = (t - 50) / life;
    if (k <= 0 || k >= 1) continue;
    const a = -Math.PI / 2 + (hash(seed + i * 7) - 0.5) * 2.5;
    const v = c * (1.3 + 1.7 * hash(seed + i * 11));
    const px = x + Math.cos(a) * v * k;
    const py = y + Math.sin(a) * v * 1.35 * k + c * 2.5 * k * k;
    const r = c * (0.045 + 0.065 * hash(seed + i * 5)) * (1 - 0.5 * k);
    g.fillStyle = i % 3 ? ink.foam : ink.sand;
    g.strokeStyle = ink.smoke;
    g.lineWidth = line * 0.8;
    g.beginPath();
    if (i % 3) g.arc(px, py, r, 0, 7);
    else g.rect(px - r, py - r, r * 2, r * 2);
    g.stroke();
    g.fill();
  }

  const flash = t / 170;
  if (flash < 1) {
    star(g, x, y, c * (0.7 + 0.8 * out(flash)), c * 0.5, 11, seed);
    g.fillStyle = ink.accent;
    g.fill();
    star(g, x, y, c * (0.45 + 0.5 * out(flash)), c * 0.32, 9, seed + 2);
    g.fillStyle = ink.foam;
    g.fill();
  }
}

function drawPuff(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  c: number,
  ink: Ink,
  t: number,
  isOut: boolean,
) {
  // A flag going in lands first; one coming out throws its sand at once.
  const k = clamp((t - (isOut ? 0 : 130)) / 290);
  if (k > 0 && k < 1)
    for (let i = 0; i < 9; i++) {
      const side = i / 8 - 0.5;
      const far = c * (0.3 + 0.25 * hash(i));
      g.fillStyle = i % 2 ? ink['sand-hi'] : ink['sand-lo'];
      g.beginPath();
      g.arc(
        x + side * 2 * far * out(k),
        y + c * 0.27 - c * 0.45 * (1 - Math.abs(side)) * Math.sin(Math.PI * k),
        c * 0.06 * (1 - k * 0.6),
        0,
        7,
      );
      g.fill();
    }
  if (!isOut) return;
  const up = clamp(t / 340);
  if (up >= 1) return;
  g.save();
  g.globalAlpha = 1 - up ** 2;
  g.translate(x + c * 0.3 * up, y - c * 1.1 * out(up));
  g.rotate(0.9 * up);
  g.scale((c * 0.72) / 24, (c * 0.72) / 24);
  g.translate(-12, -12);
  g.lineWidth = 2.3;
  g.strokeStyle = ink.ink;
  g.stroke(new Path2D('M8 4v16'));
  g.fillStyle = ink.accent;
  g.fill(new Path2D('M8 4.5l10.500 4.200L8 13z'));
  g.restore();
}

export function Sea(props: SeaProps) {
  const sea = useRef<HTMLCanvasElement>(null);
  const spray = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  const { cols, rows, wash } = props;
  const latest = useRef(props);
  const paint = useRef<(t: number) => void>(() => {});
  const land = props.land.join();
  const scars = props.scars?.join();

  useEffect(() => {
    latest.current = props;
  });

  // Sizes and inks; the squares are redrawn whenever either changes.
  useEffect(() => {
    const el = sea.current!;
    const over = spray.current;
    const size = () => {
      const c = el.clientWidth / cols;
      if (!c) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const css = getComputedStyle(el);
      const ink = Object.fromEntries(
        INKS.map((n) => [n, css.getPropertyValue(`--snd-${n}`).trim()]),
      ) as Ink;
      for (const [canvas, pad] of [
        [el, 0],
        [over, ROOM],
      ] as const) {
        if (!canvas) continue;
        canvas.width = Math.round((cols + pad * 2) * c * dpr);
        canvas.height = Math.round((rows + pad * 2) * c * dpr);
      }
      paint.current = (t) => {
        const p = latest.current;
        const g = el.getContext('2d')!;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawSea(g, p, c, ink, t);
        const f = over?.getContext('2d');
        if (!f) return;
        f.setTransform(dpr, 0, 0, dpr, 0, 0);
        f.clearRect(0, 0, over!.width, over!.height);
        f.translate(ROOM * c, ROOM * c);
        const mid = (i: number) =>
          [((i % cols) + 0.5) * c, (Math.floor(i / cols) + 0.5) * c] as const;
        for (const { cell, out: isOut } of p.wash?.puffs ?? [])
          if (t < PUFF) drawPuff(f, ...mid(cell), c, ink, t, isOut);
        for (const { cell, at, big } of p.wash?.blasts ?? [])
          if (t >= at && t < at + BLAST)
            drawBlast(f, ...mid(cell), c * (big ? 1 : 0.62), ink, t - at, cell);
      };
      paint.current(Infinity);
    };
    const seen = new ResizeObserver(size);
    seen.observe(el);
    return () => seen.disconnect();
  }, [cols, rows, theme]);

  useEffect(() => paint.current(Infinity), [land, scars]);

  useEffect(() => {
    if (!wash || still()) return;
    const end = Math.max(
      0,
      ...Object.values(wash.sink).map((at) => at + SINK),
      ...wash.blasts.map((b) => b.at + BLAST),
      ...(wash.puffs?.length ? [PUFF] : []),
    );
    const from = performance.now();
    let frame = 0;
    const step = () => {
      const t = performance.now() - from;
      paint.current(t < end ? t : Infinity);
      if (t < end) frame = requestAnimationFrame(step);
    };
    step();
    const timers = wash.blasts.map(({ at, big }) =>
      setTimeout(() => {
        const d = big ? 1 : 0.35;
        sea.current?.closest('.snd-frame')?.animate(
          [
            [0, 0, 0],
            [-7, 5, -0.7],
            [8, -4, 0.6],
            [-5, -5, -0.4],
            [4, 3, 0.25],
            [-2, 1, 0],
            [0, 0, 0],
          ].map(([x, y, r]) => ({
            transform: `translate(${x! * d}px, ${y! * d}px) rotate(${r! * d}deg)`,
          })),
          { duration: 460, easing: 'linear' },
        );
      }, at),
    );
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [wash]);

  return (
    <>
      <canvas className="snd-sea" ref={sea} aria-hidden="true" />
      {wash && <canvas className="snd-spray" ref={spray} aria-hidden="true" />}
    </>
  );
}
