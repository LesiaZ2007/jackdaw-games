'use client';

import { memo, type CSSProperties, type KeyboardEvent } from 'react';
import { NEUTRAL, type Owner } from '../board';
import type { MapDef } from '../maps';
import { armyColour } from './armies';
import { EDGE } from './camera';
import { SeaDecor } from './decor';

/*
 * The drawing on the war table: the board's rim, the land standing on its cliffs, and the lands
 * picked or fought over, raised. It never re-renders while the view moves: line widths that keep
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
  /** Lands raised off the board. */
  raised: readonly string[];
  flood: Flood | null;
  fog: boolean;
  onPick?: (territory: string) => void;
  uid: string;
}

const LAYERS = [1, 0.8, 0.6, 0.4, 0.2];

export const Board = memo(function Board({
  map,
  owner,
  seats,
  selected,
  targets,
  raised,
  flood,
  fog,
  onPick,
  uid,
}: BoardProps) {
  const [w, h] = map.viewBox;
  const byId = new Map(map.territories.map((t) => [t.id, t]));
  const own = (pid: string) => ({ '--rk-own': armyColour(pid, seats) }) as CSSProperties;
  const aiming = targets.length > 0;
  return (
    <>
      <defs>
        {fog && (
          <pattern
            id={`${uid}-fog`}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-38)"
          >
            <path d="M0 1.2h5" className="rk-fog-line" />
          </pattern>
        )}
        {map.territories.map((t) => (
          <clipPath id={`${uid}-${t.id}`} key={t.id}>
            <path d={t.path} />
          </clipPath>
        ))}
      </defs>
      <g className="rk-rim" aria-hidden="true">
        <rect
          x={-EDGE.side + 2}
          y={h + 7}
          width={w + 2 * EDGE.side - 4}
          height={EDGE.bottom - 9}
          className="rk-rim__side"
        />
        <rect x={-6} y={-6} width={w + 12} height={h + 12} className="rk-rim__wood" />
        <rect x={0} y={0} width={w} height={h} className="rk-rim__gilt" />
      </g>
      <path d={map.sea} className="rk-coast-halo" />
      <SeaDecor map={map} />
      {map.lanes.map(([a, b]) => {
        const [ta, tb] = [byId.get(a)!, byId.get(b)!];
        const ends = { x1: ta.label[0], y1: ta.label[1], x2: tb.label[0], y2: tb.label[1] };
        return (
          <g key={`${a}-${b}`}>
            <line {...ends} className="rk-lane rk-lane--water" />
            <line {...ends} className="rk-lane" />
          </g>
        );
      })}
      {LAYERS.map((d) => (
        <path
          key={d}
          d={map.sea}
          className="rk-cliff"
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
            <path d={t.path} className="rk-terr__land" />
            {hidden && <path d={t.path} className="rk-terr__fog" fill={`url(#${uid}-fog)`} />}
            <path d={t.path} className="rk-terr__edge" clipPath={`url(#${uid}-${t.id})`} />
            <path d={t.path} className="rk-terr__line" />
          </g>
        );
      })}
      {Object.entries(map.regions ?? {}).map(([id, d]) => (
        <g key={id} className="rk-region">
          <path d={d} className="rk-region__outer" />
          <path d={d} className="rk-region__inner" />
        </g>
      ))}
      <path d={map.sea} className="rk-coast" />
      {/* Raised lands are drawn again on top; the buttons under them stay where they are. */}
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
