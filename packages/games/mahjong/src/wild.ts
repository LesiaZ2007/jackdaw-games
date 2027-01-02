import type { WinDecomposition, WinSet } from './coach';
import { isSuit, NUM_KINDS, rankOf, TERMINAL_AND_HONOR_KINDS, type TileKind } from './tiles';

/**
 * Called only after checking hand size. Cover the first natural tile, trying
 * every group containing it. Always spend matching naturals first. If a later
 * group needed one, it can use the same wild instead. This avoids assigning
 * all 34 possible faces to each wild before we know which gaps need filling.
 */
export function wildReadings(
  counts: readonly number[],
  meldCount: number,
  wild: TileKind,
  firstOnly: boolean,
): WinDecomposition[] {
  const c = [...counts];
  const available = c[wild]!;
  c[wild] = 0;
  const out: WinDecomposition[] = [];

  if (!meldCount) {
    // Thirteen distinct terminals and honors plus any one duplicate.
    const unique = TERMINAL_AND_HONOR_KINDS.filter((k) => c[k]).length;
    const duplicate = TERMINAL_AND_HONOR_KINDS.some((k) => c[k]! >= 2);
    if (unique + Number(duplicate) + available === 14) {
      out.push({ form: 'thirteen-orphans', sets: [], pair: null });
      if (firstOnly) return out;
    }

    const singles = c.filter((n) => n % 2).length;
    if (singles <= available) {
      const sets: WinSet[] = [];
      const addPair = (k: number) => sets.push({ kind: 'pung', kinds: [k, k], concealed: true });
      for (let k = 0; k < NUM_KINDS; k++) {
        for (let i = 0; i < c[k]!; i += 2) addPair(k);
      }
      // Only suit bonuses vary for free pairs. Stay in the existing
      // suit or add one suit to an otherwise all-honor hand.
      const suit = c.findIndex((n, k) => n > 0 && isSuit(k));
      while (sets.length < 7) addPair(Math.max(0, suit));
      out.push({ form: 'seven-pairs', sets, pair: null });
      if (firstOnly) return out;
    }
  }

  const sets: WinSet[] = [];
  function search(left: number, pair: TileKind | null): boolean {
    const k = c.findIndex((n) => n > 0);
    if (k < 0) {
      // At most four wilds remain, enough for one free pair or one
      // free set. A pung scores at least as well as a run of its suit.
      for (let face = 0; face < NUM_KINDS; face++) {
        const complete = [...sets];
        if (left === 3) complete.push({ kind: 'pung', kinds: [face, face, face], concealed: true });
        out.push({ form: 'standard', sets: complete, pair: pair ?? face });
        if (firstOnly || !left) break;
      }
      return firstOnly;
    }

    if (pair === null) {
      const take = Math.min(c[k]!, 2);
      if (take + left >= 2) {
        c[k]! -= take;
        if (search(left + take - 2, k)) return true;
        c[k]! += take;
      }
    }
    if (sets.length === 4 - meldCount) return false;

    const take = Math.min(c[k]!, 3);
    if (take + left >= 3) {
      c[k]! -= take;
      sets.push({ kind: 'pung', kinds: [k, k, k], concealed: true });
      if (search(left + take - 3, pair)) return true;
      sets.pop();
      c[k]! += take;
    }
    if (isSuit(k)) {
      // With wilds the first natural can be the middle or end of a run.
      const start = k - Math.min(2, rankOf(k) - 1, left);
      for (let a = start; a <= k && rankOf(a) <= 7; a++) {
        const kinds = [a, a + 1, a + 2];
        const held = kinds.filter((i) => c[i]! > 0);
        if (held.length + left < 3) continue;
        for (const i of held) c[i]!--;
        sets.push({ kind: 'chow', kinds, concealed: true });
        if (search(left + held.length - 3, pair)) return true;
        sets.pop();
        for (const i of held) c[i]!++;
      }
    }
    return false;
  }
  search(available, null);
  return out;
}
