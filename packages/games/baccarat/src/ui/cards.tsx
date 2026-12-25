'use client';

import type { CSSProperties } from 'react';
import { rank, suits, type Code } from '@jackdaw/cards';
import { FrenchCard, Pack, useDeal } from '@jackdaw/cards/ui';
import { signed } from '@jackdaw/chips';
import { num } from '@jackdaw/chips/ui';
import { Token, type ScreenPlayer } from '@jackdaw/ui';
import { total, type Bets, type Coup, type Side } from '../rules';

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

/** One of the hunting deck's oval pictures, printed on a card with its rank in the corners. */
export const Card = ({ c, deal, wait }: { c: Code; deal?: string; wait?: number }) => (
  <FrenchCard
    card={c}
    deal={deal}
    wait={wait}
    picture={<span className="bac-oval" style={at(c)} />}
  />
);

/** Which side each bet lies on. */
export const on = (b: Bets, side: Side): number =>
  side === 'tie'
    ? (b.tie ?? 0)
    : side === 'player'
      ? (b.player ?? 0) + (b.pairP ?? 0)
      : (b.banker ?? 0) + (b.pairB ?? 0);

/** The bets lying on one side: who's on it, and how much altogether. */
function Stake({
  side,
  bets,
  players,
}: {
  side: Side;
  bets: Record<string, Bets>;
  players: ScreenPlayer[];
}) {
  const ids = Object.keys(bets).filter((id) => on(bets[id]!, side) > 0);
  if (!ids.length) return <div className="bac-stake" data-chips={`stake:${side}`} />;
  return (
    <div className="bac-stake" data-chips={`stake:${side}`}>
      {ids.slice(0, 5).map((id) => {
        const p = players.find((x) => x.id === id);
        return p && <Token key={id} avatar={p.avatar} size={26} />;
      })}
      <b>
        {side === 'tie' && 'Tie '}
        {num(ids.reduce((n, id) => n + on(bets[id]!, side), 0))}
      </b>
    </div>
  );
}

/** The table, with the hunt behind it: the riders' side is the Player's, the stag's the Banker's. */
export function Hunt({
  coup,
  hand,
  settled,
  bets,
  players,
  me,
}: {
  coup: Coup | null;
  hand: number;
  settled: boolean;
  /** Everything lying on the table. */
  bets: Record<string, Bets>;
  players: ScreenPlayer[];
  me?: string;
}) {
  const root = useDeal(coup ? `hand-${hand}` : `bets-${hand}`);
  const side = (who: 'player' | 'banker') => {
    const cards = coup?.[who] ?? [];
    return (
      <div
        className={`bac-side is-${who}`}
        data-won={(settled && coup?.side === who) || undefined}
        data-lost={(settled && coup && coup.side !== who && coup.side !== 'tie') || undefined}
      >
        <p>
          {who === 'player' ? 'Player' : 'Banker'}
          {coup && <strong>{settled ? total(cards) : '·'}</strong>}
        </p>
        <div className="bac-hand">
          {!coup && [0, 1].map((i) => <span key={i} className="bac-place" />)}
          {cards.map((c, i) => (
            <Card
              key={`${hand}-${i}`}
              c={c}
              deal={`${hand}-${who}-${i}`}
              wait={delay(order(who, i, coup!))}
            />
          ))}
        </div>
        <Stake side={who} bets={bets} players={players} />
      </div>
    );
  };
  const net = settled && me ? coup?.net[me] : undefined;
  return (
    <div className="bac-hunt" ref={root}>
      <div className="bac-wood" />
      <div className="bac-cloth">
        <span className="bac-pack" data-chips="house">
          <Pack kind="discard" high={2} />
        </span>
        <span className="bac-pack is-shoe">
          <Pack kind="shoe" high={9} />
        </span>
        {side('player')}
        {side('banker')}
        <div className="bac-middle">
          {net ? (
            <b className="bac-net" data-up={net > 0 || undefined}>
              {signed(net)}
            </b>
          ) : (
            <Stake side="tie" bets={bets} players={players} />
          )}
        </div>
      </div>
    </div>
  );
}
