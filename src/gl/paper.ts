import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  LinearMipmapLinearFilter,
  MaxEquation,
  Mesh,
  OneFactor,
  OrthographicCamera,
  RawShaderMaterial,
  RepeatWrapping,
  Scene,
  UnsignedByteType,
  WebGLRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import { random } from '../drawing/pen';
import { FULL, HUSH, PAPER } from './chunks';

const HEAD = 'precision highp float;\n';

export const triangle = (): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  return g;
};

/**
 * Lays several thousand fibres into one repeating tile and turns their height into slope.
 * Made on the graphics card at start: nothing to download, and sharp at any size.
 */
export function layFibres(renderer: WebGLRenderer, size: number): WebGLRenderTarget {
  const r = random(8);
  const steps = 14;
  const position: number[] = [];
  const shape: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < 2600; i++) {
    let x = r();
    let y = r();
    let a = r() * 6.28;
    const bend = (r() - 0.5) * 0.5;
    const length = 0.08 + r() * 0.42;
    const width = 0.0011 + r() ** 2 * 0.0042;
    const height = 0.25 + r() * 0.75;
    const line: [number, number, number][] = [];
    for (let j = 0; j < steps; j++) {
      line.push([x, y, a]);
      a += bend + (r() - 0.5) * 0.35;
      x += (Math.cos(a) * length) / steps;
      y += (Math.sin(a) * length) / steps;
    }
    // drawn again over the seams it crosses, so the tile repeats
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    for (const ox of [-1, 0, 1])
      for (const oy of [-1, 0, 1]) {
        if (
          Math.max(...xs) + ox < 0 ||
          Math.min(...xs) + ox > 1 ||
          Math.max(...ys) + oy < 0 ||
          Math.min(...ys) + oy > 1
        )
          continue;
        const base = position.length / 3;
        line.forEach(([px, py, pa], j) => {
          for (const side of [-1, 1]) {
            position.push(
              (px + ox - Math.sin(pa) * width * side) * 2 - 1,
              (py + oy + Math.cos(pa) * width * side) * 2 - 1,
              0,
            );
            shape.push(side, height * Math.min(1, (j + 1) / 3, (steps - j) / 3));
          }
          if (j)
            index.push(
              base + j * 2 - 2,
              base + j * 2 - 1,
              base + j * 2,
              base + j * 2 - 1,
              base + j * 2 + 1,
              base + j * 2,
            );
        });
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('shape', new BufferAttribute(new Float32Array(shape), 2));
  g.setIndex(index);
  const flat = new WebGLRenderTarget(size, size, { depthBuffer: false, type: UnsignedByteType });
  const out = new WebGLRenderTarget(size, size, {
    depthBuffer: false,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: 4,
  });
  flat.texture.wrapS = flat.texture.wrapT = RepeatWrapping;
  const lay = new RawShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    side: DoubleSide,
    blending: CustomBlending,
    blendEquation: MaxEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    vertexShader:
      'in vec3 position; in vec2 shape; out vec2 v; void main(){ v = shape; gl_Position = vec4(position, 1.); }',
    fragmentShader: `${HEAD}in vec2 v; out vec4 o; void main(){ o = vec4(v.y * sqrt(max(0., 1. - v.x * v.x))); }`,
  });
  const slope = new RawShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: { t: { value: flat.texture }, s: { value: 1 / size } },
    vertexShader: FULL,
    fragmentShader: `${HEAD}uniform sampler2D t; uniform float s; out vec4 o;
      void main(){ vec2 u = gl_FragCoord.xy * s; float h = texture(t, u).r;
        float x = texture(t, u - vec2(s, 0)).r - texture(t, u + vec2(s, 0)).r;
        float y = texture(t, u - vec2(0, s)).r - texture(t, u + vec2(0, s)).r;
        o = vec4(vec2(x, y) * .5 + .5, h, 1.); }`,
  });
  const camera = new OrthographicCamera();
  const scene = new Scene();
  const mesh = new Mesh(g, lay);
  mesh.frustumCulled = false;
  scene.add(mesh);
  renderer.setRenderTarget(flat);
  renderer.clear();
  renderer.render(scene, camera);
  const full = triangle();
  mesh.geometry = full;
  mesh.material = slope;
  renderer.setRenderTarget(out);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  for (const d of [g, full, lay, slope, flat]) d.dispose();
  return out;
}

