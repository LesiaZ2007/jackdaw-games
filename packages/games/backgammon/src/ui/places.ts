import { pointOf, type PlayedStep, type Position, type Side } from '../board';
import type { TurnLog } from '../rules';

/** A place on the board: an absolute point 'p1'..'p24', the bar, or borne off. */
export type LocKey = `p${number}` | 'bar' | 'off';

export interface Flight {
  side: Side;
  from: LocKey;
  /** Points it touches down on along the way. */
  via?: LocKey[];
  to: LocKey;
  /** Knocked off its point: it's flipped into the air and lands on the bar. */
  hit?: boolean;
  /** ms */
  delay: number;
}
/** How long one step of a slide takes, and a knocked checker's tumble. */
export const STEP_MS = 400;
export const TUMBLE_MS = 820;

export function locOf(side: Side, pip: number): LocKey {
  if (pip >= 25) return 'bar';
  if (pip <= 0) return 'off';
  return `p${pointOf(side, pip)}`;
}

/** How many checkers a side has somewhere. */
export function count(pos: Position, key: LocKey, side: Side): number {
  if (key === 'bar') return pos.bar[side];
  if (key === 'off') return pos.off[side];
  const v = pos.points[Number(key.slice(1)) - 1] ?? 0;
  return side === 0 ? Math.max(0, v) : Math.max(0, -v);
}

/** The checkers that moved in a turn, joined into one slide per checker, plus any it hit. */
export function flightsOf(entry: TurnLog | null): Flight[] {
  if (!entry || entry.kind !== 'move' || !entry.steps) return [];
  return flightsFor(entry.side, entry.steps);
}

export function flightsFor(side: Side, steps: readonly PlayedStep[]): Flight[] {
  const chains: { stops: number[]; hits: { pip: number; leg: number }[] }[] = [];
  for (const step of steps) {
    let chain = chains.find((c) => c.stops.at(-1) === step.from && step.from < 25);
    if (chain) chain.stops.push(step.to);
    else chains.push((chain = { stops: [step.from, step.to], hits: [] }));
    if (step.hit) chain.hits.push({ pip: step.to, leg: chain.stops.length - 1 });
  }
  const out: Flight[] = [];
  let start = 0;
  for (const { stops, hits } of chains) {
    const keys = stops.map((pip) => locOf(side, pip));
    out.push({ side, from: keys[0]!, via: keys.slice(1, -1), to: keys.at(-1)!, delay: start });
    for (const { pip, leg } of hits)
      out.push({
        side: side === 0 ? 1 : 0,
        from: locOf(side, pip),
        to: 'bar',
        hit: true,
        // The slide is nearly there when it strikes.
        delay: start + leg * STEP_MS - 90,
      });
    start += (stops.length - 1) * STEP_MS - 80;
  }
  return out;
}

/** A step taken back, and whatever it had hit put back where it was. */
export function undoing(side: Side, step: PlayedStep): Flight[] {
  const [from, to] = [locOf(side, step.to), locOf(side, step.from)];
  const back: Flight[] = [{ side, from, to, delay: 0 }];
  if (step.hit) back.push({ side: side === 0 ? 1 : 0, from: 'bar', to: from, delay: 200 });
  return back;
}

/** "24/18 13/11*": the turn in the usual notation, in the mover's own count. */
export function notation(steps: readonly PlayedStep[]): string {
  return steps
    .map((s) => `${s.from === 25 ? 'bar' : s.from}/${s.to === 0 ? 'off' : s.to}${s.hit ? '*' : ''}`)
    .join(' ');
}
