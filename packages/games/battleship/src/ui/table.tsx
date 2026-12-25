'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { usePrefersReducedMotion, useTheme } from '@jackdaw/ui';
import { cellName, GRID, shipOf, type Dir, type ShipId } from '../fleet';
import type { LaidShip, Mark, Volley } from '../rules';
import { bowAt } from './camera';
import { SeaTable, type SeaEvents, type SeaInput } from './sea';
import { isQuiet, onQuiet, setQuiet, wakeSound } from './sound';

type Scene = Omit<SeaInput, 'dark' | 'calm' | 'aim' | 'low'>;

/** What the player can do on the table right now. */
export type SeaHand =
  /** Choose squares on their sea. A press shows the aim, letting go gives the square. */
  | { kind: 'fire'; onAim: (cell: number | null) => void; onFire: (cell: number) => void }
  /** Set ships down on your own. */
  | {
      kind: 'place';
      ship: ShipId;
      dir: Dir;
      laid: readonly LaidShip[];
      onHold: (held: Held | null) => void;
      onLay: (id: ShipId, dir: Dir, at: number) => void;
      onTurn: (id: ShipId, cell: number) => void;
    };

export interface Held {
  id: ShipId;
  dir: Dir;
  at: number;
  lifted: boolean;
}

/** How far a finger may wander and still be a press, and how long before it's aiming, not scrolling. */
const WANDER = 9;
const HOLD = 220;

/**
 * The sea table on a page. The canvas is the picture and takes the pointer; the same squares are
 * a hidden grid of buttons for the keyboard and for screen readers.
 */
