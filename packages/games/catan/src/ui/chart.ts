import type { Terrain } from '../types';

/**
 * The chart's painted art: details of the Nautical Atlas of the World, folios 2 and 6 (1519;
 * public domain, Library of Congress), cut out and saved small in `public/games/catan`.
 */
const PAINTED = new Set<Terrain>(['forest', 'pasture', 'fields', 'hills', 'mountains', 'desert']);

/** The painting for a kind of land, if it has one (the sea and the gold fields don't). */
export const tileArt = (t: Terrain): string | null =>
  PAINTED.has(t) ? `/games/catan/tile-${t}.webp` : null;

/** The four painted ships; the fifth and sixth seats sail the first two, turned about. */
export const shipArt = (seat: number) => ({
  src: `/games/catan/ship-${(seat % 4) + 1}.webp`,
  turned: seat >= 4,
});
