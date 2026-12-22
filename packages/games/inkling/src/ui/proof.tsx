'use client';

import type { CSSProperties } from 'react';
import type { Mark } from '../marks';
import type { Guess } from '../rules';

const SAY: Record<Mark, string> = {
  right: 'right place',
  near: 'in the word, wrong place',
  miss: 'not in the word',
};

/**
 * The proof sheet. Each guess is a printed line: a right letter is a solid blue block with the
 * letter cut out of it, a near one a block only half inked, a miss just the ghost of the type.
 * The line being typed is loose metal type. The newest line is inked by a roller, letter by letter.
 */
export function Proof({
  letters,
  tries,
  guesses,
  typed,
  shake,
  fresh,
  over,
}: {
  letters: number;
  tries: number;
  guesses: Guess[];
  /** What's been typed on the next line; undefined when the sheet is closed. */
  typed?: string;
  shake?: boolean;
  /** The line to ink with the roller, once. */
  fresh?: number | null;
  /** The word was found on the last line. */
  over?: boolean;
}) {
  return (
    <div
      className={`ikl-proof${over ? ' is-found' : ''}`}
      style={{ '--n': letters, '--rows': tries } as CSSProperties}
      role="img"
      aria-label={
        guesses.length
          ? guesses
              .map((g) =>
                [...g.word].map((c, i) => `${c.toUpperCase()} ${SAY[g.marks[i]!]}`).join(', '),
              )
              .join('. ')
          : 'No guesses yet'
      }
    >
      <Register />
      {Array.from({ length: tries }, (_, r) => {
        const g = guesses[r];
        const live = typed !== undefined && r === guesses.length;
        return (
          <div
            key={r}
            className={`ikl-line${g ? ' is-printed' : ''}${live ? ' is-live' : ''}${live && shake ? ' is-refused' : ''}${fresh === r ? ' is-fresh' : ''}`}
          >
            {Array.from({ length: letters }, (_, c) => {
              const letter = g ? g.word[c] : live ? typed[c] : undefined;
              return (
                <span
                  key={c}
                  className={`ikl-cell${g ? ` is-${g.marks[c]}` : letter ? ' is-type' : ''}`}
                  style={{ '--c': c } as CSSProperties}
                >
                  {letter && <b key={letter}>{letter}</b>}
                </span>
              );
            })}
            {fresh === r && <span className="ikl-roller" aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}

/** Printers' register marks in the corners of the sheet. */
function Register() {
  return (
    <>
      {['tl', 'tr', 'bl', 'br'].map((k) => (
        <svg key={k} className={`ikl-reg ikl-reg--${k}`} viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="5" />
          <path d="M10 0v20M0 10h20" />
        </svg>
      ))}
    </>
  );
}

/** A finished or running board without its letters, for other people's screens. */
export function Pattern({
  rows,
  letters,
  tries,
}: {
  rows: Mark[][];
  letters: number;
  tries: number;
}) {
  return (
    <span
      className="ikl-pattern"
      style={{ '--n': letters, '--rows': tries } as CSSProperties}
      role="img"
      aria-label={`${rows.length} of ${tries} guesses used`}
    >
      {Array.from({ length: tries * letters }, (_, i) => {
        const m = rows[Math.floor(i / letters)]?.[i % letters];
        return <i key={i} className={m ? `is-${m}` : ''} />;
      })}
    </span>
  );
}
