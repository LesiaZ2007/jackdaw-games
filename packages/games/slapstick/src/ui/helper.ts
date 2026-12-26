import type { GameHelper } from '@jackdaw/ui';
import type { SlapstickPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Write the line that makes the table laugh, and win the most votes.',
  steps: [
    {
      text: 'You and one other player get the same prompt. Finish it with something funny.',
      at: '.slp-q',
    },
    {
      text: 'Stuck? Ask for a line and the house hands you two. Used as it is, a house line earns half.',
      at: '.slp-sign',
    },
    { text: 'Then both lines go up without names, and everyone else votes for the funnier one.' },
    { text: 'More votes, more points. In the final everybody answers the same prompt.' },
  ],
  now(v: SlapstickPlayerView, me: string) {
    if (!v.players.includes(me)) return null;
    if (v.phase === 'write' && v.tasks.some((t) => t.line === null))
      return 'Finish the prompt with a short, funny line, or ask the house for one.';
    if (v.phase === 'vote' && v.votesDue > 0 && v.myVotes.length === 0)
      return v.votesDue === 1
        ? 'Tap the line that made you laugh more.'
        : `Tap the ${v.votesDue} lines you like most, then send your votes.`;
    return null;
  },
};
