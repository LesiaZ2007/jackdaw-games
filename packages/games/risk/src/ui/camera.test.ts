import { MAPS } from '../maps';
import { describe, expect, it } from 'vitest';
import {
  battleCamera,
  between,
  covers,
  EDGE,
  hold,
  lens,
  pin,
  project,
  extent,
  sharpSheet,
  spread,
  underSheet,
  unproject,
  wholeMap,
} from './camera';

const MAP: [number, number] = [1000, 620];
/** Lands in the corners and the middle. */
const LANDS: [number, number][] = [
  [60, 60],
  [940, 70],
  [280, 520],
  [890, 500],
  [500, 300],
];
const FRAMES: [number, number][] = [
  [350, 430],
  [900, 640],
  [1260, 980],
];

describe('the war table camera', () => {
  it('shows all of every land of every map on a TV', () => {
    for (const map of Object.values(MAPS)) {
      const cam = wholeMap(extent(map.territories), 1240, 890, 15).cam;
      const l = lens(cam, 1240, 890);
      for (const t of map.territories)
        for (const [, x, y] of t.path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
          const p = project(l, Number(x), Number(y));
          expect(p.x > 0 && p.x < 1240 && p.y > 0 && p.y < 890, `${map.id} ${t.id}`).toBe(true);
        }
    }
  });

  it('finds the map point under any spot in the frame', () => {
    for (const [w, h] of FRAMES) {
      const l = lens({ cx: 480, cy: 300, px: 1.7, tilt: 42 }, w, h);
      for (const [sx, sy] of [
        [0, 0],
        [w, 0],
        [w / 3, h / 2],
        [w, h],
      ] as const) {
        const p = project(l, ...unproject(l, sx, sy));
        expect(p.x).toBeCloseTo(sx, 4);
        expect(p.y).toBeCloseTo(sy, 4);
      }
    }
  });

  it('is a plain flat map with no tilt', () => {
    const l = lens({ cx: 500, cy: 310, px: 2, tilt: 0 }, 800, 600);
    expect(project(l, 510, 300)).toEqual({ x: 420, y: 280, f: 1 });
  });

  it('shows every land, as big as they go', () => {
    for (const [w, h] of FRAMES) {
      const { cam, close } = wholeMap(LANDS, w, h, 42);
      const s = spread(lens(cam, w, h), LANDS);
      expect(s.x0).toBeGreaterThan(-1);
      expect(s.x1).toBeLessThan(w + 1);
      expect(s.y0).toBeGreaterThan(-1);
      expect(s.y1).toBeLessThan(h + 1);
      expect(Math.max((s.x1 - s.x0) / w, (s.y1 - s.y0) / h)).toBeCloseTo(1, 2);
      expect(close.px).toBeGreaterThan(cam.px * 1.3);
    }
  });

  it('pins a map point under a finger', () => {
    const l = lens({ cx: 400, cy: 200, px: 1.4, tilt: 42 }, 390, 500);
    const at = unproject(l, 100, 80);
    const moved = lens(pin(l, at, 220, 300), 390, 500);
    const p = project(moved, ...at);
    expect(p.x).toBeCloseTo(220, 3);
    expect(p.y).toBeCloseTo(300, 3);
  });

  it('never loses the board, and brings a battle inside the frame', () => {
    for (const [w, h] of FRAMES) {
      const whole = wholeMap(LANDS, w, h, 42).cam;
      const far = hold({ cx: 9000, cy: -9000, px: 3, tilt: 42 }, MAP, w, h, whole, 8);
      expect(far.cx).toBeLessThan(MAP[0]);
      expect(far.cy).toBeGreaterThan(-MAP[1]);
      const [a, b]: [number, number][] = [
        [300, 200],
        [360, 260],
      ];
      const l = lens(battleCamera(a!, b!, w, h, whole), w, h);
      for (const t of [a!, b!]) {
        const p = project(l, ...t);
        expect(p.x > 0 && p.x < w && p.y > 0 && p.y < h).toBe(true);
      }
    }
  });

  it('glides from one view to the other', () => {
    const [a, b] = [
      { cx: 0, cy: 0, px: 1, tilt: 40 },
      { cx: 10, cy: 20, px: 4, tilt: 50 },
    ];
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1)).toEqual(b);
    expect(between(a, b, 0.5).px).toBeCloseTo(2);
  });
});

