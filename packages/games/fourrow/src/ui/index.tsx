'use client';
import { helper } from './helper';
import { useState } from 'react';
import { Grid, Table, active, screens, type Screen } from '@jackdaw/boards/ui';
import type { GameUi } from '@jackdaw/ui';
import { type Rack, landing } from '../rules';
import './pier.css';
function Token({ v }: { v: number }) {
  return <span className="pierdrop-token" data-side={v} />;
}
function River() {
  return (
    <svg
      className="pierdrop-river"
      viewBox="0 0 800 480"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
    >
      <circle cx="641" cy="96" r="51" fill="var(--sun)" />
      <path
        fill="var(--ridge)"
        d="M0 168L96 136L139 149L237 101L324 159L440 137L530 166L594 147L653 162L800 102V240H0Z"
      />
      <path fill="var(--water)" d="M0 207H800V480H0Z" />
      <g fill="var(--wharf)">
        <path d="M0 212V181L66 165L139 183L124 185V202H173V177L156 175L200 158L245 175L234 177V202H540V166L527 164L594 144L661 164L646 167V194H700V174L684 171L745 145L800 165V219Z" />
        <path d="M0 273Q420 110 800 256V277Q409 135 0 295Z" />
        {Array.from({ length: 15 }, (_, i) => (
          <path key={i} d={`M${i * 56} ${185 + (i - 7) ** 2 * 1.45}v88h7v-88Z`} />
        ))}
        <path d="M537 355L714 341L683 365H562ZM605 345L599 235H603L610 345Z" />
      </g>
      <path fill="var(--sun)" d="M609 247Q680 276 665 330L615 338Z" />
      <path
        d="M0 245Q420 83 800 228M0 257Q420 95 800 240"
        stroke="var(--wharf)"
        strokeWidth="4"
        fill="none"
      />
      <g fill="none" stroke="var(--sun)" strokeWidth="3">
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={`M${(i * 113) % 780} ${287 + i * 12}h45m8 0h16m-55 6h72`} />
        ))}
      </g>
    </svg>
  );
}
function Sheet({ p }: { p: Rack }) {
  return (
    <svg className="pierdrop-sheet" viewBox={`0 0 ${p.w} ${p.h}`} aria-hidden="true">
      <path
        fillRule="evenodd"
        fill="var(--sheet)"
        d={
          `M0 0H${p.w}V${p.h}H0Z` +
          p.cells
            .map(
              (_, i) =>
                `M${(i % p.w) + 0.08} ${Math.floor(i / p.w) + 0.5}a.42 .42 0 1 0 .84 0a.42 .42 0 1 0 -.84 0Z`,
            )
            .join('')
        }
      />
    </svg>
  );
}
function Bar({ p }: { p: Rack }) {
  const sorted = [...p.line].sort((a, b) => a - b);
  const first = Math.max(0, sorted.indexOf(p.last?.to ?? -1) - p.target + 1);
  const line = sorted.slice(first, first + p.target),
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
      art={
        <div className="pierdrop-scene">
          <River />
        </div>
      }
      extra={t.pauseUntil ? <p>{p.last && 'Last drop · ' + t.log.at(-1)}</p> : undefined}
      status={
        'Line of ' + p.target + (t.bestOf > 1 ? ' · ' + (t.rounds.length + 1) + '/' + t.bestOf : '')
      }
      controls={
        mine && (
          <button disabled={col === undefined} onClick={() => tap(col!)}>
            Drop {col !== undefined && 'ABCDEFGHI'[col]}
          </button>
        )
      }
    >
      <Grid
        p={p}
        revision={t.ply}
        w={p.w}
        h={p.h}
        selected={!mine || col === undefined ? undefined : landing(p, col)}
        tap={mine ? tap : undefined}
        dragPiece={() => <Token v={p.turn} />}
        label={(i) => (p.cells[i] === 1 ? 'red' : p.cells[i] ? 'yellow' : 'empty')}
        art={
          <>
            <Sheet p={p} />
            <Bar p={p} />
          </>
        }
        paint={({ i, v, selected }) => (
          <>
            {v !== 0 && <Token v={v} />}
            {p.line.length > 0 && i === p.previous && (
              <i className="pierdrop-previous" aria-label="Previous drop" />
            )}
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
  helper,
  ...screens(Game),
  art: { band: 'vert', field: 'paly', glyph: 'rack' },
  about: {
    description: 'Drop a disc, block a line, and join four of your own.',
    pictures: [
      {
        src: '/games/fourrow/phone.webp',
        alt: 'Four in a Row on a phone: stamped discs in a rack over the river.',
      },
      {
        src: '/games/fourrow/desktop.webp',
        alt: 'Four in a Row on a laptop: stamped discs in a rack over the river.',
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
