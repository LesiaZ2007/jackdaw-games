import type { GameHelper } from '@jackdaw/ui';
import type { Blocks4View } from '../rules';

export const helper: GameHelper = {
  goal: 'Fit as many of your pieces on the floor as you can. The fewest squares left over wins.',
  steps: [
    { text: 'These are your pieces. Tap one, or drag it onto the floor.', at: '.crnst-tray' },
    {
      text: 'Drag on the floor to move it. Use these to turn it, flip it and put it down.',
      at: '.crnst-actions',
    },
    { text: 'Your first piece has to cover your starting mark.' },
    {
      text: 'After that, each new piece has to touch a corner of one of yours. Your pieces can’t touch side to side.',
    },
    { text: 'Other players’ pieces can touch yours any way they like. Try to block them.' },
  ],
  now(view: Blocks4View, me: string) {
    if (view.over || view.turn !== me) return null;
    if (!view.placedFirst[me]) return 'Pick a big piece and cover your starting mark.';
    const biggest = Math.max(0, ...(view.remaining[me] ?? []).map((id) => Number(id.slice(-1))));
    return biggest === 5
      ? 'Touch one of your corners, never a side. Use big pieces while there’s room.'
      : 'Touch one of your corners, never a side. The diamonds show where you can start.';
  },
};
