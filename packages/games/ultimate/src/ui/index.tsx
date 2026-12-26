'use client';
import { helper } from './helper';
import { useState } from 'react';
import { Grid, Table, active, screens, style, type Screen } from '@jackdaw/boards/ui';
import { SolidBoard, Switches, useFlat } from '@jackdaw/boards/solid';
import { coord } from '@jackdaw/boards';
import { usePrefersReducedMotion, useTheme, type GameUi } from '@jackdaw/ui';
import { boardOf, mark, options } from '../boards';
import { owned, type Ultimate } from '../rules';
import { openTiles, square } from './scene';
import './iznik.css';

/** A cross from a split brush, or a ring from a round one. */
function Stroke({ v, className }: { v: number; className?: string }) {
  return (
    <svg
      className={'iznmark ' + (className ?? '')}
      viewBox="0 0 100 100"
      data-side={v}
      aria-hidden="true"
    >
      {v === 1 ? (
        <>
          <path d="M13 21Q18 11 27 15Q52 37 88 77Q90 88 79 89Q46 60 13 21Z" />
          <path d="M76 12Q88 12 88 23Q60 55 24 88Q12 90 12 78Q40 44 76 12Z" />
          <path className="iznmark-dry" d="M24 22Q50 46 78 80M77 21Q52 48 22 79" />
        </>
      ) : (
        <>
          <path
            fillRule="evenodd"
            d="M52 9C78 8 92 27 91 51C90 77 73 92 48 91C23 90 8 73 9 48C10 24 27 10 52 9ZM51 26C35 26 25 35 25 50C25 66 34 76 50 76C66 76 75 67 75 51C75 35 66 26 51 26Z"
          />
          <path className="iznmark-dry" d="M20 40Q28 18 52 17M80 61Q72 83 49 84" />
        </>
      )}
    </svg>
  );
}

