'use client';

import { useEffect, useRef } from 'react';
import type { PhraseView } from '../rules';
import { Letter } from './parts';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** The letters, by tap or by keyboard. */
export function Keys({
  phrase,
  sent,
  say,
}: {
  phrase: PhraseView;
  sent?: string;
  say: (letter: string) => void;
}) {
  const latest = useRef(say);
  useEffect(() => {
    latest.current = say;
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !/^[a-z]$/i.test(e.key)) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, dialog')) return;
      latest.current(e.key.toLowerCase());
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return (
    <div className="scw-keys" aria-label="Letters">
      {ROWS.map((row) => (
        <div key={row}>
          {[...row].map((c) => {
            const hit = phrase.hits.includes(c);
            const miss = phrase.misses.includes(c);
            return (
              <button
                key={c}
                type="button"
                className={`scw-key${hit ? ' is-hit' : miss ? ' is-miss' : ''}${sent === c ? ' is-sent' : ''}`}
                disabled={hit || miss}
                onClick={() => say(c)}
                aria-label={hit ? `${c}, in it` : miss ? `${c}, not in it` : c}
              >
                <Letter c={c} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
