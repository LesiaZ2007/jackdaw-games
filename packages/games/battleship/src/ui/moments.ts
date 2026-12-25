import { shipOf } from '../fleet';
import type { Volley } from '../rules';

export interface Moment {
  outcome: 'win' | 'loss' | 'reveal';
  title: string;
  detail: string;
}

/**
 * The banner once a ship has gone down, from the public volley only. Hits and misses are told by
 * the table itself. The shot that ends the battle leads to the results, which have their own.
 */
export function sinkingMoment(volley: Volley | undefined, me: string | null): Moment | null {
  if (!volley?.sunk.length) return null;
  const names = volley.sunk.map((w) => shipOf(w.id).name.toLowerCase());
  const ships =
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  const verb = names.length > 1 ? 'are' : 'is';
  if (volley.at === me)
    return { outcome: 'loss', title: 'Ship lost', detail: `Your ${ships} ${verb} sunk.` };
  if (volley.by === me)
    return { outcome: 'win', title: 'Sunk', detail: `Their ${ships} ${verb} down.` };
  return { outcome: 'reveal', title: 'Sunk', detail: `The ${ships} ${verb} down.` };
}
