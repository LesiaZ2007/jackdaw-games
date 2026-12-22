import type { Rank } from './types';

export interface FishSpecies {
  rank: Rank;
  slug: string;
  name: string;
  plural: string;
  label: string;
}

/** Each of the 13 ranks corresponds to one Japanese gyotaku fish or sea creature print. */
export const FISH: readonly FishSpecies[] = [
  { rank: 'A', slug: 'sardine', name: 'Sardine', plural: 'As', label: 'A' },
  { rank: '2', slug: 'mackerel', name: 'Mackerel', plural: '2s', label: '2' },
  { rank: '3', slug: 'seahorse', name: 'Seahorse', plural: '3s', label: '3' },
  { rank: '4', slug: 'flounder', name: 'Flounder', plural: '4s', label: '4' },
  { rank: '5', slug: 'seabream', name: 'Sea bream', plural: '5s', label: '5' },
  { rank: '6', slug: 'puffer', name: 'Puffer', plural: '6s', label: '6' },
  { rank: '7', slug: 'carp', name: 'Carp', plural: '7s', label: '7' },
  { rank: '8', slug: 'crab', name: 'Crab', plural: '8s', label: '8' },
  { rank: '9', slug: 'squid', name: 'Squid', plural: '9s', label: '9' },
  { rank: 'T', slug: 'octopus', name: 'Octopus', plural: '10s', label: '10' },
  { rank: 'J', slug: 'eel', name: 'Eel', plural: 'Js', label: 'J' },
  { rank: 'Q', slug: 'ray', name: 'Ray', plural: 'Qs', label: 'Q' },
  { rank: 'K', slug: 'swordfish', name: 'Swordfish', plural: 'Ks', label: 'K' },
];

export const FISH_BY_RANK: Record<Rank, FishSpecies> = Object.fromEntries(
  FISH.map((f) => [f.rank, f]),
) as Record<Rank, FishSpecies>;

export const rankFace = (r: Rank): string => FISH_BY_RANK[r].label;
export const rankPlural = (r: Rank): string => FISH_BY_RANK[r].plural;
export const rankOrder = (r: Rank): number => FISH.findIndex((f) => f.rank === r);
export const fishImage = (r: Rank): string => `/games/gofish/${FISH_BY_RANK[r].slug}.webp`;
