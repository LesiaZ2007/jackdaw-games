'use client';

import { useEffect, useState } from 'react';
import { beside, toMap, WIDTH } from '@jackdaw/game-whereabouts/geo';
import { frame, type PlaceTally } from './sums';

interface Dot {
  name: string;
  count: number;
  x: number;
  y: number;
}

/** Where visits came from: a dot to a city, bigger the more there were. */
export function PlaceMap({ places, unplaced }: { places: PlaceTally[]; unplaced: number }) {
  const [world, setWorld] = useState<{ land: string; lakes: string; borders: string } | null>(null);
  useEffect(() => {
    let on = true;
    fetch('/games/whereabouts/world.json')
      .then((r) => r.json())
      .then((w) => on && setWorld(w))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);

  const spots = places.flatMap(({ key, count, lat, lon }): Dot[] =>
    lat === undefined || lon === undefined ? [] : [{ name: key, count, ...toMap({ lat, lon }) }],
  );
  if (spots.length === 0)
    return (
      <p className="track-map track-map--none">
        No spots to put on the map yet. New visits show up here.
      </p>
    );
  // Side by side across the date line, not at opposite ends of the map.
  const dots = spots.map((d) => ({ ...d, x: beside(d.x, spots[0]!.x) }));
  const { x, y, w, h } = frame(dots);
  const most = Math.max(...dots.map((d) => d.count));

  return (
    <figure className="track-map">
      <svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label="Map of where visits came from">
        {world &&
          [-WIDTH, 0, WIDTH]
            .filter((shift) => shift < x + w && shift + WIDTH > x)
            .map((shift) => (
              <g key={shift} transform={`translate(${shift})`}>
                <path className="track-map__land" d={world.land} />
                <path className="track-map__lakes" d={world.lakes} />
                <path className="track-map__borders" d={world.borders} />
              </g>
            ))}
        {/* The busiest first, so a small dot is never under a big one. */}
        {dots.map((d) => (
          <circle
            key={d.name}
            className="track-map__dot"
            cx={d.x}
            cy={d.y}
            r={w * (0.007 + 0.016 * Math.sqrt(d.count / most))}
          >
            <title>{`${d.name}: ${d.count}`}</title>
          </circle>
        ))}
      </svg>
      {unplaced > 0 && (
        <figcaption>
          {unplaced === 1 ? '1 visit isn’t' : `${unplaced} visits aren’t`} on the map: their spot
          wasn’t recorded.
        </figcaption>
      )}
    </figure>
  );
}
