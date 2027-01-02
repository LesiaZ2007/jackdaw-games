import { createRng, GameError } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { HOLES } from './courses';
import { simulatePutt } from './physics';
import { HOLE_GRACE_MS, MAX_STROKES, minigolf } from './rules';

describe('minigolf rules', () => {
  it('agrees between client simulation and server applyAction', () => {
    const s0 = minigolf.setup({
      playerIds: ['wren', 'rook'],
      options: { holes: '3' },
      rng: createRng(1),
      now: 1000,
    });
    const hole = HOLES[s0.holeOrder[0]!]!;
    const ball = s0.balls.wren!;
    const clientSim = simulatePutt(
      hole,
      { fromX: ball.x, fromY: ball.y, angle: 2700, power: 72 },
      true,
    );
    const s1 = minigolf.applyAction(
      s0,
      'wren',
      { type: 'putt', hole: 0, stroke: 0, angle: 2700, power: 72 },
      createRng(2),
      2000,
    );
    expect(s1.balls.wren!.x).toBe(clientSim.endX);
    expect(s1.balls.wren!.y).toBe(clientSim.endY);
    expect(s1.balls.wren!.sunk).toBe(clientSim.sunk);
  });

  it('counts only finished holes when the game ends early', () => {
    const s0 = minigolf.setup({
      playerIds: ['wren', 'rook'],
      options: { holes: '3' },
      rng: createRng(1),
      now: 1000,
    });
    const midHole = {
      ...s0,
      hole: 1,
      holesDone: 1,
      scores: {
        wren: [{ strokes: 2, sunk: true }],
        rook: [{ strokes: 3, sunk: true }],
      },
      totals: { wren: 6, rook: 3 },
    };
    const result = minigolf.partialResult!(midHole)!;
    expect(result.winners).toEqual(['wren']);
    expect((result.reveal as { totals: Record<string, number> }).totals).toEqual({
      wren: 2,
      rook: 3,
    });
  });

  it('refuses duplicate, stale-stroke, and stale-hole putts', () => {
    const s0 = minigolf.setup({
      playerIds: ['wren', 'rook'],
      options: { holes: '3' },
      rng: createRng(1),
      now: 1000,
    });
    const action = { type: 'putt' as const, hole: 0, stroke: 0, angle: 2700, power: 40 };
    const s1 = minigolf.applyAction(s0, 'wren', action, createRng(1), 1500);
    // Duplicate stroke 0 refused
    expect(() => minigolf.applyAction(s1, 'wren', action, createRng(1), 1600)).toThrow(GameError);
    // Wrong hole refused
    expect(() =>
      minigolf.applyAction(
        s1,
        'rook',
        { type: 'putt', hole: 1, stroke: 0, angle: 2700, power: 40 },
        createRng(1),
        1600,
      ),
    ).toThrow(GameError);
  });

  it('starts the 60s countdown when the first finishes and ends stalled players at max 7 strokes', () => {
    let s = minigolf.setup({
      playerIds: ['wren', 'rook'],
      options: { holes: '3' },
      rng: createRng(4),
      now: 1000,
    });
    // Drain wren's strokes until finished
    while (s.hole === 0 && !s.balls.wren!.done) {
      s = minigolf.applyAction(
        s,
        'wren',
        { type: 'putt', hole: 0, stroke: s.balls.wren!.strokes, angle: 2700, power: 82 },
        createRng(4),
        2000,
      );
    }
    expect(s.hole).toBe(0);
    expect(s.holeDeadline).toBe(2000 + HOLE_GRACE_MS);
    expect(minigolf.nextTimer!(s)).toEqual({ id: 'hole:0', at: 2000 + HOLE_GRACE_MS });

    // Before deadline, nothing happens
    const same = minigolf.onTimer!(s, 'hole:0', createRng(4), 2000 + HOLE_GRACE_MS - 1);
    expect(same.hole).toBe(0);

    // At deadline, hole advances and rook receives MAX_STROKES
    const next = minigolf.onTimer!(s, 'hole:0', createRng(4), 2000 + HOLE_GRACE_MS);
    expect(next.hole).toBe(1);
    expect(next.scores.rook![0]!.strokes).toBe(MAX_STROKES);
  });

  it('never starts the 60s countdown for bots or solo players', () => {
    // Solo play: no countdown even after finishing or partway through.
    let solo = minigolf.setup({
      playerIds: ['wren'],
      options: { holes: '3' },
      rng: createRng(1),
      now: 1000,
    });
    solo = minigolf.applyAction(
      solo,
      'wren',
      { type: 'putt', hole: 0, stroke: 0, angle: 2700, power: 40 },
      createRng(1),
      1500,
    );
    expect(solo.holeDeadline).toBeNull();
    expect(minigolf.nextTimer!(solo)).toBeNull();

    // Person + Bot: when the bot finishes first, countdown MUST stay null.
    let mix = minigolf.setup({
      playerIds: ['wren', 'bot-rook'],
      options: { holes: '3' },
      rng: createRng(2),
      now: 1000,
    });
    while (mix.hole === 0 && !mix.balls['bot-rook']!.done) {
      const move = minigolf.bot!({
        playerId: 'bot-rook',
        playerIds: ['wren', 'bot-rook'],
        view: minigolf.getPlayerView(mix, 'bot-rook'),
        tableView: minigolf.getTableView(mix),
        rng: createRng(2),
        now: 2000,
        level: 'hard',
      });
      mix = minigolf.applyAction(mix, 'bot-rook', move!, createRng(2), 2000);
    }
    expect(mix.balls['bot-rook']!.done).toBe(true);
    expect(mix.balls.wren!.done).toBe(false);
    expect(mix.holeDeadline).toBeNull();
    expect(minigolf.nextTimer!(mix)).toBeNull();

    // And when the sole person finishes after the bot, still no countdown (advances hole cleanly).
    while (mix.hole === 0 && !mix.balls.wren!.done) {
      mix = minigolf.applyAction(
        mix,
        'wren',
        { type: 'putt', hole: 0, stroke: mix.balls.wren!.strokes, angle: 2700, power: 70 },
        createRng(2),
        3000,
      );
    }
    expect(mix.hole).toBe(1);
    expect(mix.holeDeadline).toBeNull();
  });

  it('paces bots slowly enough to play alongside people', () => {
    expect(typeof minigolf.botDelayMs === 'number' && minigolf.botDelayMs >= 3000).toBe(true);
  });

  it('adds a penalty stroke on water hazards and keeps ball at start of putt', () => {
    let s = minigolf.setup({
      playerIds: ['wren'],
      options: { holes: '6', course: 'Pier' },
      rng: createRng(1),
      now: 0,
    });
    // A straight shot misses the bridge on the left.
    s = {
      ...s,
      hole: 1,
      balls: { wren: { x: 216, y: 952, strokes: 0, sunk: false, done: false, lastPutt: null } },
    };
    const after = minigolf.applyAction(
      s,
      'wren',
      { type: 'putt', hole: 1, stroke: 0, angle: 2700, power: 80 },
      createRng(1),
      500,
    );
    expect(after.balls.wren!.lastPutt!.water).toBe(true);
    expect(after.balls.wren!.strokes).toBe(2); // 1 stroke + 1 water penalty
    expect(after.balls.wren!.x).toBe(216);
    expect(after.balls.wren!.y).toBe(952);
  });

  it('plays a complete all-bot 4-player game over 6 holes', () => {
    const rng = createRng(99);
    const ids = ['wren', 'rook', 'magpie', 'finch'];
    let s = minigolf.setup({ playerIds: ids, options: { holes: '6' }, rng, now: 1000 });
    let guard = 0;
    while (!s.over && guard++ < 500) {
      const wait = minigolf.waitingOn!(s);
      expect(wait.length).toBeGreaterThan(0);
      const pid = wait[0]!;
      const move = minigolf.bot!({
        playerId: pid,
        playerIds: ids,
        view: minigolf.getPlayerView(s, pid),
        tableView: minigolf.getTableView(s),
        rng,
        now: 1000 + guard * 500,
        level: pid === 'wren' ? 'hard' : pid === 'rook' ? 'normal' : 'easy',
      });
      expect(move).not.toBeNull();
      s = minigolf.applyAction(s, pid, move!, rng, 1000 + guard * 500);
    }
    expect(s.over).toBe(true);
    const result = minigolf.getResult(s);
    expect(result).not.toBeNull();
    expect(result!.winners.length).toBeGreaterThanOrEqual(1);
    expect(result!.story?.charts?.length).toBe(1);
    expect(result!.recap.length).toBe(6);
  });

  it('never leaks hidden data (all course info is public, player and table views match)', () => {
    const s = minigolf.setup({
      playerIds: ['wren', 'rook'],
      options: { holes: '3' },
      rng: createRng(7),
      now: 1000,
    });
    expect(minigolf.getPlayerView(s, 'wren')).toEqual(minigolf.getTableView(s));
  });

  it('keeps a bot that finishes first from starting the countdown', () => {
    const base = minigolf.setup({
      playerIds: ['wren', 'rook'],
      options: { holes: '3' },
      rng: createRng(7),
      now: 1000,
    });
    const last = { ...base.balls.rook!, strokes: 6 };
    const s = { ...base, balls: { ...base.balls, rook: last } };
    const putt = { type: 'putt', hole: 0, stroke: 6, angle: 0, power: 10 } as const;
    const parsed = minigolf.actionSchema.parse({ ...putt, bot: true });
    const byBot = minigolf.applyAction(s, 'rook', parsed, createRng(1), 2000);
    expect(byBot.balls.rook!.done).toBe(true);
    expect(minigolf.nextTimer!(byBot)).toBeNull();
    const byPerson = minigolf.applyAction(s, 'rook', putt, createRng(1), 2000);
    expect(minigolf.nextTimer!(byPerson)).not.toBeNull();
  });
});

