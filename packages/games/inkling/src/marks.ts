/** How a letter landed: right place, in the word but elsewhere, or not in it. */
export type Mark = 'right' | 'near' | 'miss';

/** Marks a guess. A letter guessed twice is only marked twice if the word has it twice. */
export function markGuess(guess: string, answer: string): Mark[] {
  const marks: Mark[] = Array.from(guess, () => 'miss');
  const spare = new Map<string, number>();
  for (let i = 0; i < answer.length; i++) {
    const letter = answer[i]!;
    if (guess[i] === letter) marks[i] = 'right';
    else spare.set(letter, (spare.get(letter) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    if (marks[i] === 'right') continue;
    const left = spare.get(guess[i]!) ?? 0;
    if (left > 0) {
      marks[i] = 'near';
      spare.set(guess[i]!, left - 1);
    }
  }
  return marks;
}

/** True when `word` could still be the answer after these guesses. */
export function fits(word: string, guesses: readonly { word: string; marks: Mark[] }[]): boolean {
  return guesses.every((g) => {
    const m = markGuess(g.word, word);
    return m.every((x, i) => x === g.marks[i]);
  });
}

/** Why a guess breaks strict rules (every clue found so far must be used), or null. */
export function strictProblem(
  guess: string,
  guesses: readonly { word: string; marks: Mark[] }[],
): string | null {
  for (const g of guesses) {
    for (let i = 0; i < g.word.length; i++)
      if (g.marks[i] === 'right' && guess[i] !== g.word[i])
        return `Letter ${i + 1} has to be ${g.word[i]!.toUpperCase()}.`;
    const need = new Map<string, number>();
    g.marks.forEach((m, i) => {
      if (m !== 'miss') need.set(g.word[i]!, (need.get(g.word[i]!) ?? 0) + 1);
    });
    for (const [letter, n] of need)
      if ([...guess].filter((c) => c === letter).length < n)
        return `Your guess has to use ${letter.toUpperCase()}.`;
  }
  return null;
}

/** The best mark each letter has earned so far, for the keyboard. */
export function letterMarks(
  guesses: readonly { word: string; marks: Mark[] }[],
): Record<string, Mark> {
  const rank: Record<Mark, number> = { miss: 0, near: 1, right: 2 };
  const out: Record<string, Mark> = {};
  for (const g of guesses)
    g.marks.forEach((m, i) => {
      const c = g.word[i]!;
      if (out[c] === undefined || rank[m] > rank[out[c]!]) out[c] = m;
    });
  return out;
}
