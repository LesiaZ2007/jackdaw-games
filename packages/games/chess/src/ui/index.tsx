'use client';
import { useState } from 'react';
import {
  Token,
  usePrefersReducedMotion,
  useTheme,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { Grid, Table, screens, active, type Screen } from '@jackdaw/boards/ui';
import { legal, type Chess, type Move } from '../position';
import { helper } from './helper';
import { StoneBoard } from './hall';
import { Switches, useFlat } from '@jackdaw/boards/solid';
import './chess.css';
const roles = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
/** A picture of a piece: a carved figure, or the turned pieces that stand on the 3D board. */
function Piece({ v, turned }: { v: number; turned?: boolean }) {
  const set = turned ? 'set/' + (v > 0 ? 'white-' : 'black-') : v > 0 ? 'ivory-' : 'walnut-';
  return (
    <img
      className="rookery-piece"
      src={'/games/chess/' + set + roles[Math.abs(v)] + '.webp'}
      alt=""
      draggable={false}
    />
  );
}

/** The pieces a side has taken, worth most first, standing on the floor beside the board. */
function Tray({ taken, side, turned }: { taken: string; side: number; turned: boolean }) {
  // The chess characters run king to pawn, white (U+2654) and then black (U+265A).
  const pieces = [...taken]
    .map((c) => c.codePointAt(0)!)
    .filter((c) => c < 0x265a === side < 0)
    .sort()
    .map((c) => (side < 0 ? 0x265a - c : c - 0x2660));
  return (
    <span className="rookery-haul" data-of={side > 0 ? 'black' : 'white'}>
      {pieces.length > 0 && <small aria-hidden="true">Captured</small>}
      <span className="rookery-tray" role="img" aria-label={pieces.length + ' captured'}>
        {pieces.map((v, i) => (
          <Piece key={i} v={v} turned={turned} />
        ))}
      </span>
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
  // The board in 3D, unless this device chose the flat one, asked for less, or can't draw it.
  const calm = usePrefersReducedMotion(),
    flat = useFlat('chess'),
    dark = useTheme() === 'dark',
    [fails, failed] = useState(0),
    [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3,
    stone = canTurn && flat === false;
  const last = t.rounds.at(-1),
    over = !!t.pauseUntil || !!screen.result;
  function play(m: Move) {
    promote(undefined);
    select(undefined);
    return sendAction?.({ type: 'move', ...m }) ?? Promise.resolve(false);
  }
  function tap(i: number, from = pick) {
    promote(undefined);
    const targets = moves.filter((m) => m.from === from && m.to === i);
    if (targets.length > 1) promote(targets);
    else if (targets.length) void play(targets[0]!);
    else select(p.cells[i]! * p.turn > 0 && pick !== i ? i : undefined);
  }
  function drop(from: number, to: number) {
    const targets = moves.filter((m) => m.from === from && m.to === to);
    if (targets.length === 1) return play(targets[0]!);
    promote(targets);
    return Promise.resolve(false);
  }
  const label = (i: number) => {
    const v = p.cells[i]!;
    return v ? (v > 0 ? 'White ' : 'Black ') + roles[Math.abs(v)] : 'empty';
  };
  const draw = (i: number) => (p.cells[i]! * p.turn > 0 ? <Piece v={p.cells[i]!} /> : null);
  // Who plays which color: the player's own crest, with their king in front.
  const mark = (side: 0 | 1) => {
    const avatar = (screen.players as Partial<ScreenPlayer>[]).find(
      (x) => x.id === t.ids[side],
    )?.avatar;
    return (
      <>
        {avatar && <Token avatar={avatar} />}
        <Piece v={side ? -6 : 6} turned={stone} />
      </>
    );
  };
  return (
    <Table
      screen={screen}
      world="rookery"
      shape={1}
      sides={[
        {
          name: 'White',
          mark: mark(0),
          tray: <Tray taken={p.taken} side={1} turned={stone} />,
        },
        {
          name: 'Black',
          mark: mark(1),
          tray: <Tray taken={p.taken} side={-1} turned={stone} />,
        },
      ]}
      status={promotion ? 'Promote' : p.check ? 'Check' : p.rookFiles ? 'Chess960' : undefined}
      art={stone && <div className="rookery-ground" ref={setGround} aria-hidden="true" />}
      extra={
        <>
          {last?.reason === 'Checkmate' && <p>{t.log.at(-1)}</p>}
          {!screen.result && flat !== null && (
            <Switches game="chess" flat={!stone} canTurn={canTurn} />
          )}
        </>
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
          aria-label={'Promote to ' + roles[m.promotion!]}
          onClick={() => void play(m)}
        >
          <Piece v={m.promotion! * p.turn} turned={stone} />
        </button>
      ))}
    >
      {stone ? (
        <StoneBoard
          key={fails}
          ground={ground}
          scene={{
            cells: p.cells,
            turn: p.turn,
            last: p.last,
            companion: p.companion,
            check: !!p.check,
            revision: t.log.length + 1000 * t.rounds.length - (over ? 1000 : 0),
            over,
            fallen:
              last && (last.reason === 'Checkmate' || last.reason === 'Resignation')
                ? -last.winner
                : undefined,
            dark,
            flip: me === t.ids[1],
            selected: mine ? pick : undefined,
            moves,
          }}
          label={label}
          select={mine ? (i) => (promote(undefined), select(i)) : undefined}
          play={mine ? drop : undefined}
          onFail={() => failed((n) => n + 1)}
        />
      ) : flat === null ? null : (
        <Grid
          p={p}
          revision={t.log.length}
          companion={p.companion}
          w={8}
          flip={me === t.ids[1]}
          selected={mine ? pick : undefined}
          tap={mine ? tap : undefined}
          dragPiece={draw}
          label={label}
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
      )}
    </Table>
  );
}
export const chessUi: GameUi = {
  helper,
  ...screens(Game),
  simple: true,
  // The king has fallen before table talk says so.
  talkLag: 1800,
  art: { band: 'vert', field: 'checky', glyph: 'aviary' },
  about: {
    description:
      'Carved pieces on a stone board, in 3D or flat. Try a shuffled back rank in Chess960.',
    pictures: [
      {
        src: '/games/chess/phone.webp',
        alt: 'Chess on a phone: ivory and black pieces on a stone board in 3D.',
      },
      {
        src: '/games/chess/desktop.webp',
        alt: 'Chess on a laptop: a stone board in 3D with the moves beside it.',
        desktop: true,
      },
    ],
    steps: [
      'White opens. Tap a piece and a marked square or drag it there. The Flat button lays the board flat and 3D brings it back, on your screen only.',
      'Castle by moving the king two squares, or onto its rook in Chess960. Take en passant on the very next turn. Pick a piece when a pawn reaches the end.',
      'Checkmate wins. Stalemate, insufficient material, three repetitions or fifty moves each without a capture or pawn move draw.',
    ],
    credit:
      'Traditional chess. 3D pieces from “Chess Set” by Riley Queen at Poly Haven, public domain (CC0).',
  },
  optionHelp: {
    clock:
      'Minutes per side plus seconds per move. Both opening moves are free. Timed games have no undo.',
  },
};
