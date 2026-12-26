import { memo } from 'react';
import type { Scene } from './scene';

/** Painted ships in whatever open water the island leaves in the corners. They are pictures of
 * their own and only ever slide, so the browser never has to draw the sea again. */

interface Berth {
  src: string;
  left: number;
  top: number;
  size: number;
  /** The compass rose, which lies still. */
  rose: boolean;
}

/** Smaller than this, a ship is only a smudge. */
const LEAST = 46;

export function berthsIn(scene: Scene, w: number, h: number): Berth[] {
  if (!w || !h || scene.L.tiles.some((_, i) => !scene.land(i))) return [];
  const [x0, y0, bw, bh] = scene.box;
  const k = Math.min(w / bw, h / bh);
  const ox = (w - bw * k) / 2 - x0 * k;
  const oy = (h - bh * k) / 2 - y0 * k;
  // Keep clear of the lands with their shallows, and of the harbors.
  const blobs = [
    ...scene.L.tiles.map((_, i) => ({ ...scene.tile(i), r: 1.5 })),
    ...scene.harbours.map((q) => ({ ...q.at, r: 0.45 })),
  ].map((p) => ({ x: p.x * k + ox, y: p.y * k + oy, r: p.r * k }));
  const free = (l: number, t: number, s: number) =>
    blobs.every((b) => {
      const dx = Math.max(l - b.x, 0, b.x - l - s);
      const dy = Math.max(t - b.y, 0, b.y - t - s);
      return Math.hypot(dx, dy) > b.r;
    });
  const most = Math.min(w * 0.24, h * 0.3, 210);
  return [
    [1, 0.03],
    [0, 0.62],
    [1, 0.98],
    [0, 0.04],
  ].flatMap(([side, down], n): Berth[] => {
    for (let size = most; size >= LEAST; size -= 6) {
      const top = (h - size) * down!;
      const near = side ? w - size - 4 : 4;
      if (!free(near, top, size)) continue;
      // As far in from the edge as fits, up to a third of its own size.
      const inward = near + (side ? -1 : 1) * size * 0.3;
      const left = free(inward, top, size) ? inward : near;
      const rose = n === 2;
      const src = rose ? '/games/catan/compass.webp' : `/games/catan/ship-${n + 1}.webp`;
      return [{ src, left, top, size, rose }];
    }
    return [];
  });
}

export const SeaLife = memo(function SeaLife({
  scene,
  w,
  h,
}: {
  scene: Scene;
  w: number;
  h: number;
}) {
  return berthsIn(scene, w, h).map((b, n) => (
    <img
      key={n}
      src={b.src}
      alt=""
      draggable={false}
      className={b.rose ? 'isl-ship isl-ship--rose' : `isl-ship isl-ship--${n}`}
      style={{ left: b.left, top: b.top, width: b.size, height: b.size }}
    />
  ));
});
