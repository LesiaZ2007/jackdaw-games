import { ANIMALS, type Avatar } from '@jackdaw/engine';

/**
 * Avatar ids: an animal and the color of its rim. The art lives in packages/ui; the server only
 * needs the ids to hand out unique defaults.
 */
export const TINT_IDS = [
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

/** Default avatars handed out in order when a player hasn't picked one (or theirs is taken). */
export const DEFAULT_AVATARS: Avatar[] = TINT_IDS.map((tint, i) => ({
  crest: ANIMALS[i]!,
  tint,
}));

export function isKnownAvatar(a: Avatar): boolean {
  return (
    (ANIMALS as readonly string[]).includes(a.crest) &&
    (TINT_IDS as readonly string[]).includes(a.tint)
  );
}
