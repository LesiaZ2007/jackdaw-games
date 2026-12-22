/**
 * The fifteen animals a player can be, one for every seat at a full table. The order is the
 * order they're handed out in, and their place in the portrait sheet (5 across, 3 down).
 */
export const ANIMALS = [
  'wolf',
  'fox',
  'badger',
  'hare',
  'bear',
  'squirrel',
  'cat',
  'frog',
  'stag',
  'mouse',
  'otter',
  'goat',
  'hedgehog',
  'raccoon',
  'tiger',
] as const;
export type Animal = (typeof ANIMALS)[number];

/**
 * Avalon draws players as heraldic crests, so each animal has one of its own there. No two share
 * one, so a full table still tells apart.
 */
const HERALDRY: Record<Animal, string> = {
  wolf: 'wolf',
  fox: 'fox',
  badger: 'shield',
  hare: 'moon',
  bear: 'oak',
  squirrel: 'rose',
  cat: 'key',
  frog: 'fleur',
  stag: 'stag',
  mouse: 'crown',
  otter: 'helm',
  goat: 'swords',
  hedgehog: 'sun',
  raccoon: 'tower',
  tiger: 'raven',
};

const FROM_CREST = new Map<string, Animal>([
  ...ANIMALS.map((a) => [HERALDRY[a], a] as const),
  ['owl', 'tiger'],
]);

/** The animal for an avatar id. Crests from before the animals become one, so nobody goes blank. */
export function animalOf(id: string): Animal | null {
  return (ANIMALS as readonly string[]).includes(id)
    ? (id as Animal)
    : (FROM_CREST.get(id) ?? null);
}

/** The heraldic crest an avatar id has in Avalon. */
export function heraldryOf(id: string): string {
  return HERALDRY[id as Animal] ?? id;
}
