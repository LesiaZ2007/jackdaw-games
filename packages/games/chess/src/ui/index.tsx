'use client';
import { helper } from './helper';
import { useState } from 'react';
import type { GameUi } from '@jackdaw/ui';
import { Grid, Table, screens, active, type Screen } from '@jackdaw/boards/ui';
import { legal, type Chess, type Move } from '../position';
import './chess.css';
const roles = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
function Piece({ v }: { v: number }) {
  return (
    <img
      className="rookery-piece"
      src={'/games/chess/' + (v > 0 ? 'ivory' : 'walnut') + '-' + roles[Math.abs(v)] + '.webp'}
      alt=""
      draggable={false}
    />
  );
}

/** The pieces a side has taken, worth most first, standing on the floor beside the board. */
function Tray({ taken, side }: { taken: string; side: number }) {
  // The chess characters run king to pawn, white (U+2654) and then black (U+265A).
  const pieces = [...taken]
    .map((c) => c.codePointAt(0)!)
    .filter((c) => c < 0x265a === side < 0)
    .sort()
    .map((c) => (side < 0 ? 0x265a - c : c - 0x2660));
  return (
    <span className="rookery-tray" role="img" aria-label={pieces.length + ' taken'}>
      {pieces.map((v, i) => (
        <Piece key={i} v={v} />
      ))}
    </span>
  );
}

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
  const draw = (i: number) => (p.cells[i]! * p.turn > 0 ? <Piece v={p.cells[i]!} /> : null);
  return (
    <Table
      screen={screen}
      world="rookery"
      shape={1}
      sides={[
        { name: 'White', mark: <Piece v={6} />, tray: <Tray taken={p.taken} side={1} /> },
        { name: 'Black', mark: <Piece v={-6} />, tray: <Tray taken={p.taken} side={-1} /> },
      ]}
      status={promotion ? 'Promote' : p.check ? 'Check' : p.rookFiles ? 'Chess960' : undefined}
      extra={t.rounds.at(-1)?.reason === 'Checkmate' ? <p>{t.log.at(-1)}</p> : undefined}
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
          aria-label={'Promote to ' + roles[m.promotion!]}
          onClick={() => play(m)}
        >
          <Piece v={m.promotion! * p.turn} />
        </button>
      ))}
    >
      <Grid
        p={p}
        revision={t.log.length}
        companion={p.companion}
        w={8}
        flip={me === t.ids[1]}
        selected={mine ? pick : undefined}
        tap={mine ? tap : undefined}
        dragPiece={draw}
        label={(i) => {
          const v = p.cells[i]!;
          return v ? (v > 0 ? 'White ' : 'Black ') + roles[Math.abs(v)] : 'empty';
        }}
        paint={({ i, v }) => (
          <>
            {v !== 0 && <Piece v={v} />}
            {moves.some((m) => m.from === pick && m.to === i) && (
              <i className={v ? 'rookery-dot is-take' : 'rookery-dot'} />
            )}
            {p.check &&
              v === 6 * p.turn &&
              (t.rounds.at(-1)?.reason === 'Checkmate' ? (
                <span className="rookery-mate" />
              ) : (
                <span className="rookery-check">!</span>
              ))}
          </>
        )}
      />
    </Table>
  );
}
export const chessUi: GameUi = {
  helper,
  ...screens(Game),
  art: { band: 'vert', field: 'checky', glyph: 'aviary' },
  about: {
    description:
      'Play at your pace with carved ivory and walnut pieces. Try a shuffled back rank in Chess960.',
    pictures: [
      {
        src: '/games/chess/phone.webp',
        alt: 'Chess on a phone: carved pieces on limestone and clay checks.',
      },
      {
        src: '/games/chess/desktop.webp',
        alt: 'Chess on a laptop: carved pieces on limestone and clay checks.',
        desktop: true,
      },
    ],
    steps: [
      'White opens. Tap a piece and a marked square or drag it there.',
      'Castle by moving the king two squares, or onto its rook in Chess960. Take en passant on the very next turn. Pick a piece when a pawn reaches the end.',
      'Checkmate wins. Stalemate, insufficient material, three repetitions or fifty moves each without a capture or pawn move draw.',
    ],
    credit: 'Traditional chess.',
  },
  optionHelp: {
    clock:
      'Minutes per side plus seconds per move. Both opening moves are free. Timed games have no undo.',
  },
};
