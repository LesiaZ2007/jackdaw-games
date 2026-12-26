'use client';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from 'react';
import { coord } from '@jackdaw/boards';
import { drape } from './matrix';
import { Hall, type SceneInput } from './scene';
import { isQuiet, onQuiet, setQuiet, wakeSound } from './sound';

const KEY = 'jackdaw:chess:flat';
const watchers = new Set<() => void>();
let flat: boolean | undefined;
function isFlat() {
  if (flat === undefined) {
    flat = false;
    try {
      flat = localStorage.getItem(KEY) === '1';
    } catch {
      // Storage is blocked: the choice lasts as long as the page.
    }
  }
  return flat;
}
function setFlat(next: boolean) {
  flat = next;
  try {
    localStorage.setItem(KEY, next ? '1' : '0');
  } catch {
    // As above.
  }
  watchers.forEach((w) => w());
}
function onFlat(changed: () => void) {
  watchers.add(changed);
  return () => {
    watchers.delete(changed);
  };
}
/** This device's choice of board. The server can't know it, and draws neither. */
export const useFlat = () => useSyncExternalStore<boolean | null>(onFlat, isFlat, () => null);

/** Flat or 3D, and sound: remembered on this device. */
export function Switches({ flat, canTurn }: { flat: boolean; canTurn: boolean }) {
  const quiet = useSyncExternalStore(onQuiet, isQuiet, () => false);
  return (
    <div className="rookery-switches">
      {canTurn && (
        <button
          type="button"
          aria-label={flat ? 'Show the board in 3D' : 'Show the board flat'}
          title={flat ? '3D board' : 'Flat board'}
          onClick={() => setFlat(!flat)}
        >
          {flat ? '3D' : 'Flat'}
        </button>
      )}
      {!flat && (
        <button
          type="button"
          aria-pressed={!quiet}
          aria-label="Sound"
          title={quiet ? 'Sound off' : 'Sound on'}
          onClick={() => {
            setQuiet(!quiet);
            wakeSound();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
            <path
              d={quiet ? 'M15.5 9.5l5 5m0-5l-5 5' : 'M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11'}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

/** Squares of the 64 buttons laid over the board, in px before they're tilted. */
const SHEET = 640;

interface Grip {
  id: number;
  x: number;
  y: number;
  /** The player's own piece under the finger, or -1. */
  from: number;
  slab: number;
  piece: number;
  moving: boolean;
}

/**
 * The board in 3D. The scene is drawn on a canvas behind the whole table (`ground`), and the
 * squares themselves are 64 clear buttons lying exactly over it, for keys and screen readers.
 */
export function StoneBoard({
  ground,
  scene,
  label,
  select,
  play,
  onFail,
}: {
  ground: HTMLElement | null;
  scene: Omit<SceneInput, 'hover' | 'targets' | 'moving'> & {
    /** Every move that can be made now, or none when it isn't this player's turn. */
    moves: { from: number; to: number }[];
  };
  label: (i: number) => string;
  select?: (i: number | undefined) => void;
  /** Makes a move. Resolves false when it didn't happen. */
  play?: (from: number, to: number) => Promise<boolean>;
  onFail: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null),
    grid = useRef<HTMLDivElement>(null),
    grip = useRef<Grip>(null);
  const [hall, setHall] = useState<Hall>();
  const [hover, setHover] = useState<number>();
  const [carried, setCarried] = useState(false);
  const { moves, flip, selected, cells } = scene;
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  });

  useEffect(() => {
    if (!ground) return;
    const canvas = document.createElement('canvas');
    ground.append(canvas);
    let over = false,
      mine: Hall | undefined;
    const lost = () => fail.current();
    canvas.addEventListener('webglcontextlost', lost);
    // The buttons follow the board whenever the view settles somewhere new.
    const lay = (open: Hall) => {
      const at = stage.current?.getBoundingClientRect(),
        from = ground.getBoundingClientRect();
      if (!at || !grid.current) return;
      const s = open.flipped ? -4 : 4;
      const corners = [
        [-s, -s],
        [s, -s],
        [s, s],
        [-s, s],
      ].map(([x, z]): [number, number] => {
        const [px, py] = open.still.spot([x!, 0, z!]);
        return [px - at.left + from.left, py - at.top + from.top];
      });
      grid.current.style.transform = drape(SHEET, corners);
    };
    Hall.open(canvas, lay).then(
      (open) => {
        if (over) return open.destroy();
        mine = open;
        setHall(open);
      },
      (e: unknown) => {
        if (!over) console.warn('Chess board:', e);
        if (!over) fail.current();
      },
    );
    return () => {
      over = true;
      canvas.removeEventListener('webglcontextlost', lost);
      mine?.destroy();
      canvas.remove();
      setHall(undefined);
    };
  }, [ground]);

  // Size first, so the first position already has a view to stand in.
  useLayoutEffect(() => {
    if (!hall || !ground || !stage.current) return;
    const fit = () => {
      const a = ground.getBoundingClientRect(),
        b = stage.current!.getBoundingClientRect();
      if (a.width && b.width)
        hall.resize(a.width, a.height, {
          left: b.left - a.left,
          top: b.top - a.top,
          width: b.width,
          height: b.height,
        });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(ground);
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, [hall, ground]);

  useLayoutEffect(() => {
    hall?.set({
      ...scene,
      moving: !document.hidden,
      hover: carried ? hover : undefined,
      targets: moves
        .filter((m) => m.from === selected)
        .map((m) => ({ to: m.to, take: cells[m.to] !== 0 })),
    });
  });

  useEffect(() => {
    const on = ['pointerdown', 'keydown'] as const;
    on.forEach((e) => window.addEventListener(e, wakeSound));
    return () => on.forEach((e) => window.removeEventListener(e, wakeSound));
  }, []);

  const can = (from: number | undefined, to: number) =>
    from !== undefined && moves.some((m) => m.from === from && m.to === to);
  const free = (i: number) => moves.some((m) => m.from === i);
  const own = (i: number) => i >= 0 && cells[i]! * scene.turn > 0;
  const local = (e: PointerEvent): [number, number] => {
    const r = ground!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function tap(slab: number, piece = slab, mine = own(slab) ? slab : -1) {
    if (!play || !select) return;
    const to = can(selected, slab) ? slab : can(selected, piece) ? piece : -1;
    if (to >= 0) void play(selected!, to);
    else select(mine >= 0 && mine !== selected ? mine : undefined);
  }
  function letGo() {
    grip.current = null;
    setCarried(false);
    setHover(undefined);
  }

  return (
    <div
      ref={stage}
      className="rookery-stage"
      data-ready={!!hall}
      data-carried={carried}
      onPointerDown={(e) => {
        if (!hall || !play || !e.isPrimary || e.button !== 0) return;
        const { slab, piece } = hall.spot(...local(e));
        // What it looks like is what's picked up, unless that piece can't go anywhere and the
        // one whose square this is can.
        const from =
          own(piece) && (free(piece) || !own(slab) || !free(slab)) ? piece : own(slab) ? slab : -1;
        e.currentTarget.setPointerCapture(e.pointerId);
        grip.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          from,
          slab,
          piece,
          moving: false,
        };
      }}
      onPointerMove={(e) => {
        const g = grip.current;
        if (!hall || !g || g.id !== e.pointerId || g.from < 0) return;
        if (!g.moving) {
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 7) return;
          g.moving = true;
          setCarried(true);
          if (selected !== g.from) select?.(g.from);
        }
        const [x, z] = hall.still.under(...local(e));
        hall.hold(g.from, x, z);
        const over = square(x, z);
        setHover(can(g.from, over) ? over : undefined);
      }}
      onPointerUp={(e) => {
        const g = grip.current;
        if (!hall || !g || g.id !== e.pointerId) return;
        letGo();
        if (!g.moving) return tap(g.slab, g.piece, g.from);
        const to = square(...hall.still.under(...local(e)));
        if (!play || !can(g.from, to)) return hall.hold(null);
        void play(g.from, to).then((made) => (made ? hall.release() : hall.hold(null)));
      }}
      onPointerCancel={() => {
        if (grip.current?.moving) hall?.hold(null);
        letGo();
      }}
    >
      <div
        ref={grid}
        className="jdduel-grid rookery-sheet"
        role="group"
        aria-label="Board"
        style={{ width: SHEET, height: SHEET }}
      >
        {cells.map((_, k) => {
          const i = flip ? 63 - k : k;
          return (
            <button
              key={i}
              className="jdduel-cell"
              aria-label={coord(i, 8, 8) + ' ' + label(i)}
              tabIndex={play && k === 0 ? 0 : -1}
              data-trace={i === scene.last?.to ? 'to' : i === scene.last?.from ? 'from' : undefined}
              onClick={(e) => {
                if (!e.detail) tap(i);
              }}
              onKeyDown={(e) => {
                const step = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
                if (!step) return;
                e.preventDefault();
                if ((step === -1 && k % 8 === 0) || (step === 1 && k % 8 === 7)) return;
                grid.current?.querySelectorAll('button')[k + step]?.focus();
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
const square = (x: number, z: number) =>
  Math.abs(x) < 4 && Math.abs(z) < 4 ? Math.floor(z + 4) * 8 + Math.floor(x + 4) : -1;
