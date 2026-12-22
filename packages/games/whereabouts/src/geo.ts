/**
 * The map: Miller's projection, 20 units to a degree of longitude, cut at 84° north and 60° south.
 * `world.json` holds the land in these units, so a point and the coast always agree.
 */
export const WIDTH = 7200;
export const TOP = 84;
export const BOTTOM = -60;
const RAD = Math.PI / 180;
const miller = (lat: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD));
const UNIT = WIDTH / (2 * Math.PI);
export const HEIGHT = Math.round((miller(TOP) - miller(BOTTOM)) * UNIT);

export interface Spot {
  lat: number;
  lon: number;
}
export const toMap = ({ lat, lon }: Spot): { x: number; y: number } => ({
  x: (lon + 180) * 20,
  y: (miller(TOP) - miller(Math.max(BOTTOM, Math.min(TOP, lat)))) * UNIT,
});
export const fromMap = (x: number, y: number): Spot => ({
  lat: (2.5 / RAD) * (Math.atan(Math.exp(0.8 * (miller(TOP) - y / UNIT))) - Math.PI / 4),
  lon: x / 20 - 180,
});

/** Kilometers between two places, over the ground. */
export function distance(a: Spot, b: Spot): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The shortest way from a to b as map points, in two pieces when it crosses the map's edge. */
export function route(a: Spot, b: Spot, steps = 48): { x: number; y: number }[][] {
  const v = ({ lat, lon }: Spot) => {
    const c = Math.cos(lat * RAD);
    return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)] as const;
  };
  const p = v(a);
  const q = v(b);
  const w = distance(a, b) / 6371;
  if (w < 1e-6) return [[toMap(a), toMap(b)]];
  const out: { x: number; y: number }[][] = [[]];
  let last: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(w) || 1e-9;
    const f = Math.sin((1 - t) * w) / s;
    const g = Math.sin(t * w) / s;
    const [x, y, z] = [0, 1, 2].map((k) => f * p[k]! + g * q[k]!) as [number, number, number];
    const spot = { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD };
    if (last !== null && Math.abs(spot.lon - last) > 180) {
      const edge = last > 0 ? 180 : -180;
      out.at(-1)!.push(toMap({ lat: spot.lat, lon: edge }));
      out.push([toMap({ lat: spot.lat, lon: -edge })]);
    }
    last = spot.lon;
    out.at(-1)!.push(toMap(spot));
  }
  return out;
}
