'use client';

import type { CSSProperties } from 'react';
import { label, rank, suits, type Code } from '@jackdaw/cards';
import { pointsOf, total, type Coup } from '../rules';

/** The Cloisters deck runs King to ace across, and a hunting suit to each row. */
const at = (c: Code): CSSProperties => {
  const col = rank(c) === 14 ? 12 : 13 - rank(c);
  const row = (suits as readonly string[]).indexOf(c[1]!);
  return { backgroundPosition: `${(col / 12) * 100}% ${(row / 3) * 100}%` };
};

/** Cards come off the deck one at a time: Player, Banker, Player, Banker, then the thirds. */
const order = (side: 'player' | 'banker', i: number, c: Coup): number =>
  i < 2 ? i * 2 + (side === 'banker' ? 1 : 0) : side === 'player' || c.player.length < 3 ? 4 : 5;
const STEP = 620;
/** The thirds wait a beat. */
const delay = (n: number) => n * STEP + (n > 3 ? 500 : 0);
export const dealMs = (c: Coup | null): number =>
  c ? delay(c.player.length + c.banker.length - 1) + 900 : 0;

export function Card({ c, n }: { c: Code; n?: number }) {
  return (
    <span
      className="bac-card"
      data-deal={n !== undefined || undefined}
      style={n === undefined ? undefined : ({ '--d': `${delay(n)}ms` } as CSSProperties)}
      role="img"
      aria-label={label(c)}
    >
      <i style={at(c)} />
      <b>{pointsOf(c)}</b>
    </span>
  );
}

/** The hunt: the riders are the Player's side and the stag is the Banker's. */
export function Hunt({
  coup,
  hand,
  settled,
}: {
  coup: Coup | null;
  hand: number;
  settled: boolean;
}) {
  const side = (who: 'player' | 'banker') => {
    const cards = coup?.[who] ?? [];
    return (
      <div className={`bac-side is-${who}`} data-won={(settled && coup?.side === who) || undefined}>
        <p>
          {who === 'player' ? 'Player' : 'Banker'}
          {coup && <strong>{settled ? total(cards) : '·'}</strong>}
        </p>
        <div className="bac-hand">
          {cards.map((c, i) => (
            <Card key={`${hand}-${i}`} c={c} n={order(who, i, coup!)} />
          ))}
        </div>
      </div>
    );
  };
  return (
    <div className="bac-hunt">
      <div className="bac-wood" />
      {side('player')}
      {side('banker')}
    </div>
  );
}
