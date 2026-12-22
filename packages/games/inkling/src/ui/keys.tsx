'use client';

import type { Mark } from '../marks';
import { Letter } from './letter';

const SAY: Record<Mark, string> = {
  right: 'right place',
  near: 'in the word',
  miss: 'not in the word',
};
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** The type case: every letter in small wood type, in the inks it has printed with so far. */
export function TypeCase({
  marks,
  onLetter,
  onBack,
  onPrint,
  ready,
  busy,
}: {
  marks: Record<string, Mark>;
  onLetter: (c: string) => void;
  onBack: () => void;
  onPrint: () => void;
  ready: boolean;
  busy: boolean;
}) {
  return (
    <div className="ikl-case" aria-label="Letters">
      {ROWS.map((row, i) => (
        <div key={row} className="ikl-case__row">
          {i === 2 && (
            <button
              type="button"
              className={`ikl-key ikl-key--print${ready ? ' is-ready' : ''}`}
              onClick={onPrint}
              disabled={busy}
            >
              Print
            </button>
          )}
          {[...row].map((c) => (
            <button
              key={c}
              type="button"
              className={`ikl-key${marks[c] ? ` is-${marks[c]}` : ''}`}
              onClick={() => onLetter(c)}
              aria-label={marks[c] ? `${c}, ${SAY[marks[c]]}` : c}
            >
              <Letter c={c} mark={marks[c]} />
            </button>
          ))}
          {i === 2 && (
            <button
              type="button"
              className="ikl-key ikl-key--back"
              onClick={onBack}
              aria-label="Take a letter back"
            >
              <svg viewBox="0 0 24 16" aria-hidden="true">
                <path d="M8 1h15v14H8L1 8z" />
                <path d="m12 5 6 6m0-6-6 6" />
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
