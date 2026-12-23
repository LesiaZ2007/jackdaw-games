'use client';

import { face, label, marks, ranks, suit, type Code } from '@jackdaw/cards';
import { Pip } from '@jackdaw/cards/ui';
import type { Reaction } from '@jackdaw/engine';
import { useState } from 'react';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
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
  follows,
}: {
  card: Code;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  /** Tucked behind the card before it, which has the same rank. */
  follows?: boolean;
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
        className={`gfsh-card${follows ? ' is-tucked' : ''}${isRed ? ' is-red' : ''}${selected ? ' is-picked' : ''}`}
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
      role="img"
      aria-label={`${label(card)}, ${fish.name}`}
    >
      {content}
    </span>
  );
}

const few = ['no', 'one', 'two', 'three'];

/** Human-readable summary line for a public ask event. */
export function askSummary(e: AskEvent, players: ScreenPlayer[], me?: string): string {
  const asker = nameOf(players, e.asker, me);
  const target = e.target === me ? 'you' : nameOf(players, e.target);
  const want = rankPlural(e.rank);
  // What was asked matters to everyone, so a book is added to it rather than replacing it.
  const printed = e.booksMade.length
    ? ` ${e.booksMade.map((r) => FISH_BY_RANK[r].name).join(' and ')} printed!`
    : '';
  if (e.got > 0)
    return `${asker} took ${few[e.got]} ${e.got === 1 ? rankFace(e.rank) : want} from ${target}${printed && `.${printed}`}`;
  if (e.fishedMatch)
    return `${asker} fished up ${want === '8s' || want === 'As' ? 'an' : 'a'} ${rankFace(e.rank)}!${printed}`;
  if (e.fished) return `${asker} asked ${target} for ${want}. Go fish!${printed}`;
  return `${asker} asked ${target} for ${want}. The pond is empty.${printed}`;
}

/** The table without its latest ask if that had already happened when this screen opened. */
export function useLiveTable<V extends GoFishTableView>(v: V): V {
  const [opened] = useState(v.lastEvent?.seq);
  return opened !== undefined && v.lastEvent?.seq === opened ? { ...v, lastEvent: null } : v;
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
            {count} {count === 1 ? 'card' : 'cards'}
            {books.length > 0 && (
              <b>
                {books.length}
                <span> {books.length === 1 ? 'book' : 'books'}</span>
              </b>
            )}
          </span>
        </span>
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

/** Water in the corner of the sheet: the cards still to fish, with a splash on "Go fish". */
function Pond({ count, lastEvent }: { count: number; lastEvent: AskEvent | null }) {
  const splash = lastEvent?.fished ? lastEvent.seq : 0;
  return (
    <li
      className={`gfsh-pond${count === 0 ? ' is-dry' : ''}`}
      aria-label={`${count} cards in the pond`}
    >
      {count > 0 && (
        <span className="gfsh-pond__stack" aria-hidden="true">
          <i className="gfsh-back" />
          {count > 1 && <i className="gfsh-back" />}
        </span>
      )}
      <span className="gfsh-pond__label" aria-hidden="true">
        <strong>{count}</strong> in the pond
      </span>
      {splash > 0 && (
        <span key={splash} className="gfsh-splash" aria-hidden="true">
          <i />
          <i />
        </span>
      )}
    </li>
  );
}

/**
 * The table is one sheet of paper with a place for every fish. Each finished book prints its fish
 * in full ink, sealed in red and marked with whoever made it.
 */
export function PrintSheet({
  v,
  players,
  asking,
  tv,
}: {
  /** The table, or the finished game (which has no pond). */
  v: Pick<GoFishTableView, 'ids' | 'books'> &
    Partial<Pick<GoFishTableView, 'pondCount' | 'lastEvent'>>;
  players: ScreenPlayer[];
  /** The rank picked in this player's hand, shown a little darker on the sheet. */
  asking?: Rank | null;
  tv?: boolean;
}) {
  const fresh = v.lastEvent?.booksMade ?? [];
  return (
    <ul className="gfsh-sheet" aria-label="Fish printed so far">
      {ranks.map((r) => {
        const owner = v.ids.find((id) => v.books[id]?.includes(r));
        const p = players.find((x) => x.id === owner);
        const fish = FISH_BY_RANK[r].name;
        return (
          <li
            key={r}
            className={`gfsh-plot${owner ? ' is-printed' : ''}${asking === r ? ' is-asking' : ''}${fresh.includes(r) ? ' is-fresh' : ''}`}
            aria-label={
              owner
                ? `${fish}, ${rankPlural(r)}: ${p?.name ?? 'Someone'}`
                : `${fish}, ${rankPlural(r)}: not printed yet`
            }
          >
            <img src={fishImage(r)} alt="" draggable={false} />
            <b aria-hidden="true">{rankFace(r)}</b>
            {p && <Token avatar={p.avatar} size={tv ? 44 : 24} />}
          </li>
        );
      })}
      {v.pondCount !== undefined && <Pond count={v.pondCount} lastEvent={v.lastEvent ?? null} />}
    </ul>
  );
}
