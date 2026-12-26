'use client';

import { prefersReducedMotion } from '@jackdaw/ui';
import { useEffect, useMemo, useState } from 'react';
import type { Armies, Owner } from '../board';
import type { MapDef } from '../maps';
import type { Battle } from '../rules';

/** How long the dice tumble before they settle. */
export const TUMBLE_MS = 1200;
/** After the dice: the winners march in and their color spreads over the land. */
export const MARCH_MS = 1300;
/** How long the view stays on a settled battle before it lifts away. */
const REST_MS = 1500;

export const stillMotion = prefersReducedMotion;

/** The same things under the same names. */
const alike = (a: object, b: object) => {
  const [x, y] = [Object.entries(a), Object.entries(b)];
  return x.length === y.length && x.every(([k, v]) => (b as Record<string, unknown>)[k] === v);
};

/**
 * The value as it was first handed over, for as long as what's in it stays the same. Every message
 * from the table brings new objects, and the board is inked again only for a real change.
 */
export function useSame<T extends object>(value: T): T {
  const [kept, setKept] = useState(value);
  if (kept === value || alike(kept, value)) return kept;
  setKept(value);
  return value;
}

/** A battle being acted out on the table. */
export interface Fight {
  battle: Battle;
  /** The same border fought over throw after throw is one fight: its soldiers stay in line. */
  run: number;
  /** The two lands as they were before this throw. */
  before: { owner: [string, string]; armies: [number, number] };
  step: 'fight' | 'march' | 'rest';
}

/** Armies walking from one land to another of the same owner. */
export interface Walk {
  id: number;
  owner: string;
  /** The lands on the way, first to last. */
  path: string[];
  n: number;
}

/** The shortest way between two lands through the owner's own (or straight there). */
export function wayBetween(map: MapDef, owner: Owner, from: string, to: string): string[] {
  const came = new Map<string, string>([[from, from]]);
  const queue = [from];
  while (queue.length && !came.has(to)) {
    const at = queue.shift()!;
    for (const n of map.territories.find((t) => t.id === at)?.adj ?? [])
      if (!came.has(n) && owner[n] === owner[from]) {
        came.set(n, at);
        queue.push(n);
      }
  }
  if (!came.has(to)) return [from, to];
  const path = [to];
  while (path[0] !== from) path.unshift(came.get(path[0]!)!);
  return path;
}

/** A single move of armies between two lands of one owner, read from the counts before and after. */
export function moved(
  was: { owner: Owner; armies: Armies },
  is: { owner: Owner; armies: Armies },
): { from: string; to: string; n: number } | null {
  let from: string | null = null;
  let to: string | null = null;
  let n = 0;
  for (const id of Object.keys(is.armies)) {
    const d = is.armies[id]! - (was.armies[id] ?? 0);
    if (!d) continue;
    if (!(id in was.armies) || was.owner[id] !== is.owner[id]) return null;
    if (d < 0 && !from) {
      from = id;
      n -= d;
    } else if (d > 0 && !to) {
      to = id;
      n += d;
    } else return null;
  }
  return from &&
    to &&
    n === 2 * (is.armies[to]! - was.armies[to]!) &&
    is.owner[from] === is.owner[to]
    ? { from, to, n: n / 2 }
    : null;
}

interface Seen {
  seq: number | null;
  owner: Owner;
  armies: Armies;
}

/**
 * Turns the table's changes into things to act out: a new battle becomes a fight (the two lands
 * keep their old colors and counts until the dice settle), and armies moved between two lands
 * become a walk. A battle already there on first sight isn't replayed. Reduced motion acts out
 * nothing, so every change simply shows.
 */
export function useAction(map: MapDef, battle: Battle | null, owner: Owner, armies: Armies) {
  const [seen, setSeen] = useState<Seen>({ seq: battle?.seq ?? null, owner, armies });
  const [fight, setFight] = useState<Fight | null>(null);
  const [walk, setWalk] = useState<Walk | null>(null);
  const seq = battle?.seq ?? null;
  // Adjusted while rendering (React's pattern for "a prop changed"), so the result never flashes.
  if (seq !== seen.seq || owner !== seen.owner || armies !== seen.armies) {
    setSeen({ seq, owner, armies });
    if (!stillMotion()) {
      if (battle && seq !== seen.seq) {
        const { from, to } = battle;
        const same = fight && fight.battle.from === from && fight.battle.to === to;
        // Lands that were out of sight a moment ago are rebuilt from the losses.
        setFight({
          battle,
          run: same ? fight.run : battle.seq,
          before: {
            owner: [battle.attacker, battle.defender],
            armies: [
              seen.armies[from] ??
                (armies[from] ?? 1) +
                  battle.attackerLost +
                  (battle.conquered ? (armies[to] ?? 0) : 0),
              seen.armies[to] ?? battle.defenderLost + (battle.conquered ? 0 : (armies[to] ?? 0)),
            ],
          },
          step: 'fight',
        });
        setWalk(null);
      } else {
        const m = moved(seen, { owner, armies });
        if (m)
          setWalk((w) => ({
            id: (w?.id ?? 0) + 1,
            owner: owner[m.to]!,
            path: wayBetween(map, owner, m.from, m.to),
            n: m.n,
          }));
      }
    }
  }

  const now = fight?.battle.seq ?? null;
  const taken = !!fight?.battle.conquered;
  useEffect(() => {
    if (now === null) return;
    const step = (s: Fight['step']) => () => setFight((f) => f && { ...f, step: s });
    const timers = [
      setTimeout(step(taken ? 'march' : 'rest'), TUMBLE_MS),
      ...(taken ? [setTimeout(step('rest'), TUMBLE_MS + MARCH_MS)] : []),
      setTimeout(() => setFight(null), TUMBLE_MS + (taken ? MARCH_MS : 0) + REST_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [now, taken]);

  // While the dice are in the air the two lands look as they did before the throw.
  const waiting = fight?.step === 'fight' ? fight : null;
  const shown = useMemo(() => {
    if (!waiting) return { owner, armies };
    const { from, to } = waiting.battle;
    const { before } = waiting;
    return {
      owner: { ...owner, [from]: before.owner[0], [to]: before.owner[1] },
      armies: { ...armies, [from]: before.armies[0], [to]: before.armies[1] },
    };
  }, [waiting, owner, armies]);
  return { fight, walk, endWalk: () => setWalk(null), shown };
}

/** Soldiers standing on a land (or in a line): one, two or three for its armies. */
export const menFor = (n: number) => (n >= 8 ? 3 : n >= 4 ? 2 : n > 0 ? 1 : 0);
