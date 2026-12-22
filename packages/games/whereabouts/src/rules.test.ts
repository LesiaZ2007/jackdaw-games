import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { distance, fromMap, HEIGHT, route, toMap, WIDTH } from './geo';
import { CAPITALS, CITIES, LANDMARKS } from './places';
import { choose, pointsFor, SHOW_MS, whereabouts, type WhereaboutsState } from './rules';

const rng = createRng(7);
const T0 = 1_000_000;
const start = (ids: string[], places = 3): WhereaboutsState =>
  whereabouts.setup({
    playerIds: ids,
    options: { places, kind: 'mix', seconds: 40 },
    rng: createRng(3),
    now: T0,
  });
const pin = (s: WhereaboutsState, id: string, lat: number, lon: number, at = T0 + 5_000) =>
  whereabouts.applyAction(s, id, { type: 'pin', round: s.round, lat, lon }, rng, at);

describe('the map', () => {
  it('goes there and back', () => {
    for (const spot of [
      { lat: 0, lon: 0 },
      { lat: 51.5, lon: -0.1 },
      { lat: -54.8, lon: -68.3 },
      { lat: 78.2, lon: 179.9 },
    ]) {
      const { x, y } = toMap(spot);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(HEIGHT);
      const back = fromMap(x, y);
      expect(back.lat).toBeCloseTo(spot.lat, 6);
      expect(back.lon).toBeCloseTo(spot.lon, 6);
    }
  });
  it('measures over the ground and crosses the date line', () => {
    // London to New York is about 5,570 km.
    expect(distance({ lat: 51.507, lon: -0.128 }, { lat: 40.713, lon: -74.006 })).toBeCloseTo(
      5570,
      -1,
    );
    expect(distance({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBeCloseTo(222.4, 0);
    const way = route({ lat: 35, lon: 140 }, { lat: 37, lon: -122 });
    // Out over the right-hand edge without a break, and it ends on the next copy of the map.
    expect(way.at(-1)!.x).toBeCloseTo(toMap({ lat: 37, lon: -122 }).x + WIDTH, 3);
    way.slice(1).forEach((p, i) => expect(p.x).toBeGreaterThan(way[i]!.x));
    expect(route({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toHaveLength(2);
    expect(fromMap(toMap({ lat: 37, lon: -122 }).x + WIDTH, 0).lon).toBeCloseTo(-122, 6);
  });
});

describe('the places', () => {
  const all = [...CAPITALS, ...CITIES, ...LANDMARKS];
  it('are each listed once, on the map, with somewhere to be', () => {
    const names = all.map(([n, w]) => `${n}, ${w}`);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const [name, where, lat, lon] of all) {
      expect(name.length, name).toBeLessThan(26);
      expect(where, name).toMatch(/\p{L}/u);
      expect(Math.abs(lon), name).toBeLessThanOrEqual(180);
      expect(lat > -58 && lat < 80, name).toBe(true);
    }
  });
  it('are where they should be, for a few checked by hand', () => {
    const at = (n: string) => all.find((r) => r[0] === n)!;
    const near = (n: string, lat: number, lon: number) =>
      expect(distance({ lat: at(n)[2], lon: at(n)[3] }, { lat, lon }), n).toBeLessThan(40);
    near('Kyiv', 50.45, 30.52);
    near('Cartagena', 10.39, -75.51);
    near('Hyderabad', 17.39, 78.49);
    near('Santa Cruz', -17.78, -63.18);
    near('Machu Picchu', -13.16, -72.55);
    near('Uluru', -25.34, 131.04);
  });
  it('come in an order that keeps everyone moving', () => {
    for (let seed = 1; seed < 30; seed++) {
      const r = createRng(seed);
      const list = choose('mix', 15, (x) => r.shuffle(x));
      expect(list).toHaveLength(15);
      list.slice(1).forEach((p, i) => expect(distance(p, list[i]!)).toBeGreaterThanOrEqual(1500));
    }
  });
});

describe('whereabouts', () => {
  it('scores a pin by how close it is', () => {
    expect([0, 25, 1825, 20_000].map(pointsFor)).toEqual([1000, 1000, 368, 0]);
  });

  it('keeps the place and the pins to itself until everyone is in', () => {
    let s = start(['a', 'b']);
    const { lat, lon } = s.places[0]!;
    s = pin(s, 'a', lat, lon);
    for (const v of [whereabouts.getTableView(s), whereabouts.getPlayerView(s, 'b')]) {
      expect(v.answer).toBeNull();
      expect(v.pinned).toEqual(['a']);
      expect(v.totals).toEqual({ a: 0, b: 0 });
      expect(JSON.stringify(v)).not.toContain(String(lat));
      for (const p of s.places.slice(1)) expect(JSON.stringify(v)).not.toContain(p.name);
    }
    s = pin(s, 'b', 0, 0);
    expect(s.phase).toBe('show');
    const v = whereabouts.getTableView(s);
    expect(v.answer!.guesses.a!.points).toBe(1000);
    expect(v.totals.a).toBe(1000);
  });

  it('moves on when everyone is ready, or by itself', () => {
    let s = pin(pin(start(['a', 'b']), 'a', 0, 0), 'b', 1, 1);
    s = whereabouts.applyAction(s, 'a', { type: 'next', round: 0 }, rng, T0);
    expect(s.round).toBe(0);
    s = whereabouts.applyAction(s, 'b', { type: 'next', round: 0 }, rng, T0);
    expect(s).toMatchObject({ round: 1, phase: 'ask' });
    const t = whereabouts.nextTimer!(s)!;
    s = whereabouts.onTimer!(s, t.id, rng, t.at);
    expect(s).toMatchObject({ phase: 'show', round: 1 });
    expect(s.guesses[1]).toEqual({ a: null, b: null });
    s = whereabouts.onTimer!(s, whereabouts.nextTimer!(s)!.id, rng, t.at + SHOW_MS);
    expect(s.round).toBe(2);
  });

  it('refuses a second pin and one for a place that has gone', () => {
    const s = pin(start(['a', 'b']), 'a', 0, 0);
    expect(() => pin(s, 'a', 1, 1)).toThrow(/already in/);
    expect(() =>
      whereabouts.applyAction(s, 'b', { type: 'pin', round: 1, lat: 0, lon: 0 }, rng, T0),
    ).toThrow(/has gone/);
  });

  it('bots play a whole game, and sharper ones score more', () => {
    const score = { easy: 0, normal: 0, hard: 0 };
    for (const level of ['easy', 'normal', 'hard'] as const)
      for (let seed = 1; seed <= 10; seed++) {
        const r = createRng(seed);
        let s = whereabouts.setup({
          playerIds: ['a', 'b'],
          options: { places: 7, kind: 'mix', seconds: 40 },
          rng: r,
          now: T0,
        });
        let now = T0;
        for (let i = 0; i < 400 && s.phase !== 'over'; i++) {
          now += 1500;
          for (const playerId of ['a', 'b']) {
            const action = whereabouts.bot!({
              view: whereabouts.getPlayerView(s, playerId),
              playerId,
              now,
              level,
              rng: r,
            } as never) as never;
            if (action) s = whereabouts.applyAction(s, playerId, action, r, now);
          }
        }
        expect(s.phase).toBe('over');
        const res = whereabouts.getResult(s)!;
        expect(res.standings).toHaveLength(2);
        score[level] += Object.values(whereabouts.getTableView(s).totals).reduce(
          (a, b) => a + b,
          0,
        );
      }
    expect(score.hard).toBeGreaterThan(score.normal);
    expect(score.normal).toBeGreaterThan(score.easy);
  });
});
