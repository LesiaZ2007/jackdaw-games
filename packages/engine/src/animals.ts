/**
 * The animals a player can be. The first fifteen, one for every seat at a full table, are handed
 * out in this order; the birds are there to be chosen. The order is also their place in the
 * portrait sheet (5 across, 4 down).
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
  'jackdaw',
  'owl',
  'robin',
  'kingfisher',
  'puffin',
] as const;
export type Animal = (typeof ANIMALS)[number];

/**
 * Avalon draws players as heraldic crests. Each of the first fifteen animals has one of its own
 * there, and so does the owl. Avalon has no more to give, so the other birds share, and the rim
 * color tells them apart.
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
  jackdaw: 'raven',
  owl: 'owl',
  robin: 'rose',
  kingfisher: 'crown',
  puffin: 'helm',
};

const FROM_CREST = new Map<string, Animal>([
  // A shared crest goes back to the animal that had it first.
  ...[...ANIMALS].reverse().map((a) => [HERALDRY[a], a] as const),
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
