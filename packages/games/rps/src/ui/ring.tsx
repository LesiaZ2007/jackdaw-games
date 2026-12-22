'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import type { Reaction } from '@jackdaw/engine';
import { roundWinners } from '../outcome';
import type { Pick, RoundResult, RpsTableView } from '../rules';
import { flipped, revealing } from './beat';
import { THROW_NAME, ThrowDisc, type DiscOutcome } from './throw';
import './ring.css';

/** How the round just played went for one player: a win, a loss, or a stand-off. */
export function outcomeOf(last: RoundResult, id: string): DiscOutcome {
  const won = roundWinners(last);
  return won.length === 0 ? 'draw' : won.includes(id) ? 'win' : 'loss';
}

/**
 * The scores as shown: while the three-beat count runs they stay as they were, so the points
 * pop only when the discs turn over.
 */
export function shownScores(table: RpsTableView, step: number): Record<string, number> {
  const last = table.history[table.history.length - 1];
  if (!last || step < 1 || step > 3) return table.scores;
  return Object.fromEntries(
    table.players.map((id) => [id, (table.scores[id] ?? 0) - (last.points[id] ?? 0)]),
  );
}

/** The round history as shown: the round being counted in is not written down yet. */
export function shownHistory(table: RpsTableView, step: number): RoundResult[] {
  return step >= 1 && step <= 3 ? table.history.slice(0, -1) : table.history;
}

/** The result line for a round, from the public throws only. */
export function resultLine(last: RoundResult): string {
  const winners = roundWinners(last);
  if (winners.length === 0) return 'Stand-off';
  const first = last.picks[winners[0]!]!;
  return winners.every((id) => last.picks[id] === first)
    ? `${THROW_NAME[first]} wins`
    : 'Top score shared';
}

/** Seat and disc sizes, in percent of the ring's width, by how many sit round it. */
function sizes(n: number) {
  if (n <= 3) return { t: 12, d: 13 };
  if (n <= 6) return { t: 11.5, d: 12.5 };
  if (n <= 8) return { t: 10.5, d: 11.5 };
  return { t: 9.5, d: 10.5 };
}

/** Where the seats sit, as a percent of the ring's width. */
const RIM = 37;

const CYCLE: Pick[] = ['rock', 'scissors', 'paper'];
const SPOT: Record<Pick, [number, number]> = {
  rock: [50, 20],
  scissors: [80, 74],
  paper: [20, 74],
};

/** Fine engraved line marks for the center cycle diagram (no filled discs). */
const ENGRAVED_MARK: Record<Pick, ReactNode> = {
  rock: (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11 45c-2-9 2-18 10-23 4-6 12-9 19-7 9 1 16 8 18 17 1 8-2 15-9 18-10 4-29 4-38-5z" />
      <path d="M19 39c6 2 10 4 14 9M36 16c-1 5 2 9 7 12" strokeWidth="2.1" opacity="0.8" />
    </g>
  ),
  paper: (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 8h21l10 10v38H17z" />
      <path d="M38 8v10h10M24 28h17M24 36h17M24 44h11" strokeWidth="2.1" opacity="0.8" />
    </g>
  ),
  scissors: (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="18" cy="44" r="6.5" />
      <circle cx="18" cy="20" r="6.5" />
      <path d="M23.5 40.5L54 18M23.5 23.5l30.5 22.5" />
      <circle cx="35" cy="32" r="1.8" fill="currentColor" />
    </g>
  ),
};

const MAT_TICKS = Array.from({ length: 72 }, (_, i) => {
  const deg = i * 5;
  const rad = ((deg - 90) * Math.PI) / 180;
  const major = deg % 90 === 0;
  const med = deg % 15 === 0;
  const rOut = 93;
  const rIn = major ? 85.5 : med ? 88.2 : 90.4;
  return {
    deg,
    major,
    med,
    x1: +(100 + rIn * Math.cos(rad)).toFixed(2),
    y1: +(100 + rIn * Math.sin(rad)).toFixed(2),
    x2: +(100 + rOut * Math.cos(rad)).toFixed(2),
    y2: +(100 + rOut * Math.sin(rad)).toFixed(2),
  };
});

