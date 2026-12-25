import { describe, expect, it } from 'vitest';
import { fineness, plain } from './ink';

describe('the inks', () => {
  it('writes mixed colors the way every canvas reads them', () => {
    expect(plain('color(srgb 1 0.5 0)')).toBe('rgba(255, 128, 0, 1)');
    expect(plain('color(srgb 0 0 0 / 0.5)')).toBe('rgba(0, 0, 0, 0.5)');
    expect(plain('rgb(1, 2, 3)')).toBe('rgb(1, 2, 3)');
  });
  it('is as fine as the screen, within reason', () => {
    expect(fineness(1000, 1000, 2)).toBe(2);
    expect(fineness(4000, 2250, 3)).toBe(1);
  });
});
