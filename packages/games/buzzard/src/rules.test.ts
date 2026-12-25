import { type BotLevel, createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { isRight, normalize } from './answer';
import { CATEGORIES, FINALS } from './bank';
import { BUZZ_MS, COLS, GRACE_MS, PACE, REOPEN_MS, cellKey } from './constants';
import {
  type BuzzardAction,
  type BuzzardOptions,
  type BuzzardState,
  buzzard as game,
} from './rules';

const ids = ['wren', 'rook', 'finch'];
const start = (options: Partial<BuzzardOptions> = {}, playerIds = ids, seed = 5): BuzzardState => ({
  ...game.setup({
    playerIds,
    rng: createRng(seed),
    now: 0,
    options: { ...game.defaultOptions(playerIds.length), ...options },
  }),
  picker: playerIds[0]!,
});
const act = (s: BuzzardState, id: string, a: BuzzardAction, now: number) =>
  game.applyAction(s, id, a, createRng(1), now);
const fire = (s: BuzzardState) => {
  const t = game.nextTimer!(s)!;
  return game.onTimer!(s, t.id, createRng(2), t.at);
};
const clue = (s: BuzzardState) =>
  CATEGORIES[s.boards[s.board]!.cats[s.turn!.c]!]!.clues[s.rows[s.turn!.r]!]!;
/** An egg that is, or isn't, a cuckoo's. */
const egg = (s: BuzzardState, cuckoo = false) => {
  for (let r = 1; r < s.rows.length; r++)
    for (let c = 0; c < COLS; c++)
      if (s.boards[s.board]!.cuckoos.includes(cellKey(c, r)) === cuckoo) return { c, r };
  throw new Error('no such egg');
};
const opened = (s = start()) => act(s, 'wren', { type: 'pick', ...egg(s) }, 1000);
const buzz = (s: BuzzardState, id: string, ms: number, arrives = ms) =>
  act(s, id, { type: 'buzz', n: s.n, ms }, s.turn!.openAt + arrives);

describe('the bank', () => {
  it('has five clues to a category, none giving its answer away', () => {
    for (const c of CATEGORIES) expect(c.clues, c.name).toHaveLength(5);
    const all = [
      ...CATEGORIES.flatMap((c) => c.clues.map((x) => ({ ...x, cat: c.name }))),
      ...FINALS,
    ];
    for (const x of all) {
      expect(x.q.length, x.q).toBeLessThanOrEqual(125);
      expect(isRight(x.a, x), x.a).toBe(true);
      const q = ` ${normalize(x.q)} `;
      expect(q.includes(` ${normalize(x.a)} `), `${x.q} = ${x.a}`).toBe(false);
    }
    expect(new Set(all.map((x) => x.q)).size).toBe(all.length);
  });
});

describe('answers', () => {
  const says = (text: string, a: string, alt: string[] = []) => isRight(text, { a, alt });
  it('forgives how people type', () => {
    expect(says('what is a stapes?', 'Stapes')).toBe(true);
    expect(says('the liver', 'Liver')).toBe(true);
    expect(says('Reykjavik', 'Reykjavík')).toBe(true);
    expect(says('magelan', 'Ferdinand Magellan', ['Magellan'])).toBe(true);
    expect(says('twenty six', '26')).toBe(true);
    expect(says('lapaz', 'La Paz')).toBe(true);
  });
  it('doesn’t take one thing for another', () => {
    expect(says('Austria', 'Australia')).toBe(false);
    expect(says('Mars', 'Mary')).toBe(false);
    expect(says('27', '26')).toBe(false);
    expect(says('', 'Liver')).toBe(false);
    expect(says('what is', 'Liver')).toBe(false);
  });
});

describe('buzzing', () => {
  it('goes to the quickest thumb, not the quickest phone', () => {
    let s = opened();
    s = buzz(s, 'rook', 900, 1000);
    expect(s.phase).toBe('clue');
    s = buzz(s, 'finch', 400, 1500);
    s = fire(s);
    expect(s.phase).toBe('answer');
    expect(s.turn!.answering).toBe('finch');
  });
  it('refuses a buzz before the buzzers open, or one claimed sooner than it could be', () => {
    const s = opened();
    expect(() => buzz(s, 'rook', 0, -3000)).toThrow('aren’t open');
    expect(buzz(s, 'rook', 5000, 700).turn!.buzzes[0]!.ms).toBe(700);
    expect(buzz(s, 'rook', 0, 700).turn!.buzzes[0]!.ms).toBe(80);
  });
  it('gives the next in line a go, then opens the buzzers again', () => {
    let s = opened();
    const { value } = s.turn!;
    s = buzz(s, 'rook', 300);
    s = buzz(s, 'finch', 500);
    s = fire(s);
    s = act(s, 'rook', { type: 'answer', n: 1, text: 'zzz' }, 9000);
    expect(s.scores.rook).toBe(-value);
    expect([s.phase, s.turn!.answering]).toEqual(['answer', 'finch']);
    s = act(s, 'finch', { type: 'answer', n: 1, text: 'zzz' }, 12_000);
    expect(s.phase).toBe('clue');
    expect(s.turn!.openAt).toBe(12_000 + REOPEN_MS);
    // Nobody else is left to beat, so there's nothing to wait for.
    s = buzz(s, 'wren', 600);
    expect(s.phase).toBe('answer');
    s = act(s, 'wren', { type: 'answer', n: 1, text: clue(s).a }, 16_000);
    expect(s.phase).toBe('reveal');
    expect(s.scores).toEqual({ wren: value, rook: -value, finch: -value });
    expect(s.picker).toBe('wren');
  });
  it('costs nothing to be wrong when that’s switched off', () => {
    let s = fire(buzz(opened(start({ penalty: false })), 'rook', 300));
    s = act(s, 'rook', { type: 'answer', n: 1, text: 'zzz' }, 9000);
    expect(s.scores.rook).toBe(0);
  });
  it('shows the answer once nobody wants it, or time runs out', () => {
    let s = opened();
    for (const id of ids) s = act(s, id, { type: 'pass', n: 1 }, 3000);
    expect(s.phase).toBe('reveal');
    expect(Object.values(s.taken)).toEqual([null]);
    const late = opened();
    expect(game.nextTimer!(late)!.at).toBe(late.turn!.openAt + PACE.Normal.open + GRACE_MS);
    expect(fire(late).phase).toBe('reveal');
  });
  it('buzzes for bots at the moment they planned', () => {
    let s = opened();
    s = act(s, 'finch', { type: 'plan', n: 1, ms: 2000 }, 2000);
    expect(game.nextTimer!(s)!.at).toBe(s.turn!.openAt + 2000);
    // A person who beats it to the thumb answers first.
    const beaten = fire(buzz(s, 'rook', 1500));
    expect(beaten.turn!.answering).toBe('rook');
    s = fire(s);
    expect(s.turn!.buzzes).toEqual([{ id: 'finch', ms: 2000 }]);
    const later = fire(s);
    expect(later.turn!.answering).toBe('finch');
    expect(game.nextTimer!(s)!.at).toBe(s.turn!.openAt + 2000 + BUZZ_MS);
  });
  it('ignores moves about a clue that’s over', () => {
    const s = opened();
    expect(act(s, 'rook', { type: 'buzz', n: 9, ms: 200 }, s.turn!.openAt + 200)).toBe(s);
  });
});

describe('counting a refused answer', () => {
  const wrong = () => {
    let s = fire(buzz(opened(), 'rook', 300));
    s = act(s, 'rook', { type: 'answer', n: 1, text: 'zzz' }, 9000);
    for (const id of ['wren', 'finch']) s = act(s, id, { type: 'pass', n: 1 }, 9500);
    return s;
  };
  it('gives back what it cost and pays the egg, once, on someone else’s word', () => {
    let s = wrong();
    expect(s.phase).toBe('reveal');
    expect(() => act(s, 'rook', { type: 'count', n: 1, id: 'rook' }, 9600)).toThrow('Someone else');
    s = act(s, 'wren', { type: 'count', n: 1, id: 'rook' }, 9600);
    expect(s.scores.rook).toBe(s.turn!.value);
    expect(s.picker).toBe('rook');
    expect(act(s, 'wren', { type: 'count', n: 1, id: 'rook' }, 9700)).toBe(s);
  });
});

describe('a cuckoo’s egg', () => {
  it('is staked and answered by its finder alone', () => {
    const from = start();
    let s = act(from, 'wren', { type: 'pick', ...egg(from, true) }, 1000);
    expect(s.phase).toBe('stake');
    expect(game.getTableView(s).cur!.q).toBeNull();
    expect(() => act(s, 'rook', { type: 'stake', amount: 100 }, 1100)).toThrow();
    expect(() => act(s, 'wren', { type: 'stake', amount: 600 }, 1100)).toThrow('up to 500');
    s = act(s, 'wren', { type: 'stake', amount: 500 }, 1200);
    expect(s.turn!.answering).toBe('wren');
    s = act(s, 'wren', { type: 'answer', n: 1, text: 'zzz' }, 5000);
    expect([s.phase, s.scores.wren]).toEqual(['reveal', -500]);
  });
});

/** Plays with bots in every seat, on the runtime's terms: timers fire when due, bots move between. */
function simulate(seed: number, options: Partial<BuzzardOptions>, level: BotLevel, seats = 4) {
  const playerIds = Array.from({ length: seats }, (_, i) => `b${i}`);
  const rng = createRng(seed);
  let s = game.setup({
    playerIds,
    rng,
    now: 0,
    options: { ...game.defaultOptions(seats), ...options },
  });
  let now = 0;
  const seen: BuzzardState[] = [];
  for (let i = 0; i < 5000; i++) {
    seen.push(s);
    if (game.getResult(s)) return { s, now, seen };
    let moved = false;
    for (const playerId of game.waitingOn!(s)) {
      const action = game.bot!({
        playerId,
        playerIds,
        view: game.getPlayerView(s, playerId),
        tableView: game.getTableView(s),
        rng,
        now,
        level,
      });
      if (!action) continue;
      const next = game.applyAction(s, playerId, game.actionSchema!.parse(action), rng, now + 50);
      expect(next, `${s.phase} ${JSON.stringify(action)}`).not.toBe(s);
      now += 50;
      s = next;
      moved = true;
      break;
    }
    if (moved) continue;
    const timer = game.nextTimer!(s)!;
    now = Math.max(now, timer.at);
    const next = game.onTimer!(s, timer.id, rng, now);
    expect(next, `stuck in ${s.phase}`).not.toBe(s);
    s = next;
  }
  throw new Error(`never ended: ${s.phase}`);
}

describe('whole games of bots', () => {
  it.each([
    ['Quick', 16],
    ['One board', 26],
    ['Two boards', 51],
  ] as const)('%s ends after %i clues, with a story', (length, clues) => {
    for (let seed = 1; seed <= 6; seed++) {
      const { s } = simulate(seed, { length }, 'normal', 2 + seed);
      expect(s.history).toHaveLength(clues);
      const r = game.getResult(s)!;
      expect(r.winners.length).toBeGreaterThan(0);
      expect(r.standings).toHaveLength(2 + seed);
      expect(r.story).toBeTruthy();
      for (const id of s.players)
        expect(s.scores[id]).toBe(
          s.history.reduce((a, h) => a + (h.tries.find((x) => x.id === id)?.delta ?? 0), 0),
        );
    }
  });
  it('are won by those who know more', () => {
    const right = (level: BotLevel) => {
      let k = 0;
      for (let seed = 1; seed <= 8; seed++)
        k += simulate(seed, {}, level).s.history.filter((h) => h.tries.some((x) => x.right)).length;
      return k;
    };
    expect(right('hard')).toBeGreaterThan(right('easy'));
  });
});

describe('what stays secret', () => {
  it('never sends an answer, a cuckoo, a plan or a stake before its time', () => {
    for (let seed = 1; seed <= 4; seed++)
      for (const s of simulate(seed, { length: 'Two boards' }, 'normal').seen) {
        const views = [game.getTableView(s), ...s.players.map((id) => game.getPlayerView(s, id))];
        for (const v of views) {
          const text = JSON.stringify(v);
          expect(text).not.toMatch(/cuckoos|"plans"|"stakes"|"texts"|"history"/);
          const showing = ['reveal', 'lastReveal', 'over'].includes(s.phase);
          if (!showing) expect(v.shown).toBeNull();
          if (s.phase === 'pick') expect(v.cur).toBeNull();
          if (s.phase === 'stake') expect(text).not.toContain(JSON.stringify(clue(s).q));
          if (s.phase === 'lastStake')
            expect(text).not.toContain(JSON.stringify(FINALS[s.final]!.q));
          if (!showing && s.turn && !s.turn.tries.length)
            expect(text).not.toContain(JSON.stringify(clue(s).a));
        }
        if (s.phase === 'lastStake' || s.phase === 'lastClue')
          for (const id of s.players) {
            const v = game.getPlayerView(s, id);
            expect(v.myStake).toBe(s.stakes[id] ?? null);
            expect(v.myText).toBe(s.texts[id] ?? null);
          }
      }
  });
});