const GRID_POS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180];

/** Circular bookbinder's cutting mat: ruled grid, degree ticks, and subtle cardinal scale numbers. */
function CuttingMat() {
  const clipId = `rps-mat-clip-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg className="rps-mat-svg" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <circle cx="100" cy="100" r="85" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {GRID_POS.map((v) => {
          const major = v === 100 || v === 50 || v === 150;
          const op = v === 100 ? 0.24 : major ? 0.16 : 0.1;
          return (
            <g key={v} stroke="currentColor" strokeWidth={major ? 0.55 : 0.35} opacity={op}>
              <line x1={v} y1="10" x2={v} y2="190" />
              <line x1="10" y1={v} x2="190" y2={v} />
            </g>
          );
        })}
        <circle
          cx="100"
          cy="100"
          r="56"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.45"
          opacity="0.18"
          strokeDasharray="2 3"
        />
      </g>
      <circle
        cx="100"
        cy="100"
        r="93"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.8"
        opacity="0.6"
      />
      <circle
        cx="100"
        cy="100"
        r="85"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.5"
        opacity="0.4"
      />
      {MAT_TICKS.map((t) => (
        <line
          key={t.deg}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke="currentColor"
          strokeWidth={t.major ? 0.9 : t.med ? 0.6 : 0.35}
          opacity={t.major ? 0.65 : t.med ? 0.45 : 0.28}
        />
      ))}
      <g
        className="rps-mat-nums"
        fill="currentColor"
        opacity="0.52"
        fontSize="4.6"
        textAnchor="middle"
        dominantBaseline="central"
      >
        <text x="108" y="19">
          0°
        </text>
        <text x="180" y="92">
          90°
        </text>
        <text x="109" y="181">
          180°
        </text>
        <text x="20" y="92">
          270°
        </text>
      </g>
    </svg>
  );
}

/** The engraved "what beats what" triangle: fine line marks and thin arrows on the mat. */
function BeatsDiagram() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const r = 15;
  return (
    <div
      className="rps-beats"
      role="img"
      aria-label="Rock beats scissors, scissors beats paper, paper beats rock."
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <defs>
          <marker
            id={`rps-arrow-${id}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerUnits="userSpaceOnUse"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto"
          >
            <path d="M1.5 1.5L8.5 5L1.5 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </marker>
        </defs>
        {CYCLE.map((from, i) => {
          const to = CYCLE[(i + 1) % 3]!;
          const [ax, ay] = SPOT[from];
          const [bx, by] = SPOT[to];
          const len = Math.hypot(bx - ax, by - ay);
          const ux = (bx - ax) / len;
          const uy = (by - ay) / len;
          return (
            <line
              key={from}
              x1={ax + ux * (r + 1)}
              y1={ay + uy * (r + 1)}
              x2={bx - ux * (r + 3)}
              y2={by - uy * (r + 3)}
              markerEnd={`url(#rps-arrow-${id})`}
            />
          );
        })}
      </svg>
      {CYCLE.map((p) => (
        <span
          key={p}
          className="rps-beats__mark"
          style={{ left: `${SPOT[p][0]}%`, top: `${SPOT[p][1]}%` }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 64 64" focusable="false">
            {ENGRAVED_MARK[p]}
          </svg>
        </span>
      ))}
    </div>
  );
}

