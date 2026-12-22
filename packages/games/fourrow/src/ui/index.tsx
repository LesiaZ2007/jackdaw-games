'use client';
import { useState } from 'react';
import { Grid, Table, active, screens, type Screen } from '@jackdaw/boards/ui';
import type { GameUi } from '@jackdaw/ui';
import { type Rack, landing } from '../rules';
import './pier.css';
function Token({ v }: { v: number }) {
  return <span className="pierdrop-token" data-side={v} />;
}
/** The winning line: its discs run together into one bar. */
function Bar({ p }: { p: Rack }) {
  const line = [...p.line].sort((a, b) => a - b),
    at = (i: number) => [(i % p.w) + 0.5, Math.floor(i / p.w) + 0.5];
  if (!line.length) return null;
  const [x1, y1] = at(line[0]!),
    [x2, y2] = at(line.at(-1)!);
  return (
    <svg className="pierdrop-bar" viewBox={`0 0 ${p.w} ${p.h}`} aria-hidden="true">
      <path
        d={`M${x1} ${y1}L${x2} ${y2}`}
        pathLength="1"
        data-side={p.cells[line[0]!]}
        strokeLinecap="round"
      />
    </svg>
  );
}
function Game(screen: Screen<Rack>) {
  const { tableView: t, sendAction } = screen,
    p = t.p,
    mine = active(screen);
  const [col, pick] = useState<number>(),
    [seen, setSeen] = useState(t.ply);
  if (seen !== t.ply) {
    setSeen(t.ply);
    pick(undefined);
  }
  function tap(i: number, from?: number) {
    const x = i % p.w;
    if (landing(p, x) < 0) return;
    if (col === x || from !== undefined) {
      void sendAction?.({ type: 'move', to: x });
      pick(undefined);
    } else pick(x);
  }
  return (
    <Table
      screen={screen}
      world="pierdrop"
      shape={p.w / p.h}
      sides={[
        { name: 'Red', mark: <Token v={1} /> },
        { name: 'Yellow', mark: <Token v={-1} /> },
      ]}
      extra={
        <div className="pierdrop-next" key={t.ply}>
          <Token v={p.line.length ? p.cells[p.line[0]!]! : p.turn} />
        </div>
      }
      status={
        'Line of ' + p.target + (t.bestOf > 1 ? ' · ' + (t.rounds.length + 1) + '/' + t.bestOf : '')
      }
      controls={
        mine && (
          <button disabled={col === undefined} onClick={() => tap(col!)}>
            Drop {col !== undefined && 'abcdefghi'[col]}
          </button>
        )
      }
    >
      <Grid
        p={p}
        revision={t.ply}
        w={p.w}
        h={p.h}
        selected={col === undefined ? undefined : landing(p, col)}
        tap={mine ? tap : undefined}
        dragPiece={() => <Token v={p.turn} />}
        label={(i) => (p.cells[i] === 1 ? 'red' : p.cells[i] ? 'yellow' : 'empty')}
        art={<Bar p={p} />}
        paint={({ v, selected }) => (
          <>
            {v !== 0 && <Token v={v} />}
            {selected && (
              <span className="pierdrop-ghost">
                <Token v={p.turn} />
              </span>
            )}
          </>
        )}
      />
    </Table>
  );
}
export const fourrowUi: GameUi = {
  ...screens(Game),
  art: { band: 'vert', field: 'paly', glyph: 'rack' },
  about: {
    description: 'Drop a disc, block a line, and join four of your own.',
    pictures: [
      {
        src: '/games/fourrow/phone.webp',
        alt: 'Four in a Row on a phone: a blue sheet with round holes, and red and yellow discs showing through them.',
      },
      {
        src: '/games/fourrow/desktop.webp',
        alt: 'Four in a Row on a laptop: a blue sheet with round holes, and red and yellow discs showing through them.',
        desktop: true,
      },
    ],
    steps: [
      'Drag across the board and release, or tap a column and press Drop.',
      'Make four in any straight line. The nine-column board needs five.',
      'In a series, take turns opening. Draws count toward the board limit. Most wins takes the match.',
    ],
    credit: 'A traditional alignment game.',
  },
};
