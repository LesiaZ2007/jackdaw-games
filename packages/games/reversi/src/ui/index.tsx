'use client';
import { helper } from './helper';
import { useState } from 'react';
import { Grid, Table, active, screens, style, type Screen } from '@jackdaw/boards/ui';
import { SolidBoard, Switches, useFlat } from '@jackdaw/boards/solid';
import { usePrefersReducedMotion, useTheme, type GameUi } from '@jackdaw/ui';
import { coord } from '@jackdaw/boards';
import { count, moves } from '../disc';
import type { Reversi } from '../rules';
import { DiscStage, across, down } from './scene';
import './orbit.css';

const open = (canvas: HTMLCanvasElement, onView: () => void) => new DiscStage(canvas, onView);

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
  // The board in 3D, unless this device chose the flat one, asked for less, or can't draw it.
  const calm = usePrefersReducedMotion(),
    flat = useFlat('reversi'),
    dark = useTheme() === 'dark',
    [fails, failed] = useState(0),
    [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3,
    solid = canTurn && flat === false,
    over = !!t.pauseUntil || !!screen.result;
  const chosen = mine ? options.find((m) => m.to === pick) : undefined;
  const label = (i: number) => (p.cells[i] === 1 ? 'black' : p.cells[i] ? 'white' : 'empty');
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
      art={solid && <div className="solid-ground" ref={setGround} aria-hidden="true" />}
      extra={
        <>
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
          {!screen.result && flat !== null && (
            <Switches game="reversi" flat={!solid} canTurn={canTurn} />
          )}
        </>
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
      {solid ? (
        <SolidBoard
          key={fails}
          ground={ground}
          open={open}
          input={{
            cells: p.cells,
            turn: p.turn,
            last: p.last ?? undefined,
            flips: p.flips,
            revision:
              t.ply +
              1000 * (t.rounds.length - (over && t.rounds.length ? 1 : 0)) +
              (over ? 0.5 : 0),
            over,
            won: over ? Math.sign(b - w) : 0,
            pick: chosen?.to,
            would: chosen?.flips ?? [],
            hints: !over && p.hints ? options.map((m) => m.to) : [],
            dark,
            flip: false,
          }}
          spots={p.cells.map((_, i) => ({
            x: across(i),
            z: down(i),
            r: 0.5,
            label: coord(i, 8) + ' ' + label(i),
          }))}
          last={p.last?.to}
          tap={mine ? tap : undefined}
          onFail={() => failed((n) => n + 1)}
        />
      ) : flat === null ? null : (
        <Grid
          p={p}
          revision={t.ply}
          w={8}
          selected={mine ? pick : undefined}
          dragPiece={() => <Face v={p.turn} />}
          tap={mine ? tap : undefined}
          label={label}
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
      )}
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
