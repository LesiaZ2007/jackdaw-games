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
  sheetFor,
  unproject,
  wholeMap,
} from './camera';

const MAP: [number, number] = [1000, 620];
const FRAMES: [number, number][] = [
  [350, 430],
  [900, 640],
  [1260, 980],
];

describe('the war table camera', () => {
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

  it('shows the whole board, edge to edge', () => {
    for (const [w, h] of FRAMES) {
      const { cam, cover } = wholeMap(MAP, w, h, 42);
      const l = lens(cam, w, h);
      for (const x of [-EDGE.side, MAP[0] + EDGE.side])
        for (const y of [-EDGE.top, MAP[1] + EDGE.bottom]) {
          const p = project(l, x, y);
          expect(p.x).toBeGreaterThan(-1);
          expect(p.x).toBeLessThan(w + 1);
          expect(p.y).toBeGreaterThan(-1);
          expect(p.y).toBeLessThan(h + 1);
        }
      expect(cover).toBeGreaterThanOrEqual(1);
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
      const whole = wholeMap(MAP, w, h, 42).cam;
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

describe('the sheet a moving view is drawn on', () => {
  const size: [number, number] = [1000, 640];
  const frames: [number, number][] = [
    [390, 600],
    [1440, 800],
    [1920, 1080],
  ];
  it.each(frames)('has all of a flight in a %i by %i frame, and stays small', (w, h) => {
    const { cam } = wholeMap(size, w, h, 38);
    for (const to of [
      battleCamera([60, 110], [120, 130], w, h, cam),
      battleCamera([900, 540], [960, 560], w, h, cam),
      battleCamera([60, 110], [960, 130], w, h, cam),
    ]) {
      const s = sheetFor(lens(cam, w, h), to, size);
      for (let u = 0; u <= 1; u += 0.05)
        expect(covers(s, lens(between(cam, to, u), w, h), size)).toBe(true);
      expect((s.x1 - s.x0) * (s.y1 - s.y0) * s.px ** 2).toBeLessThan(4.01 * w * h);
    }
  });
  it('leaves room to drag by hand, but not without end', () => {
    const cam = { cx: 500, cy: 320, px: 4, tilt: 38 };
    const s = sheetFor(lens(cam, 390, 600), null, size);
    expect(covers(s, lens({ ...cam, cx: 520 }, 390, 600), size)).toBe(true);
    expect(covers(s, lens({ ...cam, cx: 700 }, 390, 600), size)).toBe(false);
  });
});

describe('the open sea on phones', () => {
  const size: [number, number] = [1000, 620];
  const [w, h, tilt, room] = [390, 600, 14, 60];
  const { cam, cover } = wholeMap(size, w, h, tilt, room);

  it('keeps the board clear of the buttons at the top and bottom when it opens', () => {
    const l = lens(hold({ ...cam, px: cam.px * cover }, size, w, h, cam, 8, room), w, h);
    expect(project(l, 0, -EDGE.top).y).toBeGreaterThan(room - 1);
    expect(project(l, 0, size[1] + EDGE.bottom).y).toBeLessThan(h - room + 1);
  });
  it('lets the far edges be dragged out from under them, and no further', () => {
    for (const [cy, y, at] of [
      [-9000, -EDGE.top, room],
      [9000, size[1] + EDGE.bottom, h - room],
    ] as const) {
      const l = lens(hold({ cx: 500, cy, px: 3, tilt }, size, w, h, cam, 8, room), w, h);
      expect(project(l, 500, y).y).toBeCloseTo(at, 3);
    }
  });
  it('draws water past the edge of the board, for a flight to a border at its corner', () => {
    const to = battleCamera([60, 40], [120, 30], w, h, cam, room);
    const s = sheetFor(lens(cam, w, h), to, null);
    expect(s.y0).toBeLessThan(-EDGE.top);
    // A big frame to redraw, so it's kept smaller than a flight's sheet elsewhere.
    expect((s.x1 - s.x0) * (s.y1 - s.y0) * s.px ** 2).toBeLessThan(1.51 * w * h);
    for (let u = 0; u <= 1; u += 0.05)
      expect(covers(s, lens(between(cam, to, u), w, h), null)).toBe(true);
  });
});
