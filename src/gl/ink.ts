import {
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  GLSL3,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
  BufferAttribute,
  type IUniform,
} from 'three';
import { FLOATS, type Drawing } from '../drawing/pen';
import { PAPER } from './chunks';

const VERTEX = /* glsl */ `
precision highp float;
in vec2 aPos, aDir, aPen, aBend; in float aDay, aAlong, aKind;
uniform vec2 uRes; uniform vec4 uView; uniform float uGround, uTop, uTime, uGrown, uWind; uniform vec4 uHand; uniform vec2 uCot;
out vec2 vWorld; out float vSide, vHalf, vDay, vAlong, vFade, vPhase, vReach; flat out int vKind;
void main() {
  int kind = int(aKind + .5);
  float age = uGrown - aDay;
  vec2 p = aPos, dir = aDir;
  // a seedling comes up bent double, drags its first leaves out of the soil, then straightens
  if (uCot.y > 0. && uGrown < 6.6 && aDay > 2.5 && (kind < 3 || kind == 5)) {
    float e = mix(.12, 1., smoothstep(2.6, 6., uGrown)), bend = 2.9 * (1. - smoothstep(4.7, 6.3, uGrown));
    float top = uCot.y * e, L = min(7.5, top), a0 = top - L;
    bool head = p.y > uCot.y - .5 || abs(p.x - uCot.x) > 4.;
    float s = head ? top : p.y * e, turn = bend * clamp((s - a0) / L, 0., 1.);
    vec2 up = vec2(sin(turn), cos(turn)), right = vec2(up.y, -up.x);
    vec2 arc = bend > .01 && s > a0 ? vec2(0., a0) + L / bend * vec2(1. - cos(turn), sin(turn)) : vec2(0., s);
    if (head) {
      float open = mix(.14, 1., smoothstep(5.3, 6.5, uGrown));
      vec2 q = p - uCot;
      q = vec2(q.x * open, q.y + abs(q.x) * (1. - open) * .85) * mix(.5, 1., smoothstep(4.2, 6.5, uGrown));
      p = arc + right * (uCot.x + q.x) + up * q.y;
    } else p = arc + right * p.x;
    dir = right * aDir.x + up * aDir.y;
  }
  float h = max(0., p.y - uGround), t = h / uTop;
  float lean = uWind * t * t * 20.;
  p.x += lean; p.y -= abs(lean) * t * .22;
  float calm = min(1., h * .2);
  p += aBend.x * calm * (vec2(sin(uTime * .9 + aBend.y), .7 * cos(uTime * 1.13 + aBend.y * 1.7)) * (.10 + abs(uWind) * .35) + uWind * vec2(.7, -.25));
  vec2 d = p - uHand.xy;
  p.x += uHand.w * calm * exp(-dot(d, d) / (uHand.z * uHand.z));
  bool body = kind == 4 || kind == 5 || kind == 8;
  float ripe = clamp(age / (body ? .3 + aDay * .03 : .10 + aDay * .004), 0., 1.);
  float half_ = aPen.x * (body ? sqrt(ripe * (2. - ripe)) : ripe);
  if (kind == 8) { half_ *= 1. + .13 * sin(aAlong * .9 - uTime * 1.5); p.x += .35 * sin(aAlong * .5 - uTime * .75); }
  float px = half_ * uView.z;
  vHalf = max(px, .5);
  vFade = min(1., px / .5);
  float grow = aPen.x > 0. ? vHalf + 1. : 0.;
  vSide = aPen.x > 0. ? aPen.y * grow : aPen.y;
  p += dir * aPen.y * grow / uView.z;
  vWorld = p; vDay = aDay; vAlong = aAlong; vPhase = aBend.y; vKind = kind; vReach = aBend.x;
  vec2 q = (p - uView.xy) * uView.z; float c = cos(-uView.w), s = sin(-uView.w);
  gl_Position = vec4(vec2(c * q.x - s * q.y, s * q.x + c * q.y) / uRes * 2., 0., 1.);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
${PAPER}
uniform float uGrown, uInked, uHush; uniform vec4 uQuiet; uniform vec3 uPigment;
in vec2 vWorld; in float vSide, vHalf, vDay, vAlong, vFade, vPhase, vReach; flat in int vKind;
out vec4 o;
float line(float x, float half_) { return 1. - smoothstep(half_ - .5, half_ + .5, abs(x)); }
// evenly spaced lines that keep about the same distance on screen however far away we are
float hatch(float x, float gap, float weight) {
  float fw = max(fwidth(x), 1e-5), k = log2(1. / (gap * fw)), f = fract(k), a = exp2(floor(k));
  float p = abs(fract(x * a) - .5) / (fw * a), q = abs(fract(x * a * 2.) - .5) / (fw * a * 2.);
  float w = gap * .5 * weight;
  return max(1. - smoothstep(w - .5, w + .5, p), f * (1. - smoothstep(w - .5, w + .5, q)));
}
// a plate is left unfinished where its caption goes
float hush(vec2 px) {
  vec2 b = abs(px - uQuiet.xy) - uQuiet.zw;
  float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), unit = uRes.y * .001;
  return 1. - uHush * .95 * (1. - smoothstep(0., 70. * unit, d + (noise(px / unit * .012) - .5) * 60. * unit));
}
void draw() {
  if (vDay > uGrown) discard;
  vec2 px = gl_FragCoord.xy;
  vec3 f = fibre(vWorld);
  bool drawn = vDay <= uInked;
  float wash = vKind == 0 && vWorld.y > uGround - 2. ? 0. : washAt(vWorld, f);
  float wet = drawn ? 1. - smoothstep(0., .5 + vDay * .05, uGrown - vDay) : 0.;
  vec3 pen = drawn ? mix(INK * (1.18 - .3 * f.z), INK * .45, wet) : LEAD;
  float grain = drawn ? .93 + .07 * smoothstep(.1, .5, f.z) : smoothstep(.06, .52, f.z + .16) * .82;

  if (vKind == 1) {
    // a blade is a shallow trough: the light leaves it towards both edges
    float turn = vSide * vSide * .15 + smoothstep(0., 1., vSide) * .07;
    o = vec4(sheet(vWorld, f, px) * (1. - turn * (.5 + f.z)), 1.); return;
  }
  if (vKind == 2) {
    float bleed = vDay + (fbm(vWorld * .8) - .45) * 2.4;
    if (bleed > uGrown) discard;
    float edge = smoothstep(.62, 1., abs(vSide)) , rim = 1. - smoothstep(0., .7, uGrown - bleed);
    vec3 c = uPigment * mix(1.32, .86, smoothstep(.12, .95, vAlong));
    c = mix(c, mix(uPigment, GOUACHE, .72), smoothstep(.34, .06, vAlong));
    c *= 1. - .16 * edge - .18 * rim + (fbm(vWorld * vec2(.5, .9)) - .45) * .5;
    c *= 1. + (f.z - .5) * .22 + dot(f.xy, vec2(-.6, .7)) * .12;
    o = vec4(c, 1.) * .95; return;
  }
  if (vKind == 6) {
    float lit = clamp(.55 - vSide * .30 - (vAlong - .5) * .75, 0., 1.);
    vec3 c = mix(vec3(.085, .115, .105), vec3(.235, .285, .268), lit) * (.72 + .62 * fbm(vWorld * .55 + 9.));
    c *= 1. + (f.z - .5) * .3;
    o = vec4(c, 1.) * wash; return;
  }
  float d = vHalf - abs(vSide);
  float cover = clamp(d + .5, 0., 1.) * vFade;
  if (vKind == 4 || vKind == 5 || vKind == 8) {
    float s = clamp(vSide / vHalf, -1., 1.);
    vec3 c = sheet(vWorld, f, px) * (vKind == 8 ? .80 : 1.03);
    float shade = smoothstep(-.35, 1., s);
    float rows = asin(s) / 3.1416 + .5;
    float ink = 0.;
    if (vHalf > 1.6) {
      float slant = vAlong + (vKind == 8 ? s * s * .35 : s * .25);
      ink = hatch(slant, vKind == 8 ? 9. : 6.5, .12 + .62 * shade) * smoothstep(.05, .42, shade + (vKind == 8 ? .4 : 0.)) * smoothstep(2., 6., vHalf);
      if (vKind == 5) ink = max(ink, line((abs(fract(rows * 6.) - .5) - .5) / max(fwidth(rows * 6.), 1e-4), .55) * smoothstep(7., 16., vHalf) * .8);
      if (vKind == 4) {
        // under the lens the root is made of cells
        float lens = smoothstep(18., 40., vHalf);
        float row = rows * 9., cell = vAlong * 2.3 + hash(vec2(floor(row), 2.)) * 7.;
        float wall = max(line((abs(fract(row) - .5) - .5) / fwidth(row), .7), line((abs(fract(cell) - .5) - .5) / fwidth(cell), .7));
        float heart = 1. - smoothstep(.10, .16, length((vec2(fract(cell), fract(row)) - vec2(.5 + .2 * sin(floor(cell) * 7.), .5)) * vec2(.55, 1.)));
        ink = mix(ink, max(max(wall * .85, heart * .55), ink * .75), lens);
      }
    }
    float rim = 1. - smoothstep(.0, 1., d - max(.7, vHalf * .07) * (.75 + .5 * shade));
    ink = max(ink, rim) * grain;
    c = mix(c, pen, ink * (vHalf < 2. ? .55 : 1.));
    o = vec4(c, 1.) * cover; return;
  }
  // the edge of a stroke follows the fibres, more so where the pen was pressed
  cover = clamp(d + .5 + (f.z - .5) * min(1.6, vHalf * .5), 0., 1.) * vFade * grain;
  vec3 c = pen;
  if (vKind == 3 || vKind == 7) { c = drawn ? GOUACHE * .93 : vec3(.56, .62, .60); cover *= wash; }
  if (vKind == 7) {
    float beat = smoothstep(.93, 1., sin(vAlong * .55 - uTime * 1.1 + vPhase));
    cover *= .42 + .58 * beat; c = mix(c, vec3(1.), beat);
  }
  o = vec4(c, 1.) * cover;
}
void main() { draw(); if (uHush > 0.) o *= hush(gl_FragCoord.xy); }`;

const LAYOUT: readonly (readonly [string, number])[] = [
  ['aPos', 2],
  ['aDir', 2],
  ['aPen', 2],
  ['aDay', 1],
  ['aAlong', 1],
  ['aBend', 2],
  ['aKind', 1],
];

/** The whole drawing in one call. Growth, wind and distance are uniforms. */
export class Ink {
  readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;
  constructor(uniforms: Record<string, IUniform>) {
    this.mesh = new Mesh(
      new BufferGeometry(),
      new RawShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        side: DoubleSide,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  load(drawing: Drawing): void {
    this.mesh.geometry.dispose();
    const g = new BufferGeometry();
    const data = new InterleavedBuffer(drawing.vertices, FLOATS);
    let offset = 0;
    for (const [name, size] of LAYOUT) {
      g.setAttribute(name, new InterleavedBufferAttribute(data, size, offset));
      offset += size;
    }
    g.setIndex(new BufferAttribute(drawing.indices, 1));
    this.mesh.geometry = g;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
