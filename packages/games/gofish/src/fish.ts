import type { Rank } from './types';

export interface FishSpecies {
  rank: Rank;
  slug: string;
  name: string;
  plural: string;
  label: string;
}

/** A fish swims in the sea for each of the 13 ranks. */
export const FISH: readonly FishSpecies[] = [
  { rank: 'A', slug: 'angelfish', name: 'Angelfish', plural: 'As', label: 'A' },
  { rank: '2', slug: 'mackerel', name: 'Mackerel', plural: '2s', label: '2' },
  { rank: '3', slug: 'cowfish', name: 'Cowfish', plural: '3s', label: '3' },
  { rank: '4', slug: 'bream', name: 'Sea bream', plural: '4s', label: '4' },
  { rank: '5', slug: 'plaice', name: 'Plaice', plural: '5s', label: '5' },
  { rank: '6', slug: 'puffer', name: 'Puffer', plural: '6s', label: '6' },
  { rank: '7', slug: 'goldfish', name: 'Goldfish', plural: '7s', label: '7' },
  { rank: '8', slug: 'moray', name: 'Moray eel', plural: '8s', label: '8' },
  { rank: '9', slug: 'lionfish', name: 'Lionfish', plural: '9s', label: '9' },
  { rank: 'T', slug: 'stingray', name: 'Stingray', plural: '10s', label: '10' },
  { rank: 'J', slug: 'triggerfish', name: 'Triggerfish', plural: 'Js', label: 'J' },
  { rank: 'Q', slug: 'mahi', name: 'Mahi-mahi', plural: 'Qs', label: 'Q' },
  { rank: 'K', slug: 'swordfish', name: 'Swordfish', plural: 'Ks', label: 'K' },
];

export const FISH_BY_RANK: Record<Rank, FishSpecies> = Object.fromEntries(
  FISH.map((f) => [f.rank, f]),
) as Record<Rank, FishSpecies>;

export const rankFace = (r: Rank): string => FISH_BY_RANK[r].label;
export const rankPlural = (r: Rank): string => FISH_BY_RANK[r].plural;
export const rankOrder = (r: Rank): number => FISH.findIndex((f) => f.rank === r);
export const fishImage = (r: Rank): string => `/games/gofish/${FISH_BY_RANK[r].slug}.webp`;
