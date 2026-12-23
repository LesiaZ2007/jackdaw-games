'use client';

import { face, label, marks, suit, type Code } from '@jackdaw/cards';
import { Pip } from '@jackdaw/cards/ui';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import type { CSSProperties } from 'react';
import { count } from '../hand';
import { active, owesBet, type BlackjackView, type Hand, type Outcome } from '../rules';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const SAID: Record<Outcome, string> = {
  blackjack: 'Blackjack',
  win: 'Won',
  push: 'Tie',
  lose: 'Lost',
  bust: 'Over 21',
};

/** A corner rank and one big suit. No card turns up as its woven-pattern back. */
export function Face({ card, i = 0 }: { card?: Code; i?: number }) {
  if (!card) return <span className="bljmq-card is-back" role="img" aria-label="Not dealt yet" />;
  return (
    <span
      className={`bljmq-card${'hd'.includes(suit(card)) ? ' is-red' : ''}`}
      style={{ '--i': i } as CSSProperties}
      role="img"
      aria-label={label(card)}
    >
      <b aria-hidden="true">
        {face(card)}
        <small>{marks[suit(card)]}</small>
      </b>
      <Pip kind={suit(card)} />
    </span>
  );
}

export function Fan({ cards, ghost }: { cards: readonly Code[]; ghost?: boolean }) {
  return (
    <span className="bljmq-fan" style={{ '--n': cards.length + (ghost ? 1 : 0) } as CSSProperties}>
      {cards.map((c, i) => (
        <Face key={i} card={c} i={i} />
      ))}
      {ghost && <Face />}
    </span>
  );
}

/** A hand's total, "8 or 18" while an ace could go either way. */
export function totalText(cards: readonly Code[], done = false): string {
  const { total, soft } = count(cards);
  return soft && !done && total < 21 ? `${total - 10} or ${total}` : String(total);
}

const ARTS = ['round', 'scallop', 'oblong', 'octagon'] as const;
/** The four counters that suit an amount: a casino purse can run to thousands. */
export const countersFor = (amount: number) =>
  (amount >= 4000
    ? [25, 100, 500, 1000]
    : amount >= 400
      ? [10, 25, 100, 250]
      : [5, 10, 25, 50]
  ).map((worth, i) => ({ worth, art: ARTS[i]! }));
export function Counter({ art, worth }: { art: string; worth?: number }) {
  return (
    <span className={`bljmq-counter is-${art}`}>
      <img src={`/games/blackjack/${art}.webp`} alt="" draggable={false} />
      {worth !== undefined && <b>{worth}</b>}
    </span>
  );
}
/** A bet as the fewest counters that make it. */
export function Stack({ amount }: { amount: number }) {
  const out: string[] = [];
  let left = amount;
  for (const c of countersFor(amount).reverse())
    while (left >= c.worth && out.length < 5) {
      out.push(c.art);
      left -= c.worth;
    }
  if (!out.length) out.push('round');
  return (
    <span className="bljmq-stack">
      <span aria-hidden="true">
        {out.map((art, i) => (
          <Counter key={i} art={art} />
        ))}
      </span>
      <b>{amount}</b>
    </span>
  );
}

export function Result({ h }: { h: Hand }) {
  if (!h.outcome) return null;
  const n = h.net!;
  return (
    <span className={`bljmq-result is-${n > 0 ? 'up' : n < 0 ? 'down' : 'even'}`}>
      {SAID[h.outcome]}
      {n !== 0 && <b>{signed(n)}</b>}
    </span>
  );
}

/** How long the dealer's cards take to turn, so results wait for them. */
export const dealerWait = (v: BlackjackView): number =>
  v.phase === 'play' ? 0 : Math.max(0, v.dealer.length - 1) * 550 + (v.dealer.length > 1 ? 350 : 0);