/** What fills the middle of the ring: the diagram, the count, then the round's result line. */
function Middle({
  table,
  step,
  last,
}: {
  table: RpsTableView;
  step: number;
  last: RoundResult | undefined;
}) {
  const finished = table.round > table.rounds;
  if (step >= 1 && step <= 3) {
    return (
      <div className="rps-count">
        <span className="rps-count__chits" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= step ? 'is-on' : undefined} />
          ))}
        </span>
        <b key={step} className="rps-count__word">
          {['One', 'Two', 'Three'][step - 1]}
        </b>
      </div>
    );
  }
  if (last && flipped(step)) {
    return (
      <div className="rps-result">
        <b className="rps-result__line">{resultLine(last)}</b>
        <span className="rps-result__round">Round {last.round}</span>
      </div>
    );
  }
  if (finished) return <p className="rps-mid__note">Final tally</p>;
  return <BeatsDiagram />;
}

/**
 * The ring: a printed duelling ring on the table with everyone seated round it (you at the
 * bottom). In front of each player, toward the middle, lies their disc: an empty dashed circle
 * while they think, a face-down disc once they have thrown, their throw once the round turns over.
 */
export function Ring({
  table,
  players,
  me,
  step,
  reactions,
  tv,
}: {
  table: RpsTableView;
  players: ScreenPlayer[];
  me?: string;
  step: number;
  reactions?: Reaction[];
  tv?: boolean;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const n = table.players.length;
  const { t, d } = sizes(n);
  const inward = t / 2 + d / 2 + 1.2;
  const start = me ? Math.max(0, table.players.indexOf(me)) : 0;
  const order = [...table.players.slice(start), ...table.players.slice(0, start)];
  const last = table.history[table.history.length - 1];
  const onRing = last !== undefined && revealing(step);
  const up = flipped(step);
  const picked = new Set(table.picked);

  return (
    <div className="rps-ringbox">
      <div
        className={tv ? 'rps-ring rps-ring--tv' : 'rps-ring'}
        data-n={n}
        style={{ '--rt': t, '--rd': d } as CSSProperties}
      >
        <div className="rps-ring__table" aria-hidden="true">
          <CuttingMat />
        </div>
        <div className="rps-ring__mid">
          <Middle table={table} step={step} last={last} />
        </div>
        <ul className="rps-ring__seats" aria-label="The ring">
          {order.map((id, k) => {
            const angle = Math.PI + (k / n) * Math.PI * 2;
            const sx = Math.sin(angle);
            const cy = Math.cos(angle);
            const p = byId.get(id);
            const pick = onRing ? (last.picks[id] ?? null) : null;
            const state = pick
              ? `threw ${THROW_NAME[pick]}`
              : picked.has(id)
                ? 'has thrown'
                : 'is thinking';
            const pts = onRing && up ? (last.points[id] ?? 0) : 0;
            const slot = pick || picked.has(id);
            return (
              <li key={id} style={{ display: 'contents' }}>
                <span
                  className={id === me ? 'rps-seat rps-seat--me' : 'rps-seat'}
                  data-plate={cy > 0.3 ? 'above' : 'below'}
                  style={{ left: `${50 + RIM * sx}%`, top: `${50 - RIM * cy}%` }}
                >
                  <span className="rps-seat__tok">
                    {p && <Token avatar={p.avatar} away={!p.online} />}
                    <PlayerReaction reactions={reactions} playerId={id} name={name(id)} />
                  </span>
                  <span className="rps-seat__plate" title={name(id)} aria-hidden="true">
                    {id === me ? 'You' : name(id)}
                  </span>
                  <span className="rps-sr">
                    {name(id)}
                    {id === me ? ' (you)' : ''} {state}.
                  </span>
                </span>
                <span
                  className="rps-slot"
                  style={{
                    left: `${50 + (RIM - inward) * sx}%`,
                    top: `${50 - (RIM - inward) * cy}%`,
                  }}
                >
                  {slot ? (
                    <ThrowDisc
                      pick={pick}
                      up={up && onRing}
                      art={up && onRing}
                      outcome={onRing && up ? outcomeOf(last, id) : null}
                    />
                  ) : (
                    <span className="rps-slot__empty" />
                  )}
                  {last && pts > 0 && (
                    <b key={last.round} className="rps-slot__gain" aria-hidden="true">
                      +{pts}
                    </b>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