it('wraps named courses, mixes short rounds and restores old lies without mutating a save', () => {
  const rng = createRng(2);
  const old = minigolf.setup({ playerIds: ['a'], options: { holes: '9' }, rng, now: 0 });
  old.holeOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  old.hole = 2;
  old.balls.a!.x = 480;
  old.balls.a!.y = 820;
  expect(minigolf.getTableView(old).balls.a).toMatchObject(HOLES[2]!.tee);
  expect(minigolf.getPlayerView(old, 'a').balls.a).toMatchObject(HOLES[2]!.tee);
  const after = minigolf.applyAction(
    old,
    'a',
    { type: 'putt', hole: 2, stroke: 0, angle: 0, power: 1 },
    rng,
    0,
  );
  expect(after.balls.a!.lastPutt!.fromX).toBe(HOLES[2]!.tee.x);
  expect(old.balls.a!.x).toBe(480);
  for (const holes of ['3', '6', '9', '18'] as const) {
    const mix = minigolf.setup({ playerIds: ['a'], options: { holes }, rng, now: 0 });
    expect(new Set(mix.holeOrder).size).toBe(Number(holes));
    expect(new Set(mix.holeOrder.map((i) => HOLES[i]!.place)).size).toBe(3);
  }
  const snow = minigolf.setup({
    playerIds: ['a'],
    options: { holes: '9', course: 'Snow' },
    rng,
    now: 0,
  });
  expect(snow.holeOrder).toEqual([12, 13, 14, 15, 16, 17, 0, 1, 2]);
});
it('allows the eighth stroke on the final par five and scores timeouts at eight', () => {
  const rng = createRng(5);
  const s = minigolf.setup({ playerIds: ['a', 'b'], options: { holes: '18' }, rng, now: 0 });
  s.hole = 17;
  for (const ball of Object.values(s.balls)) Object.assign(ball, HOLES[17]!.tee, { strokes: 6 });
  const tap = { type: 'putt', hole: 17, stroke: 6, angle: 0, power: 1 } as const;
  const seven = minigolf.applyAction(s, 'a', tap, rng, 1);
  expect(seven.balls.a!.done).toBe(false);
  const eight = minigolf.applyAction(
    seven,
    'a',
    minigolf.actionSchema.parse({ ...tap, stroke: 7 }),
    rng,
    2,
  );
  expect(eight.balls.a!.done).toBe(true);
  const over = minigolf.onTimer!(eight, 'hole:17', rng, 2 + HOLE_GRACE_MS);
  expect(over.over).toBe(true);
  expect(over.totals).toEqual({ a: 8, b: 8 });
});
