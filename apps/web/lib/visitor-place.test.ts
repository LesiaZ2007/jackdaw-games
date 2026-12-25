import { trackFrom } from '@jackdaw/server';
import { describe, expect, it } from 'vitest';
import { setVisitorPlace } from './visitor-place';

describe('setVisitorPlace', () => {
  it('passes on the place Cloudflare gave, accents and all', () => {
    const headers = new Headers({ 'x-player-token': 'kept' });
    setVisitorPlace(headers, {
      city: 'Łódź',
      regionCode: 'LD',
      country: 'PL',
      latitude: '51.77058',
      longitude: '19.47395',
    });
    expect(trackFrom(headers).place).toEqual({
      city: 'Łódź',
      region: 'LD',
      country: 'PL',
      lat: 51.8,
      lon: 19.5,
    });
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
      'x-vercel-ip-latitude': '1',
      'x-vercel-ip-longitude': '2',
      'x-open-next-latitude': '1',
      'x-open-next-longitude': '2',
    });
    setVisitorPlace(headers, undefined);
    expect([...headers.keys()]).toEqual([]);
  });
});
