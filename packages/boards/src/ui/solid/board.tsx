'use client';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { drape } from './matrix';
import { wakeSound } from './sound';
import type { Stage, StageInput } from './stage';

/** How wide the clear sheet the buttons lie on is, in px before it's tilted. */
const SHEET = 640;

/** A place on the board that can be tapped, in the board's own units. */
export interface Spot {
  x: number;
  z: number;
  /** Half its width. */
  r: number;
  /** Half its depth, where that's not the same. */
  d?: number;
  label: string;
}

/**
 * A board in 3D. The scene is drawn on a canvas behind the whole table (`ground`), and its places
 * are clear buttons lying exactly over it, for keys and screen readers.
 */
export function SolidBoard<I extends StageInput>({
  ground,
  open,
  input,
  spots,
  half = 4,
  deep = half,
  last,
  from,
  tap,
  live,
  loupe,
  onFail,
  children,
}: {
  ground: HTMLElement | null;
  /** Builds the scene. Must not change between renders. */
  open: (canvas: HTMLCanvasElement, onView: () => void) => Stage<I>;
  input: Omit<I, 'moving'>;
  spots: Spot[];
  /** Half the board's width, all of its spots included. */
  half?: number;
  /** Half its depth, where that's not the same. */
  deep?: number;
  last?: number;
  from?: number;
  /** A tap, or a drag from one place to another. */
  tap?: (to: number, from?: number) => void;
  /** Which places would do something. A tap that just misses one goes to the nearest. */
  live?: (i: number) => boolean;
  /** What's under a finger held on the board, shown bigger above it. */
  loupe?: (i: number) => ReactNode;
  onFail: () => void;
  /** Drawn over the board, in a box as big as it is. */
  children?: ReactNode;
}) {
  const place = useRef<HTMLDivElement>(null),
    sheet = useRef<HTMLDivElement>(null),
    grip = useRef<{ id: number; from: number }>(null);
  const [stage, setStage] = useState<Stage<I>>(),
    [held, hold] = useState<{ i: number; x: number; y: number }>();
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  });

  useEffect(() => {
    if (!ground) return;
    const canvas = document.createElement('canvas');
    ground.append(canvas);
    const lost = () => fail.current();
    canvas.addEventListener('webglcontextlost', lost);
    let mine: Stage<I> | undefined;
    // The buttons follow the board whenever the view settles somewhere new.
    const lay = () => {
      const at = place.current?.getBoundingClientRect(),
        under = ground.getBoundingClientRect();
      if (!mine || !at || !sheet.current) return;
      // A small TV shows its whole page shrunk, this box and all.
      const shrunk = at.width / place.current!.offsetWidth || 1;
      const s = mine.flipped ? -half : half,
        d = mine.flipped ? -deep : deep;
      const corners = [
        [-s, -d],
        [s, -d],
        [s, d],
        [-s, d],
      ].map(([x, z]): [number, number] => {
        const [px, py] = mine!.still.spot([x!, 0, z!]);
        return [(px - at.left + under.left) / shrunk, (py - at.top + under.top) / shrunk];
      });
      sheet.current.style.transform = drape(SHEET, (SHEET * deep) / half, corners);
      sheet.current.dataset.turned = String(mine.turned);
    };
    try {
      mine = open(canvas, lay);
      setStage(mine);
    } catch (e) {
      console.warn('Board:', e);
      fail.current();
    }
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      mine?.destroy();
      canvas.remove();
      setStage(undefined);
    };
  }, [ground, open, half, deep]);

  // Size first, so the first position already has a view to stand in.
  useLayoutEffect(() => {
    if (!stage || !ground || !place.current) return;
    const fit = () => {
      const a = ground.getBoundingClientRect(),
        b = place.current!.getBoundingClientRect();
      if (a.width && b.width)
        stage.resize(a.width, a.height, {
          left: b.left - a.left,
          top: b.top - a.top,
          width: b.width,
          height: b.height,
        });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(ground);
    watch.observe(place.current);
    return () => watch.disconnect();
  }, [stage, ground]);

  useLayoutEffect(() => {
    stage?.set({ ...input, moving: !document.hidden } as I);
  });

  useEffect(() => {
    const on = ['pointerdown', 'keydown'] as const;
    on.forEach((e) => window.addEventListener(e, wakeSound));
    return () => on.forEach((e) => window.removeEventListener(e, wakeSound));
  }, []);

  const at = (e: PointerEvent) => {
    const r = ground!.getBoundingClientRect(),
      [x, z] = stage!.still.under(e.clientX - r.left, e.clientY - r.top);
    let near = -1,
      least = Infinity;
    if (live)
      spots.forEach((s, i) => {
        const d = Math.hypot(
          Math.max(0, Math.abs(x - s.x) - s.r),
          Math.max(0, Math.abs(z - s.z) - (s.d ?? s.r)),
        );
        if (d < least && d < s.r * 1.4 && live(i)) {
          least = d;
          near = i;
        }
      });
    if (near >= 0) return near;
    return spots.findIndex((s) => Math.abs(x - s.x) <= s.r && Math.abs(z - s.z) <= (s.d ?? s.r));
  };
  // Beside the finger where there's no room above it.
  const under = (e: PointerEvent) => {
    if (!loupe || e.pointerType !== 'touch') return;
    const r = place.current!.getBoundingClientRect(),
      i = at(e),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      low = y < 170;
    hold(
      i < 0
        ? undefined
        : {
            i,
            x: low ? x + (x < r.width / 2 ? 110 : -110) : Math.min(r.width - 62, Math.max(62, x)),
            y: low ? Math.max(0, y - 70) : y - 170,
          },
    );
  };
  const flip = input.flip,
    order = spots.map((_, k) => (flip ? spots.length - 1 - k : k));
  return (
    <div
      ref={place}
      className="solid-stage"
      data-ready={!!stage}
      onPointerDown={(e) => {
        if (!stage || !tap || !e.isPrimary || e.button !== 0) return;
        const i = at(e);
        if (i < 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grip.current = { id: e.pointerId, from: i };
        under(e);
      }}
      onPointerMove={(e) => {
        if (grip.current?.id === e.pointerId) under(e);
      }}
      onPointerUp={(e) => {
        const g = grip.current;
        grip.current = null;
        hold(undefined);
        if (!stage || !g || g.id !== e.pointerId) return;
        const i = at(e);
        if (i >= 0) tap?.(i, i === g.from ? undefined : g.from);
      }}
      onPointerCancel={() => {
        grip.current = null;
        hold(undefined);
      }}
    >
      <div
        ref={sheet}
        className="solid-sheet"
        role="group"
        aria-label="Board"
        style={{ width: SHEET, height: (SHEET * deep) / half }}
      >
        {order.map((i, k) => {
          const s = spots[i]!,
            side = flip ? -1 : 1,
            pc = (v: number, all = half) => (v / (2 * all)) * 100 + '%';
          return (
            <button
              key={i}
              className="jdduel-cell solid-spot"
              style={
                {
                  left: pc(half + s.x * side - s.r),
                  top: pc(deep + s.z * side - (s.d ?? s.r), deep),
                  width: pc(2 * s.r),
                  height: pc(2 * (s.d ?? s.r), deep),
                } as CSSProperties
              }
              aria-label={s.label}
              tabIndex={tap && k === 0 ? 0 : -1}
              data-trace={i === last ? 'to' : i === from ? 'from' : undefined}
              onClick={(e) => {
                if (!e.detail) tap?.(i);
              }}
              onKeyDown={(e) => {
                const key = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; // prettier-ignore
                if (!key) return;
                e.preventDefault();
                const way = stage?.turned ? [key[1]!, -key[0]!] : key;
                // The nearest place that way, as the player sees it.
                let best = -1,
                  least = Infinity;
                order.forEach((j, n) => {
                  const dx = (spots[j]!.x - s.x) * side,
                    dz = (spots[j]!.z - s.z) * side,
                    along = dx * way[0]! + dz * way[1]!,
                    off = Math.abs(dx * way[1]!) + Math.abs(dz * way[0]!);
                  if (along > 0.01 && along > off * 0.9 && along + off * 2 < least) {
                    least = along + off * 2;
                    best = n;
                  }
                });
                if (best >= 0) sheet.current?.querySelectorAll('button')[best]?.focus();
              }}
            />
          );
        })}
        {children}
      </div>
      {held && loupe && (
        <div className="jdduel-lens solid-lens" style={{ left: held.x, top: held.y }}>
          {loupe(held.i)}
        </div>
      )}
    </div>
  );
}
