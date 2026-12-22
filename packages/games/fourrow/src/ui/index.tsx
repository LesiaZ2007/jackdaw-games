'use client';
import { useState } from 'react';
import { Grid, Table, active, screens, type Screen } from '@jackdaw/boards/ui';
import type { GameUi } from '@jackdaw/ui';
import { type Rack, landing } from '../rules';
import './pier.css';
function Pier() {
  return (
    <svg viewBox="0 0 320 125" stroke="currentColor" fill="none" strokeWidth="1.8">
      <path d="M0 91H320M0 97H320M12 97V120M18 97V120M302 97V120M308 97V120M18 97L52 116L83 97L117 116L152 97L186 116L219 97L254 116L286 97" />
      <path d="M103 91L118 53L125 91M195 91L202 53L217 91" />
      <g transform="translate(160 51)">
        <circle r="43" />
        <circle r="38" />
        <circle r="9" fill="var(--red)" />
        {Array.from({ length: 12 }, (_, i) => (
          <g key={i} transform={'rotate(' + i * 30 + ')'}>
            <path d="M0 -9V-43" />
            <path
              transform={'translate(0 -43) rotate(' + i * -30 + ')'}
              fill="var(--cream)"
              d="M-6 -3H6L4 6H-4Z"
            />
          </g>
        ))}
        <path d="M-23 40L0 0L23 40H17L0 11L-17 40Z" fill="var(--rail)" />
      </g>
      {[3, 235].map((x) => (
        <g key={x} transform={'translate(' + x + ' 26)'}>
          <path d="M5 65V37L41 4L78 37V65ZM41 4V-14L65 -9L41 -4" />
          <path
            fill="var(--red)"
            d="M4 37L41 4L20 37V65H4ZM33 37L41 4L50 37V65H33ZM64 37L41 4L78 37V65H64Z"
          />
          <path d="M0 37H82M3 42H79" />
        </g>
      ))}
    </svg>
  );
}
function Token({ v }: { v: number }) {
  return (
    <svg
      viewBox="0 0 80 80"
      className="pierdrop-token"
      fill={v === 1 ? 'var(--red)' : 'var(--cream)'}
      stroke="var(--edge)"
      strokeWidth="2"
    >
      <circle cx="40" cy="42" r="35" />
      <circle cx="40" cy="38" r="35" />
      <g stroke={v === 1 ? 'var(--cream)' : 'var(--rail)'} fill="none" strokeWidth="3">
        <circle cx="40" cy="38" r="29" strokeDasharray="9 4" />
        {v === 1 ? (
          <path d="M40 15L45 31L63 31L49 42L54 59L40 49L26 59L31 42L17 31L35 31Z" />
        ) : (
          <path d="M22 26H58M16 38H64M22 50H58" strokeWidth="6" />
        )}
      </g>
    </svg>
  );
}
function Game(screen: Screen<Rack>) {
  const { tableView: t, sendAction } = screen,
    p = t.p,
    mine = active(screen);
  const [col, pick] = useState<number>();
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
      art={<Pier />}
      labels={['Stars', 'Stripes']}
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
        label={(i) => (p.cells[i] === 1 ? 'star' : p.cells[i] ? 'stripes' : 'empty')}
        paint={({ i, v, selected }) => (
          <>
            {v !== 0 && <Token v={v} />}
            {selected && (
              <span className="pierdrop-ghost">
                <Token v={p.turn} />
              </span>
            )}
            {p.line.includes(i) && <i className="pierdrop-win" />}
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
    description: 'Stars and stripes race to make a line at the end of the pier.',
    steps: [
      'Drag across the rack and release, or tap a column and press Drop.',
      'Make four in any straight line. The nine-column rack needs five.',
      'In a series, take turns opening. Draws count toward the board limit. Most wins takes the match.',
    ],
    credit: 'A traditional alignment game.',
  },
};