function Game(screen: Screen<Ultimate>) {
  const { tableView: t, sendAction, players } = screen,
    p = t.p,
    mine = active(screen);
  const [pick, set] = useState<number>(),
    [seen, setSeen] = useState(t.ply);
  if (seen !== t.ply) {
    setSeen(t.ply);
    set(undefined);
  }
  const can = options(p);
  const ghost = mine && pick !== undefined ? mark(p, p.turn, pick) : undefined;
  const next = players.find((x) => x.id === t.ids[p.turn === 1 ? 1 : 0])?.name ?? 'They';
  const send = () => {
    if (pick !== undefined) void sendAction?.({ type: 'move', to: pick });
    set(undefined);
  };
  const calm = usePrefersReducedMotion(),
    flat = useFlat('ultimate'),
    dark = useTheme() === 'dark',
    [fails, failed] = useState(0),
    [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3,
    solid = canTurn && flat === false,
    over = !!t.pauseUntil || !!screen.result;
  const label = (i: number) => (p.cells[i] === 1 ? 'cross' : p.cells[i] ? 'ring' : 'empty');
  const tap = mine
    ? (i: number) => (i === pick ? send() : can.includes(i) ? set(i) : undefined)
    : undefined;
  const [a, c] = p.line ? [p.line[0]!, p.line[2]!] : [0, 0];
  return (
    <Table
      screen={screen}
      world="iznwall"
      shape={1}
      art={solid && <div className="solid-ground" ref={setGround} aria-hidden="true" />}
      extra={
        !screen.result &&
        flat !== null && <Switches game="ultimate" flat={!solid} canTurn={canTurn} />
      }
      sides={[
        { name: 'Crosses', mark: <Stroke v={1} />, score: owned(p.won, 1) },
        { name: 'Rings', mark: <Stroke v={-1} />, score: owned(p.won, -1) },
      ]}
      latest={
        ghost
          ? ghost.target < 0
            ? next + ' may play anywhere'
            : 'Sends ' + next + ' to the dotted board'
          : mine
            ? p.target < 0
              ? 'Play in any open board'
              : 'Play in the framed board'
            : undefined
      }
      controls={
        mine && (
          <button disabled={pick === undefined} onClick={send}>
            Mark it
          </button>
        )
      }
    >
      {solid ? (
        <SolidBoard
          key={fails}
          ground={ground}
          open={openTiles}
          input={{
            cells: p.cells,
            won: p.won,
            turn: p.turn,
            last: p.last?.to,
            pick: mine ? pick : undefined,
            open: over
              ? []
              : p.won.flatMap((w, b) => (!w && can.some((i) => boardOf(i) === b) ? [b] : [])),
            sent: ghost && ghost.target >= 0 ? ghost.target : undefined,
            line: p.line ?? [],
            revision:
              t.ply +
              1000 * (t.rounds.length - (over && t.rounds.length ? 1 : 0)) +
              (over ? 0.5 : 0),
            dark,
            flip: false,
          }}
          spots={p.cells.map((_, i) => ({ ...square(i), label: coord(i, 9) + ' ' + label(i) }))}
          last={p.last?.to}
          tap={tap}
          onFail={() => failed((n) => n + 1)}
        />
      ) : flat === null ? null : (
        <Grid
          p={p}
          revision={t.ply}
          w={9}
          selected={mine ? pick : undefined}
          tap={tap}
          label={label}
          paint={({ v, moving, selected }) =>
            v ? (
              <Stroke v={v} className={moving ? 'iznmark-new' : ''} />
            ) : selected ? (
              <Stroke v={p.turn} className="iznmark-ghost" />
            ) : null
          }
          art={
            <div className="iznwall-tiles">
              {p.won.map((w, b) => (
                <div
                  key={b}
                  className="iznwall-tile"
                  data-won={w || undefined}
                  data-open={!t.pauseUntil && !w && can.some((i) => boardOf(i) === b)}
                  data-sent={ghost && ghost.target === b}
                  data-line={p.line?.includes(b)}
                  style={style({ '--c': b % 3, '--r': Math.floor(b / 3) })}
                >
                  <svg className="iznwall-rules" viewBox="0 0 3 3">
                    <path d="M1 0V3M2 0V3M0 1H3M0 2H3" />
                  </svg>
                  <i />
                  {(w === 1 || w === -1) && <Stroke v={w} className="iznmark-claim" />}
                </div>
              ))}
              {p.line && (
                <svg className="iznwall-line" viewBox="0 0 3 3" data-side={-p.turn}>
                  <path
                    pathLength="1"
                    d={`M${(a % 3) + 0.5} ${Math.floor(a / 3) + 0.5}L${(c % 3) + 0.5} ${Math.floor(c / 3) + 0.5}`}
                  />
                </svg>
              )}
            </div>
          }
        />
      )}
    </Table>
  );
}

export const ultimateUi: GameUi = {
  helper,
  ...screens(Game),
  art: { band: 'azure', field: 'fretty', glyph: 'nine' },
  optionHelp: {
    tie: 'What happens when every board is finished and nobody has three in a row.',
  },
  about: {
    description:
      'Nine games of tic tac toe laid out as one. The square you choose decides which board the other player must use next, so every good move is also a favor.',
    pictures: [
      {
        src: '/games/ultimate/phone.webp',
        alt: 'Ultimate Tic Tac Toe on a phone: nine painted tiles, one framed for the next move.',
      },
      {
        src: '/games/ultimate/desktop.webp',
        alt: 'Ultimate Tic Tac Toe on a laptop: nine painted tiles in a tiled wall, with glazed crosses and rings.',
        desktop: true,
      },
    ],
    steps: [
      'Win a small board with three in a row, and it becomes your mark on the big one.',
      'The square you play sends the other player to the board in that same place.',
      'Sent to a finished board? Play in any open one.',
      'Three small boards in a row wins.',
    ],
    credit: 'A folk variation on tic tac toe.',
  },
};
