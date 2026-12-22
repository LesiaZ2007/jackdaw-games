'use client';
import { helper } from './helper';
import { useState } from 'react';
import { Grid, Table, active, screens, style, type Screen } from '@jackdaw/boards/ui';
import type { GameUi } from '@jackdaw/ui';
import { coord } from '@jackdaw/boards';
import { count, moves } from '../disc';
import type { Reversi } from '../rules';
import './orbit.css';

function Face({ v, delay = 0 }: { v: number; delay?: number }) {
  return (
    <span className="orbitdisc-coin" data-side={v} style={style({ '--delay': delay + 'ms' })}>
      <i />
      <i />
    </span>
  );
}
function Iris() {
  return (
    <svg className="orbitdisc-iris" viewBox="0 0 52 52" fill="currentColor" aria-hidden="true">
      <path d="M25 31Q17 20 9 26L1 25Q7 10 21 18Q15 7 26 1Q37 7 31 18Q45 10 51 25L43 26Q35 20 27 31L27 42Q37 30 46 30Q34 42 26 51Q13 36 6 32Q16 32 25 42Z" />
      <path
        d="M26 9V22M12 19L22 22M40 19L30 22"
        fill="none"
        stroke="var(--ground)"
        strokeWidth="2"
      />
    </svg>
  );
}
function Game(screen: Screen<Reversi>) {
  const { tableView: t, sendAction } = screen,
    p = t.p,
    mine = active(screen);
  const [pick, set] = useState<number>(),
    [seen, setSeen] = useState(t.ply);
  if (seen !== t.ply) {
    setSeen(t.ply);
    set(undefined);
  }
  const options = moves(p.cells, p.turn),
    [b, w] = count(p);
  const counted = t.pauseUntil && t.rounds.at(-1)?.reason.startsWith('Black ');
  const tap = (i: number, from?: number) => {
    if (!options.some((m) => m.to === i)) return;
    if (pick === i || from !== undefined) {
      void sendAction?.({ type: 'move', to: i });
      set(undefined);
    } else set(i);
  };
  return (
    <Table
      screen={screen}
      world="orbitdisc"
      shape={1}
      vars={{ '--black': b / (b + w) }}
      sides={[
        { name: 'Black', mark: <Face v={1} />, score: b },
        { name: 'White', mark: <Face v={-1} />, score: w },
      ]}
      extra={
        <div className="orbitdisc-tally">
          <div className="orbitdisc-rail" data-lead={counted ? Math.sign(b - w) : 0}>
            <i />
            <Iris />
          </div>
          {counted && (
            <p>
              {b === w
                ? 'Even count'
                : 'Margin ' + Math.abs(b - w) + ' ' + (Math.abs(b - w) === 1 ? 'disc' : 'discs')}
            </p>
          )}
        </div>
      }
      status={p.passed ? (p.turn === 1 ? 'White passes' : 'Black passes') : undefined}
      controls={
        mine && (
          <button disabled={pick === undefined} onClick={() => tap(pick!)}>
            Confirm {pick !== undefined && coord(pick, 8)}
          </button>
        )
      }
    >
      <Grid
        p={p}
        revision={t.ply}
        w={8}
        selected={mine ? pick : undefined}
        dragPiece={() => <Face v={p.turn} />}
        tap={mine ? tap : undefined}
        label={(i) => (p.cells[i] === 1 ? 'black' : p.cells[i] ? 'white' : 'empty')}
        paint={({ v, i, selected }) => {
          const j = p.last?.to ?? i;
          const distance = Math.max(Math.abs((i % 8) - (j % 8)), Math.abs((i >> 3) - (j >> 3)));
          return v ? (
            <Face v={v} delay={p.flips.includes(i) ? distance * 32 : 0} />
          ) : selected ? (
            <Face v={p.turn} />
          ) : !t.pauseUntil && p.hints && options.some((m) => m.to === i) ? (
            <b className="orbitdisc-hint" />
          ) : null;
        }}
      />
    </Table>
  );
}
export const reversiUi: GameUi = {
  helper,
  ...screens(Game),
  art: { band: 'vert', field: 'semee', glyph: 'eclipse' },
  about: {
    description:
      'Black against white. One well-placed disc can turn a whole row, changing the lead in one move.',
    pictures: [
      {
        src: '/games/reversi/phone.webp',
        alt: 'Reversi on a phone: shell and lacquer discs on celadon with a narrow score rail.',
      },
      {
        src: '/games/reversi/desktop.webp',
        alt: 'Reversi on a laptop: shell and lacquer discs on celadon with a narrow score rail.',
        desktop: true,
      },
    ],
    steps: [
      'Black opens. Drag a disc or tap a point and confirm.',
      'Trap an opposing line between your discs to flip it. Every direction counts.',
      'If you have no move you pass automatically. When neither side can play, most discs wins.',
    ],
    credit: 'Classic Reversi.',
  },
};
