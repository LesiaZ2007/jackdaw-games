'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { beside, fromMap, HEIGHT, toMap, WIDTH, type Spot } from '../geo';

interface World {
  land: string;
  lakes: string;
  borders: string;
}
let world: Promise<World> | null = null;
/** The coastline, fetched once and kept. A failed fetch is tried again by the next screen. */
function loadWorld(): Promise<World> {
  world ??= fetch('/games/whereabouts/world.json')
    .then((r) => {
      if (!r.ok) throw new Error(`world.json: ${r.status}`);
      return r.json() as Promise<World>;
    })
    .catch((e: unknown) => {
      world = null;
      throw e;
    });
  return world;
}

/** Where the window onto the map is: the map point in the middle, and pixels to a map unit. */
interface Camera {
  x: number;
  y: number;
  k: number;
}
export interface Point {
  x: number;
  y: number;
}
interface Size {
  w: number;
  h: number;
}
/** One world is as much as ever shows, and it always fills the window from top to bottom. */
const covers = ({ w, h }: Size) => Math.max(w / WIDTH, h / HEIGHT);
/** About a hundred pixels to a degree, close enough to tell neighboring cities apart. */
const CLOSEST = 5;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
/** Up and down the map has an end; sideways it just goes on round. */
function within(c: Camera, size: Size): Camera {
  const k = clamp(c.k, covers(size), CLOSEST);
  const hh = size.h / 2 / k;
  return { k, x: beside(c.x, WIDTH / 2), y: clamp(c.y, hh, HEIGHT - hh) };
}
/** How much of each side of the window is under a panel, or should stay clear, in pixels. */
export interface Inset {
  l: number;
  r: number;
  t: number;
  b: number;
}
/**
 * A camera with all these map points in view, in the part of the window that's clear. When they're
 * too far apart for that, the first of them goes in the middle of the clear part, so what's close
 * to it shows and the lines run off toward the rest.
 */
function around(pts: Point[], size: Size, inset: Inset, closest = 0.9): Camera {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const fit = Math.min(
    closest,
    Math.max(40, size.w - inset.l - inset.r) / Math.max(1, x1 - x0),
    Math.max(40, size.h - inset.t - inset.b) / Math.max(1, y1 - y0),
  );
  const first = pts[0]!;
  const apart = fit < covers(size) * 0.97;
  const mid = apart ? first : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const look = (k: number) => {
    let x = mid.x - (inset.l - inset.r) / 2 / k;
    let y = mid.y - (inset.t - inset.b) / 2 / k;
    const px = (first.x - x) * k + size.w / 2;
    const py = (first.y - y) * k + size.h / 2;
    x += (px - clamp(px, inset.l, size.w - inset.r)) / k;
    y += (py - clamp(py, inset.t, size.h - inset.b)) / k;
    return within({ x, y, k }, size);
  };
  // By the top or bottom of the map the window can't move over any further, so it moves in a little.
  let c = look(apart ? covers(size) * 1.25 : Math.max(fit, covers(size)));
  for (let i = 0; i < 5; i++) {
    const py = (first.y - c.y) * c.k + size.h / 2;
    if (py >= inset.t - 2 && py <= size.h - inset.b + 2) break;
    c = look(c.k * 1.2);
  }
  return c;
}

export interface Projection {
  size: Size;
  /** Where a spot is in the window, in pixels. */
  at: (spot: Spot) => Point;
  /**
   * Where a map point is in the window. The map repeats, so it's the nearest copy of the point, or
   * the copy that goes with the nearest `by`, to keep a line together.
   */
  px: (p: Point, by?: number) => Point;
}

/**
 * The world, filling its box. Drag to move, pinch or scroll to zoom, tap to point. `focus` glides
 * the camera to a set of map points whenever its key changes.
 */
