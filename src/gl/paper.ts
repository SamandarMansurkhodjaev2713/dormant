import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  GLSL3,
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
import { FULL, PAPER } from './chunks';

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

/** The bare sheet: paper, the ink wash that stands for soil, and the weather above it. */
export function background(uniforms: Record<string, IUniform>): Mesh {
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: FULL,
    fragmentShader: `${HEAD}${PAPER}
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
  if (uAir.y > 0.) c = mix(c, INK, uAir.y * (.62 * rain(px, 27., .9) + .42 * rain(px + 91., 49., 1.2)) * (.55 + .8 * f.z));
  // the wash dries with a darker rim, as watercolour does
  float rim = wash * (1. - wash) * 4.;
  c = mix(c, soilAt(w, f), wash) * (1. - rim * .30);
  o = vec4(c, 1.);
}`,
  });
  const mesh = new Mesh(triangle(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return mesh;
}
