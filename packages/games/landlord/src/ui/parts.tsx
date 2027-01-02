'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { Pip } from '@jackdaw/cards/ui';
import { marks, suit, type Code } from '@jackdaw/cards';
import type { Reaction } from '@jackdaw/engine';
import { Icon, PlayerReaction, Shuffle, Token, type ScreenPlayer } from '@jackdaw/ui';
import { BIG_JOKER, cardAria, cardRank, rankCompact, SMALL_JOKER, type CardCode } from '../cards';
import { describeCombo, type Combo } from '../combos';
import type { LandlordTableView } from '../rules';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Landlord's carved square seal mark. */
export function SealMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="lndrd-mark lndrd-mark--seal"
      aria-label="Landlord"
      role="img"
    >
      <rect x="2" y="2" width="20" height="20" fill="currentColor" />
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        fill="none"
        stroke="var(--ln-seal-ink)"
        strokeWidth="1.6"
      />
      <path
        d="M9 12h6M12 8v8M8.5 8.5h7M8.5 15.5h7"
        stroke="var(--ln-seal-ink)"
        strokeWidth="1.7"
        strokeLinecap="square"
      />
    </svg>
  );
}

/** Farmer's simple plough mark. */
export function PloughMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="lndrd-mark lndrd-mark--plough"
      aria-label="Farmer"
      role="img"
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M5 17h10l3-4M11 17V9M7 9l4-2 5 4M5 19h14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

/** A single silk-colored card face. Tappable in hand when `onClick` is supplied. */
export function CardFace({
  card,
  selected,
  disabled,
  size = 'hand',
  onClick,
  tucked,
}: {
  card: CardCode;
  selected?: boolean;
  disabled?: boolean;
  size?: 'hand' | 'table' | 'mini' | 'kitty';
  onClick?: () => void;
  tucked?: boolean;
}) {
  const isBig = card === BIG_JOKER;
  const isSmall = card === SMALL_JOKER;
  const isJ = isBig || isSmall;
  const s = isJ ? null : suit(card as Code);
  const isRed = isBig || s === 'h' || s === 'd';
  const cls = [
    'lndrd-card',
    `lndrd-card--${size}`,
    isRed ? 'is-red' : 'is-ink',
    isJ ? 'is-joker' : '',
    selected ? 'is-picked' : '',
    tucked ? 'is-tucked' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inner = isJ ? (
    <>
      <span className="lndrd-card__joker" aria-hidden="true">
        JOKER
      </span>
      <span className="lndrd-card__suit is-sky" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="currentColor">
          {isBig ? (
            <circle cx="10" cy="10" r="9" />
          ) : (
            <path d="M13.5 1.7A9 9 0 1 0 18.3 14 7.4 7.4 0 0 1 13.5 1.7Z" />
          )}
        </svg>
      </span>
    </>
  ) : (
    <>
      <b className="lndrd-card__rank" aria-hidden="true">
        {rankCompact(cardRank(card))}
        <small>{marks[s!]}</small>
      </b>
      <span className="lndrd-card__suit" aria-hidden="true">
        <Pip kind={s!} />
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={cls}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={cardAria(card)}
        onClick={onClick}
      >
        {inner}
      </button>
    );
  }
  return (
    <span className={cls} role="img" aria-label={cardAria(card)}>
      {inner}
    </span>
  );
}

/** Tiny row of cards for played combinations, kitty, or the guide sheet. */
export function CardRun({
  cards,
  size = 'table',
  label,
}: {
  cards: readonly CardCode[];
  size?: 'table' | 'mini' | 'kitty';
  label?: string;
}) {
  return (
    <span
      className={`lndrd-run lndrd-run--${size}`}
      style={{ '--count': cards.length } as CSSProperties}
      role="group"
      aria-label={label}
    >
      {cards.map((c, i) => (
        <CardFace key={`${c}-${i}`} card={c} size={size} tucked={i > 0} />
      ))}
    </span>
  );
}

/** A face-down silk card back (used for the hidden kitty during bidding). */
export function CardBack({ size = 'kitty' }: { size?: 'kitty' | 'mini' }) {
  return <span className={`lndrd-back lndrd-back--${size}`} aria-hidden="true" />;
}

