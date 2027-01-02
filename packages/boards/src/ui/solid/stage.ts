import { Program, ease, grain, names, sunlight, texture } from './gl';
import { LIGHT, blobFragment, blobVertex, type Hall } from './light';
import { look, mul, place, type Box, type Lens, type Mat, type Point } from './matrix';
import { slab, type Shape } from './shapes';

export type Tint = readonly [number, number, number];
/** One thing on the board. Its colors are the world's `uBody<n>` and `uVein<n>`. */
export interface Thing {
  shape: string;
  x: number;
  z: number;
  y: number;
  /** Turned over by this much, round a level axis that points this way. */
  tip: number;
  axis: number;
  yaw: number;
  size: number;
  alpha: number;
  glow: number;
  /** Which of the world's materials it's made of. */
  skin: number;
  /** Of the soft dark under it. */
  foot: number;
  seed: number;
}
export const thing = (shape: string, x: number, z: number, more?: Partial<Thing>): Thing => ({
  shape,
  x,
  z,
  y: 0,
  tip: 0,
  axis: 0,
  yaw: 0,
  size: 1,
  alpha: 1,
  glow: 0,
  skin: 1,
  foot: 0.45,
  seed: 0,
  ...more,
});

export interface StageInput {
  dark: boolean;
  /** The second seat's view, from the far side. */
  flip: boolean;
  /** Goes up with every move, so a new position is told from a redraw. */
  revision: number;
  /** False while the page is hidden: changes are laid down, not played. */
  moving: boolean;
}

/** What a game's own place is made of. The board spans about 8 across, its top at height 0. */
export interface World {
  shapes: Record<string, Shape>;
  /** The board's edge, and how thick it is. `narrow` is a phone, where it runs to the screen's sides. */
  outline: (narrow: boolean) => (readonly [number, number])[];
  depth: number;
  /** How far from straight above it's seen. A square board of flat pieces is biggest at 0. */
  tilt?: number;
  /** How high things stand at the far edge, so they fit in the view. */
  tall: number;
  looks: Record<'light' | 'dark', Hall>;
  /** Up to 32 letters for the board's edge. */
  letters?: string;
  /** GLSL: `vec3 skin(vec3 own, vec3 n, vec4 g, vec3 body, vec3 vein, inout float gloss)`. */
  skin: string;
  /**
   * GLSL: uniforms, and `vec3 top(vec2 p, float ww, inout float mirror)` for the board and
   * `vec3 table(vec2 p, float ww)` for what it lies on.
   */
  floor: string;
  /** The size of the marks texture: a cell of four numbers each. */
  marks: readonly [number, number];
  /**
   * No slab: the board is one of the things, for one that's more than a flat top.
   */
  bare?: boolean;
  /** The `table` is far behind a board that stands upright, so no shadow falls on it. */
  far?: boolean;
  /** Longer than it's deep, so it's turned on end where there's more height than width. */
  long?: boolean;
  /** Where the light comes from, as the first seat sees it. Behind their left shoulder if not given. */
  sun?: readonly [number, number, number];
  /** Too dull a board to show reflections. */
  dull?: boolean;
  /** A picture that repeats, for the table (`uCloth`). */
  cloth?: string;
}

interface Act {
  from: number;
  time: number;
  run: (u: number) => void;
}

