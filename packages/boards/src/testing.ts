import { createRng, type GameModule, type Rng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import type { Action, Board, State, View } from './index';

export function exercise<P extends Board, O>(
  game: GameModule<State<P, O>, Action, View<P>, View<P>, O>,
  random: (p: P, rng: Rng) => Action,
) {
  const playerIds = ['Wren', 'Rook'];
  const start = (options = game.defaultOptions(2)) =>
    game.setup({ playerIds, rng: createRng(1), now: 0, options });
  const act = (s: State<P, O>, a: Action, id = game.waitingOn!(s)[0]!, now = 0) =>
    game.applyAction(s, id, game.actionSchema.parse(a), createRng(2), now);
  it('validates defaults and keeps observers off the board', () => {
    const s = start();
    expect(game.optionsSchema.parse(s.options)).toEqual(s.options);
    expect(() => act(s, { type: 'resign' }, 'Heron')).toThrow();
    expect(() => act(s, random(s.p, createRng(1)), 'Rook')).toThrow();
  });
  it('requires consent and rolls back only one move', () => {
    const s = start(),
      next = act(s, random(s.p, createRng(2))),
      request = act(next, { type: 'undo' }, 'Wren');
    expect(() => act(request, { type: 'accept' }, 'Wren')).toThrow();
    const back = act(request, { type: 'accept' }, 'Rook');
    expect(back.p).toEqual(s.p);
    expect(back.keys).toEqual(s.keys);
    expect(back.events).toEqual([]);
    expect(next.events).toHaveLength(1);
    const offered = act(back, { type: 'draw' });
    expect(act(offered, { type: 'accept' }).rounds[0]?.winner).toBe(0);
  });
  for (const mode of ['easy', 'normal', 'random'] as const)
    it(
      mode + ' plays to completion with public views only',
      () => {
        for (const seed of mode === 'random' ? [10, 31, 45] : [19]) {
          const rng = createRng(seed);
          let s = start();
          for (let k = 0; k < 1200 && !game.getResult(s); k++) {
            if (s.pauseUntil) {
              const timer = game.nextTimer!(s)!;
              s = game.onTimer!(s, timer.id, rng, timer.at);
              continue;
            }
            const tableView = game.getTableView(s),
              playerId = game.waitingOn!(s)[0]!;
            const state = JSON.stringify(s);
            for (const id of [...playerIds, 'Heron']) {
              const view = game.getPlayerView(s, id);
              expect(view).toEqual(tableView);
            }
            expect(tableView).not.toHaveProperty('undo');
            expect(tableView).not.toHaveProperty('keys');
            expect(tableView).not.toHaveProperty('events');
            const ctx = {
              view: game.getPlayerView(s, playerId),
              tableView,
              playerId,
              playerIds,
              rng,
              now: 0,
            };
            const a = mode === 'random' ? random(s.p, rng) : game.bot!({ ...ctx, level: mode });
            if (!a) throw new Error('Stalled on turn ' + k);
            const next = act(s, a);
            expect(JSON.stringify(s)).toBe(state);
            s = next;
          }
          const result = game.getResult(s);
          expect(result?.standings).toHaveLength(2);
          expect(result?.story?.charts).toHaveLength(1);
          expect(result?.recap.length).toBeGreaterThan(0);
        }
      },
      20000,
    );
  it('hard makes a legal opening move from its own view', () => {
    const s = start(),
      view = game.getPlayerView(s, playerIds[0]!);
    const action = game.bot!({
      level: 'hard',
      playerIds,
      playerId: playerIds[0]!,
      view,
      tableView: game.getTableView(s),
      now: 0,
      rng: createRng(11),
    });
    expect(act(s, action!).events).toHaveLength(1);
  });
  return { act, start };
}
