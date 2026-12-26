import type { Buildings, Roads } from '../../build';
import type { Knight } from '../../ck';

/**
 * What has just been put on the board, from two public tables one after the other. Only the
 * board's own facts go in, so nothing hidden can come out.
 */

export interface OnBoard {
  buildings: Buildings;
  roads: Roads;
  ships: Roads;
  knights: Record<string, Knight>;
  robber: number;
  pirate: number | null;
}

export interface Moves {
  roads: string[];
  houses: string[];
  /** Houses that have just become cities. */
  cities: string[];
  ships: string[];
  knights: string[];
  robber: { from: number; to: number } | null;
  pirate: { from: number; to: number } | null;
}

/** More new pieces than this at once is a screen catching up, not a move. */
const MOVE = 4;

export function movesBetween(a: OnBoard, b: OnBoard): Moves | null {
  const added = (x: Record<string, unknown>, y: Record<string, unknown>) =>
    Object.keys(y).filter((k) => !(k in x));
  const moves: Moves = {
    roads: added(a.roads, b.roads),
    ships: added(a.ships, b.ships),
    houses: added(a.buildings, b.buildings).filter((c) => !b.buildings[c]!.city),
    cities: Object.keys(b.buildings).filter((c) => b.buildings[c]!.city && !a.buildings[c]?.city),
    knights: added(a.knights, b.knights),
    robber:
      a.robber >= 0 && b.robber >= 0 && a.robber !== b.robber
        ? { from: a.robber, to: b.robber }
        : null,
    pirate:
      a.pirate !== null && b.pirate !== null && a.pirate !== b.pirate
        ? { from: a.pirate, to: b.pirate }
        : null,
  };
  const pieces =
    moves.roads.length +
    moves.ships.length +
    moves.houses.length +
    moves.cities.length +
    moves.knights.length;
  if (pieces > MOVE) return null;
  return pieces || moves.robber || moves.pirate ? moves : null;
}

/**
 * The owner's roads (and ships) joined to one of them, each with how many roads away it is: the
 * order a shine runs along the route. A rival's building breaks it, as it breaks the Longest Road.
 */
export function routeFrom(
  start: string,
  ways: Roads,
  edges: Record<string, { a: string; b: string }>,
  cornerEdges: (corner: string) => readonly string[],
  buildings: Buildings,
): Record<string, number> {
  const owner = ways[start];
  const far: Record<string, number> = { [start]: 0 };
  if (!owner) return far;
  const queue = [start];
  for (let e = queue.shift(); e; e = queue.shift()) {
    for (const c of [edges[e]!.a, edges[e]!.b]) {
      const b = buildings[c];
      if (b && b.owner !== owner) continue;
      for (const f of cornerEdges(c)) {
        if (ways[f] === owner && !(f in far)) {
          far[f] = far[e]! + 1;
          queue.push(f);
        }
      }
    }
  }
  return far;
}
