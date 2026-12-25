import type { BotLevel, Rng } from '@jackdaw/engine';
import {
  angleOf,
  freeSpot,
  H,
  HEAD_X,
  POCKETS,
  R,
  sight,
  Sim,
  TURN,
  W,
  type Shot,
  type Spot,
} from './physics';
import { judge, legalTargets, ownBalls, shooterOf } from './rules';
import type { BilliardsAction, BilliardsView } from './rules';

interface Idea {
  shot: Shot;
  place?: [number, number];
  /** Lower is easier. */
  hard: number;
}

/** Where a ball should head to drop, a little inside each mouth. */
const MOUTHS = POCKETS.map((p) => ({
  x: Math.max(12, Math.min(W - 12, p.x)),
  y: Math.max(12, Math.min(H - 12, p.y)),
  side: p.x === W / 2,
}));

/** Is the lane from a to b clear of balls, other than those named? */
function clear(
  balls: readonly Spot[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  except: number[],
): boolean {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const dx = (bx - ax) / len;
  const dy = (by - ay) / len;
  return balls.every((p, n) => {
    if (!p || except.includes(n)) return true;
    const ox = p[0] / 100 - ax;
    const oy = p[1] / 100 - ay;
    const along = ox * dx + oy * dy;
    if (along < 0 || along > len + R) return true;
    return Math.abs(ox * dy - oy * dx) > 2 * R - 1;
  });
}

/** Every straight pot from here, easiest first. */
function pots(balls: readonly Spot[], targets: number[], cx: number, cy: number): Idea[] {
  const out: Idea[] = [];
  for (const n of targets) {
    const b = balls[n];
    if (!b) continue;
    const x = b[0] / 100;
    const y = b[1] / 100;
    for (const m of MOUTHS) {
      const far = Math.hypot(m.x - x, m.y - y) || 1;
      const ux = (m.x - x) / far;
      const uy = (m.y - y) / far;
      // A side pocket only takes a ball that comes in fairly square.
      if (m.side && Math.abs(uy) < 0.55) continue;
      const gx = x - ux * 2 * R;
      const gy = y - uy * 2 * R;
      if (gx < R || gx > W - R || gy < R || gy > H - R) continue;
      const run = Math.hypot(gx - cx, gy - cy) || 1;
      const cut = ((gx - cx) * ux + (gy - cy) * uy) / run;
      if (cut < 0.18) continue;
      if (!clear(balls, x, y, m.x, m.y, [0, n])) continue;
      if (!clear(balls, cx, cy, gx, gy, [0, n])) continue;
      // Enough pace for the ball to reach the pocket and the cue ball to roll on.
      const need = Math.sqrt(2 * 260 * far + 120_000) / cut;
      const pace = Math.sqrt(need * need + 2 * 260 * run) * 1.12;
      const power = Math.round(Math.max(130, Math.min(900, (pace / 4600) * 1000)));
      out.push({
        shot: { angle: angleOf(gx - cx, gy - cy), power, sx: 0, sy: 0 },
        hard: (run * 0.6 + far) / (cut * cut) + (m.side ? 150 : 0),
      });
    }
  }
  return out.sort((a, b) => a.hard - b.hard);
}

/** Straight at a ball, or off one cushion when it's hidden. */
function touches(balls: readonly Spot[], targets: number[], cx: number, cy: number): Idea[] {
  const out: Idea[] = [];
  for (const n of targets) {
    const b = balls[n];
    if (!b) continue;
    const x = b[0] / 100;
    const y = b[1] / 100;
    const ways: [number, number, number][] = [
      [x, y, 0],
      [x, 2 * R - y, 800],
      [x, 2 * (H - R) - y, 800],
      [2 * R - x, y, 900],
      [2 * (W - R) - x, y, 900],
    ];
    for (const [tx, ty, extra] of ways) {
      const angle = angleOf(tx - cx, ty - cy);
      const run = Math.hypot(tx - cx, ty - cy) || 1;
      if (!extra && sight(balls, cx, cy, (tx - cx) / run, (ty - cy) / run).ball !== n) continue;
      out.push({ shot: { angle, power: extra ? 480 : 380, sx: 0, sy: 0 }, hard: run + extra });
    }
  }
  return out.sort((a, b) => a.hard - b.hard);
}

function places(v: BilliardsView, targets: number[], rng: Rng): [number, number][] {
  const out: [number, number][] = [];
  const kitchen = v.hand === 'kitchen';
  const add = (x: number, y: number) => {
    if ((!kitchen || x <= HEAD_X) && freeSpot(v.balls, x, y)) {
      out.push([Math.round(x * 100), Math.round(y * 100)]);
    }
  };
  for (const n of targets) {
    const b = v.balls[n]!;
    for (const m of MOUTHS) {
      const far = Math.hypot(m.x - b[0] / 100, m.y - b[1] / 100) || 1;
      const back = 2 * R + 190;
      add(
        b[0] / 100 - ((m.x - b[0] / 100) / far) * back,
        b[1] / 100 - ((m.y - b[1] / 100) / far) * back,
      );
    }
  }
  for (let i = 0; i < 6; i++) add(R + rng.next() * (HEAD_X - R), R + rng.next() * (H - 2 * R));
  return out;
}

/** Plays the best-looking of a few shots out in its head, then strikes it with an unsteady hand. */
export function chooseShot(
  v: BilliardsView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): BilliardsAction | null {
  if (v.phase !== 'play' || shooterOf(v) !== playerId) return null;
  const wobble = (by: number) => (rng.next() + rng.next() - 1) * by;
  const act = (i: Idea, aim: number, pace: number): BilliardsAction => ({
    type: 'shoot',
    shot: v.shot,
    angle: (((i.shot.angle + Math.round(wobble(aim))) % TURN) + TURN) % TURN,
    power: Math.max(60, Math.min(1000, Math.round(i.shot.power * (1 + wobble(pace))))),
    sx: i.shot.sx,
    sy: i.shot.sy,
    ...(i.place ? { place: i.place } : {}),
  });

  if (v.rackShot === 0) {
    const y = H / 2 + wobble(180);
    const angle = angleOf(1290 - HEAD_X, H / 2 - y);
    return act(
      {
        shot: { angle, power: 930, sx: 0, sy: 10 },
        place: [HEAD_X * 100, Math.round(y * 100)],
        hard: 0,
      },
      120,
      0.08,
    );
  }

  let targets = legalTargets(v);
  if (v.mode === 'Cutthroat') {
    const mine = ownBalls(v, v.turn);
    const theirs = targets.filter((n) => !mine.includes(n));
    if (theirs.length) targets = theirs;
  }
  let ideas: Idea[] = [];
  if (v.hand !== 'none' || !v.balls[0]) {
    for (const place of places(v, targets, rng)) {
      for (const i of pots(v.balls, targets, place[0] / 100, place[1] / 100).slice(0, 1)) {
        ideas.push({ ...i, place });
      }
      if (!ideas.length) {
        for (const i of touches(v.balls, targets, place[0] / 100, place[1] / 100).slice(0, 1)) {
          ideas.push({ ...i, place, hard: i.hard + 9000 });
        }
      }
    }
  } else {
    const [cx, cy] = [v.balls[0][0] / 100, v.balls[0][1] / 100];
    ideas = pots(v.balls, targets, cx, cy).slice(0, level === 'easy' ? 3 : 6);
    if (ideas.length < 3) {
      ideas.push(
        ...touches(v.balls, targets, cx, cy)
          .slice(0, level === 'easy' ? 3 : 8)
          .map((i) => ({ ...i, hard: i.hard + 9000 })),
      );
    }
  }
  if (!ideas.length) {
    // Snookered with nowhere to go: any firm shot will do.
    ideas = [
      { shot: { angle: Math.floor(rng.next() * TURN), power: 500, sx: 0, sy: 0 }, hard: 1e5 },
    ];
    const spot = v.balls[0] ? undefined : places(v, targets, rng)[0];
    if (spot) ideas[0]!.place = spot;
  }
  ideas.sort((a, b) => a.hard - b.hard);

  const looks = level === 'easy' ? 3 : level === 'normal' ? 6 : 12;
  const tries: Idea[] = ideas.slice(0, looks);
  if (level === 'hard') {
    // Hard also thinks about where the cue ball ends up.
    for (const i of ideas.slice(0, 3)) {
      tries.push({ ...i, shot: { ...i.shot, sy: -55 } }, { ...i, shot: { ...i.shot, sy: 45 } });
    }
  }
  let best = tries[0]!;
  let top = -Infinity;
  for (const i of tries) {
    const from = i.place ? v.balls.map((p, n) => (n ? p : i.place!)) : v.balls;
    const r = judge(v, new Sim(from, i.shot).run());
    let score = -i.hard / 1500;
    if (r.won) score += r.won.side === v.turn ? 100 : -100;
    if (r.foul) score -= 30;
    if (r.again) {
      score += 20;
      if (level === 'hard' && r.balls[0]) {
        const next = { ...v, balls: r.balls, groups: r.groups };
        const [x, y] = r.balls[0];
        const then = pots(r.balls, legalTargets(next), x / 100, y / 100)[0];
        score += then ? Math.max(0, 8 - then.hard / 300) : 0;
      }
    }
    if (score > top) {
      top = score;
      best = i;
    }
  }
  const aim = level === 'easy' ? 330 : level === 'normal' ? 100 : 24;
  return act(best, aim, level === 'easy' ? 0.25 : level === 'normal' ? 0.12 : 0.04);
}
