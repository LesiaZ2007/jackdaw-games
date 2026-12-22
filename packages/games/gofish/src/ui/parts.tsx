'use client';

import { face, label, marks, suit, type Code } from '@jackdaw/cards';
import { Pip } from '@jackdaw/cards/ui';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import type { CSSProperties } from 'react';
import { FISH_BY_RANK, fishImage, rankFace, rankPlural } from '../fish';
import type { AskEvent, GoFishTableView } from '../rules';
import type { Rank } from '../types';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/**
 * Plain playing card matching the house look (corner rank + one big suit),
 * with a small muted gyotaku fish mark.
 */
export function CardFace({
  card,
  selected,
  disabled,
  onClick,
  ariaLabel,
  i = 0,
}: {
  card: Code;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  i?: number;
}) {
  const rank = card[0] as Rank;
  const s = suit(card);
  const isRed = s === 'h' || s === 'd';
  const fish = FISH_BY_RANK[rank];
  const content = (
    <>
      <b aria-hidden="true">
        {face(card)}
        <small>{marks[s]}</small>
      </b>
      <img
        className="gfsh-card__fish"
        src={fishImage(rank)}
        alt=""
        draggable={false}
        aria-hidden="true"
      />
      <span className="gfsh-card__pip" aria-hidden="true">
        <Pip kind={s} />
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`gfsh-card${isRed ? ' is-red' : ''}${selected ? ' is-picked' : ''}`}
        style={{ '--i': i } as CSSProperties}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={ariaLabel ?? `${label(card)}, ${fish.name}`}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }
  return (
    <span
      className={`gfsh-card${isRed ? ' is-red' : ''}`}
      style={{ '--i': i } as CSSProperties}
      role="img"
      aria-label={`${label(card)}, ${fish.name}`}
    >
      {content}
    </span>
  );
}

/** A finished book: the fish species printed in indigo ink with a tiny square red seal. */
export function BookStamp({ rank, size = 'sm' }: { rank: Rank; size?: 'sm' | 'md' | 'lg' }) {
  const fish = FISH_BY_RANK[rank];
  return (
    <span
      className={`gfsh-book gfsh-book--${size}`}
      title={`${fish.name} (${rankPlural(rank)})`}
      role="img"
      aria-label={`Book of ${fish.name} (${rankPlural(rank)})`}
    >
      <img src={fishImage(rank)} alt="" draggable={false} />
      <b className="gfsh-book__rank" aria-hidden="true">
        {rankFace(rank)}
      </b>
      <i className="gfsh-book__seal" aria-hidden="true" />
    </span>
  );
}

/** Human-readable summary line for a public ask event. */
export function askSummary(e: AskEvent, players: ScreenPlayer[], me?: string): string {
  const asker = nameOf(players, e.asker, me);
  const target = nameOf(players, e.target, me);
  const want = rankPlural(e.rank);
  const fish = FISH_BY_RANK[e.rank].name;
  if (e.booksMade.length > 0) {
    const made = FISH_BY_RANK[e.booksMade[0]!].name;
    return `${asker} printed ${made} (${rankPlural(e.booksMade[0]!)})!`;
  }
  if (e.got > 0) {
    return `${target} gave ${asker} ${e.got} ${want} (${fish})`;
  }
  if (e.fishedMatch) {
    return `${asker} hooked a ${fish} (${want}) from the pond!`;
  }
  if (e.fished) {
    return `${asker} asked ${target} for ${want} — Go fish!`;
  }
  return `${asker} asked ${target} for ${want} — pond empty`;
}

