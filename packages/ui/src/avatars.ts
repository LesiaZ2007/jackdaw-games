import { ANIMALS } from '@jackdaw/engine';

/**
 * Avatar ids the player can choose from, in the same order as the server's defaults
 * (packages/server/src/avatars.ts). Portraits are in portrait.tsx; tints are `--tint-<id>` tokens.
 */
export const CREST_CHOICES = ANIMALS;

export const TINT_CHOICES = [
  'slate',
  'plum',
  'moss',
  'umber',
  'teal',
  'mauve',
  'indigo',
  'olive',
  'pewter',
  'rust',
  'ochre',
  'pine',
  'violet',
  'orchid',
  'lagoon',
] as const;
