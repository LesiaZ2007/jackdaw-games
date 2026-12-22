'use client';
import { useState } from 'react';
import { Grid, Table, active, screens, style, type Screen } from '@jackdaw/boards/ui';
import type { GameUi } from '@jackdaw/ui';
import { coord } from '@jackdaw/boards';
import { count, moves } from '../disc';
import type { Reversi } from '../rules';
import './orbit.css';

function Eclipse() {
  return (
    <svg viewBox="0 0 320 110" fill="none" stroke="currentColor" strokeWidth="1.4">
      <ellipse cx="160" cy="54" rx="157" ry="24" />
      <ellipse cx="160" cy="54" rx="116" ry="35" strokeDasharray="2 4" />
      <path d="M1 54H319M160 0V108M14 14H37M25 3V26M284 95H307M296 84V106" />
      {[18, 74, 160, 246, 302].map((x, i) => (
        <g
          key={x}
          transform={'translate(' + x + ' 54) scale(' + (i === 2 ? 2.5 : i % 2 ? 1.45 : 0.85) + ')'}
        >
          <circle r="17" fill="var(--sun)" stroke="var(--night)" />
          <path
            d={
              [
                'M0 -17A17 17 0 0 0 0 17Z',
                'M0 -17A17 17 0 1 0 0 17A10 17 0 0 0 0 -17',
                'M0 -16A16 16 0 1 0 0 16A16 16 0 1 0 0 -16',
                'M0 -17A17 17 0 1 1 0 17A10 17 0 0 1 0 -17',
                'M0 -17A17 17 0 0 1 0 17Z',
              ][i]
            }
            fill="var(--night)"
            stroke="none"
          />
        </g>
      ))}
    </svg>
  );
}
function Face({ v, delay = 0 }: { v: number; delay?: number }) {
  return (
    <span className="orbitdisc-coin" data-side={v} style={style({ '--delay': delay + 'ms' })}>
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="29" />
        <path
          d="M38 10A23 23 0 1 0 54 39A22 22 0 0 1 38 10ZM44 17L46 23L52 25L46 27L44 33L42 27L36 25L42 23Z"
          fill="var(--sun)"
        />
      </svg>
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="29" />
        <circle cx="32" cy="32" r="11" fill="var(--night)" />
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            transform={'rotate(' + i * 22.5 + ' 32 32)'}
            d={i % 2 ? 'M32 12V17' : 'M32 8V17'}
            strokeWidth="2.4"
          />
        ))}
      </svg>
    </span>
  );
}
function Game(screen: Screen<Reversi>) {
  const { tableView: t, sendAction } = screen,
    p = t.p,
    mine = active(screen);
  const [pick, set] = useState<number>();
  const options = moves(p.cells, p.turn),
    [b, w] = count(p);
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
      labels={['Moon · ' + b, 'Sun · ' + w]}
      art={<Eclipse />}
      status={p.passed ? (p.turn === 1 ? 'Sun passes' : 'Moon passes') : undefined}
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
        selected={pick}
        dragPiece={() => <Face v={p.turn} />}
        tap={mine ? tap : undefined}
        label={(i) => (p.cells[i] === 1 ? 'moon' : p.cells[i] ? 'sun' : 'empty')}
        art={
          <svg viewBox="0 0 800 800" fill="var(--star)">
            <g opacity=".48" fill="none" stroke="var(--star)" strokeWidth="1.2">
              {[170, 264, 367, 382].map((r) => (
                <circle
                  key={r}
                  cx="400"
                  cy="400"
                  r={r}
                  strokeDasharray={r % 2 ? '5 6' : undefined}
                />
              ))}
              <path d="M0 400H800M400 0V800M0 0L800 800M0 800L800 0" />
            </g>
            {Array.from({ length: 160 }, (_, i) => (
              <circle key={i} cx={(i * 137) % 800} cy={(i * i * 47) % 799} r={i % 5 ? 1.35 : 2.5} />
            ))}
            {[202, 206, 602, 606].map((i) => (
              <path
                key={i}
                transform={'translate(' + (i % 10) * 100 + ' ' + Math.floor(i / 100) * 100 + ')'}
                d="M0 -12L3 -3L12 0L3 3L0 12L-3 3L-12 0L-3 -3Z"
              />
            ))}
          </svg>
        }
        paint={({ v, i, selected }) => {
          const j = p.last?.to ?? i;
          const distance = Math.max(Math.abs((i % 8) - (j % 8)), Math.abs((i >> 3) - (j >> 3)));
          return v ? (
            <Face v={v} delay={p.flips.includes(i) ? distance * 32 : 0} />
          ) : selected ? (
            <Face v={p.turn} />
          ) : p.hints && options.some((m) => m.to === i) ? (
            <i />
          ) : null;
        }}
      />
    </Table>
  );
}
export const reversiUi: GameUi = {
  ...screens(Game),
  art: { band: 'vert', field: 'semee', glyph: 'eclipse' },
  about: {
    description:
      'Moon against sun in an eclipse chart. A single well-placed disc can turn an entire row.',
    steps: [
      'Moon opens. Drag a disc or tap a point and confirm.',
      'Trap an opposing line between your discs to flip it. Every direction counts.',
      'If you have no move you pass automatically. When neither side can play, most discs wins.',
    ],
    credit: 'Classic Reversi.',
  },
};
