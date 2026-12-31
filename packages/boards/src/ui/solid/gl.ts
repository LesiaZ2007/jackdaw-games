import type { Mat } from './matrix';

export const ease = (u: number) => u * u * (3 - 2 * u);
export const out = (u: number) => 1 - (1 - u) ** 3;
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** The shadow map's view: straight down the light, `reach` either side of the middle. */
export function sunlight([x, y, z]: readonly [number, number, number], reach = 6.4): Mat {
  const l = Math.hypot(x, z),
    d = Math.hypot(l, y),
    ax = -z / l,
    az = x / l,
    k = 1 / reach;
  const [fx, fy, fz] = [x / d, y / d, z / d],
    // up = forward x across
    [ux, uy, uz] = [fy * az, fz * ax - fx * az, -fy * ax];
  return new Float32Array([
    ax * k,
    ux * k,
    -fx / 9,
    0,
    0,
    uy * k,
    -fy / 9,
    0,
    az * k,
    uz * k,
    -fz / 9,
    0,
    0,
    0,
    0,
    1,
  ]);
}

export class Program {
  private own: WebGLProgram;
  private at = new Map<string, WebGLUniformLocation | null>();
  constructor(
    private gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
  ) {
    this.own = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text.trim());
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(this.own, shader);
    }
    gl.linkProgram(this.own);
    if (!gl.getProgramParameter(this.own, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(this.own) ?? 'program');
  }
  use() {
    this.gl.useProgram(this.own);
    return this;
  }
  private where(name: string) {
    let at = this.at.get(name);
    if (at === undefined) this.at.set(name, (at = this.gl.getUniformLocation(this.own, name)));
    return at;
  }
  int(name: string, v: number) {
    this.gl.uniform1i(this.where(name), v);
  }
  mat(name: string, m: Mat) {
    this.gl.uniformMatrix4fv(this.where(name), false, m);
  }
  set(name: string, v: number | readonly number[]) {
    const at = this.where(name),
      gl = this.gl;
    if (!at) return;
    if (typeof v === 'number') gl.uniform1f(at, v);
    else if (v.length === 3) gl.uniform3fv(at, v);
    else gl.uniform4fv(at, v);
  }
}

export function texture(gl: WebGL2RenderingContext, filter: number, wrap: number) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MAG_FILTER,
    filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

/** Clouded stone that repeats without a seam. Red runs through a half along the veins. */
export function grain(gl: WebGL2RenderingContext) {
  const N = 256,
    data = new Uint8Array(N * N * 4);
  const lattice = (cells: number, seed: number) => {
    let x = seed;
    const v = Array.from({ length: cells * cells }, () => {
      x = (x * 48271) % 2147483647;
      return x / 2147483647;
    });
    return (px: number, py: number) => {
      const fx = (px / N) * cells,
        fy = (py / N) * cells,
        i = Math.floor(fx),
        j = Math.floor(fy),
        u = ease(fx - i),
        w = ease(fy - j);
      const at = (a: number, b: number) =>
        v[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)]!;
      return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), w);
    };
  };
  const a = [4, 9, 19, 41].map((c, i) => lattice(c, 77 + i * 131)),
    b = [6, 14, 33, 71].map((c, i) => lattice(c, 9001 + i * 733));
  const sum = (f: typeof a, x: number, y: number) =>
    f.reduce((t, g, i) => t + g(x, y) * [0.52, 0.27, 0.14, 0.07][i]!, 0);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const cloud = sum(b, x, y),
        bend = (cloud - 0.5) * 60;
      const vein = sum(a, x + bend, y - bend);
      data.set(
        [vein * 255, Math.max(0, Math.min(1, (cloud - 0.3) * 2.4)) * 255, 0, 255],
        (y * N + x) * 4,
      );
    }
  const t = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}

/** Up to 32 small letters side by side, each 1/32 of the strip. */
export function names(gl: WebGL2RenderingContext, letters: string) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '700 56px "Alegreya Sans", "Gill Sans", "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff';
  [...letters].forEach((s, i) => g.fillText(s, i * 64 + 32, 48));
  const t = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  return t;
}
