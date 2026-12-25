import type { BuzzardTableView } from '../rules';

export const pts = (v: number) => v.toLocaleString('en-US').replace('-', '−');
export const signed = (v: number) => (v > 0 ? `+${pts(v)}` : pts(v));
export const secs = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

type Name = (id: string) => string;

/** What's going on, in one line, from anyone's side (`name` says "You" for the reader). */
export function statusLine(t: BuzzardTableView, name: Name, open: boolean): string {
  const you = (id: string) => name(id) === 'You';
  const picker = name(t.picker);
  switch (t.phase) {
    case 'pick':
      return you(t.picker) ? 'Pick an egg' : `${picker} is picking an egg`;
    case 'stake':
      return you(t.picker) ? 'You found a cuckoo’s egg' : `${picker} found a cuckoo’s egg`;
    case 'clue':
      return open ? 'Buzzers are open' : 'Read the clue';
    case 'answer': {
      const id = t.cur!.answering!;
      return you(id) ? 'Your answer?' : `${name(id)} is answering`;
    }
    case 'reveal':
      return t.shown?.tries.some((x) => x.right) ? 'Got it' : 'Nobody got it';
    case 'lastStake':
      return 'One last clue. Everyone stakes';
    case 'lastClue':
      return 'Everyone answers';
    default:
      return 'The last answer';
  }
}
