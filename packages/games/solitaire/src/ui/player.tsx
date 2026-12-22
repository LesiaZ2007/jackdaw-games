'use client';

import { useEffect, useState } from 'react';
import {
  Plaque,
  PlayerReaction,
  Token,
  useMoment,
  useTheme,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { cardShort, type Card } from '../cards';
import { hintFor, moveFor } from '../hints';
import {
  type Move,
  type SolitaireAction,
  type SolitairePlayerView,
  type SolitaireTableView,
  type Source,
} from '../rules';
import { Cascade, Middle, PlayingCard, StockWaste, Tableau, tintOf } from './pieces';
import './solitaire.css';

/** "Wren", "Wren and Rook", "Wren, Rook and Robin". */
export function names(ids: string[], name: (id: string) => string): string {
  const all = ids.map(name);
  return all.length <= 1 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}

/** One line for the head of the screen. */
export function statusLine(t: SolitaireTableView, me: string | null, name: (id: string) => string) {
  if (t.over) {
    const first = t.winners[0];
    if (!first) return 'Game over';
    const leader = names(t.winners, name);
    if (t.blocked)
      return (
        <>
          Blocked · {leader} · <span className="sol-number">{t.seats[first]!.left}</span> left
        </>
      );
    return me === first ? 'You cleared your deck' : `${leader} cleared the deck`;
  }
  const stuck = t.players.filter((id) => t.seats[id]!.stuck);
  const going = t.players.filter((id) => !t.seats[id]!.stuck);
  if (me && t.seats[me]) {
    if (t.seats[me].stuck) {
      const others = going.filter((id) => id !== me);
      return others.length ? `You’re stuck. Waiting on ${names(others, name)}` : 'You’re stuck';
    }
    if (t.players.length > 1 && stuck.length === t.players.length - 1)
      return 'Everyone else is stuck: your move';
    const { left } = t.seats[me];
    return (
      <>
        <span className="sol-number">{left}</span> {left === 1 ? 'card' : 'cards'} to go
      </>
    );
  }
  if (stuck.length && going.length) return `Waiting on ${names(going, name)}`;
  return 'Everyone’s playing';
}

/** A slim progress track: how much of their deck a player has put up. */
export function Track({ played }: { played: number }) {
  return (
    <span
      className="sol-track"
      style={{ '--p': `${Math.round((played / 52) * 100)}%` } as React.CSSProperties}
      aria-hidden="true"
    >
      <i />
    </span>
  );
}

/** Everyone else (or everyone): token, name, a chit of cards to go, and a progress track. */
export function Rivals({
  t,
  players,
  ids,
  reactions,
}: {
  t: SolitaireTableView;
  players: ScreenPlayer[];
  ids: string[];
  reactions?: Parameters<typeof PlayerReaction>[0]['reactions'];
}) {
  const leader = Math.min(...t.players.map((id) => t.seats[id]!.left));
  // The leader first; ties keep table order.
  const ordered = [...ids].sort((a, b) => t.seats[a]!.left - t.seats[b]!.left);
  return (
    <ul className="sol-rivals">
      {ordered.map((id) => {
        const p = players.find((x) => x.id === id);
        const s = t.seats[id]!;
        return (
          <li
            key={id}
            className={[
              'sol-rival',
              s.stuck && 'sol-rival--stuck',
              s.left === leader && t.players.length > 1 && 'sol-rival--lead',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className="sol-rival__token">
              {p && <Token avatar={p.avatar} away={!p.online} size={30} />}
              {reactions && <PlayerReaction reactions={reactions} playerId={id} />}
            </span>
            <span className="sol-rival__name" title={p?.name ?? 'Someone'}>
              {p?.name ?? 'Someone'}
            </span>
            <span className="sol-chit">
              {s.left}
              <span className="sol-sr">{s.stuck ? ' cards left, stuck' : ' cards to go'}</span>
            </span>
            <Track played={s.played} />
          </li>
        );
      })}
    </ul>
  );
}

/** What this player pulled when everyone was stuck, for the banner. */
function pullLine(t: SolitaireTableView, me: string | null, name: (id: string) => string) {
  if (!t.pull) return null;
  const mine = me ? t.pull.cards[me] : undefined;
  if (mine) return { title: 'Everyone was stuck', detail: 'You pulled', card: mine };
  if (me && mine === null)
    return { title: 'Everyone was stuck', detail: 'You had nothing left to pull', card: null };
  const any = Object.entries(t.pull.cards).filter(([, c]) => c);
  return {
    title: 'Everyone pulls a card',
    detail: any.map(([id, c]) => `${name(id)} ${cardShort(c!)}`).join(' · '),
    card: null,
  };
}

/** The banner when everyone pulls: who pulled what, gone after a few seconds or a tap. */
export function PullBanner({
  t,
  me,
  name,
  big,
}: {
  t: SolitaireTableView;
  me: string | null;
  name: (id: string) => string;
  big?: boolean;
}) {
  const [fresh, dismiss] = useMoment(t.pulls);
  useEffect(() => {
    if (fresh === null) return;
    const timer = setTimeout(dismiss, 3000);
    return () => clearTimeout(timer);
  }, [fresh, dismiss]);
  const line = fresh !== null ? pullLine(t, me, name) : null;
  if (!line) return null;
  return (
    <button
      type="button"
      className={['sol-banner', big && 'sol-banner--tv'].filter(Boolean).join(' ')}
      onClick={dismiss}
    >
      <span>
        <b className="jd-display">{line.title}</b>
        <span>{line.detail}</span>
      </span>
      {line.card && <PlayingCard card={line.card} />}
    </button>
  );
}

/**
 * Solitaire on a phone: the shared middle and seven columns, with your stock and waste in reach. Tap a card to play it: up to the middle if it goes,
 * otherwise onto a column. Hint points at a move.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, sendAction, reactions, ...props }) => {
  const look = useTheme();
  const v = view as SolitairePlayerView;
  const players = props.players as ScreenPlayer[];
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const seat = v.seats[v.me]!;
  const back = tintOf(players, v.me);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<Move | 'stock' | null>(null);
  const [bump, setBump] = useState<Card | null>(null);

  // A hint lasts a moment, or until the next move.
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(null), 2600);
    return () => clearTimeout(timer);
  }, [hint]);
  useEffect(() => {
    if (!bump) return;
    const timer = setTimeout(() => setBump(null), 420);
    return () => clearTimeout(timer);
  }, [bump]);

  const send = async (a: SolitaireAction) => {
    if (busy || v.over) return;
    setBusy(true);
    setHint(null);
    try {
      await sendAction(a);
    } finally {
      setBusy(false);
    }
  };
  const tap = (from: Source, card: Card) => {
    const m = moveFor(seat, v.foundations, from, card);
    if (m) void send(m);
    else setBump(card);
  };

  const marked = hint === 'stock' ? 'stock' : (hint?.card ?? null);
  const others = v.players.filter((id) => id !== v.me);
  // Everything up: the finished piles do the cascade where the columns were.
  const cleared = v.over && seat.left === 0;

  return (
    <div className="sol sol--phone" data-look={look}>
      <div className="sol-play">
        <header className="sol__head">
          <h2 className="jd-display">{statusLine(v, v.me, name)}</h2>
        </header>

        <Middle
          foundations={v.foundations}
          players={players}
          landed={v.last}
          hint={hint !== null && hint !== 'stock' && hint.type === 'up'}
          seats={v.players.length}
        />

        {/* On a phone the side column dissolves into the stack; on a laptop it is the right column. */}
        <div className="sol-side">
          <div className="sol-deal">
            <StockWaste
              seat={seat}
              back={back}
              onDraw={() => void send({ type: 'draw' })}
              onWaste={(card) => tap('waste', card)}
              marked={marked}
              bump={bump}
            />
            <Plaque
              small
              className="sol-hint"
              onClick={() => setHint(hintFor(seat, v))}
              disabled={v.over || seat.stuck}
            >
              Hint
            </Plaque>
          </div>
          {others.length > 0 && (
            <Rivals t={v} players={players} ids={others} reactions={reactions} />
          )}
        </div>

        <div className="sol-stage">
          {cleared ? (
            <Cascade foundations={v.foundations} players={players} />
          ) : (
            <Tableau seat={seat} back={back} onCard={tap} marked={marked} bump={bump} />
          )}
        </div>
      </div>

      <PullBanner t={v} me={v.me} name={name} />
    </div>
  );
};