const CRUMBS = /* glsl */ `precision highp float;
uniform float s; out vec4 o;
float one(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 j = mod(i + 1., n) + .5; i = mod(i, n) + .5;
  return mix(mix(one(i), one(vec2(j.x, i.y)), f.x), mix(one(vec2(i.x, j.y)), one(j), f.x), f.y);
}
// lumps that were pressed against each other: rounded on top, with an air gap between any two
vec2 clods(vec2 u, float n, float seed) {
  vec2 p = u * n;
  p += (vec2(value(p * 2., n * 2.), value(p * 2. + 5., n * 2.)) - .5) * .42 + (vec2(value(p * 6., n * 6.), value(p * 6. + 9., n * 6.)) - .5) * .14;
  vec2 i = floor(p); float a = 9., b = 9., id = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 c = i + vec2(x, y), m = mod(c, n) + vec2(seed, seed * 1.7);
    float r = one(m + vec2(7.7, 2.2)), d = distance(c + .12 + .76 * vec2(one(m), one(m.yx + vec2(3.1, 1.3))), p) - r * .34;
    if (d < a) { b = a; a = d; id = r; } else b = min(b, d);
  }
  return vec2(smoothstep(0., .42, b - a) * (.45 + .55 * id) * sqrt(clamp(1. - (a + .34) * (a + .34) * .7, 0., 1.)), id);
}
void main() {
  vec2 u = gl_FragCoord.xy * s, big = clods(u, 8., 1.);
  float h = big.x * .60 + clods(u, 19., 4.).x * .27 * (.4 + .6 * big.x) + clods(u, 43., 9.).x * .13 * (.5 + .5 * big.x) + value(u * 90., 90.) * .04;
  o = vec4(h, big.y, 0., 1.);
}`;

/** One repeating tile of loose soil, as slope, height and clod. Made once on the card, like the paper. */
export function layCrumbs(renderer: WebGLRenderer, size: number): WebGLRenderTarget {
  const rough = new WebGLRenderTarget(size, size, {
    depthBuffer: false,
    type: HalfFloatType,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
  });
  const out = new WebGLRenderTarget(size, size, {
    depthBuffer: false,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const pass = (fragmentShader: string, uniforms: Record<string, IUniform>): RawShaderMaterial =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { s: { value: 1 / size }, ...uniforms },
      vertexShader: FULL,
      fragmentShader,
    });
  const heap = pass(CRUMBS, {});
  const slope = pass(
    `${HEAD}uniform sampler2D t; uniform float s; out vec4 o;
      void main(){ vec2 u = gl_FragCoord.xy * s; vec2 h = texture(t, u).xy;
        vec2 d = vec2(texture(t, u - vec2(s, 0)).r - texture(t, u + vec2(s, 0)).r, texture(t, u - vec2(0, s)).r - texture(t, u + vec2(0, s)).r);
        o = vec4(d / s / 240. + .5, h); }`,
    { t: { value: rough.texture } },
  );
  const mesh = new Mesh(triangle(), heap);
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh);
  const camera = new OrthographicCamera();
  renderer.setRenderTarget(rough);
  renderer.render(scene, camera);
  mesh.material = slope;
  renderer.setRenderTarget(out);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  for (const d of [mesh.geometry, heap, slope, rough]) d.dispose();
  return out;
}

/** The bare sheet: paper, the ink wash that stands for soil, and the weather above it. */
export function background(uniforms: Record<string, IUniform>): Mesh {
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: FULL,
    fragmentShader: `${HEAD}${PAPER}${HUSH}
out vec4 o;
float rain(vec2 px, float s, float speed) {
  vec2 q = px / uRes.y * s; q.x += q.y * .16;
  float col = floor(q.x); float r = hash(vec2(col, s));
  float y = fract(q.y * .22 + uTime * speed * (.7 + .6 * r) + r * 7.);
  float x = abs(fract(q.x) - .5 - (r - .5) * .6);
  return smoothstep(.055, .02, x) * smoothstep(.0, .05, y) * smoothstep(.34 * r + .1, .0, y) * step(r, .55);
}
void main() {
  vec2 px = gl_FragCoord.xy, w = toWorld(px);
  vec3 f = fibre(w), c = sheet(w, f, px);
  float wash = washAt(w, f);
  if (uAir.x > 0.) {
    float cloud = smoothstep(.42, .74, fbm(w * vec2(.013, .024) + vec2(uTime * .006, 0.)) + .1);
    c *= 1. - uAir.x * cloud * (.55 + .3 * f.z);
  }
  if (uAir.y > 0.) c = mix(c, INK, uAir.y * hush(px) * (.62 * rain(px, 27., .9) + .42 * rain(px + 91., 49., 1.2)) * (.55 + .8 * f.z));
  // the wash dries with a darker rim, as watercolour does
  float rim = wash * (1. - wash) * 4.;
  if (wash > .002) {
    vec3 soil = soilAt(w, f);
    c = mix(c, mix(soil, vec3(.047, .078, .070), .74 * lee(px)), wash) * (1. - rim * .30);
  }
  o = vec4(c, 1.);
}`,
  });
  const mesh = new Mesh(triangle(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return mesh;
}
