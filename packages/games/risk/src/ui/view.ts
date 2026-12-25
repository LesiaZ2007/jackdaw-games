'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent, RefObject } from 'react';
import { stillMotion } from './battle';
import {
  battleCamera,
  between,
  hold,
  lens,
  pin,
  project,
  unproject,
  wholeMap,
  type Camera,
} from './camera';

type Spot = [number, number];

const MAX_ZOOM = 8;
const FLIGHT_MS = 850;
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);

/** The size of an element on the page (the TV scales its page to the screen, and so must names). */
function useFrame(el: RefObject<HTMLElement | null>, first: Spot): Spot {
  const [frame, setFrame] = useState<Spot>(first);
  useLayoutEffect(() => {
    const box = el.current;
    if (!box) return;
    const measure = () => {
      const [w, h] = [box.clientWidth, box.clientHeight];
      if (w && h) setFrame((f) => (f[0] === w && f[1] === h ? f : [w, h]));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [el]);
  return frame;
}

/**
 * The view of the table: where you've dragged and zoomed to, and flights down to a border being
 * fought over (`goal`) and back. Touching the map during a flight takes over from it.
 */
export function useView(
  box: RefObject<HTMLElement | null>,
  size: Spot,
  { tilt, zoomable, goal }: { tilt: number; zoomable: boolean; goal: [Spot, Spot] | null },
) {
  const [w, h] = useFrame(box, size);
  const [mw, mh] = size;
  const { cam: whole, cover } = useMemo(() => wholeMap([mw, mh], w, h, tilt), [mw, mh, w, h, tilt]);
  /** Where the view rests when nobody's fighting (null until you move it). */
  const [rest, setRest] = useState<Camera | null>(null);
  /** Where a flight has got to. */
  const [air, setAir] = useState<Camera | null>(null);
  const keep = (c: Camera) => hold(c, [mw, mh], w, h, whole, MAX_ZOOM);
  // Without zooming (the TV) it comes a touch closer: only water is lost, at the near corners.
  const open: Camera = { ...whole, px: whole.px * (zoomable ? cover : Math.min(cover, 1.08)) };
  const home = keep(rest ?? open);
  const cam = air ?? home;
  const l = lens(cam, w, h);

  // Each fight is flown to once: moving the map lets go of it.
  const wanted = goal ? goal.flat().join(' ') : '';
  const [dropped, setDropped] = useState('');
  if (dropped && dropped !== wanted) setDropped('');
  const going = wanted === dropped ? '' : wanted;

  const live = useRef({ l, home, cam });
  useLayoutEffect(() => {
    live.current = { l, home, cam };
  });

  useEffect(() => {
    const from = live.current.cam;
    const g = going.split(' ').map(Number);
    const to = going ? battleCamera([g[0]!, g[1]!], [g[2]!, g[3]!], w, h, whole) : null;
    const ms = stillMotion() ? 0 : FLIGHT_MS;
    let start = 0;
    let id = requestAnimationFrame(function step(t) {
      start ||= t;
      const u = ms ? Math.min(1, (t - start) / ms) : 1;
      const end = to ?? live.current.home;
      setAir((a) => {
        // Nothing in the air and nowhere to go: the first look, or a view you've taken over.
        if (!a && !to) return null;
        return u < 1 ? between(from, end, ease(u)) : to;
      });
      if (u < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [going, w, h, whole]);

  /** Put the view somewhere by hand. */
  const moveTo = (c: Camera) => {
    const next = keep(c);
    live.current = { l: lens(next, w, h), home: next, cam: next };
    setRest(next);
    setAir(null);
    if (wanted) setDropped(wanted);
  };
  const zoomTo = (px: number, sx: number, sy: number) => {
    const at = unproject(live.current.l, sx, sy);
    const near = lens({ ...live.current.cam, px: keep({ ...live.current.cam, px }).px }, w, h);
    moveTo(pin(near, at, sx, sy));
  };

  // Gestures: one finger drags, two pinch; a tap that barely moved still picks.
  const pointers = useRef(new Map<number, Spot>());
  const gesture = useRef<{ moved: boolean; pinch?: number; px?: number }>({ moved: false });
  const spotOf = (e: { clientX: number; clientY: number }): Spot => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const apart = ([a, b]: Spot[]) => Math.hypot(a![0] - b![0], a![1] - b![1]);

  const onPointerDown = (e: PointerEvent) => {
    pointers.current.set(e.pointerId, spotOf(e));
    const pts = [...pointers.current.values()];
    gesture.current = { moved: pts.length > 1 };
    if (pts.length === 2)
      gesture.current = { moved: true, pinch: apart(pts), px: live.current.cam.px };
  };
  const onPointerMove = (e: PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    if (e.pointerType === 'mouse' && !e.buttons) {
      pointers.current.delete(e.pointerId);
      return;
    }
    const now = spotOf(e);
    const g = gesture.current;
    if (pointers.current.size === 2 && g.pinch && g.px) {
      pointers.current.set(e.pointerId, now);
      const pts = [...pointers.current.values()] as [Spot, Spot];
      zoomTo(
        g.px * (apart(pts) / g.pinch),
        (pts[0][0] + pts[1][0]) / 2,
        (pts[0][1] + pts[1][1]) / 2,
      );
      return;
    }
    if (!g.moved && Math.hypot(now[0] - prev[0], now[1] - prev[1]) < 6) return;
    if (!g.moved) (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    g.moved = true;
    pointers.current.set(e.pointerId, now);
    moveTo(pin(live.current.l, unproject(live.current.l, ...prev), ...now));
  };
  const onPointerUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  // Wheel zoom needs a non-passive listener; keep the latest zoom function in a ref.
  const wheel = useRef((_e: WheelEvent) => {});
  useLayoutEffect(() => {
    wheel.current = (e) => zoomTo(live.current.cam.px * Math.exp(-e.deltaY / 400), ...spotOf(e));
  });
  useEffect(() => {
    const el = box.current;
    if (!el || !zoomable) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      wheel.current(e);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box, zoomable]);

  const isWhole = cam.px < whole.px * 1.01;
  return {
    lens: l,
    whole,
    isWhole,
    toggle: () => moveTo(isWhole ? open : whole),
    /** Bring a spot into the frame if it's outside it or right at its edge. */
    show: (at: Spot) => {
      const p = project(l, ...at);
      const seen = p.x > w * 0.1 && p.x < w * 0.9 && p.y > h * 0.1 && p.y < h * 0.9;
      if (!seen && !air) setRest(keep({ ...cam, cx: at[0], cy: at[1] }));
    },
    /** True if the last touch was a drag or a pinch, not a tap. */
    dragged: useCallback(() => gesture.current.moved, []),
    gestures: zoomable
      ? { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
      : {},
  };
}
