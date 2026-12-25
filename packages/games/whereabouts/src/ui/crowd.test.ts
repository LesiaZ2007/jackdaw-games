import { describe, expect, it } from 'vitest';
import { apart, letter } from './crowd';

describe('the last map', () => {
  it('tells pins in the same spot apart, and leaves the place itself in sight', () => {
    const place = { x: 200, y: 200, r: 12 };
    const pins = apart(
      Array.from({ length: 6 }, () => ({ x: 201, y: 200, r: 16 })),
      [place],
      800,
      400,
    );
    pins.forEach((a, i) => {
      expect(Math.hypot(a.x - place.x, a.y - place.y)).toBeGreaterThan(24);
      for (const b of pins.slice(0, i))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(24);
    });
  });
  it('leaves a pin on its own where it is, and none outside the picture', () => {
    const [a, b] = apart(
      [
        { x: 100, y: 100, r: 16 },
        { x: 799, y: 2, r: 16 },
      ],
      [],
      800,
      400,
    );
    expect(a).toEqual({ x: 100, y: 100, r: 16 });
    expect(b).toMatchObject({ x: 784, y: 16 });
  });
  it('letters a name on the free side', () => {
    const mark = { x: 760, y: 200, r: 12, w: 120, h: 30 };
    const [name] = letter([mark], [], 800, 400);
    expect(name!.x + name!.w).toBeLessThan(760);
    const [other] = letter([{ ...mark, x: 400 }], [{ x: 440, y: 200, r: 16 }], 800, 400);
    expect(other!.x + other!.w).toBeLessThan(400);
  });
});
