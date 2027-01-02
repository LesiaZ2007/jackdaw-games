'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { prefersReducedMotion } from '@jackdaw/ui';
import type { CambioPlayerView, CambioTableView, Move } from '../rules';

/** How long a newly learned face stays turned up. */
export const GLIMPSE_MS = 4000;
/** How long after that it takes to turn back (the card keeps its face until then). */
const TURN_BACK_MS = 500;

interface Glimpse {
  card: number;
  gen: number;
  up: boolean;
}
type Grid = Record<string, (number | null)[]>;
interface Seen {
  sig: string;
  round: number;
  grid: Grid;
  gen: number;
}

/**
 * Faces you newly learn, turned up for about four seconds and then back. A slot counts as newly
 * learned when its value in `grid` goes from unknown to a card, or changes, between two views of
 * the same round's play. The first view you open the screen with is only a baseline, so a refresh
 * never replays one. With "Keep notes" there are no glimpses: known cards carry a note instead.
 * Nothing here reads anything but your own player view.
 */
export function useGlimpses(v: CambioPlayerView): (owner: string, slot: number) => Glimpse | null {
  const sig = JSON.stringify([v.round, v.phase, v.notes, v.grid]);
  const [seen, setSeen] = useState<Seen>({ sig, round: v.round, grid: v.grid, gen: 0 });
  const [entries, setEntries] = useState<Record<string, Glimpse>>({});
  const timers = useRef(new Map<string, number[]>());

  if (sig !== seen.sig) {
    let gen = seen.gen;
    const next: Record<string, Glimpse> = {};
    if (!v.notes && v.phase === 'play' && v.round === seen.round) {
      for (const owner of Object.keys(v.grid)) {
        v.grid[owner]!.forEach((card, slot) => {
          const key = `${owner}:${slot}`;
          const before = seen.grid[owner]?.[slot] ?? null;
          if (card === null) return;
          if (card !== before) next[key] = { card, gen: ++gen, up: true };
          else if (entries[key]) next[key] = entries[key]!;
        });
      }
    }
    setSeen({ sig, round: v.round, grid: v.grid, gen });
    setEntries(next);
  }

  useEffect(() => {
    for (const [key, e] of Object.entries(entries)) {
      const id = `${key}#${e.gen}`;
      if (!e.up || timers.current.has(id)) continue;
      const turn = window.setTimeout(() => {
        setEntries((cur) =>
          cur[key]?.gen === e.gen ? { ...cur, [key]: { ...e, up: false } } : cur,
        );
      }, GLIMPSE_MS);
      const gone = window.setTimeout(() => {
        setEntries((cur) => {
          if (cur[key]?.gen !== e.gen) return cur;
          const rest = { ...cur };
          delete rest[key];
          return rest;
        });
      }, GLIMPSE_MS + TURN_BACK_MS);
      timers.current.set(id, [turn, gone]);
    }
  }, [entries]);
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const ids of all.values()) ids.forEach((t) => window.clearTimeout(t));
      all.clear();
    };
  }, []);

  return (owner, slot) => entries[`${owner}:${slot}`] ?? null;
}

/** True once `on` has been true for `ms`, false again when it isn't. */
export function useAfter(on: boolean, ms: number): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = window.setTimeout(() => setReady(true), ms);
    return () => {
      window.clearTimeout(id);
      setReady(false);
    };
  }, [on, ms]);
  return on && ready;
}

const LAND = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Cards travel: a draw lifts off the stock, a thrown card lands on the pile from where it lay, and
 * a swap crosses the table. They are the real cards, drawn in their new places and slid in from
 * the old ones. Only moves made after the screen opened fly, and with reduced motion none do.
 */
export function useFlights(root: RefObject<HTMLElement | null>, moves: Move[]) {
  const last = moves[moves.length - 1];
  const seen = useRef(last?.seq ?? 0);
  const was = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const find = (k: string) =>
      el.querySelector<HTMLElement>(
        k.includes(':')
          ? `[data-cmb-slot="${k}"]`
          : `[data-cmb-pile="${k}"] .cmb-pile__btn > :last-child`,
      );
    const fly = (to: string, from: string, turn = 0) => {
      const e = find(to);
      const a = was.current.get(from) ?? find(from)?.getBoundingClientRect();
      if (!e?.animate || !a) return;
      const b = e.getBoundingClientRect();
      if (!b.width) return;
      e.style.zIndex = '6';
      e.animate(
        [
          {
            transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width}) rotate(${turn}deg)`,
          },
          { transform: 'none' },
        ],
        { duration: 520, easing: LAND },
      ).onfinish = () => {
        e.style.zIndex = '';
      };
    };
    const fresh = moves.filter((m) => m.seq > seen.current).slice(-2);
    if (!prefersReducedMotion())
      for (const m of fresh) {
        const own = `${m.player}:${m.slot}`;
        const held = was.current.has('held') ? 'held' : 'stock';
        if (m.kind === 'draw') fly('held', 'stock');
        else if (m.kind === 'take') fly('held', 'discard');
        else if (m.kind === 'discard') fly('discard', held, 14);
        else if (m.kind === 'match') fly('discard', own, 200);
        else if (m.kind === 'keep') {
          fly('discard', own, -14);
          fly(own, held);
        } else if ((m.kind === 'swap' || m.kind === 'kingSwap') && m.target) {
          fly(own, `${m.target}:${m.targetSlot}`);
          fly(`${m.target}:${m.targetSlot}`, own);
        } else if (m.kind === 'miss')
          find(own)?.animate?.(
            [0, -7, 7, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })),
            { duration: 420 },
          );
      }
    if (last) seen.current = last.seq;
    was.current.clear();
    for (const k of ['stock', 'discard', 'held']) {
      const r = find(k)?.getBoundingClientRect();
      if (r) was.current.set(k, r);
    }
  }, [moves, last, root]);
}

/** Keep the same slots mounted for the turn, then gather the hands on the score pad. */
export function useShowScores(phase: CambioTableView['phase'], fresh: boolean) {
  const turned = useAfter(fresh && phase === 'scoring', 800);
  return phase === 'over' || (phase === 'scoring' && (!fresh || turned || prefersReducedMotion()));
}
