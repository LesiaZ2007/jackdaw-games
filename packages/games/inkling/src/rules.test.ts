import { createRng, GameError } from '@jackdaw/engine';
import { isWord } from '@jackdaw/game-wordhoard';
import { describe, expect, it } from 'vitest';
import { answersOf } from './answers';
import { markGuess, strictProblem } from './marks';
import { inkling, TRIES, type InklingOptions, type InklingState } from './rules';

const rng = createRng(7);
const T0 = 1_000_000;
const start = (ids: string[], o: Partial<InklingOptions> = {}): InklingState =>
  inkling.setup({
    playerIds: ids,
    options: { letters: '5', words: 2, strict: false, ...o },
    rng: createRng(3),
    now: T0,
  });
const guess = (s: InklingState, id: string, word: string, at = T0 + 5_000) => {
  const board = s.run.done[id]!.length;
  const row = s.guesses[id]![board]?.length ?? 0;
  return inkling.applyAction(s, id, { type: 'guess', board, row, word }, rng, at);
};

describe('marks', () => {
  it('marks right, near and miss, and never marks a letter more often than the word has it', () => {
    expect(markGuess('crane', 'crate')).toEqual(['right', 'right', 'right', 'miss', 'right']);
    expect(markGuess('eerie', 'crane')).toEqual(['miss', 'miss', 'near', 'miss', 'right']);
    expect(markGuess('llama', 'allow')).toEqual(['near', 'right', 'near', 'miss', 'miss']);
  });
  it('strict clues keep right letters in place and near letters in use', () => {
    const g = [{ word: 'crane', marks: markGuess('crane', 'cloak') }];
    expect(strictProblem('blast', g)).toMatch(/Letter 1/);
    expect(strictProblem('climb', g)).toMatch(/use A/);
    expect(strictProblem('cloak', g)).toBeNull();
  });
});

describe('answers', () => {
  it('are real words of the right length, with plenty of each', () => {
    for (const n of [4, 5, 6]) {
      const list = answersOf(n);
      expect(list.length).toBeGreaterThan(300);
      expect(list.filter((w) => !isWord(w))).toEqual([]);
    }
  });
});

describe('inkling', () => {
  it('scores a word by the guesses it took and moves on to the next', () => {
    let s = start(['a', 'b']);
    s = guess(s, 'a', s.answers[1]!);
    expect(s.run.done.a).toHaveLength(0);
    s = guess(s, 'a', s.answers[0]!);
    expect(s.run.done.a).toMatchObject([{ won: true, points: 5, note: '2 guesses' }]);
    expect(inkling.getPlayerView(s, 'a').board).toBe(1);
  });

  it('misses the word after six wrong guesses', () => {
    let s = start(['a']);
    const wrong = answersOf(5).filter((w) => !s.answers.includes(w));
    for (let i = 0; i < TRIES; i++) s = guess(s, 'a', wrong[i]!);
    expect(s.run.done.a).toMatchObject([{ won: false, points: 0 }]);
    expect(inkling.getPlayerView(s, 'a').finished[0]!.answer).toBe(s.answers[0]);
  });

  it('refuses nonsense, repeats, wrong lengths and resends without using a guess', () => {
    const s = guess(start(['a']), 'a', 'crane');
    expect(() => guess(s, 'a', 'xqzjk')).toThrow(/word list/);
    expect(() => guess(s, 'a', 'crane')).toThrow(/already tried/);
    expect(() => guess(s, 'a', 'crates')).toThrow(/5 letters/);
    expect(() =>
      inkling.applyAction(s, 'a', { type: 'guess', board: 0, row: 0, word: 'slate' }, rng, T0),
    ).toThrow(GameError);
    expect(() => guess(s, 'zz', 'slate')).toThrow();
  });

  it('never leaks an answer, or anyone’s letters, to other players or the table', () => {
    let s = start(['a', 'b']);
    s = guess(s, 'a', 'crane');
    const table = JSON.stringify(inkling.getTableView(s));
    const other = JSON.stringify(inkling.getPlayerView(s, 'b'));
    for (const secret of [...s.answers, 'crane']) {
      expect(table).not.toContain(secret);
      expect(other).not.toContain(secret);
    }
    expect(JSON.stringify(inkling.getPlayerView(s, 'a'))).not.toContain(s.answers[0]);
    // Finishing the first word shows it to that player only, and nothing of the next.
    s = guess(s, 'a', s.answers[0]!);
    expect(JSON.stringify(inkling.getPlayerView(s, 'a'))).toContain(s.answers[0]);
    expect(JSON.stringify(inkling.getPlayerView(s, 'a'))).not.toContain(s.answers[1]);
    expect(JSON.stringify(inkling.getPlayerView(s, 'b'))).not.toContain(s.answers[0]);
    expect(JSON.stringify(inkling.getTableView(s))).not.toContain(s.answers[0]);
    expect(JSON.stringify(s.run)).not.toContain(s.answers[0]);
  });

  it('gives the others a last call, then ends and ranks by points, then time', () => {
    let s = start(['a', 'b'], { words: 1 });
    s = guess(s, 'a', s.answers[0]!, T0 + 9_000);
    expect(inkling.nextTimer!(s)).toEqual({ id: 'close', at: T0 + 9_000 + 150_000 });
    expect(inkling.getResult(s)).toBeNull();
    const ended = inkling.onTimer!(s, 'close', rng, T0 + 200_000);
    expect(inkling.getResult(ended)).toMatchObject({ winners: ['a'] });
    const tie = guess(s, 'b', s.answers[0]!, T0 + 12_000);
    expect(inkling.getResult(tie)!.winners).toEqual(['a']);
  });

  it('bots finish whole games by their own view at every level', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      let s = start(['a', 'b'], { words: 3, strict: level === 'normal' });
      let now = T0;
      const r = createRng(11);
      for (let i = 0; i < 5000 && !s.run.over; i++) {
        now += 1500;
        for (const id of ['a', 'b']) {
          const action = inkling.bot!({
            playerId: id,
            playerIds: ['a', 'b'],
            view: inkling.getPlayerView(s, id),
            tableView: inkling.getTableView(s),
            rng: r,
            now,
            level,
          });
          if (action) s = inkling.applyAction(s, id, action, r, now);
        }
        const t = inkling.nextTimer!(s);
        if (t && now >= t.at) s = inkling.onTimer!(s, t.id, r, now);
      }
      expect(s.run.over).toBe(true);
      expect(inkling.getResult(s)!.standings).toHaveLength(2);
      if (level === 'hard') expect(s.run.done.a!.filter((e) => e.won).length).toBeGreaterThan(0);
    }
  });
});