export function Table({
  v,
  players,
  me,
  tv,
  reactions,
}: {
  v: BlackjackView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
  reactions?: Reaction[];
}) {
  const seats = v.ids.filter((id) => id !== me);
  const dealt = v.dealer.length > 0;
  const spread = Math.min(seats.length > 5 ? 162 : 150, seats.length * 42);
  return (
    <div
      className="bljmq-stage"
      data-seats={seats.length}
      style={{ '--wait': `${dealerWait(v)}ms` } as CSSProperties}
    >
      <div className="bljmq-table">
        <div className="bljmq-dealer" key={v.phase === 'play' ? v.round : v.round - 1}>
          <Fan cards={v.dealer} ghost={v.phase === 'play'} />
          <p>
            <span>Dealer</span>
            {dealt && (
              <b className={v.phase === 'play' ? '' : 'is-late'}>
                {totalText(v.dealer, v.phase !== 'play')}
                {count(v.dealer).total > 21 ? ', over' : ''}
              </b>
            )}
          </p>
        </div>
        <ul className="bljmq-seats" aria-label="Players">
          {seats.map((id, k) => {
            const p = players.find((x) => x.id === id);
            const turn =
              seats.length === 1 ? 90 : 90 + spread / 2 - (spread * k) / (seats.length - 1);
            const rad = (turn * Math.PI) / 180;
            const hands = v.hands[id] ?? [];
            const waiting = v.phase === 'bet' ? owesBet(v, id) : active(v, id) >= 0;
            const bet = v.phase === 'bet' ? v.bets[id] : undefined;
            return (
              <li
                key={id}
                className={waiting && v.phase !== 'over' ? 'is-waiting' : ''}
                style={
                  {
                    '--x': `${(50 + 41 * Math.cos(rad)).toFixed(2)}%`,
                    '--y': `${(11 + 63 * Math.sin(rad)).toFixed(2)}%`,
                  } as CSSProperties
                }
              >
                {bet !== undefined ? (
                  <Stack amount={bet} />
                ) : (
                  <span className="bljmq-hands">
                    {hands.map((h, i) => (
                      <span key={i} className={h.outcome ? `is-${h.outcome}` : ''}>
                        <Fan cards={h.cards} />
                        <span className="bljmq-sum">
                          {h.outcome ? <Result h={h} /> : <b>{totalText(h.cards, h.done)}</b>}
                        </span>
                      </span>
                    ))}
                  </span>
                )}
                <span className="bljmq-plate">
                  {p && <Token avatar={p.avatar} size={tv ? 52 : 26} away={p.online === false} />}
                  <span>
                    <span className="bljmq-name">{nameOf(players, id)}</span>
                    <b key={v.log.length} className="is-late">
                      {v.chips[id]}
                    </b>
                  </span>
                </span>
                <PlayerReaction reactions={reactions} playerId={id} name={nameOf(players, id)} />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Every hand of the game, one row each. */
export function Ledger({
  v,
  players,
  me,
}: {
  v: BlackjackView;
  players: ScreenPlayer[];
  me?: string;
}) {
  const rounds = [...new Set(v.log.map((e) => e.round))];
  const worths = v.ids.map((id) => v.log.filter((e) => e.id === id).at(-1)?.worth ?? 0);
  const top = Math.max(...worths);
  return (
    <table className="bljmq-ledger" style={{ '--cols': v.ids.length } as CSSProperties}>
      <thead>
        <tr>
          <th scope="col">Hand</th>
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            return (
              <th key={id} scope="col">
                {p && <Token avatar={p.avatar} size={26} />}
                <span>{nameOf(players, id, me)}</span>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rounds.map((r) => (
          <tr key={r}>
            <th scope="row">{r + 1}</th>
            {v.ids.map((id) => {
              const e = v.log.find((x) => x.round === r && x.id === id);
              return (
                <td
                  key={id}
                  className={!e || !e.net ? '' : e.net > 0 ? 'is-up' : 'is-down'}
                  title={e?.outcomes.map((o) => SAID[o]).join(', ')}
                >
                  {e ? signed(e.net) : ''}
                  {e?.outcomes.includes('blackjack') && <i aria-label=", a blackjack">♠</i>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">End</th>
          {worths.map((n, i) => (
            <td key={v.ids[i]} className={n === top ? 'is-first' : ''}>
              {n}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}
