'use client';

import { memo, type CSSProperties, type KeyboardEvent } from 'react';
import { NEUTRAL, type Owner } from '../board';
import type { MapDef } from '../maps';
import { armyColour } from './armies';

/*
 * The drawing on the war table: the land standing on its cliffs, and the lands
 * picked or fought over, raised. Everything marked `rk-ink` is inked onto a canvas (ink.ts) and not
 * shown here; what's left is what you tap and what moves. It never re-renders while the view moves: line widths that keep
 * their size on screen come from CSS variables on the svg (--px, pixels per map unit).
 */

/** A land changing hands: its old owner's color, and where the winners came in. */
export interface Flood {
  land: string;
  was: string;
  at: [number, number];
}

export interface BoardProps {
  map: MapDef;
  owner: Owner;
  seats: readonly string[];
  selected?: string | null;
  targets: readonly string[];
  fog: boolean;
  onPick?: (territory: string) => void;
}

const LAYERS = [1, 0.8, 0.6, 0.4, 0.2];
/** The engraver's hatching over lands out of sight. */
const HATCHING = Array.from({ length: 360 }, (_, i) => `M-100 ${i * 6.35 - 200}l1400 -1094`).join(
  '',
);

export const Board = memo(function Board({
  map,
  owner,
  seats,
  selected,
  targets,
  fog,
  onPick,
}: BoardProps) {
  const byId = new Map(map.territories.map((t) => [t.id, t]));
  const own = (pid: string) => ({ '--rk-own': armyColour(pid, seats) }) as CSSProperties;
  const aiming = targets.length > 0;
  return (
    <>
      <path d={map.sea} className="rk-ink rk-coast-halo" />
      {map.lanes.map(([a, b]) => {
        const [ta, tb] = [byId.get(a)!, byId.get(b)!];
        const ends = { x1: ta.label[0], y1: ta.label[1], x2: tb.label[0], y2: tb.label[1] };
        return (
          <g key={`${a}-${b}`}>
            <line {...ends} className="rk-ink rk-lane rk-lane--water" />
            <line {...ends} className="rk-ink rk-lane" />
          </g>
        );
      })}
      {LAYERS.map((d) => (
        <path
          key={d}
          d={map.sea}
          className="rk-ink rk-cliff"
          style={{ transform: `translateY(calc(var(--cliff) * ${d}))` }}
        />
      ))}
      {map.territories.map((t) => {
        const hidden = fog && !(t.id in owner);
        const who = owner[t.id] ?? NEUTRAL;
        const isTarget = targets.includes(t.id);
        const cls = [
          'rk-terr',
          hidden && 'is-fog',
          t.id === selected && 'is-selected',
          isTarget && 'is-target',
          aiming && !isTarget && t.id !== selected && 'is-dim',
          onPick && 'is-pickable',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <g
            key={t.id}
            className={cls}
            data-t={t.id}
            data-owner={hidden ? 'fog' : who}
            style={own(who)}
            onClick={() => onPick?.(t.id)}
            {...(onPick
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': t.name,
                  'aria-pressed': t.id === selected,
                  onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    onPick(t.id);
                  },
                }
              : {})}
          >
            <title>{t.name}</title>
            <path d={t.path} className="rk-ink rk-terr__land" />
            {hidden && <path d={HATCHING} className="rk-ink rk-fog-line" data-clip={t.path} />}
            <path d={t.path} className="rk-ink rk-terr__edge" data-clip={t.path} />
            <path d={t.path} className="rk-ink rk-terr__line" />
            <path d={t.path} className="rk-terr__tap" />
          </g>
        );
      })}
      {Object.entries(map.regions ?? {}).map(([id, d]) => (
        <g key={id} className="rk-region">
          <path d={d} className="rk-ink rk-region__outer" />
          <path d={d} className="rk-ink rk-region__inner" />
        </g>
      ))}
      <path d={map.sea} className="rk-ink rk-coast" />
    </>
  );
});

/**
 * Lands lifted off the board, drawn again on top; the buttons under them stay where they are. None
 * of it is inked, so raising a land never inks the board again.
 */
export const Raised = memo(function Raised({
  map,
  owner,
  seats,
  raised,
  flood,
  fog,
  uid,
}: Pick<BoardProps, 'map' | 'owner' | 'seats' | 'fog'> & {
  raised: readonly string[];
  flood: Flood | null;
  uid: string;
}) {
  const byId = new Map(map.territories.map((t) => [t.id, t]));
  const own = (pid: string) => ({ '--rk-own': armyColour(pid, seats) }) as CSSProperties;
  return (
    <>
      <defs>
        {raised.map((id) => (
          <clipPath id={`${uid}-${id}`} key={id}>
            <path d={byId.get(id)?.path} />
          </clipPath>
        ))}
      </defs>
      <g className="rk-raised" aria-hidden="true">
        {raised.map((id) => {
          const t = byId.get(id);
          if (!t || (fog && !(id in owner))) return null;
          const who = owner[id] ?? NEUTRAL;
          const filling = flood?.land === id ? flood : null;
          return (
            <g key={id} style={own(who)}>
              {[2, 0, -2].map((y) => (
                <path
                  key={y}
                  d={t.path}
                  className="rk-raised__wall"
                  transform={`translate(0 ${y})`}
                />
              ))}
              <g transform="translate(0 -5)">
                <g style={filling ? own(filling.was) : undefined}>
                  <path d={t.path} className="rk-raised__land" />
                </g>
                <g clipPath={`url(#${uid}-${id})`}>
                  {filling && (
                    <g transform={`translate(${filling.at[0]} ${filling.at[1]})`}>
                      <circle r="300" className="rk-flood" />
                    </g>
                  )}
                  <path d={t.path} className="rk-terr__edge" />
                </g>
                <path d={t.path} className="rk-raised__line" />
              </g>
            </g>
          );
        })}
      </g>
    </>
  );
});
