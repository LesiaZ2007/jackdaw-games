import type { TrackEntry } from '@jackdaw/server';
import { describe, expect, it } from 'vitest';
import {
  frame,
  historyOf,
  howFar,
  howLong,
  pageName,
  placeName,
  rangeStart,
  screenName,
  sentence,
  shapeOf,
  strangers,
  sums,
} from './sums';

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
  it('offers only visits by people who gave no name and played nothing', () => {
    const marked: TrackEntry[] = [
      { kind: 'visit', at, who: 'aaaaaaaaaaaa' },
      { kind: 'joined', at, name: 'Wren', code: 'WREN', who: 'bbbbbbbbbbbb' },
      { kind: 'visit', at: at - min, who: 'bbbbbbbbbbbb' },
    ];
    expect(strangers([...entries, ...marked])).toEqual([entries[5], marked[0]]);
  });

  it('counts games, places and people', () => {
    const s = sums(entries);
    expect(s.games).toEqual([{ key: 'risk', count: 1 }]);
    expect(s.places).toEqual([
      { key: 'Chicago, IL, United States', count: 1, lat: 41.9, lon: -87.6 },
      { key: 'Somewhere unknown', count: 1 },
    ]);
    const chicagoIl = 'Chicago, IL, United States';
    expect(s.people).toEqual([
      { key: 'wren', name: 'Wren', named: true, seen: at, days: 1, games: 1, place: chicagoIl },
      {
        ...{ key: 'rook', name: 'Rook', named: true, seen: at - 5 * min },
        ...{ days: 1, games: 1, place: chicagoIl },
      },
      {
        ...{ key: `visit ${at - 9 * min}`, name: 'Someone', named: false, seen: at - 9 * min },
        ...{ days: 1, games: 0, place: null },
      },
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

  it('follows one device through its days, from before it gave a name', () => {
    const day = 24 * 60 * min;
    const log: TrackEntry[] = [
      {
        ...{ kind: 'finished', at, code: 'WREN', gameId: 'risk', ms: 9 * min },
        ...{ players: ['Wren', 'Rook'], whos: ['w1', 'r1'], winners: ['Wren'] },
      },
      {
        ...{ kind: 'started', at: at - 9 * min, code: 'WREN', gameId: 'risk' },
        ...{ players: ['Wren', 'Rook'], whos: ['w1', 'r1'] },
      },
      { kind: 'visit', at: at - 20 * min, who: 'x1', place: chicago },
      {
        ...{ kind: 'visit', at: at - day, who: 'w1', via: 'LinkedIn', device: 'phone' },
        pages: [
          { path: '/', at: at - day, secs: 40, depth: 50 },
          { path: '/games/risk', at: at - day + min },
          { path: '/', at: at - day + 2 * min, depth: 10 },
        ],
      },
    ];
    const total = sums(log);
    expect(total.people.map((p) => [p.name, p.days, p.games])).toEqual([
      ['Wren', 2, 1],
      ['Rook', 1, 1],
      ['Someone in Chicago', 1, 0],
    ]);
    // Going back to a page doesn't make another visitor of it.
    expect(total.pages[0]).toEqual({ key: '/', count: 1, depth: 50 });
    const wren = historyOf(log, 'wren');
    expect(wren).toMatchObject({ won: 1, via: 'LinkedIn', devices: ['phone'] });
    expect(wren.steps.map((s) => (s.kind === 'page' ? s.look.path : s.entry.kind))).toEqual([
      ...['finished', 'started', '/', '/games/risk', '/', 'visit'],
    ]);
    expect(historyOf(log, 'rook').steps).toMatchObject([{ won: false }, {}]);
    expect(historyOf(log, 'device x1').steps).toHaveLength(1);
    expect([45, 720, 3600, 3900].map(howLong)).toEqual(['45 s', '12 min', '1 h', '1 h 5 min']);
  });

  it('counts systems, models, screens and who came back', () => {
    const seen = (who: string, ago: number, screen?: TrackEntry['screen']): TrackEntry => ({
      kind: 'visit',
      at: at - ago * 24 * 60 * min,
      who,
      screen,
    });
    const phone = { system: 'Android', model: 'Pixel 10', size: [412, 915], window: [412, 780] };
    const laptop = { system: 'Windows', size: [1536, 864], window: [1536, 730] };
    const log = [
      seen('w1', 0, phone as TrackEntry['screen']),
      seen('w1', 1, phone as TrackEntry['screen']),
      seen('r1', 2, laptop as TrackEntry['screen']),
      seen('x1', 3),
    ];
    const s = sums(log);
    expect(s.systems).toEqual([
      { key: 'Android', count: 2 },
      { key: 'Windows', count: 1 },
    ]);
    expect(s.models).toEqual([{ key: 'Pixel 10', count: 2 }]);
    expect(s.sizes.map((t) => t.key)).toEqual(['412 × 915', '1536 × 864']);
    expect(s.shapes.map((t) => t.key)).toEqual(['20:9, upright', '16:9']);
    expect(s.widths.map((t) => t.key)).toEqual(['400 to 599', '1400 to 1599']);
    expect(s.returning).toEqual([
      { key: 'One day', count: 2 },
      { key: '2 or 3 days', count: 1 },
    ]);
    expect(log.map(screenName)[0]).toBe('Android, Pixel 10 · 412 × 915');
    expect(screenName(log[3]!)).toBeNull();
    expect(historyOf(log, 'device w1').screens).toEqual(['Android, Pixel 10 · 412 × 915']);
    expect([shapeOf([390, 844]), shapeOf([1440, 900])]).toEqual(['19.5:9, upright', '16:10']);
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
