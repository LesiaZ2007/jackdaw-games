'use client';
import { useState } from 'react';
import type { GameUi } from '@jackdaw/ui';
import { Grid, Table, screens, active, type Screen } from '@jackdaw/boards/ui';
import { handicap, point, place, score, type Go } from '../board';
import './go.css';
function Wood({ n }: { n: number }) {
  return (
    <svg viewBox={'0 0 ' + n + ' ' + n} aria-hidden="true">
      <g fill="none" stroke="var(--grain)" strokeWidth=".019" opacity=".48">
        {Array.from({ length: 100 }, (_, j) => {
          const x = (j / 99) * n,
            dx = x - n * 0.27,
            y = n * 0.38;
          const bend = 0.48 * Math.sign(dx) * Math.exp(-dx * dx);
          return (
            <path
              key={j}
              d={
                'M' +
                x +
                ' 0 Q' +
                (x + 0.13 * Math.sin(j)) +
                ' ' +
                y * 0.6 +
                ' ' +
                x +
                ' ' +
                y * 0.72 +
                ' C' +
                (x + bend) +
                ' ' +
                y +
                ' ' +
                (x + bend) +
                ' ' +
                y +
                ' ' +
                x +
                ' ' +
                y * 1.35 +
                ' S' +
                (x - 0.08) +
                ' ' +
                n +
                ' ' +
                x +
                ' ' +
                n
              }
            />
          );
        })}
        {[0.045, 0.11, 0.2, 0.26].map((x) => (
          <ellipse key={x} cx={n * 0.27} cy={n * 0.38} rx={x} ry={x * 2.5} />
        ))}
      </g>
      <g stroke="var(--line)" strokeWidth={n * 0.0022}>
        {Array.from({ length: n }, (_, j) => (
          <path
            key={j}
            d={'M.5 ' + (j + 0.5) + 'H' + (n - 0.5) + 'M' + (j + 0.5) + ' .5V' + (n - 0.5)}
          />
        ))}
      </g>
      {handicap(n, n === 19 ? 9 : 5).map((i) => (
        <circle
          key={i}
          cx={(i % n) + 0.5}
          cy={Math.floor(i / n) + 0.5}
          r=".105"
          fill="var(--line)"
        />
      ))}
    </svg>
  );
}
function Stone({ v }: { v: number }) {
  return (
    <svg
      viewBox="0 0 50 50"
      className="sugi-stone"
      fill={v === 1 ? 'var(--slate)' : 'var(--shell)'}
      stroke="var(--slate)"
      strokeWidth="1.6"
    >
      <circle cx="25" cy="26" r="22" />
      <path
        d="M8 26A17 17 0 0 1 25 9M12 20Q13 16 22 13"
        stroke={v === 1 ? 'var(--shell)' : 'var(--grain)'}
        opacity=".55"
        fill="none"
      />
    </svg>
  );
}
function Game(screen: Screen<Go>) {
  const { tableView: t, sendAction: send } = screen,
    p = t.p,
    { n } = p;
  const [ghost, pick] = useState<number>(),
    [seen, setSeen] = useState(t.ply);
  if (seen !== t.ply) {
    setSeen(t.ply);
    pick(undefined);
  }
  const marking = p.passes === 2,
    mine = active(screen);
  function tap(i: number) {
    if (marking ? !p.cells[i] : !!p.cells[i]) return;
    if (marking || (i === ghost && legal)) {
      void send?.({ type: 'move', to: i });
      pick(undefined);
    } else pick(i);
  }
  const legal =
    ghost !== undefined && !p.banned.includes(ghost) && !!place(p.cells, ghost, p.turn, p.n);
  const lens = (i: number) => (
    <>
      <div>
        {Array.from({ length: 9 }, (_, k) => {
          const x = (i % n) + (k % 3) - 1,
            j = i + (Math.floor(k / 3) - 1) * n + (k % 3) - 1;
          const v = x >= 0 && x < n ? p.cells[j] : 0;
          return <span key={k}>{v ? <Stone v={v} /> : k === 4 && <Stone v={p.turn} />}</span>;
        })}
      </div>
      {point(i, n)}
    </>
  );
  const totals = marking ? score(p) : p.captures;
  return (
    <Table
      screen={screen}
      world={n === 19 ? 'sugi sugi-fine' : 'sugi'}
      shape={1}
      sides={[
        { name: 'Black', mark: <Stone v={1} />, score: totals[0] },
        { name: 'White', mark: <Stone v={-1} />, score: totals[1] },
      ]}
      art={<div className="sugi-print" />}
      status={
        marking
          ? p.agreed
            ? 'Review score'
            : 'Mark dead'
          : ghost !== undefined && !legal
            ? 'Illegal point'
            : p.passes
              ? 'Passed'
              : undefined
      }
      extra={
        <p className="sugi-terms">
          {p.territory ? 'Territory' : 'Area'} · Komi {p.komi} · {marking ? 'Score' : 'Captures'}
        </p>
      }
      controls={
        mine &&
        (marking ? (
          <>
            <button onClick={() => send?.({ type: 'agree' })}>Agree</button>
            <button onClick={() => send?.({ type: 'resume' })}>Resume</button>
          </>
        ) : (
          <>
            <button disabled={!legal} onClick={() => tap(ghost!)}>
              Confirm {ghost !== undefined && point(ghost, n)}
            </button>
            <button onClick={() => send?.({ type: 'pass' })}>Pass</button>
          </>
        ))
      }
    >
      <Grid
        w={n}
        p={p}
        revision={p.moves}
        selected={ghost}
        letters="ABCDEFGHJKLMNOPQRST"
        art={<Wood n={n} />}
        tap={mine ? tap : undefined}
        loupe={mine ? lens : undefined}
        dragPiece={() => (marking ? null : <Stone v={p.turn} />)}
        label={(i) =>
          p.dead.includes(i) ? 'dead' : p.cells[i] === 1 ? 'black' : p.cells[i] ? 'white' : 'empty'
        }
        paint={({ i, v, selected }) => (
          <>
            {v ? (
              <Stone v={v} />
            ) : selected ? (
              <span className="sugi-ghost">
                <Stone v={p.turn} />
              </span>
            ) : null}
            {p.dead.includes(i) && <b>×</b>}
          </>
        )}
      />
    </Table>
  );
}
export const goUi: GameUi = {
  ...screens(Game),
  art: { band: 'vert', field: 'fretty', glyph: 'stones' },
  about: {
    description:
      'Fence off more of the board than the other side, and take the stones they leave without air.',
    pictures: [
      {
        src: '/games/go/phone.webp',
        alt: 'Go on a phone: black and white stones on a wooden board, beside a print of a samurai fighting with a Go board.',
      },
      {
        src: '/games/go/desktop.webp',
        alt: 'Go on a laptop: black and white stones on a wooden board, beside a print of a samurai fighting with a Go board.',
        desktop: true,
      },
    ],
    steps: [
      'Black opens unless Black has handicap stones. Tap a point twice or confirm to place.',
      'Take away a group’s last adjacent empty point to capture it. Suicide and repeated board positions are illegal.',
      'Pass twice, mark dead groups and agree on the score. Resume if you disagree.',
      'Area counts enclosed points and live stones. Territory counts enclosed points and prisoners. White adds komi.',
    ],
    credit:
      'Traditional Go. The print is by Utagawa Kuniyoshi: Satō Tadanobu fights off his attackers with a Go board. Public domain.',
  },
  optionHelp: {
    komi: 'Points added to White. Choose 0.5 for a handicap game.',
    handicap: 'Black starts with these stones. White plays first.',
  },
};
