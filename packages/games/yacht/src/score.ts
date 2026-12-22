/** The boxes on a card, top to bottom. */
export const BOXES = [
  'ones',
  'twos',
  'threes',
  'fours',
  'fives',
  'sixes',
  'three',
  'four',
  'house',
  'small',
  'large',
  'yacht',
  'chance',
] as const;
export type Box = (typeof BOXES)[number];
export type Card = Partial<Record<Box, number>>;

export const UPPER = BOXES.slice(0, 6) as Box[];
export const LOWER = BOXES.slice(6) as Box[];
export const BONUS_AT = 63;
export const BONUS = 35;
export const EXTRA_YACHT = 100;

export const NAMES: Record<Box, string> = {
  ones: 'Ones',
  twos: 'Twos',
  threes: 'Threes',
  fours: 'Fours',
  fives: 'Fives',
  sixes: 'Sixes',
  three: 'Three of a kind',
  four: 'Four of a kind',
  house: 'Full house',
  small: 'Small straight',
  large: 'Large straight',
  yacht: 'Yacht',
  chance: 'Chance',
};
/** What fills each box, in a few words. */
export const HOW: Record<Box, string> = {
  ones: 'Sum of ones',
  twos: 'Sum of twos',
  threes: 'Sum of threes',
  fours: 'Sum of fours',
  fives: 'Sum of fives',
  sixes: 'Sum of sixes',
  three: 'All five added up',
  four: 'All five added up',
  house: 'Three and two: 25',
  small: 'Four in a row: 30',
  large: 'Five in a row: 40',
  yacht: 'Five the same: 50',
  chance: 'All five added up',
};

/** What five dice are worth in a box. */
export function worth(box: Box, dice: readonly number[]): number {
  const count = [0, 0, 0, 0, 0, 0, 0];
  let sum = 0;
  for (const d of dice) {
    count[d]!++;
    sum += d;
  }
  const most = Math.max(...count);
  const face = UPPER.indexOf(box) + 1;
  if (face) return face * count[face]!;
  let run = 0;
  let best = 0;
  for (let f = 1; f <= 6; f++) {
    run = count[f] ? run + 1 : 0;
    best = Math.max(best, run);
  }
  switch (box) {
    case 'three':
      return most >= 3 ? sum : 0;
    case 'four':
      return most >= 4 ? sum : 0;
    case 'house':
      return (count.includes(3) && count.includes(2)) || most === 5 ? 25 : 0;
    case 'small':
      return best >= 4 ? 30 : 0;
    case 'large':
      return best >= 5 ? 40 : 0;
    case 'yacht':
      return most === 5 ? 50 : 0;
    default:
      return sum;
  }
}

export const upperOf = (card: Card): number => UPPER.reduce((n, b) => n + (card[b] ?? 0), 0);
export const bonusOf = (card: Card): number => (upperOf(card) >= BONUS_AT ? BONUS : 0);
export const totalOf = (card: Card, extra = 0): number =>
  Object.values(card).reduce((n, v) => n + v, 0) + bonusOf(card) + extra * EXTRA_YACHT;
export const openBoxes = (card: Card): Box[] => BOXES.filter((b) => card[b] === undefined);
