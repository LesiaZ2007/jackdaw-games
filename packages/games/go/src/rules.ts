import { duel, requireMove, seat } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import { type Go, bans, key, point, place, score, group, handicap } from './board';
import { choose } from './bot';
export const schema = z.object({
  size: z.enum(['9', '13', '19']),
  komi: z.enum(['0', '0.5', '5.5', '6.5', '7.5']),
  scoring: z.enum(['Area', 'Territory']),
  handicap: z.enum(['None', '2', '3', '4', '5', '6', '7', '8', '9']),
});
export const go = duel<Go, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { size: '9', komi: '7.5', scoring: 'Area', handicap: 'None' },
  key,
  choose,
  measure: 'Prisoners',
  values: (p) => p.captures,
  start(o) {
    const n = Number(o.size),
      cells = Array(n * n).fill(0),
      stones = handicap(n, Number(o.handicap) || 0);
    for (const i of stones) cells[i] = 1;
    return {
      n,
      komi: +o.komi,
      territory: o.scoring === 'Territory',
      cells,
      captures: [0, 0],
      turn: stones.length ? -1 : 1,
      passes: 0,
      dead: [],
      resume: 0,
      agreed: false,
      banned: [],
      moves: 0,
    };
  },
  play(p, a, keys) {
    const s = p.turn;
    if (p.passes === 2) {
      if (a.type === 'agree') {
        const [b, w] = score(p) as [number, number];
        return {
          p: { ...p, turn: -s, agreed: true },
          recordUndo: false,
          text: 'Accept score',
          end: p.agreed
            ? { winner: Math.sign(b - w), reason: 'Black ' + b + ' · White ' + w }
            : undefined,
        };
      }
      if (a.type === 'resume') {
        const q = { ...p, turn: p.resume, passes: 0, dead: [], agreed: false };
        return { p: { ...q, banned: bans(q, keys) }, text: 'Play resumes', recordUndo: false };
      }
      requireMove(a.type === 'move' && p.cells[a.to]);
      const stones = group(p.cells, a.to, p.n).stones,
        remove = p.dead.includes(a.to);
      const dead = remove ? p.dead.filter((i) => !stones.has(i)) : [...p.dead, ...stones];
      return {
        p: { ...p, dead, agreed: false },
        text: (remove ? 'Alive · ' : 'Dead · ') + point(a.to, p.n),
        recordUndo: false,
      };
    }
    if (a.type === 'pass') {
      const q = { ...p, turn: -s, passes: p.passes + 1, resume: -s };
      return { p: { ...q, banned: bans(q, keys) }, text: q.passes === 2 ? 'Both passed' : 'Pass' };
    }
    requireMove(a.type === 'move' && !p.banned.includes(a.to));
    const move = place(p.cells, a.to, s, p.n);
    requireMove(move);
    const captures = p.captures.slice();
    captures[seat(s)]! += move.taken;
    const q = {
      ...p,
      turn: -s,
      cells: move.cells,
      last: { to: a.to },
      passes: 0,
      captures,
      moves: p.moves + 1,
    };
    const k = key(q);
    requireMove(!keys.includes(k));
    return {
      p: { ...q, banned: bans(q, keys) },
      key: k,
      text: point(a.to, p.n) + (move.taken ? ' × ' + move.taken : ''),
    };
  },
});
