import { describe, expect, it } from 'vitest';
import {
  across,
  bowAt,
  centre,
  corner,
  flat,
  isWide,
  over,
  project,
  unproject,
  type Frame,
} from './camera';

const frames: Frame[] = [
  [360, 480],
  [390, 560],
  [768, 760],
  [1180, 560],
  [1920, 850],
  [620, 300],
].map(([w, h]) => ({ w: w!, h: h!, wide: isWide(w!, h!) }));

describe('the sea camera', () => {
  it('finds the square that was pressed, from every view', () => {
    for (const f of frames)
      for (const side of [0, 1] as const)
        for (const cam of [flat(f, side), over(f, side), over(f, side, 37, 0.72), across(f)])
          for (const cell of [0, 9, 45, 90, 99]) {
            const [x, y] = centre(f, side, cell);
            const [px, py] = project(cam, f, x, y);
            const back = unproject(cam, f, px, py);
            expect(back[0]).toBeCloseTo(x, 5);
            expect(back[1]).toBeCloseTo(y, 5);
          }
  });

  it('keeps the whole sea, letters and numbers in the frame while aiming', () => {
    for (const f of frames)
      for (const side of [0, 1] as const) {
        const [x, y] = corner(f, side);
        for (const [cx, cy] of [
          [x - 0.5, y - 0.5],
          [x + 10, y - 0.5],
          [x - 0.5, y + 10],
          [x + 10, y + 10],
        ] as const) {
          const [px, py] = project(flat(f, side), f, cx, cy);
          expect(px).toBeGreaterThanOrEqual(0);
          expect(px).toBeLessThanOrEqual(f.w);
          expect(py).toBeGreaterThanOrEqual(0);
          expect(py).toBeLessThanOrEqual(f.h);
        }
      }
  });

  it('gives a phone squares wide enough to aim at', () => {
    const f = frames[0]!;
    const [x, y] = corner(f, 1);
    const [a] = project(flat(f, 1), f, x, y);
    const [b] = project(flat(f, 1), f, x + 1, y);
    expect(b - a).toBeGreaterThan(27);
  });
});

describe('bowAt', () => {
  it('holds a ship by its middle', () => {
    expect(bowAt([4.5, 3.5], 'h', 5, 2)).toBe(32);
    expect(bowAt([4.5, 3.5], 'v', 3, 1)).toBe(24);
  });
  it('keeps every ship on the sea', () => {
    expect(bowAt([9.9, 9.9], 'h', 5, 2)).toBe(95);
    expect(bowAt([-3, 12], 'v', 4, 0)).toBe(60);
  });
});
