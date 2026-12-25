/**
 * Whether what someone typed answers the clue. Generous: case, accents, punctuation, "what is",
 * a leading "the", number words, a plural and a slip or two of the keyboard are all forgiven.
 * What it still gets wrong the table can put right with "Count it".
 */

const NUMBERS: Record<string, string> = Object.fromEntries(
  (
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen ' +
    'fifteen sixteen seventeen eighteen nineteen'
  )
    .split(' ')
    .map((w, i) => [w, String(i)]),
);
const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const LEAD =
  /^(?:(?:what|who|where|which)(?: is|s| are| was| were)|it is|its|it s|i think|is it)\s+/;

export function normalize(text: string): string {
  const flat = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'.]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(LEAD, '')
    .replace(/^(?:a|an|the)\s+(?=\S)/, '');
  return flat
    .replace(
      /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: (one|two|three|four|five|six|seven|eight|nine))?\b/g,
      (_, t: string, u?: string) => String(TENS[t]! + (u ? Number(NUMBERS[u]) : 0)),
    )
    .split(' ')
    .map((w) => NUMBERS[w] ?? w)
    .join(' ');
}

/** Real answers one slip away from another real answer: never taken for a typing mistake. */
const NOT_A_SLIP = new Set(
  (
    'ireland austria australia iran iraq niger nigeria mali malawi malta slovakia slovenia ' +
    'lemur femur goose moose mouse horse house louse zeus hermes monet manet mozart ' +
    'dominica jamaica gambia zambia raven ravens craven stork stark crane crate snipe swipe ' +
    'swallow shallow mercury venus saturn vienna verona sienna rhone rhine'
  ).split(' '),
);

/** Edits to turn one string into the other (a swapped pair counts once), giving up past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(
        prev[j]! + 1,
        row[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, before[j - 2]! + 1);
      row.push(v);
    }
    before = prev;
    prev = row;
  }
  return prev[b.length]!;
}

export function isRight(text: string, clue: { a: string; alt?: readonly string[] }): boolean {
  const typed = normalize(text);
  if (!typed) return false;
  const answers = [clue.a, ...(clue.alt ?? [])].map(normalize).filter(Boolean);
  if (answers.includes(typed)) return true;
  const one = typed.replace(/s$/, '');
  if (one.length >= 3 && answers.some((a) => a.replace(/s$/, '') === one)) return true;
  if (NOT_A_SLIP.has(typed) || /\d/.test(typed)) return false;
  const joined = typed.replace(/ /g, '');
  return answers.some((a) => {
    if (/\d/.test(a)) return false;
    const full = a.replace(/ /g, '');
    const slips = full.length >= 10 ? 2 : full.length >= 5 ? 1 : 0;
    return distance(joined, full, slips) <= slips;
  });
}