export function SeaBoard({
  scene,
  names,
  hand,
  tableRef,
  onLanded,
  onDone,
  onWide,
  onSide,
}: {
  scene: Scene;
  names: [string, string];
  hand?: SeaHand | null;
  tableRef?: RefObject<SeaTable | null>;
} & Partial<SeaEvents>) {
  const dark = useTheme() === 'dark';
  const calm = usePrefersReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const own = useRef<SeaTable | null>(null);
  const events = useRef<Partial<SeaEvents>>({});
  const [aim, setAim] = useState<number | null>(null);
  useEffect(() => {
    events.current = { onLanded, onDone, onWide, onSide };
  });

  useEffect(() => {
    const sea = new SeaTable(canvas.current!, {
      onLanded: (seq) => events.current.onLanded?.(seq),
      onDone: (seq) => events.current.onDone?.(seq),
      onWide: (wide) => events.current.onWide?.(wide),
      onSide: (side) => events.current.onSide?.(side),
    });
    own.current = sea;
    if (tableRef) tableRef.current = sea;
    return () => {
      sea.destroy();
      own.current = null;
      if (tableRef) tableRef.current = null;
    };
  }, [tableRef]);

  // Phones put sound to sleep behind other apps, so any tap wakes it, not only the first.
  useEffect(() => {
    const on = ['pointerup', 'keydown'] as const;
    on.forEach((e) => window.addEventListener(e, wakeSound));
    return () => on.forEach((e) => window.removeEventListener(e, wakeSound));
  }, []);

  const firing = hand?.kind === 'fire';
  if (!firing && aim !== null) setAim(null);
  useEffect(() => {
    own.current?.set({
      ...scene,
      aim,
      low: !!hand,
      dark,
      calm,
    });
  });

  const point = useCallback(
    (cell: number | null) => {
      setAim(cell);
      if (hand?.kind === 'fire') hand.onAim(cell);
    },
    [hand],
  );

  const press = useRef<{
    id: number;
    mode: 'aim' | 'maybe' | 'scroll' | 'ship';
    x: number;
    y: number;
    lastY: number;
    lastT: number;
    speed: number;
    timer: number;
    ship?: { id: ShipId; dir: Dir; held: number; laid: boolean; cell: number };
    moved: boolean;
  } | null>(null);
  useEffect(() => () => window.clearTimeout(press.current?.timer), []);

  const theirs = (e: PointerEvent) => {
    const [x, y] = own.current?.spot(1, e.clientX, e.clientY) ?? [-1, -1];
    return onSea(x, y) ? Math.floor(y) * GRID + Math.floor(x) : null;
  };

  /** The ship in hand over the pointer, or null once it has been carried off the sea. */
  const holdAt = (e: PointerEvent, ship: { id: ShipId; dir: Dir; held: number }) => {
    const spot = own.current?.spot(0, e.clientX, e.clientY);
    if (!spot || spot[0] < -1 || spot[1] < -1 || spot[0] > GRID + 1 || spot[1] > GRID + 1)
      return null;
    return bowAt(spot, ship.dir, shipOf(ship.id).len, ship.held);
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (press.current || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const base = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastY: e.clientY,
      lastT: e.timeStamp,
      speed: 0,
      timer: 0,
      moved: false,
    };
    if (hand?.kind === 'place') {
      const [x, y] = own.current?.spot(0, e.clientX, e.clientY) ?? [-1, -1];
      if (!onSea(x, y)) return;
      const cell = Math.floor(y) * GRID + Math.floor(x);
      const laid = hand.laid.find((s) => s.cells.includes(cell));
      const ship = laid
        ? { id: laid.id, dir: laid.dir, held: laid.cells.indexOf(cell), laid: true, cell }
        : { ...inHand(hand), laid: false, cell };
      press.current = { ...base, mode: 'ship', ship };
      const at = holdAt(e, ship);
      hand.onHold(at === null ? null : { id: ship.id, dir: ship.dir, at, lifted: true });
      return;
    }
    const cell = firing ? theirs(e) : null;
    if (cell === null || e.pointerType === 'mouse') {
      press.current = { ...base, mode: cell === null ? 'scroll' : 'aim' };
      return;
    }
    // A finger on their sea: held still it aims, but a quick swipe scrolls the table.
    const timer = window.setTimeout(() => {
      if (press.current?.mode === 'maybe') press.current.mode = 'aim';
    }, HOLD);
    press.current = { ...base, mode: 'maybe', timer };
    point(cell);
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = press.current;
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      if (firing) point(theirs(e));
      else if (hand?.kind === 'place') {
        const [x, y] = own.current?.spot(0, e.clientX, e.clientY) ?? [-1, -1];
        const over = onSea(x, y) && Math.floor(y) * GRID + Math.floor(x);
        const taken = over !== false && hand.laid.some((s) => s.cells.includes(over));
        const ship = inHand(hand);
        const at = over === false || taken ? null : holdAt(e, ship);
        hand.onHold(at === null ? null : { id: ship.id, dir: ship.dir, at, lifted: false });
      }
      return;
    }
    if (p.id !== e.pointerId) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > WANDER;
    p.moved ||= far;
    if (p.mode === 'maybe' && far) {
      window.clearTimeout(p.timer);
      p.mode = 'scroll';
      point(null);
    }
    if (p.mode === 'scroll') {
      const by = e.clientY - p.lastY;
      const secs = Math.max(0.004, (e.timeStamp - p.lastT) / 1000);
      p.speed = p.speed * 0.4 + (by / secs) * 0.6;
      own.current?.scroll(by);
    } else if (p.mode === 'aim' && firing) point(theirs(e));
    else if (p.mode === 'ship' && p.ship && hand?.kind === 'place' && p.moved) {
      const at = holdAt(e, p.ship);
      hand.onHold(at === null ? null : { id: p.ship.id, dir: p.ship.dir, at, lifted: true });
    }
    p.lastY = e.clientY;
    p.lastT = e.timeStamp;
  };

  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    window.clearTimeout(p.timer);
    press.current = null;
    if (p.mode === 'scroll') {
      if (p.moved && e.timeStamp - p.lastT < 80) own.current?.scroll(0, p.speed);
      return;
    }
    if (p.mode === 'ship' && hand?.kind === 'place' && p.ship) {
      const at = holdAt(e, p.ship);
      hand.onHold(null);
      if (p.ship.laid && !p.moved) hand.onTurn(p.ship.id, p.ship.cell);
      else if (at !== null) hand.onLay(p.ship.id, p.ship.dir, at);
      return;
    }
    if (hand?.kind !== 'fire') return;
    const cell = theirs(e);
    if (e.pointerType !== 'mouse') point(null);
    if (cell !== null) hand.onFire(cell);
  };

  const cancel = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = press.current;
    if (p && p.id !== e.pointerId) return;
    // Leaving with the button down is still the same press: the pointer is captured.
    if (p && e.type === 'pointerleave') return;
    window.clearTimeout(p?.timer);
    press.current = null;
    if (firing) point(null);
    if (hand?.kind === 'place') hand.onHold(null);
  };

  return (
    <div className="bs-table">
      <canvas
        ref={canvas}
        className={hand ? 'bs-canvas is-live' : 'bs-canvas'}
        aria-hidden="true"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onWheel={(e) => own.current?.scroll(-e.deltaY)}
      />
      <Squares
        key={hand?.kind ?? 'look'}
        label={names[0]}
        cells={scene.boards[scene.ids[0]]?.cells ?? []}
        ships={scene.ships[scene.ids[0]]}
        onPoint={
          hand?.kind === 'place'
            ? (at) =>
                hand.onHold(
                  at === null ? null : { id: hand.ship, dir: hand.dir, at, lifted: false },
                )
            : undefined
        }
        onPress={hand?.kind === 'place' ? (at) => hand.onLay(hand.ship, hand.dir, at) : undefined}
      />
      <Squares
        label={names[1]}
        cells={scene.boards[scene.ids[1]]?.cells ?? []}
        ships={scene.ships[scene.ids[1]]}
        picked={scene.picked}
        onPoint={firing ? point : undefined}
        onPress={hand?.kind === 'fire' ? hand.onFire : undefined}
      />
    </div>
  );
}

