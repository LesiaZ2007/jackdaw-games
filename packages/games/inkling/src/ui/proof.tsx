'use client';

import type { CSSProperties } from 'react';
import type { Mark } from '../marks';
import type { Guess } from '../rules';
import { Letter } from './letter';

const SAY: Record<Mark, string> = {
  right: 'right place',
  near: 'in the word, wrong place',
  miss: 'not in the word',
};

/**
 * The sheet: guesses printed edge to edge in wood type, with register crosses marking the room that
 * is left. The line being typed is set but not inked. The newest line takes the blue pass, then the
 * red one, so a letter in the right place turns black last.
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
  /** The line to print, once. */
  fresh?: number | null;
  /** The word was found on the last line. */
  over?: boolean;
}) {
  return (
    <div
      className="ikl-proof"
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
      {Array.from({ length: tries }, (_, r) => {
        const g = guesses[r];
        const live = typed !== undefined && r === guesses.length;
        const found = over && r === guesses.length - 1;
        return (
          <div
            key={r}
            className={`ikl-line${live ? ' is-live' : ''}${live && shake ? ' is-refused' : ''}${fresh === r ? ' is-fresh' : ''}${found ? ' is-found' : ''}`}
          >
            {Array.from({ length: letters }, (_, c) => {
              const letter = g ? g.word[c] : live ? typed[c] : undefined;
              return (
                <span
                  key={c}
                  className={`ikl-slot${live && c === typed.length ? ' is-next' : ''}`}
                  style={{ '--c': c } as CSSProperties}
                >
                  {letter && (
                    <Letter key={g ? 'print' : letter} c={letter} mark={g ? g.marks[c] : 'set'} />
                  )}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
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
