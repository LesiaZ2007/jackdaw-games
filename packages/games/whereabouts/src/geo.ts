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
/** The copy of x nearest to another: the map repeats every WIDTH. */
export const beside = (x: number, to: number): number => x - Math.round((x - to) / WIDTH) * WIDTH;
export const fromMap = (x: number, y: number): Spot => ({
  lat: (2.5 / RAD) * (Math.atan(Math.exp(0.8 * (miller(TOP) - y / UNIT))) - Math.PI / 4),
  lon: ((((x / 20) % 360) + 360) % 360) - 180,
});

/** Kilometers between two places, over the ground. */
export function distance(a: Spot, b: Spot): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The shortest way from a to b over the ground, as map points. The line is unbroken: it may leave
 * the map on one side, since the map repeats there.
 */
export function route(a: Spot, b: Spot, steps = 48): { x: number; y: number }[] {
  const v = ({ lat, lon }: Spot) => {
    const c = Math.cos(lat * RAD);
    return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)] as const;
  };
  const p = v(a);
  const q = v(b);
  const w = distance(a, b) / 6371;
  const s = Math.sin(w);
  const start = toMap(a);
  // The same spot, or opposite ends of the earth, where every way is as short as any other.
  if (Math.abs(s) < 1e-4) {
    const end = toMap(b);
    return [start, { x: beside(end.x, start.x), y: end.y }];
  }
  const out = [start];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const f = Math.sin((1 - t) * w) / s;
    const g = Math.sin(t * w) / s;
    const [x, y, z] = [0, 1, 2].map((k) => f * p[k]! + g * q[k]!) as [number, number, number];
    const at = toMap({
      lat: Math.atan2(z, Math.hypot(x, y)) / RAD,
      lon: Math.atan2(y, x) / RAD,
    });
    out.push({ x: beside(at.x, out.at(-1)!.x), y: at.y });
  }
  return out;
}
