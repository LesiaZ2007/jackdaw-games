import { bounce, Stage, thing, type StageInput, type Thing, type World } from './stage';
import { ease, mix, out } from './gl';

export interface PointInput extends StageInput {
  /** What lies on each crossing: 1, -1 or 0. */
  cells: number[];
  last?: number;
  /** Where the next stone would go, whose it would be, and whether it may. */
  pick?: number;
  turn: number;
  barred: boolean;
  /** Stones still lying there that no longer count. */
  faded: number[];
  /** Stones that hop once the round is won, and the round's end itself. */
  won: number[];
  over: boolean;
}
export interface Stone extends Thing {
  v: number;
  cell: number;
}

/** Where crossing `i` of an `n` by `n` board is. Its cells fill the board's 8 across. */
export const crossing = (i: number, n: number) => {
  const step = 8 / n;
  return { x: ((i % n) + 0.5) * step - 4, z: (Math.floor(i / n) + 0.5) * step - 4 };
};

/**
 * Stones set down one at a time on the crossings of a square board, and sometimes taken off it.
 * A stone is the world's `stone` shape, one cell across; black is material 1 and white material 2.
 * With a `dot` shape in material 3, the last one down wears it.
 */
export class PointStage<I extends PointInput = PointInput> extends Stage<I> {
  protected stones: Stone[] = [];
  protected ghost?: Stone;
  private dot?: Thing;
  private dots: boolean;

  constructor(
    canvas: HTMLCanvasElement,
    world: World,
    onView: () => void,
    protected n: number,
    /** A stone's height, of its cell. */
    protected high: number,
    private sound: (kind: 'set' | 'take') => void,
  ) {
    super(canvas, world, onView);
    this.dots = 'dot' in world.shapes;
  }

  protected things(): Thing[] {
    return [...this.stones, ...(this.dot ? [this.dot] : []), ...(this.ghost ? [this.ghost] : [])];
  }

  protected stone(v: number, cell: number): Stone {
    const { x, z } = crossing(cell, this.n);
    return {
      ...thing('stone', x, z, {
        size: 8 / this.n,
        skin: v === 1 ? 1 : 2,
        yaw: cell * 2.4,
        seed: (cell * 0.37) % 1,
        foot: 0.47,
      }),
      v,
      cell,
    };
  }

  protected lay(next: I) {
    this.stones = next.cells.flatMap((v, i) => (v ? [this.stone(v, i)] : []));
  }

  protected play(before: I, next: I) {
    const step = 8 / this.n,
      fresh = next.cells.flatMap((v, i) => (v && v !== before.cells[i] ? [i] : [])),
      gone = before.cells.flatMap((v, i) => (v && !next.cells[i] ? [i] : []));
    let end = 0;
    if (fresh.length === 1 && fresh[0] === next.last) {
      const to = fresh[0]!,
        at = crossing(to, this.n);
      const s = this.stone(next.cells[to]!, to);
      this.stones.push(s);
      this.drop(s, 0);
      this.landed?.(to);
      end = 260;
      // The stones it takes are lifted off, nearest first, and swept away from it.
      gone.forEach((i, k) => {
        const it = this.stones.find((x) => x.cell === i);
        if (!it) return;
        const { x, z } = it,
          far = Math.hypot(x - at.x, z - at.z) || 1,
          wait = 280 + Math.min(520, (far / step - 1) * 55);
        this.act(wait, 460, (u) => {
          const e = ease(u);
          it.y = out(u) * 1.1;
          it.x = x + ((x - at.x) / far) * e * 0.5;
          it.z = z + ((z - at.z) / far) * e * 0.5;
          it.tip = e * 0.7;
          it.alpha = 1 - Math.max(0, (u - 0.35) / 0.65);
          if (u === 1) this.stones = this.stones.filter((o) => o !== it);
        });
        if (k < 6) this.act(wait + 60, 0, () => this.sound('take'));
        end = Math.max(end, wait + 460);
      });
    } else if (fresh.length || gone.length) {
      this.lay(next);
      this.stones.forEach((s) => this.drop(s, 40 * ((s.cell * 5) % 7)));
      end = 500;
    }
    if (next.over && !before.over)
      next.won.forEach((i, k) => {
        const s = this.stones.find((x) => x.cell === i);
        if (!s) return;
        const wait = end + 250 + Math.min(900, k * 60);
        this.act(wait, 460, (u) => {
          s.y = Math.sin(Math.PI * u) * step * 0.6;
          s.glow = Math.sin(Math.PI * u) * 0.5;
        });
        if (k < 8) this.act(wait + 440, 0, () => this.sound('set'));
      });
  }
  /** What else a stone does where it lands. */
  protected landed?(to: number): void;

  private drop(s: Stone, wait: number) {
    const up = 0.5 + 6 / this.n;
    s.alpha = 0;
    this.act(wait, 320, (u) => {
      s.y = bounce(u, 0.7) * up;
      s.alpha = Math.min(1, u * 5);
    });
    this.act(wait + 224, 0, () => this.sound('set'));
  }

  protected override settle(next: I, before?: I) {
    const { pick, last } = next,
      step = 8 / this.n;
    if (pick === undefined) this.ghost = undefined;
    else {
      const old = this.ghost;
      if (old?.cell !== pick || old.v !== next.turn) {
        const g = (this.ghost = this.stone(next.turn, pick));
        if (next.moving)
          this.act(0, 160, (u) => {
            g.y = (0.3 * (1 - out(u)) + 0.04) * step;
          });
      }
      this.ghost!.alpha = next.barred ? 0.3 : 0.66;
    }

    // The last stone wears a small dot, which comes down with it.
    const top = last === undefined ? undefined : this.stones.find((s) => s.cell === last);
    this.dot = undefined;
    if (top && this.dots && !next.over) {
      const dot = (this.dot = thing('dot', top.x, top.z, { size: step, skin: 3, foot: 0 }));
      dot.y = this.high * step;
      if (this.busy && before?.last !== last) {
        dot.alpha = 0;
        this.act(300, 160, (u) => (dot.alpha = u));
      }
    }

    for (const s of this.stones) {
      const was = before?.faded.includes(s.cell) ?? false,
        is = next.faded.includes(s.cell);
      const to = is ? 0.42 : 1;
      if (was === is && before?.revision === next.revision) continue;
      if (was !== is && before && next.moving) {
        const from = s.alpha;
        this.act(0, 220, (u) => (s.alpha = mix(from, to, u)));
      } else if (is) s.alpha = to;
    }
  }
}
