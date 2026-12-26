'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { prefersReducedMotion, usePrefersReducedMotion, useSimpleView } from '@jackdaw/ui';
import type { CatanView } from '../../rules';
import { ResourceGlyph } from '../glyphs';
import { TERRAIN_OF } from '../palette';
import { cardMoves, type CardMove, type CardTable, type Place } from './cards';
import { isQuiet, onQuiet, setQuiet, sound, wakeSound } from './sound';

/**
 * Cards crossing the table: from the lands that paid to each hand, from hand to hand, to the
 * bank's chest and back. They lie over the screen and take no taps, so nobody waits for them.
 */

/** Between one card setting off and the next, and how long each is in the air. */
const STEP = 70;
const AIR = 720;
/** The dice have landed and the lands are rising. */
const LANDS = 260;
/** The robber has to get there first. */
const HOPS = 900;

export function Flights({
  t,
  me = null,
  stolen = null,
  hold,
}: {
  t: CardTable;
  /** Whose tray is on this screen. */
  me?: string | null;
  /** Your own part in the last robbery. */
  stolen?: CatanView['stolen'];
  /** The dice are still rolling: their cards wait. */
  hold: boolean;
}) {
  const [seen, setSeen] = useState(t);
  const [batch, setBatch] = useState<{ n: number; moves: CardMove[] }>({ n: 0, moves: [] });
  const reduced = usePrefersReducedMotion();
  const simple = useSimpleView();
  if (t !== seen && !hold) {
    setSeen(t);
    const moves = cardMoves(seen, t, stolen);
    if (moves.length) setBatch({ n: batch.n + 1, moves });
  }
  const over = useCallback(
    () => setBatch((b) => (b.n === batch.n ? { ...b, moves: [] } : b)),
    [batch.n],
  );
  if (!batch.moves.length) return null;
  return (
    <Flock key={batch.n} moves={batch.moves} me={me} still={reduced || !!simple} onDone={over} />
  );
}