describe('the sheets a view is drawn on', () => {
  const size: [number, number] = [1000, 620];
  const frames = [
    [390, 600, 14, { room: 60, side: 0 }],
    [1491, 746, 38, { room: 0, side: 332 }],
    [1920, 1080, 15, { room: 0, side: 0 }],
  ] as const;
  it.each(frames)('have all of any view in a %i by %i frame', (w, h, tilt, clear) => {
    const { cam, close } = wholeMap(LANDS, w, h, tilt, clear);
    const under = underSheet(size, w, h, cam, clear);
    const views = [
      ...[1, close.px / cam.px, 2, 8].flatMap((by) =>
        [-9000, 500, 9000].flatMap((cx) =>
          [-9000, 300, 9000].map((cy) =>
            hold({ cx, cy, px: cam.px * by, tilt }, size, w, h, cam, 8, clear),
          ),
        ),
      ),
      ...(
        [
          [60, 40, 120, 30],
          [900, 540, 960, 560],
          [60, 110, 960, 130],
        ] as const
      ).flatMap(([ax, ay, bx, by]) => {
        const to = battleCamera([ax, ay], [bx, by], w, h, cam, clear);
        return [0, 0.25, 0.5, 0.75, 1].map((u) => between(cam, to, u));
      }),
    ];
    for (const v of views) {
      expect(covers(under, lens(v, w, h))).toBe(true);
      expect(covers(sharpSheet(lens(v, w, h)), lens(v, w, h))).toBe(true);
    }
    expect((under.x1 - under.x0) * (under.y1 - under.y0) * under.px ** 2).toBeCloseTo(2.5 * w * h);
  });
  it('leave room to drag by hand, but not without end', () => {
    const cam = { cx: 500, cy: 320, px: 4, tilt: 38 };
    const s = sharpSheet(lens(cam, 390, 600));
    expect(covers(s, lens({ ...cam, cx: 505 }, 390, 600))).toBe(true);
    expect(covers(s, lens({ ...cam, cx: 700 }, 390, 600))).toBe(false);
  });
});

describe('what floats over the map', () => {
  const size: [number, number] = [1000, 620];
  const [w, h, tilt, clear] = [390, 600, 14, { room: 60, side: 0 }];
  const { cam, close } = wholeMap(LANDS, w, h, tilt, clear);

  it('leaves the lands clear of the buttons at the top and bottom when it opens', () => {
    const s = spread(lens(hold(close, size, w, h, cam, 8, clear), w, h), LANDS);
    expect(s.y0).toBeGreaterThan(clear.room - 1);
    expect(s.y1).toBeLessThan(h - clear.room + 1);
  });
  it('lets the far edges be dragged out from under them, and no further', () => {
    for (const [cy, y, at] of [
      [-9000, -EDGE.top, clear.room],
      [9000, size[1] + EDGE.bottom, h - clear.room],
    ] as const) {
      const l = lens(hold({ cx: 500, cy, px: 3, tilt }, size, w, h, cam, 8, clear), w, h);
      expect(project(l, 500, y).y).toBeCloseTo(at, 3);
    }
  });
  it('leaves every land and a battle beside the panel on a laptop', () => {
    const side = { room: 0, side: 332 };
    const { cam: whole } = wholeMap(LANDS, 1491, 746, 30, side);
    const l = lens(hold(whole, size, 1491, 746, whole, 8, side), 1491, 746);
    expect(spread(l, LANDS).x0).toBeGreaterThan(331);
    expect(spread(l, LANDS).x1).toBeLessThan(1492);
    const b = lens(battleCamera([60, 40], [120, 30], 1491, 746, whole, side), 1491, 746);
    expect(project(b, 60, 40).x).toBeGreaterThan(332);
  });
});
