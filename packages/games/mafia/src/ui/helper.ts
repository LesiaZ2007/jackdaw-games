import type { GameHelper } from '@jackdaw/ui';
import type { mafia } from '../rules';

type View = ReturnType<typeof mafia.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Help the town remove every killer or help the killers match the rest in numbers, unless your role gives you a separate goal.',
  steps: [
    {
      text: 'Tap to read your card in private. Check your role and its goal before marking yourself ready.',
      at: '.mf-deal__hint',
    },
    {
      text: 'At night, follow your private instructions. Everyone makes a choice so the special roles stay secret.',
    },
    {
      text: 'In the morning, listen for who is out. Compare stories and decide who seems suspicious.',
    },
    { text: 'Vote to remove a player or skip. A tie for the most votes removes nobody.' },
  ],
  now(v: View, me: string) {
    if (v.phase === 'deal')
      return v.ready.includes(me)
        ? null
        : 'Read your role in private. Check which side you are on before marking yourself ready.';
    if (v.phase === 'day')
      return v.alive_ && !v.ready.includes(me)
        ? 'Compare stories. Mark yourself ready to vote once you have heard everyone.'
        : null;
    const p = v.prompt;
    if (!p || p.locked || p.pick) return null;
    switch (p.act) {
      case 'kill':
        return 'Choose a target for tonight. Check how the other members of your group are voting.';
      case 'stab':
        return 'Choose your own target for tonight. Keep your role secret.';
      case 'save':
        return 'Protect someone tonight. Think about who the killers might choose.';
      case 'ask':
      case 'see':
        return 'Choose someone to investigate. Try a player whose story you want to check.';
      case 'love':
        return 'Link two players. If one dies, the other dies too.';
      case 'suspect':
        return 'Pick someone you suspect. Keep your choice private until the discussion.';
      case 'potion':
        return 'Decide whether to use a potion. You can save it for a later night.';
      case 'vote':
        return 'Vote for a suspect or skip. Compare what people said with what happened overnight.';
      case 'shoot':
        return 'Choose someone to take out with you, or skip if you are unsure.';
    }
  },
};
