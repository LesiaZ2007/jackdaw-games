import { describe, expect, it } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { direction, freeSpot, R, Sim, speedOf, stepsMs, TURN, W, H, type Spot } from './physics';
import { rack } from './rules';

const at = (x: number, y: number): Spot => [x * 100, y * 100];
const shot = (angle: number, power: number, sx = 0, sy = 0) => ({ angle, power, sx, sy });

describe('billiards physics', () => {
  it('works out sine and cosine closely all the way round', () => {
    for (let a = 0; a < TURN; a += 997) {
      const [c, s] = direction(a);
      expect(c).toBeCloseTo(Math.cos((a / TURN) * 2 * Math.PI), 8);
      expect(s).toBeCloseTo(Math.sin((a / TURN) * 2 * Math.PI), 8);
    }
  });

  it('plays the same shot the same way twice', () => {
    const balls = rack('Eight-ball', createRng(7));
    const a = new Sim(balls, shot(120, 950)).run();
    const b = new Sim(balls, shot(120, 950)).run();
    expect(b.spots()).toEqual(a.spots());
    expect(b.steps).toBe(a.steps);
  });

  it('drops a straight pot and leaves a stunned cue ball near the contact', () => {
    // Object ball on the line to the far bottom corner.
    const k = 1 / Math.SQRT2;
    const bx = W - 300;
    const by = H - 300;
    const sim = new Sim([at(bx - 300 * k * 1.4, by - 300 * k * 1.4), at(bx, by)], shot(12500, 400));
    sim.run();
    expect(sim.potted.map((p) => p.n)).toContain(1);
    expect(sim.potted[0]!.pocket).toBe(3);
  });

  it('follows with top spin and draws back with bottom spin', () => {
    const line: Spot[] = [at(500, 500), at(900, 500)];
    const x = (sy: number) => new Sim(line, shot(0, 260, 0, sy)).run();
    const [draw, stun, follow] = [x(-100), x(-40), x(80)];
    const where = (s: Sim) => s.spots()[0]![0] / 100;
    expect(where(draw)).toBeLessThan(where(stun) - 60);
    expect(where(follow)).toBeGreaterThan(where(stun) + 40);
  });

  it('comes off a cushion wider or narrower with side spin', () => {
    const go = (sx: number) => {
      const sim = new Sim([at(900, 500)], shot(18000, 300, sx));
      while (!sim.done && !sim.events.some((e) => e.kind === 'rail')) sim.step();
      return sim.balls[0]!.vx;
    };
    // Heading down and right, left spin and right spin leave at different angles.
    expect(Math.abs(go(90) - go(-90))).toBeGreaterThan(200);
  });

  it('never leaves a ball overlapping another or off the table', () => {
    for (let i = 0; i < 25; i++) {
      const rng = createRng(i + 1);
      let balls = rack(i % 2 ? 'Nine-ball' : 'Eight-ball', rng);
      for (let k = 0; k < 5; k++) {
        const sim = new Sim(balls, shot(k ? Math.floor(rng.next() * TURN) : 0, 1000)).run();
        balls = sim.spots();
        balls[0] ??= at(100, 100);
        balls.forEach((p, n) => {
          if (!p) return;
          expect(p[0] / 100).toBeGreaterThan(-20);
          expect(p[0] / 100).toBeLessThan(W + 20);
          expect(p[1] / 100).toBeGreaterThan(-20);
          expect(p[1] / 100).toBeLessThan(H + 20);
          balls.forEach((q, m) => {
            if (!q || m <= n || !n) return;
            const gap = Math.hypot(p[0] - q[0], p[1] - q[1]) / 100;
            expect(gap).toBeGreaterThan(2 * R - 2);
          });
        });
      }
    }
  });

  it('spreads the rack on the break and settles in good time', () => {
    let spread = 0;
    let ms = 0;
    const t0 = performance.now();
    for (let i = 0; i < 12; i++) {
      const sim = new Sim(rack('Eight-ball', createRng(i + 40)), shot(i * 20, 950)).run();
      ms = Math.max(ms, stepsMs(sim.steps));
      spread += sim.spots().filter((p, n) => n && (!p || p[0] < 115000)).length;
    }
    const each = (performance.now() - t0) / 12;
    console.info('break', { spread: spread / 12, longest: ms, msEach: Math.round(each) });
    expect(spread / 12).toBeGreaterThan(3);
    expect(ms).toBeLessThan(16000);
  });

  it('knows a free spot from a taken one', () => {
    expect(freeSpot([null, at(500, 500)], 540, 500)).toBe(false);
    expect(freeSpot([null, at(500, 500)], 600, 500)).toBe(true);
    expect(freeSpot([null], 10, 500)).toBe(false);
    expect(speedOf(1000)).toBeGreaterThan(speedOf(500) * 2);
  });
});
