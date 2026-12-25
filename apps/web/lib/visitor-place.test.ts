import { trackFrom } from '@jackdaw/server';
import { describe, expect, it } from 'vitest';
import { setVisitorPlace } from './visitor-place';

describe('setVisitorPlace', () => {
  it('passes on the place Cloudflare gave, accents and all', () => {
    const headers = new Headers({ 'x-player-token': 'kept' });
    setVisitorPlace(headers, { city: 'Łódź', regionCode: 'LD', country: 'PL' });
    expect(trackFrom(headers).place).toEqual({ city: 'Łódź', region: 'LD', country: 'PL' });
    expect(headers.get('x-player-token')).toBe('kept');
  });

  it('drops a place the visitor made up', () => {
    const headers = new Headers({
      'x-vercel-ip-city': 'Atlantis',
      'x-vercel-ip-country': 'ZZ',
      'x-vercel-ip-country-region': 'AT',
      'x-open-next-city': 'Atlantis',
      'x-open-next-region': 'AT',
      'x-open-next-country': 'ZZ',
    });
    setVisitorPlace(headers, undefined);
    expect([...headers.keys()]).toEqual([]);
  });
});
