import type { GameHelper } from '@jackdaw/ui';
import type { rps } from '../rules';

type View = ReturnType<typeof rps.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by beating other players’ choices over all the rounds.',
  steps: [
    {
      text: 'Pick rock, paper or scissors. Your choice stays hidden until everyone has picked.',
      at: '.rps__hand',
    },
    { text: 'Rock breaks scissors, scissors cut paper and paper covers rock.' },
    {
      text: 'You earn a point for each person you beat. Matching choices score nothing against each other.',
    },
  ],
  now(v: View, me: string) {
    if (v.round > v.rounds || !v.players.includes(me) || v.myPick) return null;
    return 'Pick a sign. Rock beats scissors, scissors beat paper and paper beats rock.';
  },
};
