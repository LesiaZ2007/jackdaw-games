import type { GameHelper } from '@jackdaw/ui';
import type { BuzzardPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Answer the most clues and finish with the most points.',
  steps: [
    {
      text: 'Each row or column is a category. The bigger the egg, the harder the clue and the more it’s worth.',
    },
    { text: 'Everyone reads the clue first. The buzzers open for everyone at the same moment.' },
    {
      text: 'Tap the egg to buzz. The quickest answers, by typing it. Spelling doesn’t have to be perfect.',
    },
    { text: 'Get it right and the points are yours, and you pick the next egg.' },
    { text: 'One egg is a cuckoo’s. Whoever finds it stakes points and answers alone.' },
  ],
  now(v: BuzzardPlayerView, me: string) {
    switch (v.phase) {
      case 'pick':
        return v.picker === me ? 'Pick any egg. Small ones are easier.' : null;
      case 'stake':
        return v.picker === me
          ? 'Stake points on yourself. Only you get to answer this one.'
          : null;
      case 'clue': {
        const t = v.cur!;
        const out =
          t.passed.includes(me) || t.buzzed.includes(me) || t.tries.some((x) => x.id === me);
        return out ? null : 'Read the clue. When the ring lights up, tap the egg if you know it.';
      }
      case 'answer':
        return v.cur!.answering === me ? 'Type your answer. A small spelling slip is fine.' : null;
      case 'lastStake':
        return v.myStake === null
          ? 'You only see the category. Stake what you’d risk on it.'
          : null;
      case 'lastClue':
        return v.myText === null ? 'Everyone answers this one. Take your best guess.' : null;
      default:
        return null;
    }
  },
};
