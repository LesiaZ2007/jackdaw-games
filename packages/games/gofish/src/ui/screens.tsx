'use client';

import { useState } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { FISH_BY_RANK, rankPlural } from '../fish';
import {
  TOTAL_BOOKS,
  type GoFishAction,
  type GoFishPlayerView,
  type GoFishReveal,
  type GoFishTableView,
} from '../rules';
import type { Rank } from '../types';
import { askSummary, BookStamp, CardFace, nameOf, Pond, SeatCard } from './parts';
import './gofish.css';

function BookMoment({
  v,
  players,
  me,
  tv,
}: {
  v: GoFishTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const total = Object.values(v.books).reduce((n, list) => n + list.length, 0);
  const [fresh, dismiss] = useMoment(total);
  const e = fresh && v.lastEvent?.booksMade.length ? v.lastEvent : null;
  if (!e) return null;
  const r = e.booksMade[0]!;
  const fish = FISH_BY_RANK[r];
  const mine = me && e.asker === me;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={mine ? 'win' : 'reveal'}
      title={`${fish.name} printed!`}
      detail={`${nameOf(players, e.asker, me)} completed the ${rankPlural(r)}`}
      avatar={players.find((p) => p.id === e.asker)?.avatar}
      ms={2200}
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
  const v = view as GoFishPlayerView;
  const players = props.players as ScreenPlayer[];
  const others = v.ids.filter((id) => id !== me);
  const myTurn = !v.over && v.turn === me;
  const activeTargets = others.filter((id) => (v.counts[id] ?? 0) > 0);
  const myBooks = v.books[me] ?? [];
  const totalBooks = Object.values(v.books).reduce((n, list) => n + list.length, 0);

  const [pickedRank, setPickedRank] = useState<Rank | null>(null);
  const [pickedTarget, setPickedTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Clear stale selections if rank is no longer in hand or target is no longer valid.
  const validRank =
    pickedRank && v.hand.some((c) => (c[0] as Rank) === pickedRank) ? pickedRank : null;
  const validTarget =
    pickedTarget && activeTargets.includes(pickedTarget)
      ? pickedTarget
      : activeTargets.length === 1
        ? activeTargets[0]!
        : null;

  const ask = async () => {
    if (!myTurn || !validRank || !validTarget || busy) return;
    setBusy(true);
    const action: GoFishAction = {
      type: 'ask',
      turnSeq: v.turnSeq,
      target: validTarget,
      rank: validRank,
    };
    const ok = await sendAction(action);
    if (ok) {
      setPickedRank(null);
      setPickedTarget(null);
    }
    setBusy(false);
  };

  const recentLog = v.log.slice(-3).reverse();
  const statusLine = v.over
    ? 'All 13 books printed.'
    : v.lastEvent
      ? askSummary(v.lastEvent, players, me)
      : myTurn
        ? 'Your turn — tap a card and a player.'
        : `Waiting for ${nameOf(players, v.turn, me)}.`;

  const actionLabel = !myTurn
    ? `Waiting for ${nameOf(players, v.turn, me)}`
    : validRank && validTarget
      ? `Ask ${nameOf(players, validTarget)} for ${rankPlural(validRank)}`
      : validRank
        ? 'Pick a player to ask'
        : validTarget
          ? 'Pick a card in your hand'
          : 'Pick a card & player';

  return (
    <div className="gfsh gfsh--play">
      <header className="gfsh-head">
        <span className="gfsh-head__books">
          <strong>{totalBooks}</strong>/{TOTAL_BOOKS} books
        </span>
        <span className="gfsh-head__status" role="status">
          {statusLine}
        </span>
      </header>

      <section className="gfsh-stage" aria-label="The table">
        <div
          className="gfsh-seats"
          data-count={others.length}
          role="group"
          aria-label="Other players"
        >
          {others.map((id) => (
            <SeatCard
              key={id}
              v={v}
              id={id}
              players={players}
              reactions={reactions}
              selected={myTurn && validTarget === id}
              selectable={myTurn}
              onSelect={() => setPickedTarget(id)}
            />
          ))}
        </div>

        <div className="gfsh-center">
          <Pond count={v.pondCount} lastEvent={v.lastEvent} />
          {recentLog.length > 0 && (
            <ol className="gfsh-log" aria-label="Recent asks">
              {recentLog.map((e) => (
                <li key={e.seq} className={e.got > 0 ? 'is-hit' : e.fishedMatch ? 'is-hook' : ''}>
                  {askSummary(e, players, me)}
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <section className="gfsh-dock" aria-label="Your hand">
        {myBooks.length > 0 && (
          <div className="gfsh-mybooks" aria-label={`Your ${myBooks.length} books`}>
            {myBooks.map((r) => (
              <BookStamp key={r} rank={r} size="sm" />
            ))}
          </div>
        )}

        <div className="gfsh-hand" role="group" aria-label="Your cards">
          {v.hand.length > 0 ? (
            v.hand.map((c, i) => {
              const r = c[0] as Rank;
              return (
                <CardFace
                  key={c}
                  card={c}
                  i={i}
                  selected={myTurn && validRank === r}
                  disabled={!myTurn || busy}
                  onClick={() => setPickedRank((prev) => (prev === r ? null : r))}
                />
              );
            })
          ) : (
            <p className="gfsh-empty">{v.pondCount === 0 ? 'Out of cards.' : 'No cards.'}</p>
          )}
        </div>

        <button
          type="button"
          className={`gfsh-ask${myTurn && validRank && validTarget ? ' is-ready' : ''}`}
          disabled={!myTurn || !validRank || !validTarget || busy}
          onClick={() => void ask()}
        >
          {actionLabel}
        </button>
      </section>

      <BookMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, ...props }) => {
  const v = tableView as GoFishTableView;
  const players = props.players as ScreenPlayer[];
  const totalBooks = Object.values(v.books).reduce((n, list) => n + list.length, 0);
  const recentLog = v.log.slice(-6).reverse();

  return (
    <div className="gfsh gfsh-tv">
      <div className="gfsh-tv__main">
        <div className="gfsh-tv__banner" role="status">
          {v.lastEvent ? askSummary(v.lastEvent, players) : `${nameOf(players, v.turn)} starts!`}
        </div>

        <div className="gfsh-tv__seats" data-count={v.ids.length}>
          {v.ids.map((id) => (
            <SeatCard key={id} v={v} id={id} players={players} reactions={reactions} tv />
          ))}
        </div>

        <Pond count={v.pondCount} lastEvent={v.lastEvent} tv />
      </div>

      <aside className="gfsh-tv__side">
        <h2>
          Books <strong>{totalBooks}</strong>
          <small> / {TOTAL_BOOKS}</small>
        </h2>
        <p>{v.over ? 'All prints done' : `${nameOf(players, v.turn)} to ask`}</p>
        <ol className="gfsh-tv__log" aria-label="Ask log">
          {recentLog.map((e) => (
            <li key={e.seq} className={e.got > 0 ? 'is-hit' : e.fishedMatch ? 'is-hook' : ''}>
              {askSummary(e, players)}
            </li>
          ))}
        </ol>
      </aside>

      <BookMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
}) => {
  const v = tableView as GoFishTableView;
  const ps = players as ScreenPlayer[];
  const totalBooks = Object.values(v.books).reduce((n, list) => n + list.length, 0);
  const recentLog = v.log.slice(-3).reverse();

  return (
    <div className="gfsh gfsh-watch">
      <header className="gfsh-head">
        <span className="gfsh-head__books">
          <strong>{totalBooks}</strong>/{TOTAL_BOOKS} books
        </span>
        <span className="gfsh-head__status">
          {v.lastEvent ? askSummary(v.lastEvent, ps) : `${nameOf(ps, v.turn)} to ask`}
        </span>
      </header>
      <section className="gfsh-stage">
        <div className="gfsh-seats" data-count={v.ids.length}>
          {v.ids.map((id) => (
            <SeatCard key={id} v={v} id={id} players={ps} reactions={reactions} />
          ))}
        </div>
        <div className="gfsh-center">
          <Pond count={v.pondCount} lastEvent={v.lastEvent} />
          {recentLog.length > 0 && (
            <ol className="gfsh-log">
              {recentLog.map((e) => (
                <li key={e.seq}>{askSummary(e, ps)}</li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
};

function BooksGallery({
  rv,
  players,
  tv,
}: {
  rv: GoFishReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const order = [...rv.ids].sort((a, b) => (rv.books[b]?.length ?? 0) - (rv.books[a]?.length ?? 0));
  return (
    <div className={`gfsh gfsh-reveal${tv ? ' gfsh-reveal--tv' : ''}`}>
      {order.map((id) => {
        const p = players.find((x) => x.id === id);
        const books = rv.books[id] ?? [];
        return (
          <section key={id} className="gfsh-reveal__row">
            <header>
              {p && <Token avatar={p.avatar} size={tv ? 44 : 26} />}
              <b>{p?.name ?? 'Someone'}</b>
              <span>
                {books.length} {books.length === 1 ? 'book' : 'books'}
              </span>
            </header>
            <div className="gfsh-reveal__prints">
              {books.length > 0 ? (
                books.map((r) => <BookStamp key={r} rank={r} size={tv ? 'lg' : 'md'} />)
              ) : (
                <span className="gfsh-seat__nobooks">No books printed</span>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <BooksGallery rv={result.reveal as GoFishReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <BooksGallery rv={result.reveal as GoFishReveal} players={players} tv />
);
