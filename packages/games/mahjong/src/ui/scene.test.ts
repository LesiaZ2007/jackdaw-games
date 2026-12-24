import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { mahjong } from '../rules';
import { poseAt } from './draw';
import { dealMoves, MIDDLE, movesBetween, sceneOf } from './scene';

const IDS = ['wren', 'rook', 'magpie', 'robin'];

/** Every table of a few all-bot games, in order. */
function tables(seed: number) {
  const rng = createRng(seed);
  let now = 1000;
  let s = mahjong.setup({
    playerIds: IDS,
    options: { length: 'one', claimSeconds: '15', westernNumbers: 'on' },
    rng,
    now,
  });
  const out = [mahjong.getTableView(s)];
  while (s.phase !== 'over' && s.phase !== 'handEnd' && out.length < 2000) {
    now += 100;
    const tableView = mahjong.getTableView(s);
    for (const playerId of IDS) {
      const view = mahjong.getPlayerView(s, playerId);
      const action = mahjong.bot!({
        playerId,
        playerIds: IDS,
        view,
        tableView,
        rng,
        now,
        level: 'normal',
      });
      if (!action) continue;
      s = mahjong.applyAction(s, playerId, action, rng, now);
      break;
    }
    out.push(mahjong.getTableView(s));
  }
  return out;
}

describe('The table in 3D', () => {
  const games = [1, 2, 3].map(tables);

  it('shows every tile once, and never the kind of a hidden one', () => {
    for (const game of games)
      for (const v of game)
        for (const own of [true, false]) {
          const { pieces } = sceneOf(v, 1, own);
          expect(new Set(pieces.map((p) => p.id)).size).toBe(pieces.length);
          const over = v.phase === 'handEnd' || v.phase === 'over';
          const open = [
            ...Object.values(v.discards).flat(),
            ...Object.values(v.melds).flatMap((m) => m.flatMap((x) => x.tiles)),
          ];
          for (const p of pieces) {
            if (p.id[0] === 'w') expect(p.kind).toBeNull();
            if (p.id[0] === 'h' && !over) expect(p.kind).toBeNull();
            if (p.id[0] === 't') expect(open).toContain(+p.id.slice(1));
          }
          expect(pieces.filter((p) => p.id[0] === 'w')).toHaveLength(v.wallLeft);
        }
  });

  it('throws tiles into the middle, and takes claimed ones from there', () => {
    let claimed = 0;
    for (const game of games)
      for (let i = 1; i < game.length; i++) {
        const [was, now] = [game[i - 1]!, game[i]!];
        const moves = movesBetween(was, now, 0, false);
        const at = new Map(sceneOf(was, 0, false).pieces.map((p) => [p.id, p]));
        const last = now.lastDiscard;
        if (last && last.tile !== was.lastDiscard?.tile) {
          const m = moves.find((x) => x.piece.id === `t${last.tile}`)!;
          expect(m.piece).toMatchObject(MIDDLE);
          expect(Math.hypot(m.from.x, m.from.y)).toBeGreaterThan(8);
        }
        for (const id of IDS)
          for (const meld of (now.melds[id] ?? []).slice(was.melds[id]?.length ?? 0)) {
            const taken = meld.tiles.find((t) => t === was.lastDiscard?.tile);
            if (taken === undefined) continue;
            claimed++;
            const m = moves.find((x) => x.piece.id === `t${taken}`)!;
            expect(m.from).toMatchObject({ x: MIDDLE.x, y: MIDDLE.y });
          }
        // Whatever is hidden on both tables stays hidden on the way.
        for (const m of moves)
          if ('whx'.includes(m.piece.id[0]!) && now.phase === 'play')
            expect(m.piece.kind).toBeNull();
        for (const m of moves) if (at.has(m.piece.id)) expect(m.ms).toBeGreaterThan(0);
      }
    expect(claimed).toBeGreaterThan(0);
  });

  it('catches up on several turns at once without losing a tile', () => {
    for (const game of games)
      for (let i = 9; i < game.length; i += 9) {
        const moves = movesBetween(game[i - 9]!, game[i]!, 2, true);
        expect(new Set(moves.map((m) => m.piece.id)).size).toBe(moves.length);
        const longest = Math.max(0, ...moves.map((m) => m.delay + m.ms));
        expect(longest).toBeLessThan(6000);
      }
  });

  it('ends every move exactly where the tile belongs', () => {
    for (const m of dealMoves(games[0]![0]!, 0, true)) {
      const end = poseAt(m, m.delay + m.ms);
      expect([end.x, end.y, end.z]).toEqual([m.piece.x, m.piece.y, m.piece.z]);
      const start = poseAt(m, 0);
      expect(start.x).toBeCloseTo(m.from.x);
      expect(start.y).toBeCloseTo(m.from.y);
    }
  });
});
