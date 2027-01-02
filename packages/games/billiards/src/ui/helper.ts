import type { GameHelper } from '@jackdaw/ui';
import { legalTargets, shooterOf, type BilliardsView } from '../rules';

export const helper: GameHelper = {
  goal: 'Use the cue ball to knock the other balls into the six pockets.',
  steps: [
    {
      text: 'Drag on the table to turn your aim, or tap a ball to aim straight at it. The ring shows where the cue ball will meet it.',
      at: '.blr-table',
    },
    {
      text: 'Pull this back for power and let go to shoot. With a mouse, press on the table and pull back.',
      at: '.blr-pull',
    },
    {
      text: 'Tap the cue ball here to add spin: low makes it come back, high makes it run on.',
      at: '.blr-key--spin',
    },
    {
      text: 'Check what’s left here. In practice, clear the table in as few shots as you can.',
      at: '.blr-sides',
    },
  ],
  now(v: BilliardsView, me: string) {
    if (v.phase !== 'play' || shooterOf(v) !== me) return null;
    if (v.rackShot === 0) return 'Break: aim at the front ball and hit it hard.';
    if (v.hand !== 'none') return 'Drag the cue ball to any clear spot, then aim and shoot.';
    if (v.ids.length === 1) return 'Sink any ball. Clear the table in as few shots as you can.';
    const on = legalTargets(v);
    if (v.mode === 'Nine-ball')
      return `Hit the ${on[0]} first. Anything that drops after that counts.`;
    if (v.mode === 'Cutthroat') return 'Sink the others’ balls and leave your own five standing.';
    if (on[0] === 8) return 'Your balls are gone. Sink the 8 to win the rack.';
    if (!v.groups) return 'Sink any ball but the 8. It decides who has solids and who has stripes.';
    return `Sink your ${v.groups[v.turn]}. Hitting any other ball first is a foul.`;
  },
};
