import type { BotLevel, Rng } from '@jackdaw/engine';
import { HOLES } from './courses';
import { normalizeAngle, simulatePutt } from './physics';
import type { MiniGolfAction, MiniGolfView } from './rules';

/** Distance helper. */
const dist = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot(bx - ax, by - ay);

/**
 * Search a few dozen candidate putts and pick the strongest landing spot (or sink),
 * with angular and power noise scaled by bot difficulty.
 */
export function choosePutt(
  view: MiniGolfView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): MiniGolfAction | null {
  if (view.over) return null;
  const ball = view.balls[playerId];
  if (!ball || ball.done) return null;
  const holeIdx = view.holeOrder[view.hole];
  const hole = holeIdx === undefined ? undefined : HOLES[holeIdx];
  if (!hole) return null;

  const nextStroke = ball.strokes + 1;
  const directRad = Math.atan2(hole.cup.y - ball.y, hole.cup.x - ball.x);
  const directAngle = normalizeAngle(Math.round((directRad * 1800) / Math.PI));
  const dToCup = dist(ball.x, ball.y, hole.cup.x, hole.cup.y);

  // Estimate power needed for straight roll on flat green (d ≈ v^2 / 780).
  const targetV = Math.sqrt(Math.max(0, dToCup * 780));
  const estPower = Math.max(8, Math.min(95, Math.round((targetV - 100) / 8)));

  const candidates: { angle: number; power: number }[] = [];

  // Fan directly toward the cup at a few powers.
  const dAngles = [-700, -450, -280, -160, -80, 0, 80, 160, 280, 450, 700];
  const pOffsets = [-22, -6, 12];
  for (const da of dAngles) {
    for (const dp of pOffsets) {
      candidates.push({
        angle: normalizeAngle(directAngle + da),
        power: Math.max(10, Math.min(100, estPower + dp)),
      });
    }
  }
  // A few full-ring bank shots if direct path is blocked.
  for (let i = 0; i < 12; i++) {
    candidates.push({
      angle: normalizeAngle(directAngle + i * 300),
      power: Math.max(25, Math.min(95, estPower + 18)),
    });
  }

  let best = candidates[0]!;
  let bestScore = Infinity;

  for (const c of candidates) {
    const res = simulatePutt(
      hole,
      { fromX: ball.x, fromY: ball.y, angle: c.angle, power: c.power, stroke: nextStroke },
      false,
    );
    let score: number;
    if (res.sunk) {
      score = -10000 + res.ticks;
    } else if (res.water) {
      score = 10000 + dToCup;
    } else {
      const rem = dist(res.endX, res.endY, hole.cup.x, hole.cup.y);
      // Slight bonus for getting closer to cup without resting in rough.
      const inRough = hole.rough.some(
        (r) => res.endX >= r.x && res.endX <= r.x + r.w && res.endY >= r.y && res.endY <= r.y + r.h,
      );
      score = rem + (inRough ? 45 : 0);
    }
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }

  // Noise scaled by level (Easy wanders noticeably, Hard stays sharp).
  const angleSpread = level === 'easy' ? 140 : level === 'normal' ? 60 : 12;
  const powerSpread = level === 'easy' ? 14 : level === 'normal' ? 6 : 2;
  const noisyAngle = normalizeAngle(best.angle + Math.round((rng.next() * 2 - 1) * angleSpread));
  const noisyPower = Math.max(
    6,
    Math.min(100, best.power + Math.round((rng.next() * 2 - 1) * powerSpread)),
  );

  return {
    type: 'putt',
    hole: view.hole,
    stroke: ball.strokes,
    angle: noisyAngle,
    power: noisyPower,
    // Internal marker (omitted from actionSchema) so bots never trigger the human grace timer.
    bot: true,
  } as MiniGolfAction;
}
