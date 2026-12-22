'use client';

import type { CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { boardOf, finished } from '@jackdaw/race';
import { countOpen } from './look';
import type { SudokuTableView } from '../rules';

/** The bridge deck in the picture (1600 by 424), from the near bank to the houses. */
const DECK: [number, number][] = [
  [70, 303],
  [310, 262],
  [520, 248],
  [700, 243],
  [860, 246],
  [1030, 256],
  [1150, 270],
  [1290, 292],
  [1405, 309],
];

const START = 95;
const END = 1405;

/** Where everyone stands, kept a step apart so nobody hides behind somebody else. */
function places(shares: number[]): number[] {
  const gap = Math.min(58, (END - START) / Math.max(1, shares.length));
  const order = shares.map((_, i) => i).sort((a, b) => shares[a]! - shares[b]! || b - a);
  const x = shares.map((s) => START + (END - START) * Math.min(1, Math.max(0, s)));
  order.forEach((id, k) => {
    if (k) x[id] = Math.max(x[id]!, x[order[k - 1]!]! + gap);
  });
  let most = END;
  for (const id of [...order].reverse()) {
    x[id] = Math.min(x[id]!, most);
    most = x[id]! - gap;
  }
  return x;
}

function along(x: number): [number, number] {
  const i = Math.max(
    1,
    DECK.findIndex(([at]) => at >= x),
  );
  const [x0, y0] = DECK[i - 1]!;
  const [x1, y1] = DECK[i]!;
  return [x, y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)];
}

/** How much of the whole run this player has behind them, 0 to 1. */
export function shareOf(t: SudokuTableView, id: string, mine?: number): number {
  if (finished(t.run, id)) return 1;
  const { squares, left } = t.progress[id]!;
  const open = countOpen(squares);
  return (boardOf(t.run, id) + (open ? 1 - (mine ?? left) / open : 0)) / t.run.count;
}

/** Everyone walks the bridge as their grid fills up. */
export function Bridge({
  t,
  players,
  reactions,
  me,
  mine,
  top = 105,
  bottom = 400,
  size = 26,
}: {
  t: SudokuTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
  me?: string;
  /** Your own empty squares, fresher than the server's. */
  mine?: number;
  /** The slice of the picture to show. */
  top?: number;
  bottom?: number;
  size?: number;
}) {
  const tall = bottom - top;
  const shares = t.run.players.map((id) => shareOf(t, id, id === me ? mine : undefined));
  const xs = places(shares);
  return (
    <div
      className="sdkbr-bridge"
      style={
        {
          aspectRatio: `1600 / ${tall}`,
          '--slide': `${(top / (424 - tall)) * 100}%`,
        } as CSSProperties
      }
      role="img"
      aria-label={t.run.players
        .map((id, i) => {
          const name = id === me ? 'You' : players.find((p) => p.id === id)?.name;
          return `${name}: ${Math.round(shares[i]! * 100)}%`;
        })
        .join(', ')}
    >
      {t.run.players.map((id, i) => {
        const p = players.find((x) => x.id === id);
        if (!p) return null;
        const [x, y] = along(xs[i]!);
        return (
          <span
            key={id}
            className={`sdkbr-walker${id === me ? ' is-me' : ''}`}
            style={{
              left: `${x / 16}%`,
              top: `${((y - top) / tall) * 100}%`,
              zIndex: id === me ? 20 : i,
            }}
          >
            <Token avatar={p.avatar} size={size} away={p.online === false} />
            <PlayerReaction reactions={reactions} playerId={id} />
          </span>
        );
      })}
    </div>
  );
}