function Flock({
  moves,
  me,
  still,
  onDone,
}: {
  moves: CardMove[];
  me: string | null;
  still: boolean;
  onDone: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const banked = moves.some((m) => 'bank' in m.from || 'bank' in m.to);

  useLayoutEffect(() => {
    const sky = root.current;
    const table = sky?.parentElement;
    if (!sky || !table) return;
    // The first rustle comes as the first card sets off: the robber's waits until it has got there.
    sound('card', still ? 0 : (moves[0]?.via === undefined ? LANDS : HOPS) / 1000);
    if (still) {
      onDone();
      return;
    }
    const box = sky.getBoundingClientRect();
    // The TV's stage is scaled, so measure in its own pixels.
    const k = box.width / (sky.offsetWidth || box.width) || 1;
    const sea = table.querySelector('.ctn-stage, .ctn-tv__board')?.getBoundingClientRect() ?? box;
    const chest = sky.querySelector<HTMLElement>('.isl-chest');
    if (chest) {
      chest.style.left = `${(sea.left - box.left) / k + 10}px`;
      chest.style.top = `${(sea.bottom - box.top) / k - chest.offsetHeight - 10}px`;
    }
    const at = (p: Place, m: CardMove) => {
      const find = (q: string) => table.querySelector(q)?.getBoundingClientRect();
      let r: DOMRect | undefined;
      if ('tile' in p) {
        r = find(`[data-ctn-tile="${p.tile}"]`);
        if (r) {
          // A phone zoomed in may have this land off to one side: start at that edge.
          const x = Math.min(Math.max(r.left + r.width / 2, sea.left + 12), sea.right - 12);
          const y = Math.min(Math.max(r.top + r.height / 2, sea.top + 12), sea.bottom - 12);
          return { x: (x - box.left) / k, y: (y - box.top) / k };
        }
      } else if ('bank' in p) r = chest?.getBoundingClientRect();
      else if (p.seat === me)
        r =
          (m.card ? find(`[data-ctn-pile="${m.card}"]`) : undefined) ??
          find(m.drawn ? '.ctn-devrow__cards' : '.ctn-hand') ??
          find('.ctn-tray');
      else r = find(`[data-ctn-seat="${CSS.escape(p.seat)}"]`);
      return r && r.width
        ? { x: (r.left + r.width / 2 - box.left) / k, y: (r.top + r.height / 2 - box.top) / k }
        : null;
    };
    // No card's arc leaves the top of the screen.
    const top = (48 - box.top) / k;
    const cards = [...sky.querySelectorAll<HTMLElement>('.isl-fly')];
    const flown: Animation[] = [];
    let wait = LANDS;
    let landed = 0;
    let last = '';
    moves.forEach((m, i) => {
      const card = cards[i];
      const a = at(m.from, m);
      const b = at(m.to, m);
      if (!card || !a || !b) return;
      const via = m.via === undefined ? null : at({ tile: m.via }, m);
      const go = via ? HOPS : wait;
      if (!via) wait += STEP;
      const lean = ((i * 37) % 24) - 12;
      const put = (p: { x: number; y: number }, scale: number, turn: number) =>
        `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`;
      const lift = Math.min(90, 24 + Math.hypot(b.x - a.x, b.y - a.y) * 0.16);
      const mid = via ?? { x: (a.x + b.x) / 2, y: Math.max(Math.min(a.y, b.y) - lift, top) };
      const ms = via ? AIR * 1.9 : AIR;
      flown.push(
        card.animate(
          [
            { transform: put(a, 0.35, 0), opacity: 0 },
            {
              transform: put({ x: a.x, y: a.y - 14 }, 1, lean / 2),
              opacity: 1,
              offset: 0.16,
              easing: 'cubic-bezier(.45,0,.6,1)',
            },
            {
              transform: put(mid, via ? 1.15 : 1.1, lean),
              opacity: 1,
              offset: 0.55,
              easing: via ? 'cubic-bezier(.7,0,.5,1)' : 'cubic-bezier(.4,0,.6,1)',
            },
            { transform: put(b, 0.8, 0), opacity: 1, offset: 0.94 },
            { transform: put(b, 0.55, 0), opacity: 0 },
          ],
          { duration: ms, delay: go, fill: 'both' },
        ),
      );
      landed = Math.max(landed, go + ms);
      // One rustle for each little stack, not for each card in it.
      const stack = JSON.stringify([m.from, m.to]);
      if (stack !== last && i) sound('card', go / 1000);
      last = stack;
    });
    if (chest)
      flown.push(
        chest.animate(
          [
            { transform: 'translateY(140%)' },
            { transform: 'none', offset: Math.min(0.4, 240 / (landed + 400)) },
            { transform: 'none', offset: 0.88 },
            { transform: 'translateY(140%)' },
          ],
          { duration: landed + 400, fill: 'both', easing: 'ease-out' },
        ),
      );
    const done = setTimeout(onDone, landed + 420);
    return () => {
      clearTimeout(done);
      flown.forEach((f) => f.cancel());
    };
    // One flock, one flight: its key changes with each new batch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} className="isl-sky" aria-hidden="true">
      {!still && banked && <Chest />}
      {!still &&
        moves.map((m, i) => (
          <span key={i} className={m.drawn ? 'isl-fly isl-fly--drawn' : 'isl-fly'}>
            {m.card ? (
              <span className={`isl-fly__face ctn-fill--${TERRAIN_OF[m.card]}`}>
                <ResourceGlyph res={m.card} />
              </span>
            ) : (
              <span className="isl-fly__back" />
            )}
          </span>
        ))}
    </div>
  );
}

/** The bank: an iron-bound sea chest that comes up only while cards go in or out. */
function Chest() {
  return (
    <span className="isl-chest">
      <svg viewBox="0 0 60 48">
        <path d="M5 21C5 9 12 5 20 5h20c8 0 15 4 15 16z" className="isl-chest__lid" />
        <path d="M5 21h50v22H5z" className="isl-chest__box" />
        <path d="M16 5.5V43M44 5.5V43" className="isl-chest__band" />
        <path d="M5 21C5 9 12 5 20 5h20c8 0 15 4 15 16v22H5zM5 21h50" className="isl-chest__ink" />
        <path d="M25 17h10v11l-5 4-5-4z" className="isl-chest__lock" />
        <path d="M30 22v4" className="isl-chest__ink" />
      </svg>
    </span>
  );
}

/**
 * Lets the board finish first: the robber hops over and snatches the card, or the last road is
 * paved, and then the banner comes down.
 */
export function useAfter<K extends string | number>(key: K | null, ms: number): K | null {
  const [ready, setReady] = useState<K | null>(null);
  const simple = useSimpleView();
  useEffect(() => {
    if (key === null) return;
    const wait = setTimeout(() => setReady(key), prefersReducedMotion() || simple ? 0 : ms);
    return () => clearTimeout(wait);
  }, [key, ms, simple]);
  return key !== null && ready === key ? key : null;
}
export const ROB_MS = 2300;
export const AWARD_MS = 2400;

/** Wakes this screen's sound at the first tap or key, and rattles the dice as they are thrown. */
export function useIslandSound(rolling: number | null) {
  useEffect(() => {
    // Phones put sound to sleep behind other apps, so any tap wakes it, not only the first.
    const on = ['pointerup', 'keydown'] as const;
    on.forEach((e) => window.addEventListener(e, wakeSound, true));
    return () => on.forEach((e) => window.removeEventListener(e, wakeSound, true));
  }, []);
  useEffect(() => {
    if (rolling !== null) sound('dice');
  }, [rolling]);
}

/** Turns this device's hammers and waves off and on. */
export function SoundButton() {
  const quiet = useSyncExternalStore(onQuiet, isQuiet, () => false);
  return (
    <button
      type="button"
      className="ctn-sound"
      aria-pressed={!quiet}
      aria-label="Sound"
      title={quiet ? 'Sound off' : 'Sound on'}
      onClick={() => {
        setQuiet(!quiet);
        wakeSound();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" className="ctn-sound__horn" />
        {quiet ? (
          <path d="M15.5 9.5l5 5m0-5l-5 5" />
        ) : (
          <path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />
        )}
      </svg>
    </button>
  );
}
