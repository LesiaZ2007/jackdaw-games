'use client';

import type { CSSProperties } from 'react';
import { clockMs, Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { EMPTY, sizeOf } from '../grid';
import type { SudokuReveal } from '../rules';
import { edges } from './look';
import './sudoku.css';

/** Each puzzle solved, with everyone's time beside it. */
function Solved({ rv, players, tv }: { rv: SudokuReveal; players: ScreenPlayer[]; tv?: boolean }) {
  return (
    <ol
      className={`sdkbr sdkbr-solved${tv ? ' sdkbr-solved--tv' : ''}`}
      style={{ '--many': rv.boards.length } as CSSProperties}
      aria-label="The puzzles, solved"
    >
      {rv.boards.map(({ puzzle, times }, n) => {
        const size = sizeOf(puzzle.clues);
        const ids = players
          .map((p) => p.id)
          .filter((id) => id in times || (id in rv.left && n === rv.boards.length - 1))
          .sort((a, b) => (times[a] ?? Infinity) - (times[b] ?? Infinity));
        return (
          <li key={n}>
            {rv.boards.length > 1 && <h3>Puzzle {n + 1}</h3>}
            <div className="sdkbr-grid" style={{ '--n': size } as CSSProperties}>
              {[...puzzle.answer].map((d, i) => (
                <span
                  key={i}
                  className={`sdkbr-sq${edges(size, i)}${puzzle.clues[i] !== EMPTY ? ' is-clue' : ''}`}
                >
                  <b>{d}</b>
                </span>
              ))}
            </div>
            <ul>
              {ids.map((id) => {
                const p = players.find((x) => x.id === id)!;
                return (
                  <li key={id}>
                    <Token avatar={p.avatar} size={tv ? 40 : 26} />
                    <span>{p.name}</span>
                    <b>{id in times ? clockMs(times[id]!) : `${rv.left[id]} to go`}</b>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Solved rv={result.reveal as SudokuReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => {
  const rv = result.reveal as SudokuReveal;
  // The TV can't scroll: the last two puzzles are the ones people were just on.
  return <Solved rv={{ ...rv, boards: rv.boards.slice(-2) }} players={players} tv />;
};
