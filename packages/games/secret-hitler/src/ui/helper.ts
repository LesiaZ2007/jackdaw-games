import type { GameHelper } from '@jackdaw/ui';
import type { secretHitler } from '../rules';

type View = ReturnType<typeof secretHitler.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Liberals win with five laws or by eliminating Hitler, and Fascists win with six laws or by getting Hitler elected at the right time.',
  steps: [
    {
      text: 'Check your secret role. The president picks a partner called the chancellor. Vote Ja for yes or Nein for no on the pair.',
    },
    {
      text: 'If a majority votes yes, the president throws away one of three law cards. The chancellor passes one of the two left.',
    },
    {
      text: 'Some Fascist laws give the president a special action. Compare what both players say about the cards.',
    },
    {
      text: 'Once three Fascist laws have passed, electing Hitler as chancellor wins immediately for the Fascists.',
    },
  ],
  now(v: View, me: string) {
    if (!v.myRole || v.dead.includes(me) || v.phase === 'over') return null;
    if (v.phase === 'vote')
      return v.myVote !== null
        ? null
        : 'Vote Ja to approve the pair or Nein to reject them. Think about their past votes.';
    if (v.phase === 'chancellor')
      return v.nominee !== me
        ? null
        : v.vetoUnlocked && !v.vetoAsked
          ? 'Choose a law or ask to reject both. The president must agree to reject them.'
          : 'Choose one of the two cards to pass. Check which side it helps.';
    if (v.president !== me) return null;
    switch (v.phase) {
      case 'nominate':
        return 'Pick an eligible partner. Look at how many Fascist laws have passed first.';
      case 'president':
        return 'Discard one law card. Your partner will choose between the two you leave.';
      case 'veto':
        return 'Agree to reject both cards or refuse so your partner must choose one.';
      case 'post':
        return 'End your term when ready. Remember which law passed for the next vote.';
      case 'power':
        switch (v.pending) {
          case 'peek':
            return 'Look at the next three laws. Remember their order before continuing.';
          case 'investigate':
            return 'Choose a player to check their team. Their exact role stays secret.';
          case 'special':
            return 'Choose the next president. Consider who you trust to handle the cards.';
          default:
            return 'Choose a player to remove. Review their votes before you decide.';
        }
    }
  },
};