const thingVertex = `#version 300 es
layout(location=0) in vec3 aAt;layout(location=1) in vec3 aNormal;
uniform mat4 uView,uModel,uSunView;uniform float uMirror;
out vec3 vAt,vNormal,vOwn,vOwnNormal;out vec4 vShade;
void main(){
  vOwn=aAt;vOwnNormal=aNormal;vec4 at=uModel*vec4(aAt,1.);vNormal=mat3(uModel)*aNormal;vAt=at.xyz;
  vShade=uSunView*vec4(at.xyz+normalize(vNormal)*.03,1.);
  at.y*=uMirror;gl_Position=uView*at;
}`;
const thingFragment = (skin: string) => `#version 300 es
precision highp float;
in vec3 vAt,vNormal,vOwn,vOwnNormal;in vec4 vShade;out vec4 o;
uniform sampler2D uGrain;uniform vec3 uBody,uVein,uRim;uniform float uSunlit,uEdge,uFade,uGlow,uSeed,uMirror,uGloss;
${LIGHT}
${skin}
void main(){
  if(vAt.y<-.02&&uMirror<0.) discard;
  vec3 n=normalize(vNormal),v=normalize(uEye-vAt);
  float gloss=uGloss;
  vec3 body=skin(vOwn,normalize(vOwnNormal),texture(uGrain,vOwn.xz*.33+uSeed),uBody,uVein,gloss);
  float lit=max(dot(n,uSun),0.)*shade(vShade);
  vec3 c=body*(uSunColor*lit*uSunlit+mix(uFloorGlow,uSky,n.y*.5+.5));
  vec3 h=normalize(v+uSun);
  float f=pow(1.-max(dot(n,v),0.),4.);
  c+=(uSunColor*pow(max(dot(n,h),0.),60.)*.55*lit+uSky*f*.45)*gloss;
  c+=uRim*f;
  c*=1.-uEdge*smoothstep(.45,.95,1.-max(dot(n,v),0.));
  c+=uSunColor*uGlow*(.1+f*.6);
  o=vec4(develop(c),uFade);
}`;
const floorVertex = `#version 300 es
layout(location=0) in vec3 aAt;uniform mat4 uView,uSunView;uniform float uLow;out vec2 vAt;out vec4 vShade;
void main(){vAt=aAt.xz;vec4 at=vec4(aAt.x,uLow,aAt.z,1.);vShade=uSunView*at;gl_Position=uView*at;}`;
const floorFragment = (floor: string) => `#version 300 es
precision highp float;precision highp usampler2D;
in vec2 vAt;in vec4 vShade;out vec4 o;
uniform sampler2D uGrain,uNames,uCloth;uniform usampler2D uMarks;
uniform float uTurn,uMirrorOn,uLow,uNarrow,uOpen;
${LIGHT}
float edge(float d,float w){return clamp(.5-d/w,0.,1.);}
float letter(float id,vec2 z){return z.x>0.&&z.y>0.&&z.x<1.&&z.y<1.?textureLod(uNames,vec2((id+z.x)/32.,z.y),0.).a:0.;}
${floor}
void main(){
  vec2 w=fwidth(vAt)*1.1;float ww=max(w.x,w.y),mirror=0.;
  vec3 c=uLow<0.?table(vAt,ww):top(vAt,ww,mirror);
  c*=uSunColor*uSun.y*(uOpen>.5?1.:shade(vShade))+uSky*.92;
  o=vec4(develop(c),1.-mirror*uMirrorOn);
}`;
const shadeVertex = `#version 300 es
layout(location=0) in vec3 aAt;uniform mat4 uView,uModel;
void main(){gl_Position=uView*uModel*vec4(aAt,1.);}`;
const shadeFragment = `#version 300 es
precision mediump float;void main(){}`;

/**
 * A board in 3D on a table of its own. A game gives it a world and says, in `lay`, `play`,
 * `things` and `mark`, what stands where and how it moves; everything else is here: the view, the
 * light, shadows, reflections, frames only while something moves, and less of it on a slow device.
 */
