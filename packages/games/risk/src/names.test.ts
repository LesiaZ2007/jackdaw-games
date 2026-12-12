import { describe, expect, it } from 'vitest';
import { shortName } from './ui/names';

describe('shortName', () => {
  it('shortens compass words in long names', () => {
    expect(shortName('Western United States')).toBe('W. US');
    expect(shortName('Northwest Territory')).toBe('NW Territory');
    expect(shortName('Southern Europe')).toBe('S. Europe');
    expect(shortName('Great Britain')).toBe('Gt. Britain');
    expect(shortName('Central America')).toBe('C. America');
    expect(shortName('Eastern Australia')).toBe('E. Australia');
  });
  it('leaves short or plain names alone', () => {
    expect(shortName('Siberia')).toBe('Siberia');
    expect(shortName('East Africa')).toBe('E. Africa');
    expect(shortName('Afghanistan')).toBe('Afghanistan');
    expect(shortName('Madagascar')).toBe('Madagascar');
  });
});
