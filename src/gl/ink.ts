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
uniform vec2 uRes; uniform vec4 uView; uniform float uGround, uTop, uTime, uGrown, uWind; uniform vec4 uHand; uniform vec2 uCot; uniform vec4 uOpen;
out vec2 vWorld; out float vSide, vHalf, vDay, vAlong, vFade, vPhase, vReach; flat out int vKind;
void main() {
  int kind = int(aKind + .5);
  float age = uGrown - aDay;
  vec2 p = aPos, dir = aDir;
  // a seedling comes up bent double, drags its first leaves out of the soil, then straightens
  if (uCot.y > 0. && uGrown < 6.6 && aDay > 2.5 && (kind < 3 || kind == 5)) {
    float e = mix(.12, 1., smoothstep(2.6, 6., uGrown)), bend = 2.9 * (1. - smoothstep(4.7, 6.3, uGrown));
    float top = uCot.y * e, L = min(7.5, top), a0 = top - L;
    bool head = p.y > uCot.y - .5 || (kind < 3 && aDay < 3.05 && p.y > uCot.y - 6. && abs(p.x - uCot.x) > 1.1);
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
  // Petals of the big flower carry a phase above 100: it says which way each one points.
  // They stand rolled together in the bud, come down one after another, and in the end let go.
  float loose = 0.;
  if (aBend.y > 50. && uOpen.w > 0.) {
    float phi = aBend.y - 100., C = cos(phi), S = sin(phi), turn = .5 - .40 * S + .10 * C;
    float born = uOpen.z + uOpen.w * .5 * turn;
    float k = clamp((uGrown - born) / (uOpen.w * .52), 0., 1.) - 1.;
    float open = 1. + k * k * (2.1 * k + 1.1);   // a little too far, then back
    float E = (1. - open) * 1.42, c = .637, s = .771;
    vec2 A = vec2(C, S * c + .3 * s), B = vec2(-S, C * c), q = p - uOpen.xy;
    float det = A.x * B.y - A.y * B.x, l = (q.x * B.y - q.y * B.x) / det, w = (A.x * q.y - A.y * q.x) / det;
    vec2 lift = vec2(C * cos(E), S * cos(E) * c + (sin(E) + .3 * cos(E)) * s);
    q = l * lift * mix(.8, 1., open) + w * B * mix(.42, 1., clamp(open, 0., 1.));
    float go = clamp((uGrown - 160.2 - 6.4 * fract(turn * 2.3)) / 9., 0., 1.);
    if (go > 0.) {
      float a = go * (2.2 + turn * 3.) * (C > 0. ? -1. : 1.) + .5 * sin(go * 9.), ca = cos(a), sa = sin(a);
      vec2 mid = l > -99. ? lift * 9. : vec2(0.);
      q -= mid; q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y) * vec2(mix(1., .72 + .28 * cos(go * 11.), go), 1.) + mid;
      q += vec2(sin(go * 7. + phi) * 9. * go + C * 12. * go, -go * go * 150. - step(1., go) * 900.);
      loose = go;
    }
    p = uOpen.xy + q;
  }
  float h = max(0., p.y - uGround), t = h / uTop;
  if (kind == 9) h = t = 0.;   // paint on paper does not sway
  float lean = uWind * t * t * 20.;
  p.x += lean; p.y -= abs(lean) * t * .22;
  float calm = min(1., h * .2);
  p += (loose > 0. ? 0. : aBend.x) * calm * (vec2(sin(uTime * .9 + aBend.y), .7 * cos(uTime * 1.13 + aBend.y * 1.7)) * (.10 + abs(uWind) * .35) + uWind * vec2(.7, -.25));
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
uniform float uGrown, uInked, uHush; uniform vec4 uQuiet; uniform vec4 uTrial; uniform vec2 uTip;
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
// Three strokes of a flat brush side by side, in brush widths. Loaded where they start, and the hairs run dry one by one
vec2 brush(vec2 p) {
  float most = 0., coats = 0.;
  for (int i = 0; i < 3; i++) {
    float n = float(i), from = -1.25 + .34 * fract(n * .618 + .2), span = 2.5 - .75 * fract(n * .754 + .1);
    vec2 q = p - vec2(from, (n - 1.) * .52 + .035 * sin(p.x * 2.3 + n * 2.));
    float v = q.y / .32, hair = noise(vec2(q.y * 34., n * 9.)), fine = noise(vec2(q.y * 90., q.x * 1.1 + n * 5.));
    float side = 1. - smoothstep(.94, 1.0, abs(v) + .05 * noise(vec2(q.x * 7., n * 3.)));
    float head = smoothstep(0., .05, q.x - .20 * v * v - .05 * hair);
    float end = span * (.80 + .24 * hair), tail = 1. - smoothstep(end - .05, end + .02, q.x);
    float dry = smoothstep(span * .52, span, q.x);
    float a = side * head * tail * (1. - smoothstep(-.12, .12, dry * .80 - fine));
    most = max(most, a); coats += a * (1. + .5 * smoothstep(.72, .96, abs(v)) + .5 * (1. - smoothstep(0., .3, q.x - .2 * v * v)));
  }
  return vec2(most, coats);
}
// a plate is left unfinished where its caption goes
float hush(vec2 px) {
  vec2 b = abs(px - uQuiet.xy) - uQuiet.zw;
  float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), unit = uRes.y * .001;
  // lines stop short of the words by uneven amounts, and never run into them
  float torn = -noise(px / unit * .013) * 46. - noise(px / unit * .11) * 20.;
  float room = uHush * (1. - smoothstep(8. * unit, 26. * unit, d + torn * unit));
  // and the corner where the name stands is left bare
  vec2 c = max(vec2(px.x, uRes.y - px.y) / unit - vec2(150., 44.), 0.);
  float head = 1. - smoothstep(14., 74., length(c * vec2(.8, 1.)) + torn * .5 + 10.);
  return 1. - max(room * .96, head * .9);
}
void draw() {
  if (vDay > uGrown) discard;
  vec2 px = gl_FragCoord.xy;
  vec3 f = fibre(vWorld);
  bool drawn = vDay <= uInked;
  float wash = vKind == 0 && vWorld.y > uGround - 2. ? 0. : washAt(vWorld, f);
  float wet = drawn ? 1. - smoothstep(0., .5 + vDay * .05, uGrown - vDay) : 0.;
  vec3 pen = drawn ? mix(INK * (1.18 - .3 * f.z), INK * .45, wet) : LEAD;
  float flood = floodAt(vWorld, f);
  // on wet colour the pen shows as a darker shade of it
  pen = mix(pen, uPigment * .20 + INK * .25, flood * .9);
  float grain = drawn ? .93 + .07 * smoothstep(.1, .5, f.z) : smoothstep(.06, .52, f.z + .16) * .82;

  if (vKind == 1) {
    // a growing blade ends in a point, not in a cut
    float pace = length(vec2(dFdx(vDay), dFdy(vDay)));
    if (vDay + pace * uView.z * 7. * vSide * vSide > uGrown) discard;
    // a blade is a shallow trough: the light leaves it towards both edges
    float turn = vSide * vSide * .15 + smoothstep(0., 1., vSide) * .07;
    vec3 c = sheet(vWorld, f, px) * (1. - turn * (.5 + f.z));
    // what has really grown is coloured by hand, as plates used to be. A plan stays pencil
    float mottle = fbm(vWorld * .62 + 4.), wet = drawn ? smoothstep(.25, 1.6, uGrown - vDay) : 0.;
    // and on one planned leaf somebody has tried the green
    vec2 at = vWorld - uTrial.xy, way = vec2(cos(uTrial.w), sin(uTrial.w));
    vec2 paint = drawn ? vec2(0.) : brush(vec2(dot(at, way), dot(at, vec2(-way.y, way.x))) / uTrial.z);
    float pool = clamp(paint.y - 1., 0., 1.2);
    c = mix(c, c * GREEN * (1.16 - .42 * mottle - .34 * pool - .22 * smoothstep(.2, 1., vSide)), max(wet * (.80 + .3 * mottle), paint.x * .72));
    o = vec4(c, 1.); return;
  }
  if (vKind == 2) {
    // a petal of the big flower unrolls already painted, the others take the colour up from the throat
    float bleed = vDay + (vPhase > 50. ? 0. : (fbm(vWorld * .8) - .45) * 2.4);
    if (bleed > uGrown) discard;
    float edge = smoothstep(.62, 1., abs(vSide)) , rim = 1. - smoothstep(0., .7, uGrown - bleed);
    vec3 c = uPigment * mix(1.32, .86, smoothstep(.12, .95, vAlong));
    c = mix(c, mix(uPigment, GOUACHE, .72), smoothstep(.34, .06, vAlong));
    c *= 1. - .16 * edge - .18 * rim + (fbm(vWorld * vec2(.5, .9)) - .45) * .5;
    c *= 1. + (f.z - .5) * .22 + dot(f.xy, vec2(-.6, .7)) * .12;
    // where one petal lies over another the paint has pooled along its edge
    c *= 1. - .46 * smoothstep(.86, .99, abs(vSide)) * smoothstep(.1, .4, vAlong);
    // the petals keep the deepest of it once the rest has run
    c *= mix(1., .80, flood);
    // in the bud there is only a promise of it, and what is left on the plant afterwards goes brown
    vec3 bare = sheet(vWorld, f, px);
    if (vDay < 140.) c = mix(bare * mix(vec3(1.), c / max(.001, max(c.r, max(c.g, c.b))), .22), c, smoothstep(145.8, 148.5, uGrown));
    else if (vPhase < 50. && vDay < 165.) c = mix(c, bare * vec3(.72, .66, .58), smoothstep(162., 172., uGrown));
    o = vec4(c, 1.) * .95; return;
  }
  if (vKind == 9) {
    // trying to mix the colour of a flower that is months away. Each dab is a little closer
    float q = length(vec2(vSide, vAlong)), a = atan(vAlong, vSide), rim = .82 + .045 * sin(a * 2. + vPhase) + .035 * sin(a * 3. - vPhase * 2.) + .025 * sin(a * 5. + vPhase) + .14 * (fbm(vWorld * .8 + vPhase) - .45);
    float body = smoothstep(rim + .012, rim - .012, q); if (body <= 0.) discard;
    // the trials are thrown away long before the flower
    float born = smoothstep(0., .9, uGrown - vDay - q * 1.2) * (1. - smoothstep(84., 104., uGrown)); if (born <= 0.) discard;
    float grey = dot(uPigment, vec3(.4, .4, .2));
    vec3 wrong = mix(vec3(uPigment.r * .55 + grey * .5 + .10, grey * .75 + .14, uPigment.b * .30 + .05), uPigment, smoothstep(0., 1., vReach));
    // tried with a nearly dry brush: a stain, not yet a colour
    wrong = mix(wrong, vec3(dot(wrong, vec3(.4, .4, .2))) + .30, .62);
    vec3 c = mix(sheet(vWorld, f, px), wrong * (1.10 - .30 * fbm(vWorld * .5 + 2.)), .90 - .22 * smoothstep(rim * .8, 0., q));
    c *= 1. - .34 * smoothstep(rim - .12, rim - .01, q) - .12 * (f.z - .5);
    o = vec4(c, 1.) * body * born; return;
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
    vec3 c = sheet(vWorld, f, px) * (vKind == 8 ? .92 : 1.03);
    float shade = smoothstep(-.35, 1., s);
    if (vKind == 8) c *= mix(vec3(1.0, .84, .78), vec3(.70, .50, .46), smoothstep(-.2, 1., s)) * (.9 + .25 * fbm(vWorld * vec2(1.4)));
    // the very tip, where a root grows, is stained with carmine: it is how it is done under a microscope
    if (vKind == 4) { float q = length(vWorld - uTip); c = mix(c, c * mix(vec3(.93, .22, .20), vec3(.72, .10, .13), shade), (1. - smoothstep(.9, 2.9, q + (fbm(vWorld * 2.) - .45) * 1.2)) * .52); }
    if (vKind == 5 && drawn) c = mix(c, c * mix(vec3(.84, .72, .64), GREEN * 1.08, smoothstep(uGround - 2., uGround + 9., vWorld.y)), .82 * smoothstep(0., .8, uGrown - vDay));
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
    float rim = 1. - smoothstep(.0, 1., d - max(.7, min(vHalf * .05, uRes.y * .0032)) * (.75 + .5 * shade));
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
void main() { draw(); o *= hush(gl_FragCoord.xy); }`;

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
