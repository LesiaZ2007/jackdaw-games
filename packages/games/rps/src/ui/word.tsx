'use client';

import type { CSSProperties } from 'react';
import type { Pick } from '../rules';
import { LETTERS } from './letters';

export const THROW_NAME: Record<Pick, string> = {
  rock: 'Rock',
  paper: 'Paper',
  scissors: 'Scissors',
};

const Letters = ({ word }: { word: Pick }) => (
  <>
    {LETTERS[word].map((d, i) => (
      <path key={i} d={d} style={{ '--i': i } as CSSProperties} />
    ))}
  </>
);
const Box = ({ word, className }: { word: Pick; className?: string }) => (
  <svg className={className} viewBox="0 0 1000 300" preserveAspectRatio="none" focusable="false">
    <Letters word={word} />
  </svg>
);

/**
 * A word filling its band like wood type. When what beats it is out too, it shows: PAPER is cut
 * in two, SCISSORS is flattened, and a sheet comes up over ROCK.
 */
export function Word({ word, beaten }: { word: Pick; beaten?: boolean }) {
  return (
    <span className={`rps-word${beaten ? ` is-beaten rps-word--${word}` : ''}`} aria-hidden="true">
      {word === 'paper' && beaten ? (
        <>
          <Box word={word} className="rps-word__top" />
          <Box word={word} className="rps-word__low" />
          <i className="rps-cut" />
        </>
      ) : (
        <Box word={word} />
      )}
      {word === 'rock' && beaten && <i className="rps-sheet" />}
    </span>
  );
}
