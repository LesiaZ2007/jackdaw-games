import type { TrackEntry } from '@jackdaw/server';
import { describe, expect, it } from 'vitest';
import { placeName, rangeStart, sentence, sums } from './sums';

const at = new Date(2026, 11, 25, 20, 15).getTime();
const min = 60_000;
const chicago = { city: 'Chicago', region: 'IL', country: 'US' };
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
      { key: 'Chicago, IL, United States', count: 1 },
      { key: 'Somewhere unknown', count: 1 },
    ]);
    expect(s.people).toEqual([
      { name: 'Wren', seen: at, games: 1, place: 'Chicago, IL, United States' },
      { name: 'Rook', seen: at - 5 * min, games: 1, place: 'Chicago, IL, United States' },
    ]);
  });

  it('says each entry in words', () => {
    expect(entries.map((e) => sentence(e, names))).toEqual([
      'Risk ended with no winner',
      'Wren, Rook and 2 bots started Risk',
      'rook joined',
      'Wren opened a lobby for Risk',
      'Wren visited',
      'Someone new visited',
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
