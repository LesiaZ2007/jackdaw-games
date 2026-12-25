'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { SIZE, colOf, rowOf } from '../board';

/** How fast the dragon flies, in squares a millisecond. */
const SPEED = 0.0105;
/** From its tail to its jaws, in squares. */
const LONG = 9.5;

export interface Flight {
  /** The winning pearls in the order it passes them. */
  line: number[];
  /** When its jaws reach each of them, in ms. */
  litAt: number[];
}

/**
 * The way the dragon goes: along the winning line, always to the right (or up a column), so it is
 * never upside down. It comes in from beyond the edge of the tray.
 */
export function flight(win: number[]): Flight {
  const line = [...win].sort((a, b) => colOf(a) - colOf(b) || rowOf(b) - rowOf(a));
  const x = colOf(line[0]!);
  const y = rowOf(line[0]!);
  const dx = Math.sign(colOf(line[1]!) - x);
  const dy = Math.sign(rowOf(line[1]!) - y);
  const step = Math.hypot(dx, dy);
  const run = Math.min(dx ? x : Infinity, dy ? (dy > 0 ? y : SIZE - 1 - y) : Infinity);
  const first = Math.max(700, ((run + 2.5) * step) / SPEED);
  return { line, litAt: line.map((_, k) => Math.round(first + (k * step) / SPEED)) };
}

/** The blue dragon of the cloth under the tray, off the weave and after the winning pearls. */
export function Dragon({
  gridRef,
  way,
}: {
  gridRef: RefObject<HTMLDivElement | null>;
  way: Flight;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [from, next] = [way.line[0]!, way.line[1]!];
  const start = way.litAt[0]!;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const began = performance.now();
    let raf = 0;
    let shade: HTMLCanvasElement | undefined;
    const below = document.createElement('canvas');
    const art = new Image();
    art.onload = () => {
      shade = document.createElement('canvas');
      shade.width = art.width;
      shade.height = art.height;
      const s = shade.getContext('2d')!;
      s.drawImage(art, 0, 0);
      s.globalCompositeOperation = 'source-in';
      s.fillStyle = getComputedStyle(canvas).getPropertyValue('--shadow');
      s.fillRect(0, 0, art.width, art.height);
      raf = requestAnimationFrame(draw);
    };
    art.src = '/games/renju/dragon.webp';

    function draw() {
      const grid = gridRef.current;
      if (!canvas || !ctx || !grid || !shade) return;
      const t = performance.now() - began;
      const box = canvas.getBoundingClientRect();
      const on = grid.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio || 1);
      const w = Math.round(box.width * dpr);
      const h = Math.round(box.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const cell = on.width / SIZE;
      const head = (t - start) * SPEED;
      // Gone once its tail has crossed the longest way over the tray.
      if (head > SIZE * 1.5 + LONG) return;

      const x = on.left - box.left + (colOf(from) + 0.5) * cell;
      const y = on.top - box.top + (rowOf(from) + 0.5) * cell;
      const angle = Math.atan2(rowOf(next) - rowOf(from), colOf(next) - colOf(from));
      const tall = (LONG * art.height) / art.width;
      const slices = 200;
      const long = LONG / slices;
      // Its body follows its head through the same bends, as a snake's does.
      const bend = (u: number) => Math.sin(u * 0.62 + t / 900) * 0.62;
      const lay = (
        ctx: CanvasRenderingContext2D,
        from: CanvasImageSource,
        ox: number,
        oy: number,
      ) => {
        for (let k = 0; k < slices; k++) {
          const u = head - LONG + k * long;
          const lean = Math.atan2(bend(u + 0.2) - bend(u - 0.2), 0.4);
          ctx.setTransform(dpr, 0, 0, dpr, (x + ox) * dpr, (y + oy) * dpr);
          ctx.rotate(angle);
          ctx.scale(cell, cell);
          ctx.translate(u, bend(u));
          ctx.rotate(lean);
          ctx.drawImage(
            from,
            (k * art.width) / slices,
            0,
            art.width / slices + 1.5,
            art.height,
            0,
            -tall * 0.36,
            long * (1 + (1.5 * slices) / art.width),
            tall,
          );
        }
      };
      // The shadow is laid whole before it's thinned, or its overlapping slices would show.
      const under = below.getContext('2d')!;
      below.width = w;
      below.height = h;
      lay(under, shade, cell * 0.35, cell * 0.8);
      ctx.globalAlpha = 0.34;
      ctx.drawImage(below, 0, 0);
      ctx.globalAlpha = 1;
      lay(ctx, art, 0, 0);
      raf = requestAnimationFrame(draw);
    }
    return () => {
      art.onload = null;
      cancelAnimationFrame(raf);
    };
  }, [gridRef, from, next, start]);

  return <canvas ref={ref} className="rnj-dragon" aria-hidden="true" />;
}