/** One estate seat sitting along the handscroll. */
export function EstateSeat({
  v,
  id,
  players,
  me,
  reactions,
  tv,
}: {
  v: LandlordTableView;
  id: string;
  players: ScreenPlayer[];
  me?: string;
  reactions?: Reaction[];
  tv?: boolean;
}) {
  const p = players.find((x) => x.id === id);
  const count = v.counts[id] ?? 0;
  const isTurn = v.phase !== 'over' && v.turn === id;
  const isLandlord = v.landlord === id;
  const isFarmer = v.landlord !== null && v.landlord !== id;
  const score = v.scores[id] ?? 0;
  const bid = v.phase === 'bid' ? [...v.bids].reverse().find((b) => b.by === id) : undefined;
  const action = v.phase === 'play' ? v.trickActions[id] : undefined;

  return (
    <article
      className={`lndrd-estate${isTurn ? ' is-turn' : ''}${isLandlord ? ' is-landlord' : ''}`}
      aria-label={`${nameOf(players, id, me)}, ${count} cards${isLandlord ? ', landlord' : isFarmer ? ', farmer' : ''}, score ${signed(score)}`}
    >
      <div className="lndrd-estate__head">
        <span className="lndrd-estate__token">
          {p && <Token avatar={p.avatar} size={tv ? 48 : 30} away={p.online === false} />}
          <PlayerReaction reactions={reactions} playerId={id} name={p?.name} />
        </span>
        <span className="lndrd-estate__meta">
          <span className="lndrd-estate__name">
            <span>{nameOf(players, id, me)}</span>
            {isLandlord && <SealMark size={tv ? 22 : 15} />}
            {isFarmer && <PloughMark size={tv ? 22 : 15} />}
          </span>
          <span className="lndrd-estate__sub">
            <strong className={count <= 2 && v.phase === 'play' ? 'is-low' : ''}>
              {count} {count === 1 ? 'card' : 'cards'}
            </strong>
            <span>{signed(score)} pts</span>
          </span>
        </span>
      </div>

      {v.phase === 'bid' && bid && (
        <span className="lndrd-estate__note">
          {bid.amount === 0 ? 'Passed' : `Bid ${bid.amount}`}
        </span>
      )}
      {action?.kind === 'pass' && <span className="lndrd-estate__note">Passed</span>}
    </article>
  );
}

/** The 3 kitty cards strip, face-down during bidding and revealed to all once play begins. */
export function KittyStrip({
  v,
  size = 'kitty',
}: {
  v: LandlordTableView;
  size?: 'kitty' | 'mini';
}) {
  return (
    <div className="lndrd-kitty" aria-label="Kitty cards">
      <span className="lndrd-kitty__lbl">Kitty</span>
      <span className="lndrd-kitty__cards">
        {v.phase === 'bid' || v.kitty.length === 0 ? (
          <>
            <CardBack size={size} />
            <CardBack size={size} />
            <CardBack size={size} />
          </>
        ) : (
          v.kitty.map((c) => <CardFace key={c} card={c} size={size} />)
        )}
      </span>
    </div>
  );
}

/** The pack riffles mid-table at every new deal. */
export function Riffle({ v }: { v: LandlordTableView }) {
  return v.phase === 'bid' && v.bids.length === 0 ? (
    <Shuffle key={`${v.handNumber}:${v.redeals}`} on middle card={<CardBack />} />
  ) : null;
}

/** Example rows for the "What can I play?" guide sheet. */
const GUIDE_ROWS: { name: string; note: string; cards: CardCode[] }[] = [
  { name: 'Single', note: 'One card', cards: ['7s'] },
  { name: 'Pair', note: 'Two equal', cards: ['9h', '9c'] },
  { name: 'Triple', note: 'Three equal', cards: ['Js', 'Jh', 'Jd'] },
  { name: 'Triple + 1', note: 'Three + any single', cards: ['8s', '8h', '8d', '3c'] },
  { name: 'Triple + pair', note: 'Three + any pair', cards: ['Qs', 'Qh', 'Qd', '4c', '4s'] },
  { name: 'Straight', note: '5+ in a row (no 2 or jokers)', cards: ['5c', '6d', '7h', '8s', '9c'] },
  { name: 'Pair straight', note: '3+ pairs in a row', cards: ['3c', '3d', '4h', '4s', '5c', '5d'] },
  {
    name: 'Airplane',
    note: '2+ triples in a row (+ singles or pairs)',
    cards: ['6c', '6d', '6h', '7s', '7c', '7d'],
  },
  {
    name: 'Four + 2',
    note: 'Four + 2 singles or 2 pairs',
    cards: ['Tc', 'Td', 'Th', 'Ts', '3c', '5d'],
  },
  {
    name: 'Bomb',
    note: 'Four equal. Beats all else and doubles the stake',
    cards: ['Kc', 'Kd', 'Kh', 'Ks'],
  },
  {
    name: 'Rocket',
    note: 'Both jokers. Beats everything and doubles the stake',
    cards: [SMALL_JOKER, BIG_JOKER],
  },
];

export function ComboGuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className="lndrd-sheet-wrap"
      aria-label="What can I play?"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lndrd-sheet">
        <header className="lndrd-sheet__head">
          <h2>What can I play?</h2>
          <button
            type="button"
            className="lndrd-icon-btn"
            onClick={onClose}
            aria-label="Close guide"
          >
            <Icon.close size={20} />
          </button>
        </header>
        <p className="lndrd-sheet__intro">
          Suits never matter. Rank order: <strong>3 4 5 6 7 8 9 10 J Q K A 2</strong>, then Small
          Joker, Big Joker. Match the count and shape to beat the last play, or drop a bomb or
          rocket.
        </p>
        <ul className="lndrd-guide">
          {GUIDE_ROWS.map((row) => (
            <li key={row.name} className="lndrd-guide__row">
              <div className="lndrd-guide__text">
                <strong>{row.name}</strong>
                <span>{row.note}</span>
              </div>
              <CardRun cards={row.cards} size="mini" label={row.name} />
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

/** Short label for the current trick sitting in the center of the table. */
export function comboTag(combo: Combo): string {
  return describeCombo(combo);
}
