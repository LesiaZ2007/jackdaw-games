'use client';
import { useState } from 'react';
import type { GameUi } from '@jackdaw/ui';
import { Grid, Table, screens, active, type Screen } from '@jackdaw/boards/ui';
import { legal, type Chess, type Move } from '../position';
import { Bird, Folio } from './birds';
import './chess.css';

function Game(screen: Screen<Chess>) {
  const { tableView: t, me, sendAction } = screen,
    p = t.p;
  const [pick, select] = useState<number>(),
    [promotion, promote] = useState<Move[]>();
  const [seen, setSeen] = useState(t.log.length);
  if (seen !== t.log.length) {
    setSeen(t.log.length);
    select(undefined);
    promote(undefined);
  }
  const mine = active(screen),
    moves = mine ? legal(p) : [];
  function play(m: Move) {
    void sendAction?.({ type: 'move', ...m });
    promote(undefined);
    select(undefined);
  }
  function tap(i: number, from = pick) {
    promote(undefined);
    const targets = moves.filter((m) => m.from === from && m.to === i);
    if (targets.length > 1) promote(targets);
    else if (targets.length) play(targets[0]!);
    else select(p.cells[i]! * p.turn > 0 && pick !== i ? i : undefined);
  }
  const { last } = p;
  const castle =
    last?.from !== undefined &&
    Math.abs(p.cells[last.to]!) === 6 &&
    Math.abs(last.to - last.from) === 2
      ? { from: last.from + (last.to > last.from ? 3 : -4), to: (last.from + last.to) / 2 }
      : undefined;
  const draw = (i: number) => (p.cells[i]! * p.turn > 0 ? <Bird v={p.cells[i]!} /> : null);
  return (
    <Table
      screen={screen}
      world="rookery"
      labels={['White', 'Black']}
      art={<Folio />}
      status={promotion ? 'Promote' : p.check ? 'Check' : undefined}
      extra={
        <div className="rookery-tray" aria-label="Captured pieces">
          {[...p.taken].sort().join('') || '–'}
        </div>
      }
      record={
        <div className="rookery-book" aria-label="Moves" tabIndex={0}>
          {Array.from(
            { length: Math.ceil(t.log.length / 2) },
            (_, i) => 2 * (Math.ceil(t.log.length / 2) - i - 1),
          ).map((i) => (
            <div key={i}>
              <b>{i / 2 + 1}.</b>
              <span>{t.log[i]}</span>
              <span>{t.log[i + 1]}</span>
            </div>
          ))}
        </div>
      }
      controls={promotion?.map((m) => (
        <button
          key={m.promotion}
          aria-label={'Promote to ' + ['', '', 'knight', 'bishop', 'rook', 'queen'][m.promotion!]}
          onClick={() => play(m)}
        >
          <Bird v={m.promotion! * p.turn} />
        </button>
      ))}
    >
      <Grid
        p={p}
        revision={t.log.length}
        companion={castle}
        w={8}
        flip={me === t.ids[1]}
        selected={pick}
        tap={mine ? tap : undefined}
        dragPiece={draw}
        label={(i) => {
          const v = p.cells[i]!;
          return v
            ? (v > 0 ? 'White ' : 'Black ') +
                ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'][Math.abs(v)]
            : 'empty';
        }}
        paint={({ i, v }) => (
          <>
            {v !== 0 && <Bird v={v} />}
            {moves.some((m) => m.from === pick && m.to === i) && <i className="rookery-dot" />}
            {p.check && v === 6 * p.turn && <span className="rookery-check">!</span>}
          </>
        )}
      />
    </Table>
  );
}
export const chessUi: GameUi = {
  ...screens(Game),
  art: { band: 'vert', field: 'checky', glyph: 'aviary' },
  about: {
    description:
      'Two flocks face off on the library table. Trap the other king before your time runs out.',
    steps: [
      'White opens. Tap a piece and a marked square or drag it there.',
      'Castle by moving the king two squares. Take en passant on the very next turn. Pick a piece when a pawn reaches the end.',
      'Checkmate wins. Stalemate, insufficient material, three repetitions or fifty moves each without a capture or pawn move draw.',
    ],
    credit: 'Traditional chess.',
  },
  optionHelp: { clock: 'Minutes per side. 15+10 adds ten seconds after each move.' },
};