export function WorldMap({
  onPoint,
  focus,
  inset,
  children,
  label,
  pin,
}: {
  onPoint?: (spot: Spot) => void;
  focus?: { key: string; points: Point[] | null };
  /** Read once each time the camera sets off. */
  inset?: (size: Size) => Inset;
  children?: (p: Projection) => ReactNode;
  label: string;
  pin?: Spot | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [cam, setCam] = useState<Camera | null>(null);
  const [art, setArt] = useState<World | null>(null);
  const live = useRef<{ cam: Camera | null; size: Size | null; fly: number }>({
    cam: null,
    size: null,
    fly: 0,
  });
  const move = useCallback((c: Camera) => {
    const { size } = live.current;
    if (!size) return;
    const next = within(c, size);
    live.current.cam = next;
    setCam(next);
  }, []);

  useEffect(() => {
    let gone = false;
    let again: ReturnType<typeof setTimeout>;
    const get = () =>
      loadWorld().then(
        (w) => !gone && setArt(w),
        () => {
          if (!gone) again = setTimeout(get, 2500);
        },
      );
    void get();
    return () => {
      gone = true;
      clearTimeout(again);
    };
  }, []);

  useEffect(() => {
    const el = box.current!;
    const seen = new ResizeObserver(() => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      if (!next.w || !next.h) return;
      live.current.size = next;
      setSize(next);
      // A little east of Greenwich puts most of the world's land in a phone's first look.
      move(live.current.cam ?? { ...toMap({ lat: 24, lon: 14 }), k: 0 });
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [move]);

  const ready = size !== null;
  const key = focus?.key;
  const target = useRef({ focus, inset });
  useEffect(() => {
    target.current = { focus, inset };
  });
  useEffect(() => {
    const from = live.current.cam;
    const { size } = live.current;
    const points = target.current.focus?.points;
    if (!ready || !from || !size || key === undefined) return;
    const to = points
      ? around(points, size, target.current.inset?.(size) ?? { l: 56, r: 56, t: 56, b: 56 })
      : within({ x: from.x, y: toMap({ lat: 24, lon: 0 }).y, k: 0 }, size);
    // Whichever way round is shorter.
    to.x = beside(to.x, from.x);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const began = performance.now();
    const ms = still ? 1 : 1100;
    const run = (t: number) => {
      const p = clamp((t - began) / ms, 0, 1);
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      move({
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
        k: Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e),
      });
      if (p < 1) live.current.fly = requestAnimationFrame(run);
    };
    cancelAnimationFrame(live.current.fly);
    live.current.fly = requestAnimationFrame(run);
    const state = live.current;
    return () => cancelAnimationFrame(state.fly);
  }, [key, ready, move]);

  /** Zooms by a factor, keeping one point of the window where it is. */
  const zoom = useCallback(
    (by: number, px?: number, py?: number) => {
      cancelAnimationFrame(live.current.fly);
      const { cam, size } = live.current;
      if (!cam || !size) return;
      const dx = (px ?? size.w / 2) - size.w / 2;
      const dy = (py ?? size.h / 2) - size.h / 2;
      const k = clamp(cam.k * by, covers(size), CLOSEST);
      move({ k, x: cam.x + dx / cam.k - dx / k, y: cam.y + dy / cam.k - dy / k });
    },
    [move],
  );
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(live.current.fly);
      const r = el.getBoundingClientRect();
      const lines = e.deltaMode === 1 ? 24 : 1;
      zoom(Math.exp(-e.deltaY * lines * 0.0022), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);

  // One finger moves the map, two zoom it, and a finger that comes down and goes up again points.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef<{ x: number; y: number } | null>(null);
  const where = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    cancelAnimationFrame(live.current.fly);
    const p = where(e);
    fingers.current.set(e.pointerId, p);
    tap.current = fingers.current.size === 1 ? p : null;
    box.current!.setPointerCapture(e.pointerId);
  };
  const drag = (e: PointerEvent) => {
    const old = fingers.current.get(e.pointerId);
    const { cam } = live.current;
    if (!old || !cam) return;
    // A third finger, or a palm, has no say.
    if ([...fingers.current.keys()].indexOf(e.pointerId) > 1) return;
    const p = where(e);
    if (tap.current && Math.hypot(p.x - tap.current.x, p.y - tap.current.y) < 8) return;
    const from = tap.current ?? old;
    tap.current = null;
    if (fingers.current.size === 1) {
      move({ ...cam, x: cam.x - (p.x - from.x) / cam.k, y: cam.y - (p.y - from.y) / cam.k });
    } else {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(p.x - other.x, p.y - other.y);
      const mid = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 };
      move({ ...cam, x: cam.x - (p.x - old.x) / 2 / cam.k, y: cam.y - (p.y - old.y) / 2 / cam.k });
      if (before > 12) zoom(after / before, mid.x + (p.x - old.x) / 2, mid.y + (p.y - old.y) / 2);
    }
    fingers.current.set(e.pointerId, p);
  };
  const up = (e: PointerEvent) => {
    const { cam, size } = live.current;
    const t = tap.current;
    fingers.current.delete(e.pointerId);
    tap.current = null;
    if (!t || e.type !== 'pointerup' || !onPoint || !cam || !size) return;
    const spot = fromMap(cam.x + (t.x - size.w / 2) / cam.k, cam.y + (t.y - size.h / 2) / cam.k);
    onPoint(spot);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') return zoom(1.5);
    if (e.key === '-') return zoom(1 / 1.5);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    const { cam } = live.current;
    if (!step || !cam || !onPoint) return;
    e.preventDefault();
    cancelAnimationFrame(live.current.fly);
    const at = pin ? toMap(pin) : { x: cam.x, y: cam.y };
    const by = (e.shiftKey ? 60 : 12) / cam.k;
    const x = at.x + step[0]! * by;
    const y = clamp(at.y + step[1]! * by, 0, HEIGHT);
    onPoint(fromMap(x, y));
    move({ ...cam, x, y });
  };

  const id = useId();
  const px = (p: Point, by = p.x) => ({
    x: (p.x + beside(by, cam!.x) - by - cam!.x) * cam!.k + size!.w / 2,
    y: (p.y - cam!.y) * cam!.k + size!.h / 2,
  });
  return (
    <div
      ref={box}
      className={`wha-map${onPoint ? ' is-open' : ''}`}
      role={onPoint ? 'application' : 'img'}
      aria-label={label}
      tabIndex={onPoint ? 0 : undefined}
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keys}
    >
      {size && cam && (
        <>
          <svg className="wha-world" width={size.w} height={size.h} aria-hidden="true">
            {art && (
              <g
                transform={`translate(${size.w / 2 - cam.x * cam.k} ${size.h / 2 - cam.y * cam.k}) scale(${cam.k})`}
              >
                <g id={id}>
                  <path className="wha-land" d={art.land} />
                  <path className="wha-lake" d={art.lakes} />
                  <path className="wha-border" d={art.borders} strokeWidth={1 / cam.k} />
                </g>
                {cam.x * cam.k < size.w / 2 && <use href={`#${id}`} x={-WIDTH} />}
                {(WIDTH - cam.x) * cam.k < size.w / 2 && <use href={`#${id}`} x={WIDTH} />}
              </g>
            )}
          </svg>
          {children?.({ size, px, at: (spot) => px(toMap(spot)) })}
        </>
      )}
      {onPoint && (
        <div className="wha-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.8)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.8)}>
            −
          </button>
        </div>
      )}
    </div>
  );
}
