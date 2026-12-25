import { describe, expect, it } from 'vitest';
import { lines, seen, WORLD } from './coast';

const island = 'M100 100l1 0 1 0 98 0 0 100-100 0z';

describe('the coastline at a size', () => {
  it('reads the paths it is kept as', () => {
    const [a, b] = lines(`${island}M10 20l5-5`);
    expect(a).toMatchObject({ closed: true, x0: 100, x1: 200, y0: 100, y1: 200 });
    expect(b).toMatchObject({ closed: false, at: [10, 20, 15, 15] });
  });
  it('keeps every point up close, and only what can be told apart from afar', () => {
    expect(seen(lines(island), 5, WORLD)).toBe('M100 100L101 100L102 100L200 100L200 200L100 200Z');
    expect(seen(lines(island), 0.1, WORLD)).toBe('M100 100L200 100L200 200L100 200Z');
  });
  it('leaves out what is outside the picture', () => {
    const far = { x0: 500, y0: 0, x1: 900, y1: 300 };
    expect(seen(lines(island), 5, far)).toBe('');
    const part = { x0: 90, y0: 90, x1: 150, y1: 300 };
    const wavy = lines('M100 100l100 0 10 10 0 10 0 10-10 70-100 0z');
    expect(seen(wavy, 5, part)).toBe('M100 100L200 100L200 200L100 200Z');
  });
});