/** Compact opponent seat button (or display tile on TV/Watch). */
export function SeatCard({
  v,
  id,
  players,
  selected,
  selectable,
  onSelect,
  reactions,
  tv,
}: {
  v: GoFishTableView;
  id: string;
  players: ScreenPlayer[];
  selected?: boolean;
  selectable?: boolean;
  onSelect?: () => void;
  reactions?: Reaction[];
  tv?: boolean;
}) {
  const p = players.find((x) => x.id === id);
  const count = v.counts[id] ?? 0;
  const books = v.books[id] ?? [];
  const isTurn = !v.over && v.turn === id;
  const lastHit =
    v.lastEvent && v.lastEvent.target === id && v.lastEvent.got > 0 ? v.lastEvent.seq : 0;
  const lastAsk = v.lastEvent && v.lastEvent.asker === id ? v.lastEvent.seq : 0;

  const inner = (
    <>
      <span className="gfsh-seat__top">
        <span className="gfsh-seat__who">
          {p && <Token avatar={p.avatar} size={tv ? 48 : 28} away={p.online === false} />}
          <PlayerReaction reactions={reactions} playerId={id} name={p?.name} />
        </span>
        <span className="gfsh-seat__meta">
          <span className="gfsh-seat__name">{p?.name ?? 'Someone'}</span>
          <span className="gfsh-seat__counts">
            <b>{count}</b> {count === 1 ? 'card' : 'cards'}
          </span>
        </span>
      </span>
      <span className="gfsh-seat__books" aria-label={`${books.length} books`}>
        {books.length > 0 ? (
          books.map((r) => <BookStamp key={r} rank={r} size={tv ? 'md' : 'sm'} />)
        ) : (
          <span className="gfsh-seat__nobooks">No books</span>
        )}
      </span>
      {lastHit > 0 && (
        <span key={`hit-${lastHit}`} className="gfsh-seat__burst" aria-hidden="true">
          −{v.lastEvent!.got}
        </span>
      )}
    </>
  );

  const cls = `gfsh-seat${isTurn ? ' is-turn' : ''}${selected ? ' is-picked' : ''}${count === 0 ? ' is-out' : ''}${lastAsk > 0 ? ' is-asking' : ''}`;

  if (onSelect) {
    return (
      <button
        type="button"
        className={cls}
        disabled={!selectable || count === 0}
        aria-pressed={selected}
        aria-label={`${p?.name ?? 'Player'}, ${count} cards, ${books.length} books${isTurn ? ', their turn' : ''}`}
        onClick={onSelect}
      >
        {inner}
      </button>
    );
  }
  return (
    <article
      className={cls}
      aria-label={`${p?.name ?? 'Player'}, ${count} cards, ${books.length} books`}
    >
      {inner}
    </article>
  );
}

/** The pond in the center of the table, showing remaining cards and playing a splash on Go fish. */
export function Pond({
  count,
  lastEvent,
  tv,
}: {
  count: number;
  lastEvent: AskEvent | null;
  tv?: boolean;
}) {
  const splashKey = lastEvent?.fished ? lastEvent.seq : 0;
  const transferKey = lastEvent && lastEvent.got > 0 ? lastEvent.seq : 0;
  return (
    <div className={`gfsh-pond${tv ? ' gfsh-pond--tv' : ''}${count === 0 ? ' is-dry' : ''}`}>
      <div className="gfsh-pond__water" aria-label={`${count} cards left in the pond`}>
        <span className="gfsh-pond__ring" aria-hidden="true" />
        <span className="gfsh-pond__stack" aria-hidden="true">
          {count > 0 && <span className="gfsh-back" />}
          {count > 1 && <span className="gfsh-back is-under" />}
        </span>
        {splashKey > 0 && (
          <span key={`splash-${splashKey}`} className="gfsh-splash" aria-hidden="true">
            <i />
            <i />
          </span>
        )}
        {transferKey > 0 && (
          <span key={`pass-${transferKey}`} className="gfsh-transfer" aria-hidden="true">
            +{lastEvent!.got} {rankFace(lastEvent!.rank)}
          </span>
        )}
      </div>
      <span className="gfsh-pond__label">
        <strong>{count}</strong> {count === 1 ? 'card' : 'cards'} in pond
      </span>
    </div>
  );
}
