'use client';

import type { ReactNode } from 'react';
import type { MapDef, MapId } from '../maps';

/*
 * The engraver's work on each board: a title cartouche and each continent's name lettered in
 * the sea. All of it is drawn flat in map units, and none of it can be tapped.
 */

type Pt = [number, number];

/** The title panel: a double-ruled plate with rolled ends. */
function Cartouche({
  at: [x, y],
  w,
  title,
  sub,
}: {
  at: Pt;
  w: number;
  title: string;
  sub: string;
}) {
  const h = w * 0.34;
  const [l, t] = [x - w / 2, y - h / 2];
  const [r, a, b] = [l + w, t + h * 0.28, t + h * 0.72];
  const tail = h * 0.42;
  return (
    <g className="rk-orn">
      {/* ribbon ends behind the plate, cut to a swallowtail */}
      <path
        d={`M${l + 4} ${a}H${l - tail}L${l - tail * 0.6} ${y}L${l - tail} ${b}H${l + 4}ZM${r - 4} ${a}H${r + tail}L${r + tail * 0.6} ${y}L${r + tail} ${b}H${r - 4}Z`}
        className="rk-orn__paper"
      />
      <rect x={l} y={t} width={w} height={h} className="rk-orn__plate" />
      <rect x={l + 3} y={t + 3} width={w - 6} height={h - 6} />
      <text x={x} y={y + h * 0.04} className="rk-orn__title" fontSize={h * 0.42}>
        {title}
      </text>
      <text x={x} y={y + h * 0.33} className="rk-orn__sub" fontSize={h * 0.14}>
        {sub}
      </text>
    </g>
  );
}

interface Decor {
  /** Where each continent's name is lettered (in the sea where there's room). */
  names: Record<string, Pt>;
  /** Drawn in the sea, under the land. */
  sea: ReactNode;
}

const DECOR: Record<MapId, Decor> = {
  world: {
    names: {
      'north-america': [86, 300],
      'south-america': [168, 420],
      europe: [384, 158],
      africa: [436, 418],
      asia: [905, 258],
      australia: [915, 540],
    },
    sea: <Cartouche at={[118, 535]} w={176} title="The World" sub="Drawn for Jackdaw" />,
  },
  realm: {
    names: {
      northmarch: [188, 13],
      crownlands: [470, 100],
      wolds: [830, 13],
      saltmarsh: [560, 610],
      fells: [168, 608],
      isles: [836, 606],
    },
    sea: <Cartouche at={[472, 52]} w={150} title="The Realm" sub="Drawn for Jackdaw" />,
  },
  skerries: {
    names: {
      'great-skerry': [600, 172],
      northholm: [104, 300],
      saltreach: [176, 596],
      gannets: [870, 24],
      teeth: [474, 522],
      wyvern: [905, 612],
    },
    sea: <Cartouche at={[368, 300]} w={140} title="The Skerries" sub="Drawn for Jackdaw" />,
  },
  twin: {
    names: {
      westmark: [235, 68],
      eastreach: [622, 70],
      ashfall: [462, 305],
      lowhollow: [230, 568],
      sunmarch: [925, 548],
      stones: [500, 545],
    },
    sea: <Cartouche at={[520, 55]} w={150} title="Twin Crowns" sub="Drawn for Jackdaw" />,
  },
};

/** The sea's ornaments and the continents' names (under the land). */
export function SeaDecor({ map }: { map: MapDef }) {
  const d = DECOR[map.id];
  return (
    <g className="rk-decor" aria-hidden="true">
      {d.sea}
      {map.continents.map((c) => {
        const at = d.names[c.id];
        if (!at) return null;
        return (
          <text
            key={c.id}
            x={at[0]}
            y={at[1]}
            className="rk-continent-name"
            fontSize={map.id === 'world' ? 14 : 11}
          >
            {c.name.replace(/^The /, '')}
            <tspan className="rk-continent-name__bonus"> +{c.bonus}</tspan>
          </text>
        );
      })}
    </g>
  );
}
