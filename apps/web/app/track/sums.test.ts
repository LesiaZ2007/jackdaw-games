import type { TrackEntry } from '@jackdaw/server';
import { describe, expect, it } from 'vitest';
import { frame, howFar, pageName, placeName, rangeStart, sentence, sums } from './sums';

const at = new Date(2026, 11, 25, 20, 15).getTime();
const min = 60_000;
const chicago = { city: 'Chicago', region: 'IL', country: 'US', lat: 41.9, lon: -87.6 };
const names = (id: string) => ({ risk: 'Risk' })[id] ?? id;

const entries: TrackEntry[] = [
  { kind: 'finished', at, code: 'WREN', gameId: 'risk', players: ['Wren'], winners: [] },
  { kind: 'started', at: at - 5 * min, gameId: 'risk', players: ['Wren', 'Rook'], bots: 2 },
  { kind: 'joined', at: at - 6 * min, name: 'rook', code: 'WREN', place: chicago },
  { kind: 'created', at: at - 7 * min, name: 'Wren', code: 'WREN', gameId: 'risk' },
  { kind: 'visit', at: at - 8 * min, name: 'Wren', place: chicago, device: 'phone' },
  { kind: 'visit', at: at - 9 * min },
];

describe('/track sums', () => {
  it('counts games, places and people', () => {
    const s = sums(entries);
    expect(s.games).toEqual([{ key: 'risk', count: 1 }]);
    expect(s.places).toEqual([
      { key: 'Chicago, IL, United States', count: 1, lat: 41.9, lon: -87.6 },
      { key: 'Somewhere unknown', count: 1 },
    ]);
    expect(s.people).toEqual([
      { name: 'Wren', seen: at, games: 1, place: 'Chicago, IL, United States' },
      { name: 'Rook', seen: at - 5 * min, games: 1, place: 'Chicago, IL, United States' },
    ]);
  });

  it('counts sources and how far down each page people got', () => {
    const visit = (via: string | undefined, ...pages: TrackEntry['pages'] & object) =>
      ({ kind: 'visit', at, via, pages }) as TrackEntry;
    const s = sums([
      visit('LinkedIn', { path: '/', depth: 80, reached: 'Card games' }),
      visit('LinkedIn', { path: '/', depth: 20, reached: 'New' }, { path: '/games/risk' }),
      visit(undefined, { path: '/', depth: 60, reached: 'Card games' }),
    ]);
    expect(s.unplaced).toBe(3);
    expect(s.sources).toEqual([
      { key: 'LinkedIn', count: 2 },
      { key: 'Not noted', count: 1 },
    ]);
    expect(s.pages).toEqual([
      { key: '/', count: 3, depth: 60, reached: 'Card games' },
      { key: '/games/risk', count: 1 },
    ]);
    expect(howFar(s.pages[0]!)).toBe('60% down, to Card games');
    expect(howFar({ depth: 100, reached: 'Card games' })).toBe('to the end');
    expect(howFar({ depth: 0 })).toBe('didn’t scroll');
    expect(howFar({})).toBeNull();
    expect(['/', '/games', '/about', '/games/risk'].map((p) => pageName(p, names))).toEqual([
      'Front page',
      'All the games',
      'About',
      'Risk',
    ]);
  });

  it('frames the map around its dots', () => {
    const one = frame([{ x: 2000, y: 1500 }]);
    expect(one.w).toBe(1000);
    expect(one.x).toBe(1500);
    const far = frame([
      { x: 0, y: 100 },
      { x: 3000, y: 900 },
    ]);
    expect(far.x).toBeLessThan(0);
    expect(far.x + far.w).toBeGreaterThan(3000);
    expect(far.y).toBe(0);
  });

  it('says each entry in words', () => {
    expect(entries.map((e) => sentence(e, names))).toEqual([
      'Risk ended with no winner',
      'Wren, Rook and 2 bots started Risk',
      'rook joined',
      'Wren opened a lobby for Risk',
      'Wren visited',
      'Someone visited',
    ]);
    expect(
      sentence({ kind: 'finished', at, gameId: 'risk', winners: ['Wren'], ms: 42 * min }, names),
    ).toBe('Wren won Risk after 42 min');
    expect(sentence({ kind: 'finished', at, gameId: 'risk' }, names)).toBe('Risk stopped early');
  });

  it('names places, leaving out region numbers', () => {
    expect(placeName({ city: 'Lyon', region: '69', country: 'FR' })).toBe('Lyon, France');
    expect(placeName({ country: 'T1' })).toBe('T1');
    expect(placeName(undefined)).toBeNull();
  });

  it('starts ranges at midnight here', () => {
    expect(rangeStart(at, 1)).toBe(new Date(2026, 11, 25).getTime());
    expect(rangeStart(at, 7)).toBe(new Date(2026, 11, 19).getTime());
  });
});