export abstract class Stage<I extends StageInput = StageInput> {
  /** The view the player taps through: never mid-swoop. */
  still!: Lens;
  protected now?: I;
  private gl: WebGL2RenderingContext;
  private programs: Record<'thing' | 'floor' | 'blob' | 'shade', Program>;
  private shapes = new Map<string, { all: WebGLVertexArrayObject; count: number }>();
  private quad: WebGLVertexArrayObject;
  private grain: WebGLTexture;
  private names: WebGLTexture;
  private marks: WebGLTexture;
  private cloth: WebGLTexture;
  private shadeMap: WebGLTexture;
  private shadeTo: WebGLFramebuffer;
  private shadeSize = 0;
  private acts: Act[] = [];
  private frame = 0;
  private swoop = 0;
  private box: Box = { left: 0, top: 0, width: 1, height: 1 };
  private size = { w: 1, h: 1 };
  private wasNarrow?: boolean;
  /** What a slow device gives up, one thing at a time. */
  private thrift = 0;
  private slow = 0;
  private lastFrame = 0;
  private dead = false;
  /** When it last drifted, and whether this device is too slow for that. */
  private drifted = 0;
  private calm = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private world: World,
    private onView: () => void,
  ) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('No WebGL');
    this.gl = gl;
    this.programs = {
      thing: new Program(gl, thingVertex, thingFragment(world.skin)),
      floor: new Program(gl, floorVertex, floorFragment(world.floor)),
      blob: new Program(gl, blobVertex, blobFragment),
      shade: new Program(gl, shadeVertex, shadeFragment),
    };
    for (const name in world.shapes) this.add(name, world.shapes[name]!);
    this.add(' table', slab([[-40, -40], [40, -40], [40, 40], [-40, 40]], -1, 0)); // prettier-ignore
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, 1, 1, -1, -1, 1, -1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.grain = grain(gl);
    this.names = names(gl, world.letters ?? '');
    this.marks = texture(gl, gl.NEAREST, gl.CLAMP_TO_EDGE);
    this.shadeMap = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shadeTo = gl.createFramebuffer();
    this.cloth = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255])); // prettier-ignore
    gl.generateMipmap(gl.TEXTURE_2D);
    if (world.cloth) {
      const picture = new Image();
      picture.onload = () => {
        if (this.dead) return;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.cloth);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
        gl.generateMipmap(gl.TEXTURE_2D);
        this.draw();
      };
      picture.src = world.cloth;
    }
  }

  private add(name: string, shape: Shape) {
    const gl = this.gl,
      all = gl.createVertexArray();
    gl.bindVertexArray(all);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    this.shapes.set(name, { all, count: shape.length / 6 });
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.frame);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** The canvas fills the scene; the board is laid inside `box` (px from its corner). */
  resize(w: number, h: number, box: Box) {
    this.size = { w, h };
    this.box = box;
    this.fit();
  }

  private fit() {
    const { w, h } = this.size;
    // A big screen has pixels enough without doubling them.
    const cap = Math.sqrt(4_200_000 / Math.max(1, w * h));
    const px =
      Math.min(3, window.devicePixelRatio || 1, Math.max(1, cap)) * [1, 1, 0.75, 0.6][this.thrift]!;
    const cw = Math.max(1, Math.round(w * px)),
      ch = Math.max(1, Math.round(h * px));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    if (this.wasNarrow !== this.narrow) {
      this.wasNarrow = this.narrow;
      const edge = this.world.outline(this.narrow);
      this.add(' slab', slab(edge, -this.world.depth, -0.012));
      this.add(' top', slab(edge, 0, 0));
    }
    this.still = this.view(0);
    this.onView();
    this.draw();
  }

  get flipped() {
    return !!this.now?.flip;
  }
  /** Whether it stands on end: its right side is then nearest. */
  get turned() {
    return !!this.world.long && this.box.height > this.box.width;
  }
  private get turn() {
    return (this.flipped ? Math.PI : 0) + (this.turned ? Math.PI / 2 : 0);
  }
  protected get narrow() {
    // A small TV has a small board too, but room around it.
    return this.box.width < 600 && this.size.w < 900;
  }

  private view(swoop: number): Lens {
    const turn = this.turn,
      sin = Math.sin(turn),
      cos = Math.cos(turn),
      { depth, tall, tilt = 0.52 } = this.world,
      edge = this.world.outline(this.narrow);
    const points = edge.flatMap(([x, z]): Point[] =>
      x * sin + z * cos > 0
        ? [
            [x, 0, z],
            [x, -depth, z],
          ]
        : [
            [x, 0, z],
            [x * 0.9, tall, z * 0.9],
          ],
    );
    return look(
      {
        turn: turn + swoop * 0.5,
        tilt: Math.max(0, tilt - (this.narrow ? 0.14 : 0)) + swoop * 0.42,
        zoom: 1 + swoop * 0.12,
        at: [0, 0, 0],
      },
      this.size,
      this.box,
      points,
    );
  }

  set(next: I) {
    const before = this.now;
    this.now = next;
    if (!before || before.flip !== next.flip) this.fit();
    if (!before || before.revision !== next.revision) {
      // A newer move finds the last one finished, wherever it had got to.
      this.finish();
      if (before && next.moving && next.revision > before.revision) this.play(before, next);
      else this.lay(next);
      if (!before && next.revision === 0 && next.moving) {
        this.swoop = 1;
        this.act(0, 1300, (u) => {
          this.swoop = 1 - ease(u);
        });
      }
    }
    this.settle(next, before);
    const gl = this.gl,
      [w, h] = this.world.marks,
      m = new Uint8Array(w * h * 4);
    this.mark(next, m);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.marks);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8UI, w, h, 0, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, m);
    this.draw();
  }

  /** Everything where it belongs, at once. */
  protected abstract lay(next: I): void;
  /** The move that led here, acted out. */
  protected abstract play(before: I, next: I): void;
  protected abstract things(): Thing[];
  /** What changes without a move: a piece picked, a ghost shown. */
  protected settle(_next: I, _before?: I): void {}
  protected mark(_next: I, _marks: Uint8Array): void {}

  protected act(from: number, time: number, run: (u: number) => void) {
    this.acts.push({ from: performance.now() + from, time, run });
  }
  protected get busy() {
    return this.acts.length > 0;
  }
  /**
   * Moves what has a life of its own (fish, water) on by `ms`, and says whether to go on. Nothing
   * waits for it, and it's the first thing a slow device gives up.
   */
  protected drift(_ms: number): boolean {
    return false;
  }
  /** Numbers for the floor's GLSL that change from frame to frame. */
  protected live(): Hall {
    return {};
  }
  /** How far the picture reaches from the middle of the board, in the board's own units. */
  protected get room() {
    const { left, top, width, height } = this.box,
      half = Math.max(...this.world.outline(this.narrow).map(([x]) => x)),
      unit = Math.min(width, height) / 2 / half,
      x = left + width / 2,
      y = top + height / 2;
    return {
      left: -x / unit,
      right: (this.size.w - x) / unit,
      top: -y / unit,
      bottom: (this.size.h - y) / unit,
    };
  }
  private finish() {
    const acts = this.acts;
    this.acts = [];
    acts.sort((a, b) => a.from + a.time - b.from - b.time).forEach((a) => a.run(1));
  }

  /** Asks for one frame. Frames follow one another only while something moves. */
  draw() {
    if (!this.frame && !this.dead) this.frame = requestAnimationFrame((t) => this.render(t));
  }

  private render(at: number) {
    this.frame = 0;
    if (this.dead || !this.now) return;
    const time = performance.now(),
      due = this.acts;
    this.acts = [];
    const rest = due.filter((a) => {
      if (time < a.from) return true;
      const u = a.time ? Math.min(1, (time - a.from) / a.time) : 1;
      a.run(u);
      return u < 1;
    });
    this.acts = [...rest, ...this.acts];
    const more = !this.calm && this.now.moving && this.drift(Math.min(50, time - this.drifted));
    this.drifted = time;
    this.paint();
    if (this.acts.length || more) {
      this.pace(at);
      this.draw();
    } else this.lastFrame = 0;
  }

  /** Slow frames in a row: drop the reflections, then sharpness, a step at a time. */
  private pace(at: number) {
    const gap = at - this.lastFrame;
    // The slower they are, the sooner it gives something up. A gap over a second is a hidden page.
    if (this.lastFrame && gap < 1000)
      this.slow = Math.max(0, this.slow + (gap > 30 ? Math.min(5, gap / 30) : -0.6));
    this.lastFrame = at;
    if (this.slow > 9 && (this.thrift < 3 || !this.acts.length)) {
      this.slow = 0;
      if (!this.acts.length) this.calm = true;
      else {
        this.thrift++;
        this.fit();
      }
    }
  }

  private shape(name: string) {
    const s = this.shapes.get(name)!;
    this.gl.bindVertexArray(s.all);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, s.count);
  }

  private paint() {
    const gl = this.gl,
      n = this.now!,
      look = this.world.looks[n.dark ? 'dark' : 'light'],
      s = n.flip ? -1 : 1,
      lens = this.swoop ? this.view(this.swoop) : this.still,
      view = lens.matrix;
    // The sun keeps its place for whichever side the player sits on.
    const { bare, far, sun: from = [-0.46, 0.83, 0.32] } = this.world,
      cos = Math.cos(this.turn),
      sin = Math.sin(this.turn),
      sun = [from[0] * cos + from[2] * sin, from[1], from[2] * cos - from[0] * sin] as const,
      sunView = sunlight(sun, 7);
    const things = this.things().filter((t) => t.alpha > 0),
      models = things.map(model),
      still = place([0, 1, 0], 0, [0, 0, 0]);

    // Shadows first, seen from the sun.
    const want = this.thrift ? 1024 : 2048;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadeMap);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeTo);
    if (this.shadeSize !== want) {
      this.shadeSize = want;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, want, want, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); // prettier-ignore
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadeMap, 0);
    }
    gl.viewport(0, 0, want, want);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    const shade = this.programs.shade.use();
    shade.mat('uView', sunView);
    shade.mat('uModel', still);
    if (!bare) this.shape(' slab');
    things.forEach((t, i) => {
      if (t.alpha < 0.6) return;
      shade.mat('uModel', models[i]!);
      this.shape(t.shape);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const units: [string, WebGLTexture][] = [
      ['uMarks', this.marks],
      ['uShade', this.shadeMap],
      ['uGrain', this.grain],
      ['uNames', this.names],
      ['uCloth', this.cloth],
    ];
    units.forEach(([, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    const lit = (p: Program) => {
      p.use();
      units.forEach(([name], i) => p.int(name, i));
      p.mat('uView', view);
      p.mat('uSunView', sunView);
      p.set('uSun', sun);
      p.set('uEye', lens.eye);
      p.set('uSoft', 1.5 / want);
      for (const k in look) p.set(k, look[k]!);
      return p;
    };
    const mirrors = this.thrift === 0 && !bare && !this.world.dull;
    if (mirrors) this.solids(lit(this.programs.thing), things, models, look, -1);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const floor = lit(this.programs.floor);
    floor.set('uTurn', s);
    floor.set('uNarrow', this.narrow ? 1 : 0);
    floor.set('uMirrorOn', mirrors ? 1 : 0);
    floor.set('uOpen', far ? 1 : 0);
    floor.set('uLow', 0);
    const live = this.live();
    for (const k in live) floor.set(k, live[k]!);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (!bare) {
      gl.enable(gl.BLEND);
      this.shape(' top');
      gl.disable(gl.BLEND);
    }
    floor.set('uLow', -this.world.depth);
    this.shape(' table');

    if (!bare) {
      const solid = lit(this.programs.thing);
      this.dress(solid, look, thing(' slab', 0, 0, { skin: 0 }), still, 1);
      this.shape(' slab');
    }

    const blob = this.programs.blob.use();
    blob.mat('uView', view);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(this.quad);
    for (const t of things) {
      const low = Math.max(0, 1 - t.y * 1.6) * t.alpha;
      if (low <= 0 || !t.foot) continue;
      blob.set('uSpot', [t.x, t.z, t.foot * t.size * 1.25, 0.5 * low]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(true);
    this.solids(lit(this.programs.thing), things, models, look, 1);
  }

  private dress(p: Program, look: Hall, t: Thing, at: Mat, mirror: number) {
    const own = (name: string, or: number | readonly number[]) =>
      p.set(name, look[name + t.skin] ?? or);
    own('uBody', [1, 1, 1]);
    own('uVein', look['uBody' + t.skin] ?? [1, 1, 1]);
    own('uRim', [0, 0, 0]);
    own('uSunlit', 1);
    own('uEdge', 0);
    own('uGloss', 1);
    p.set('uFade', t.alpha);
    p.set('uGlow', t.glow);
    p.set('uSeed', t.seed);
    p.set('uMirror', mirror);
    p.mat('uModel', at);
  }

  private solids(p: Program, things: Thing[], models: Mat[], look: Hall, mirror: number) {
    const gl = this.gl;
    const some = (t: Thing, i: number) => {
      this.dress(p, look, t, models[i]!, mirror);
      this.shape(t.shape);
    };
    gl.disable(gl.BLEND);
    things.forEach((t, i) => t.alpha === 1 && some(t, i));
    // Fading ones last, over everything that's staying. Only their near side is drawn.
    gl.enable(gl.BLEND);
    things.forEach((t, i) => {
      if (t.alpha >= 1) return;
      gl.colorMask(false, false, false, false);
      some(t, i);
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.LEQUAL);
      some(t, i);
      gl.depthFunc(gl.LESS);
    });
  }
}

function model(t: Thing): Mat {
  const own = place([0, 1, 0], t.yaw, [0, 0, 0], t.size),
    at: Point = [t.x, t.y, t.z];
  if (t.tip) return mul(place([Math.cos(t.axis), 0, Math.sin(t.axis)], t.tip, at), own);
  own[12] = at[0];
  own[13] = at[1];
  own[14] = at[2];
  return own;
}

/** A drop that lands at `hit` of its time and gives one small bounce. 1 is up, 0 is down. */
export function bounce(u: number, hit = 0.62) {
  if (u < hit) return 1 - (u / hit) ** 2;
  const t = (u - hit) / (1 - hit);
  return 4 * t * (1 - t) * 0.12;
}
