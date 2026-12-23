import { DESC_CARDS, type CardTag, type DescCard } from './cards-desc';
import { THING_CARDS, type ThingCard } from './cards-things';

export { DESC_CARDS, THING_CARDS, type CardTag, type DescCard, type ThingCard };

export const DESC_BY_ID: Readonly<Record<number, DescCard>> = Object.fromEntries(
  DESC_CARDS.map((c) => [c.id, c]),
);

export const THING_BY_ID: Readonly<Record<number, ThingCard>> = Object.fromEntries(
  THING_CARDS.map((c) => [c.id, c]),
);

/** Tag overlap score between a describing card and a thing card (used by bots). */
export function tagMatchScore(desc: DescCard, thing: ThingCard): number {
  let score = 0;
  for (const t of thing.tags) {
    if (desc.tags.includes(t)) score += 2;
  }
  return score;
}
