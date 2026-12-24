'use client';

import { toss } from '@jackdaw/cards/ui';
import { useEffect, useRef, useState } from 'react';
import { useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import {
  active,
  canDouble,
  canSplit,
  LEAST,
  LOAN,
  owesBet,
  worth,
  type BlackjackAction,
  type BlackjackView,
} from '../rules';
import {
  Counter,
  countersFor,
  dealerWait,
  Fan,
  Ledger,
  nameOf,
  Result,
  Stack,
  Table,
  totalText,
} from './parts';
import './blackjack.css';

/** False while the dealer's cards for the round just played are still turning. */
function useDealt(v: BlackjackView): boolean {
  const [seen, setSeen] = useState(v.round);
  const wait = dealerWait(v);
  useEffect(() => {
    if (seen === v.round) return;
    const t = setTimeout(() => setSeen(v.round), wait);
    return () => clearTimeout(t);
  }, [seen, v.round, wait]);
  return seen === v.round;
}

/** A blackjack, for whoever was dealt it. */
function Natural({
  v,
  players,
  me,
  tv,
}: {
  v: BlackjackView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const settled = useDealt(v);
  const list = v.log.filter(
    (e) =>
      e.outcomes[0] === 'blackjack' && (!me || e.id === me) && (settled || e.round < v.round - 1),
  );
  const [fresh, dismiss] = useMoment(list.length);
  const e = fresh ? list[fresh - 1] : undefined;
  if (!e) return null;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={me ? 'win' : 'reveal'}
      title="Blackjack!"
      detail={`${nameOf(players, e.id, me)} won ${e.net} counters`}
      avatar={players.find((p) => p.id === e.id)?.avatar}
      ms={2400}
      onDone={dismiss}
    />
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  reactions,
  ...props
}) => {
  const v = view as BlackjackView;
  const players = props.players as ScreenPlayer[];
  const chips = v.chips[me]!;
  const lastBet = v.log.filter((e) => e.id === me).at(-1);
  const settled = useDealt(v);
  const first = v.hands[me]?.[0];
  // The same again is one tap; what a double or a split added isn't part of it.
  const again = Math.min(
    chips,
    lastBet && first ? first.bet / (first.doubled ? 2 : 1) : chips >= 400 ? 50 : 10,
  );
  const [stake, setStake] = useState<{ round: number; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const amount = stake?.round === v.round ? stake.amount : Math.floor(again);
  const mayBet = owesBet(v, me);
  const broke = v.phase === 'bet' && v.bets[me] === undefined && !mayBet;
  const betting = mayBet && settled;
  const i = v.phase === 'play' ? active(v, me) : -1;
  const hands = v.phase === 'bet' && v.bets[me] !== undefined ? [] : (v.hands[me] ?? []);
  const h = hands[i];

  const send = async (a: BlackjackAction) => {
    if (busy) return;
    setBusy(true);
    await sendAction(a);
    setBusy(false);
  };
  const play = (type: 'hit' | 'stand' | 'double' | 'split') =>
    h && void send({ type, round: v.round, hand: i, cards: h.cards.length });
  const root = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLSpanElement>(null);
  const add = (n: number, from: HTMLElement) => {
    setStake({ round: v.round, amount: Math.min(chips, amount + n) });
    const counter = from.querySelector<HTMLElement>('.bljmq-counter');
    if (counter && root.current && place.current) toss(root.current, counter, place.current);
  };
  /** Everything you have, on the table or off it, which sets the sizes of your counters. */
  const purse =
    chips + (v.phase === 'bet' ? (v.bets[me] ?? 0) : hands.reduce((n, x) => n + x.bet, 0));
  const shown = v.phase === 'play' ? v.round : v.round - 1;

  const slow = (
    v.phase === 'bet'
      ? v.ids.filter((id) => owesBet(v, id))
      : v.ids.filter((id) => active(v, id) >= 0)
  ).filter((id) => id !== me);
  const waitFor =
    slow.length > 2
      ? `${slow.length} players`
      : slow.map((id) => nameOf(players, id)).join(' and ');
  const say = broke
    ? 'Out of counters until the host gives more.'
    : mayBet
      ? lastBet?.lent
        ? `Out of counters. The house lent you ${LOAN}.`
        : 'Place your bet.'
      : h
        ? hands.length > 1
          ? `Playing hand ${i + 1} of 2.`
          : 'Your move.'
        : `Waiting for ${waitFor || 'the dealer'}.`;

  return (
    <div className="bljmq bljmq--play" ref={root}>
      <Table v={v} players={players} me={me} reactions={reactions}>
        <section className="bljmq-mine" aria-label="Your hand">
          {hands.length ? (
            <div className="bljmq-hands" key={shown}>
              {hands.map((x, k) => (
                <span key={k} className={`${k === i && hands.length > 1 ? 'is-live' : ''}`}>
                  <Fan cards={x.cards} at={`${shown}-${me}-${k}`} owner={me} />
                  <span className="bljmq-sum">
                    <b>{totalText(x.cards, x.done)}</b>
                    {x.outcome ? <Result h={x} /> : <Stack amount={x.bet} purse={purse} />}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <span className="bljmq-place" ref={place}>
              <Stack amount={v.bets[me] ?? amount} purse={purse} />
            </span>
          )}
        </section>
      </Table>
      <div className="bljmq-dock" data-phase={v.phase}>
        <div className="bljmq-purse">
          <span>
            Hand {Math.min(v.round + 1, Number(v.options.rounds))} of {v.options.rounds}
          </span>
          <span>
            <b key={v.log.length} className="is-late">
              {chips}
            </b>{' '}
            counters{v.owed[me]! > 0 && <small>, {v.owed[me]} owed</small>}
          </span>
        </div>
        <p role="status">{say}</p>
        {v.phase === 'bet' ? (
          <>
            <div className="bljmq-tray" role="group" aria-label="Add to your bet">
              {countersFor(chips).map((c) => (
                <button
                  key={c.worth}
                  type="button"
                  aria-label={`Add ${c.worth}`}
                  disabled={!betting || amount + c.worth > chips}
                  onClick={(e) => add(c.worth, e.currentTarget)}
                >
                  <Counter art={c.art} worth={c.worth} />
                </button>
              ))}
              <button
                type="button"
                aria-label="Bet everything"
                disabled={!betting || amount === chips}
                onClick={(e) => add(chips, e.currentTarget)}
              >
                <Counter art="fish" />
                <small>All in</small>
              </button>
            </div>
            <div className="bljmq-acts">
              <button
                type="button"
                disabled={!betting || !amount}
                onClick={() => setStake({ round: v.round, amount: 0 })}
              >
                Clear
              </button>
              <button
                type="button"
                className="is-main"
                disabled={!betting || busy || amount < LEAST}
                onClick={() => void send({ type: 'bet', round: v.round, amount })}
              >
                {broke
                  ? 'Sitting out'
                  : mayBet
                    ? amount < LEAST
                      ? `At least ${LEAST}`
                      : `Bet ${amount}`
                    : 'Bet placed'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="bljmq-acts">
              <button
                type="button"
                className="is-main"
                disabled={!h || busy}
                onClick={() => play('hit')}
              >
                Hit
              </button>
              <button
                type="button"
                className="is-main"
                disabled={!h || busy}
                onClick={() => play('stand')}
              >
                Stand
              </button>
            </div>
            <div className="bljmq-acts">
              <button
                type="button"
                disabled={!h || busy || !canDouble(v, me, h)}
                onClick={() => play('double')}
              >
                Double
              </button>
              <button
                type="button"
                disabled={!h || busy || !canSplit(v, me, h)}
                onClick={() => play('split')}
              >
                Split
              </button>
            </div>
          </>
        )}
      </div>
      <Natural v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, ...props }) => {
  const v = tableView as BlackjackView;
  const players = props.players as ScreenPlayer[];
  // Counters on the table still count until the hand is over.
  const has = (id: string) =>
    worth(v, id) +
    (v.phase === 'play' ? v.hands[id]!.reduce((n, h) => n + h.bet, 0) : (v.bets[id] ?? 0));
  const order = [...v.ids].sort((a, b) => has(b) - has(a));
  const slow =
    v.phase === 'bet'
      ? v.ids.filter((id) => owesBet(v, id))
      : v.ids.filter((id) => active(v, id) >= 0);
  return (
    <div
      className="bljmq bljmq-tv"
      style={{ '--wait': `${dealerWait(v)}ms` } as React.CSSProperties}
    >
      <Table v={v} players={players} tv reactions={reactions} />
      <aside>
        <h2>
          Hand {Math.min(v.round + 1, Number(v.options.rounds))}
          <small> of {v.options.rounds}</small>
        </h2>
        <p>
          {v.phase === 'bet' ? 'Bets for ' : ''}
          {slow.length > 2
            ? `${slow.length} players`
            : slow.map((id) => nameOf(players, id)).join(' and ')}
          {v.phase === 'bet' ? '' : ' to play'}
        </p>
        <ol>
          {order.map((id) => (
            <li key={id}>
              <span>{nameOf(players, id)}</span>
              <b key={v.log.length} className="is-late">
                {has(id)}
              </b>
            </li>
          ))}
        </ol>
      </aside>
      <Natural v={v} players={players} tv />
    </div>
  );
};

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => (
  <div className="bljmq bljmq-end">
    <Ledger v={result.reveal as BlackjackView} players={players} me={me ?? undefined} />
  </div>
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <div className="bljmq bljmq-end is-tv">
    <Ledger v={result.reveal as BlackjackView} players={players} />
  </div>
);
