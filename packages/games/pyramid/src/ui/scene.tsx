'use client';

import { useId } from 'react';
import { face, label, marks, suit, type Code } from '@jackdaw/cards';
import { Pip } from '@jackdaw/cards/ui';
import { bitsIn, isFree, PYRAMID_CARDS, SPOTS } from '../board';

/** Plain playing card face matching the house look (corner rank + one big suit). */
export function CardFace({ card }: { card: Code }) {
  const s = suit(card);
  const red = s === 'h' || s === 'd';
  return (
    <span className={`pyrmd-face${red ? ' is-red' : ''}`} aria-hidden="true">
      <b>
        {face(card)}
        <small>{marks[s]}</small>
      </b>
      <span className="pyrmd-face__pip">
        <Pip kind={s} />
      </span>
    </span>
  );
}

/** Card back glazed with the faience lotus tile. */
export function CardBack({ labelText = 'Stock card' }: { labelText?: string }) {
  return <span className="pyrmd-back" role="img" aria-label={labelText} />;
}

export const cardAria = (card: Code, extra = ''): string =>
  extra ? `${label(card)}, ${extra}` : label(card);

/** Mini 7-row pyramid diagram for TV, Watch, and end-of-game Reveal. */
export function MiniPyramid({ gone }: { gone: number }) {
  const glaze = useId();
  const stepY = 0.92;
  const cardW = 0.88;
  const cardH = 1.24;
  return (
    <svg
      className="pyrmd-mini"
      viewBox={`0 0 7 ${6 * stepY + cardH}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${PYRAMID_CARDS - bitsIn(gone)} cards left`}
    >
      <defs>
        <pattern id={glaze} width="2" height="2" patternUnits="userSpaceOnUse">
          <image href="/games/pyramid/tile.webp" width="2" height="2" />
        </pattern>
      </defs>
      {SPOTS.map(({ row, x }, i) => (
        <rect
          key={i}
          className="pyrmd-mini__tile"
          x={x}
          y={row * stepY}
          width="1"
          height={cardH}
          fill={`url(#${glaze})`}
        />
      ))}
      {SPOTS.map(({ row, x }, i) => {
        const y = row * stepY;
        const removed = Boolean(gone & (1 << i));
        const free = isFree(gone, i);
        return (
          <rect
            key={i}
            className={removed ? 'is-gone' : free ? 'is-free' : ''}
            x={x + (1 - cardW) / 2}
            y={y}
            width={cardW}
            height={cardH}
            rx="0.08"
          />
        );
      })}
    </svg>
  );
}
