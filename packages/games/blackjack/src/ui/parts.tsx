'use client';

import type { Code } from '@jackdaw/cards';
import { FrenchCard, Pack, useDeal } from '@jackdaw/cards/ui';
import type { Reaction } from '@jackdaw/engine';
import {
  asChips,
  PlayerReaction,
  Token,
  useChipFlights,
  type ChipFlight,
  type ScreenPlayer,
} from '@jackdaw/ui';
import type { CSSProperties, ReactNode } from 'react';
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

/**
 * A hand of cards. `at` names the hand and the round, so each card is dealt, moved and swept
 * once. The dealer's second card lies face down (`ghost`) until everyone is done.
 */
export function Fan({
  cards,
  ghost,
  at,
  owner,
  small,
}: {
  cards: readonly Code[];
  ghost?: boolean;
  at: string;
  owner?: string;
  small?: boolean;
}) {
  const dealer = !owner;
  return (
    <span className="bljmq-fan" style={{ '--n': cards.length + (ghost ? 1 : 0) } as CSSProperties}>
      {cards.map((c, i) => (
        <FrenchCard
          key={dealer ? i : `${i}${c}`}
          card={c}
          small={small}
          deal={dealer ? `${at}-${i}` : `${at}-${i}${c}`}
          owner={owner && `${at.split('-')[0]}-${owner}`}
          turn={dealer && i === 1}
          wait={dealer && i > 0 ? (i - 1) * 550 + 250 : undefined}
        />
      ))}
      {ghost && <FrenchCard key={1} small={small} deal={`${at}-back`} />}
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
const countersIn = (amount: number, purse: number, most: number): string[] =>
  asChips(
    amount,
    countersFor(purse).map((c) => c.worth),
    most,
  ).map((i) => ARTS[i]!);

/** All a player has, on the table or off it, which sets the sizes of their counters. */
export const purseOf = (v: BlackjackView, id: string): number =>
  v.chips[id]! +
  (v.phase === 'bet'
    ? (v.bets[id] ?? 0)
    : (v.hands[id] ?? []).reduce((n, h) => n + (h.outcome ? 0 : h.bet), 0));

const onHands = (v: BlackjackView, id: string): number =>
  v.phase === 'bet'
    ? (v.bets[id] ?? 0)
    : v.phase === 'play'
      ? (v.hands[id] ?? []).reduce((n, h) => n + h.bet, 0)
      : 0;

/** Bets sliding out, doubles added, and each hand gathered in or paid once the dealer is done. */
function moves(a: BlackjackView, b: BlackjackView, me?: string): ChipFlight[] {
  const out: ChipFlight[] = [];
  const look = (n: number, id: string) =>
    countersIn(n, purseOf(b, id), 4).map((art) => `bljmq-fly is-${art}`);
  if (b.log.length > a.log.length) {
    const wait = dealerWait(b);
    for (const e of b.log.slice(a.log.length)) {
      const bet = (b.hands[e.id] ?? []).reduce((n, h) => n + h.bet, 0);
      const at = `bet:${e.id}`;
      if (e.net < 0) out.push({ from: at, to: 'house', chips: look(-e.net, e.id), after: wait });
      else {
        if (e.net) out.push({ from: 'house', to: at, chips: look(e.net, e.id), after: wait });
        out.push({
          from: at,
          to: `purse:${e.id}`,
          chips: look(bet + e.net, e.id),
          after: wait + (e.net ? 800 : 0),
        });
      }
    }
    return out;
  }
  if (a.round !== b.round) return out;
  for (const id of b.ids) {
    const more = onHands(b, id) - onHands(a, id);
    // Your own bet was thrown from the tray, counter by counter.
    if (more > 0 && !(id === me && a.phase === 'bet'))
      out.push({
        from: `purse:${id}`,
        to: `bet:${id}`,
        chips: look(more, id),
        hold: a.phase === 'bet' && b.phase === 'bet',
      });
  }
  return out;
}

/** A bet as the fewest counters that make it, in the sizes that suit the `purse` it came from. */
export function Stack({
  amount,
  purse,
  leaving,
}: {
  amount: number;
  purse: number;
  /** The hand is over: they stay until the dealer's cards have turned. */
  leaving?: boolean;
}) {
  const out = countersIn(amount, purse, 6);
  return (
    <span className={`bljmq-stack${leaving ? ' is-leaving' : ''}`} aria-hidden={leaving}>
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

/** Seats run down both sides from the dealer, leaving the near edge for you. In degrees. */
function beside(k: number, n: number): number {
  const left = Math.ceil(n / 2);
  const right = n - left;
  const [i, of] = k < left ? [k, left] : [n - 1 - k, right];
  const down = of === 1 ? 32 : of === 2 ? [16, 46][i]! : [8, 32, 58][i]!;
  return k < left ? 180 - down : down;
}

/** On a phone with more than three others: which row, and how far along it from −1 to 1. */
function rowOf(k: number, n: number) {
  const top = Math.ceil(n / 2);
  const [i, of] = k < top ? [k, top] : [k - top, n - top];
  return { '--row': k < top ? 0 : 1, '--t2': of > 1 ? (2 * i) / (of - 1) - 1 : 0 };
}

export function Table({
  v,
  players,
  me,
  tv,
  reactions,
  children,
}: {
  v: BlackjackView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
  reactions?: Reaction[];
  /** Your own place, at the near edge. */
  children?: ReactNode;
}) {
  const shown = v.phase === 'play' ? v.round : v.round - 1;
  const root = useDeal(
    `${v.phase}${v.round}${v.dealer.length}${v.ids
      .map(
        (id) => `${v.bets[id] ?? '-'}${(v.hands[id] ?? []).map((h) => h.cards.join('')).join('/')}`,
      )
      .join()}`,
  );
  useChipFlights(root, v, (a, b) => moves(a, b, me));
  const seats = v.ids.filter((id) => id !== me);
  const dealt = v.dealer.length > 0;
  const spread = Math.min(seats.length > 5 ? 162 : 150, seats.length * 42);
  const round = (k: number) =>
    seats.length === 1 ? 90 : 90 + spread / 2 - (spread * k) / (seats.length - 1);
  return (
    <div
      className="bljmq-stage"
      ref={root}
      data-seats={seats.length}
      style={{ '--wait': `${dealerWait(v)}ms` } as CSSProperties}
    >
      <div className="bljmq-table">
        <div className="bljmq-pack is-shoe">
          <Pack kind="shoe" high={7} />
        </div>
        <div className="bljmq-pack" data-chips="house">
          <Pack kind="discard" high={2} />
        </div>
        <div className="bljmq-dealer" key={shown}>
          <Fan cards={v.dealer} ghost={v.phase === 'play'} at={`${shown}-dealer`} />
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
            const rad = ((me ? beside(k, seats.length) : round(k)) * Math.PI) / 180;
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
                    ...rowOf(k, seats.length),
                    '--t': seats.length > 1 ? (2 * k) / (seats.length - 1) - 1 : 0,
                  } as CSSProperties
                }
              >
                {bet !== undefined ? (
                  <span data-chips={`bet:${id}`}>
                    <Stack amount={bet} purse={purseOf(v, id)} />
                  </span>
                ) : (
                  <span className="bljmq-hands">
                    {hands.map((h, i) => (
                      <span key={i} className={h.outcome ? `is-${h.outcome}` : ''}>
                        <Fan cards={h.cards} at={`${shown}-${id}-${i}`} owner={id} small />
                        <span className="bljmq-sum" data-chips={`bet:${id}`}>
                          {h.outcome ? <Result h={h} /> : <b>{totalText(h.cards, h.done)}</b>}
                          <Stack amount={h.bet} purse={purseOf(v, id)} leaving={!!h.outcome} />
                        </span>
                      </span>
                    ))}
                  </span>
                )}
                <span className="bljmq-plate">
                  {p && <Token avatar={p.avatar} size={tv ? 52 : 26} away={p.online === false} />}
                  <span>
                    <span className="bljmq-name">{nameOf(players, id)}</span>
                    <b key={v.log.length} className="is-late" data-chips={`purse:${id}`}>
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
      {children}
      {me && <span className="bljmq-pocket" data-chips={`purse:${me}`} aria-hidden="true" />}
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
