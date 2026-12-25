import { duel, requireMove } from '@jackdaw/boards';
import { GameError } from '@jackdaw/engine';
import { z } from 'zod';
import {
  CELLS,
  nextColor,
  openingAllows,
  point,
  seatColor,
  stoneCounts,
  type Color,
  type Opening,
  type Renju,
} from './board';
import { choose } from './bot';
import { evalBlackMove, findForbidden, findThreats, findWinLine, foulMessage } from './fouls';
import { meta } from './meta';

export const schema = z.object({
  opening: z.enum(['Free', 'Pro', 'Swap2']).describe('Opening rule'),
  showFouls: z.boolean().describe('Show forbidden points'),
});

export type Options = z.infer<typeof schema>;

function colorName(c: Color): string {
  return c === 1 ? 'Black' : 'White';
}

function openingError(p: Renju): string {
  if (p.opening === 'Pro') {
    if (p.moves === 0) return 'Pro opening: Black must play H8.';
    if (p.moves === 1) return 'Pro opening: White must play inside G7–I9.';
    if (p.moves === 2) return 'Pro opening: Black must play outside F6–J10.';
  }
  return 'Choose an empty intersection.';
}

function refresh(p: Renju): Renju {
  const counts = stoneCounts(p.cells);
  const turnC = nextColor(p);
  const forbidden = p.swapStage === 'play' && turnC === 1 ? findForbidden(p.cells) : [];
  const threats = findThreats(p.cells);
  return { ...p, counts, forbidden, threats };
}

export const renju = duel<Renju, Options>({
  meta,
  schema,
  defaults: { opening: 'Free', showFouls: true },
  choose,
  moveList: true,
  measure: 'Pearls',
  values: (p) => {
    const [b, w] = p.counts;
    return p.black === 1 ? [b, w] : [w, b];
  },
  start(o): Renju {
    const opening = o.opening as Opening;
    return {
      cells: Array<number>(CELLS).fill(0),
      turn: 1,
      opening,
      showFouls: o.showFouls,
      black: 1,
      swapStage: opening === 'Swap2' ? 'place3' : 'play',
      moves: 0,
      passes: 0,
      counts: [0, 0],
      forbidden: [],
      threats: [],
    };
  },
  play(p, a) {
    // Handle Swap2 choice actions.
    if (p.swapStage === 'choose1') {
      if (a.type === 'agree') {
        // Seat 1 chooses Black; Seat 0 becomes White and plays move 4.
        const next = refresh({
          ...p,
          black: -1,
          swapStage: 'play',
          turn: 1,
        });
        return { p: next, text: 'Chose Black' };
      }
      if (a.type === 'pass') {
        // Seat 1 chooses White; Seat 0 stays Black; Seat 1 plays move 4 as White.
        const next = refresh({
          ...p,
          black: 1,
          swapStage: 'play',
          turn: -1,
        });
        return { p: next, text: 'Chose White' };
      }
    }

    if (p.swapStage === 'choose2') {
      requireMove(a.type === 'agree' || a.type === 'pass');
      if (a.type === 'agree') {
        // Seat 0 chooses Black; Seat 1 becomes White and plays move 6.
        const next = refresh({
          ...p,
          black: 1,
          swapStage: 'play',
          turn: -1,
        });
        return { p: next, text: 'Chose Black' };
      }
      // Seat 0 chooses White; Seat 1 becomes Black; Seat 0 plays move 6 as White.
      const next = refresh({
        ...p,
        black: -1,
        swapStage: 'play',
        turn: 1,
      });
      return { p: next, text: 'Chose White' };
    }

    // Pass during regular play.
    if (a.type === 'pass' && p.swapStage === 'play') {
      const passes = p.passes + 1;
      const next = refresh({ ...p, turn: -p.turn, passes });
      return {
        p: next,
        text: passes >= 2 ? 'Both passed' : 'Pass',
        end: passes >= 2 ? { winner: 0, reason: 'Draw after two passes' } : undefined,
      };
    }

    requireMove(a.type === 'move');
    const to = a.to;
    if (to < 0 || to >= CELLS || p.cells[to] !== 0) {
      throw new GameError('ILLEGAL_MOVE', 'Choose an empty intersection.');
    }
    if (!openingAllows(p, to)) {
      throw new GameError('ILLEGAL_MOVE', openingError(p));
    }

    const color = nextColor(p);
    requireMove(color !== null);

    // Check Black forbidden rules during regular play.
    if (p.swapStage === 'play' && color === 1) {
      const evalRes = evalBlackMove(p.cells, to);
      if (evalRes !== 'legal' && evalRes !== 'win') {
        throw new GameError('ILLEGAL_MOVE', foulMessage(evalRes));
      }
    }

    const cells = p.cells.slice();
    cells[to] = color;
    const moves = p.moves + 1;

    // Advance Swap2 opening stages without triggering wins yet.
    if (p.swapStage === 'place3') {
      const done3 = moves === 3;
      const next = refresh({
        ...p,
        cells,
        last: { to },
        moves,
        passes: 0,
        turn: done3 ? -1 : 1,
        swapStage: done3 ? 'choose1' : 'place3',
      });
      return { p: next, text: `${colorName(color)} ${point(to)}` };
    }

    if (p.swapStage === 'choose1') {
      // Seat 1 chose to place 2 extra stones: this one is White.
      const next = refresh({
        ...p,
        cells,
        last: { to },
        moves,
        passes: 0,
        turn: -1,
        swapStage: 'place2b',
      });
      return { p: next, text: `White ${point(to)}` };
    }

    if (p.swapStage === 'place2b') {
      // Seat 1 places the extra Black stone, then Seat 0 chooses color.
      const next = refresh({
        ...p,
        cells,
        last: { to },
        moves,
        passes: 0,
        turn: 1,
        swapStage: 'choose2',
      });
      return { p: next, text: `Black ${point(to)}` };
    }

    // Regular play: check win or full board draw.
    const winLine = findWinLine(cells, to, color);
    const next = refresh({
      ...p,
      cells,
      last: { to },
      moves,
      passes: 0,
      turn: -p.turn,
      winLine: winLine ?? undefined,
    });

    if (winLine) {
      const winningSeat = seatColor(p, 1) === color ? 1 : -1;
      return {
        p: next,
        text: `${point(to)} · Five`,
        end: {
          winner: winningSeat,
          reason:
            color === 1
              ? 'Black connected five pearls'
              : winLine.length > 5
                ? `White connected ${winLine.length} pearls`
                : 'White connected five pearls',
        },
      };
    }

    if (moves >= CELLS) {
      return {
        p: next,
        text: point(to),
        end: { winner: 0, reason: 'Draw on a full board' },
      };
    }

    return {
      p: next,
      text: point(to),
    };
  },
});
