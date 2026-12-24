'use client';

import type { CSSProperties, ReactNode } from 'react';
import { face, label, suit, type Code } from '..';
import './french.css';

/** Where the suit marks sit on a number card, in percent of the card. */
const L = 35;
const R = 65;
const both = (...ys: number[]) => ys.flatMap((y) => [[L, y] as const, [R, y] as const]);
const mid = (...ys: number[]) => ys.map((y) => [50, y] as const);
const SPOTS: Record<string, (readonly [number, number])[]> = {
  A: mid(50),
  2: mid(20, 80),
  3: mid(20, 50, 80),
  4: both(20, 80),
  5: [...both(20, 80), ...mid(50)],
  6: both(20, 50, 80),
  7: [...both(20, 50, 80), ...mid(35)],
  8: [...both(20, 50, 80), ...mid(35, 65)],
  9: [...both(17, 39, 61, 83), ...mid(50)],
  10: [...both(17, 39, 61, 83), ...mid(28, 72)],
};

/**
 * A French playing card of the 18th century, `--card` wide: woodcut courts of the Paris pattern
 * and the same deck's suit marks. `small` keeps it readable at the size of a thumbnail.
 *
 * `deal` names the card for `useDeal`, which moves it.
 */
export function FrenchCard({
  card,
  small,
  deal,
  wait,
  turn,
  owner,
  picture,
}: {
  /** Left out for a card lying face down. */
  card?: Code;
  small?: boolean;
  deal?: string;
  /** Milliseconds before it leaves the pack. */
  wait?: number;
  /** It was already lying there face down, so it only turns over. */
  turn?: boolean;
  /** Whose it is, so a card moved between two of their hands glides across. */
  owner?: string;
  /** Another deck's art, in place of the courts and suit marks. */
  picture?: ReactNode;
}) {
  const f = card && face(card);
  const s = card && suit(card);
  const court = card ? 'KQJ'.indexOf(card[0]!) : -1;
  const index = (
    <b>
      {f}
      <i />
    </b>
  );
  return (
    <span
      className={`fcd${small ? ' is-small' : ''}`}
      data-suit={s}
      data-ten={f === '10' || undefined}
      data-deal={deal}
      data-wait={wait}
      data-turn={turn || undefined}
      data-same={owner && card ? `${owner}:${card}` : undefined}
      role="img"
      aria-label={card ? label(card) : 'Face down'}
    >
      <span className="fcd__turn" aria-hidden="true">
        {card && (
          <span className="fcd__face">
            {picture ? (
              picture
            ) : court >= 0 ? (
              <span
                className="fcd__court"
                style={{
                  backgroundPosition: `${('hsdc'.indexOf(s!) / 3) * 100}% ${(court / 2) * 100}%`,
                }}
              />
            ) : small ? (
              <i className="fcd__one" />
            ) : (
              SPOTS[f!]!.map(([x, y]) => (
                <i
                  key={`${x}-${y}`}
                  className={f === 'A' ? 'is-ace' : y > 50 ? 'is-down' : undefined}
                  style={{ left: `${x}%`, top: `${y}%` }}
                />
              ))
            )}
            {index}
            {!small && (picture || court < 0) && index}
          </span>
        )}
        <span className="fcd__back" />
      </span>
    </span>
  );
}

/** A squared-up pack of cards lying on the table. */
export function Pack({ kind, high = 6 }: { kind: 'shoe' | 'discard'; high?: number }) {
  return (
    <span
      className="fcd-pack"
      data-shoe={kind === 'shoe' || undefined}
      data-discard={kind === 'discard' || undefined}
      style={{ '--high': high } as CSSProperties}
      aria-hidden="true"
    >
      <span className="fcd__back" />
    </span>
  );
}