const onSea = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID;

/** The next ship, held by its middle. */
function inHand(hand: { ship: ShipId; dir: Dir }) {
  return { id: hand.ship, dir: hand.dir, held: (shipOf(hand.ship).len - 1) / 2 };
}

/** One sea in words. With something to do there it's a grid of buttons, walked with the arrows. */
function Squares({
  label,
  cells,
  ships,
  picked,
  onPoint,
  onPress,
}: {
  label: string;
  cells: readonly Mark[];
  ships?: readonly LaidShip[];
  picked?: readonly number[];
  onPoint?: (cell: number | null) => void;
  onPress?: (cell: number) => void;
}) {
  const [stop, setStop] = useState(0);
  const at = new Map(ships?.flatMap((s) => s.cells.map((c) => [c, shipOf(s.id).name] as const)));
  const say = (cell: number) =>
    [cellName(cell), cells[cell] === 'blank' ? null : cells[cell], at.get(cell)]
      .filter(Boolean)
      .join(', ');
  if (!onPress) {
    const known = cells.flatMap((mark, cell) => (mark === 'blank' ? [] : [say(cell)]));
    return (
      <p className="bs-hidden">
        {label}: {known.length ? known.join('; ') : 'no shots yet'}
      </p>
    );
  }
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const [dx, dy] = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowDown: [0, 1],
      ArrowUp: [0, -1],
    }[e.key] ?? [0, 0];
    if (!dx && !dy) return;
    e.preventDefault();
    const x = (stop % GRID) + dx!;
    const y = Math.floor(stop / GRID) + dy!;
    if (!onSea(x, y)) return;
    e.currentTarget.querySelectorAll('button')[y * GRID + x]?.focus();
  };
  return (
    <div className="bs-hidden" role="group" aria-label={label} onKeyDown={walk}>
      {cells.map((mark, cell) => (
        <button
          key={cell}
          type="button"
          tabIndex={cell === stop ? 0 : -1}
          aria-label={say(cell)}
          aria-disabled={mark !== 'blank' || undefined}
          aria-pressed={picked?.includes(cell) || undefined}
          onFocus={() => {
            setStop(cell);
            onPoint?.(cell);
          }}
          onBlur={() => onPoint?.(null)}
          onClick={() => mark === 'blank' && onPress(cell)}
        />
      ))}
    </div>
  );
}

/** Turns this device's guns and explosions off and on. */
export function SoundButton() {
  const quiet = useSyncExternalStore(onQuiet, isQuiet, () => false);
  return (
    <button
      type="button"
      className="bs-sound"
      aria-pressed={!quiet}
      aria-label="Sound"
      title={quiet ? 'Sound off' : 'Sound on'}
      onClick={() => {
        setQuiet(!quiet);
        wakeSound();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" className="bs-sound__horn" />
        {quiet ? (
          <path d="M15.5 9.5l5 5m0-5l-5 5" />
        ) : (
          <path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />
        )}
      </svg>
    </button>
  );
}

/** The last volley shown to have landed, and the last one fully played out. */
export function useSeaClock(seq: number) {
  const [landed, setLanded] = useState(seq);
  const [done, setDone] = useState(seq);
  // A new game starts its count again.
  if (landed > seq) setLanded(seq);
  if (done > seq) setDone(seq);
  return { landed, done, onLanded: setLanded, onDone: setDone };
}

/** A volley in a line: "Miss at C4", "Hit at C5", "Sank the cruiser", a salvo in brief. */
export function volleyLine(volley: Volley): string {
  const down = volley.sunk.map((w) => shipOf(w.id).name.toLowerCase());
  // The shots that sank a ship are told by its name.
  const wrecked = new Set(volley.sunk.flatMap((w) => w.cells));
  const hits = volley.shots.filter((s) => s.result !== 'miss' && !wrecked.has(s.cell));
  const told = [
    ...(down.length ? [`sank the ${down.join(' and the ')}`] : []),
    ...(hits.length ? [`hit at ${hits.map((s) => cellName(s.cell)).join(', ')}`] : []),
  ];
  if (told.length) return told.join(', ');
  return volley.shots.length > 1
    ? `missed with all ${volley.shots.length}`
    : `missed at ${cellName(volley.shots[0]?.cell ?? 0)}`;
}
