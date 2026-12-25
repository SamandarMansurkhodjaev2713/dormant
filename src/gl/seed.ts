import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DepthTexture,
  DirectionalLight,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  InstancedMesh,
  LinearSRGBColorSpace,
  type Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  OrthographicCamera,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  type Quaternion,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { SeedName } from '../content/accessions';
import { FULL, HUSH, PAPER } from './chunks';
import { Frost } from './frost';
import type { Rime } from './needles';
import { triangle } from './paper';
import type { SeedData } from './seed-file';

/** How rough the single coat cells feel, 0 polished to 1 sandpaper. */
const RELIEF: Record<SeedName, number> = {
  agrostemma: 0.9,
  papaver: 0.8,
  lathyrus: 0.22,
  triticum: 0.35,
  campanula: 0.3,
  adonis: 0.8,
  linum: 0.07,
  centaurea: 0.25,
  faba: 0.1,
  silene: 0.4,
  fagopyrum: 0.4,
  malva: 0.6,
};

/** How much light the coat lets in: a dry bean is a wall, a flax seed is amber. */
const CLEAR: Partial<Record<SeedName, number>> = {
  linum: 1,
  campanula: 0.8,
  triticum: 0.7,
  centaurea: 0.55,
  lathyrus: 0.4,
  faba: 0.35,
  adonis: 0.25,
  agrostemma: 0.12,
};

/** The lamp stand of a stereo microscope: one wide soft box above, a cold window opposite, a dark room. */
function studio(renderer: WebGLRenderer): Texture {
  const scene = new Scene();
  scene.background = new Color(0.045, 0.055, 0.06);
  const panel = (
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
  ): void => {
    const m = new Mesh(
      new PlaneGeometry(w, h),
      new MeshBasicMaterial({ color: new Color(r, g, b), side: DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  // two tubes with a gap between them: that is what a wet highlight looks like close up
  panel(6.6, 1.35, -4, 5.6, 4.6, 15, 14.4, 13.2);
  panel(6.6, 1.35, -4.2, 4.1, 6, 15, 14.4, 13.2);
  panel(2, 7, 7.5, -1.5, 3, 1.5, 1.9, 2.2);
  panel(8, 1.2, 1, -7, 2, 0.8, 0.95, 1);
  panel(0.8, 0.8, 1.5, 3.2, 8, 9, 9, 9);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02, 0.1, 40);
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      (o.geometry as BufferGeometry).dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  pmrem.dispose();
  return target.texture;
}

const COMPOSITE = /* glsl */ `
precision highp float;
${PAPER}
uniform sampler2D uColor, uDepth;
uniform vec4 uLens;    // near, far, distance of the focal plane, strength in pixels
uniform vec4 uShade;   // offset of the shadow in pixels, its softness, its weight
uniform vec2 uFull;   // size of the buffer, the picture may fill only a part of it
uniform vec2 uPart;   // that part
out vec4 o;
float depthAt(vec2 u) {
  float z = texture(uDepth, u).r;
  return z >= 1. ? uLens.w : uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x));
}
uniform vec3 uBlur;    // strength, largest radius, sheet distance
float circle(float d) { return clamp((d - uLens.z) / d * uBlur.x, -uBlur.y, uBlur.y); }
vec3 agx(vec3 c) {
  // a gentle film shoulder: bright glints stay round instead of clipping to white
  c = max(vec3(0.), c);
  c = c * (1. + c * .10) / (1. + c * .72);
  c = pow(c, vec3(1. / 2.2));
  return mix(c, c * c * (3. - 2. * c), .42);
}
void main() {
  vec2 px = gl_FragCoord.xy, u = px / uFull;
  vec4 sum = vec4(0.); float total = 0.;
  if (uBlur.x > 0.) {
    float own = circle(depthAt(u)), spin = hash(px) * 6.28;
    sum = texture(uColor, u); total = 1.;
    for (int i = 1; i < 28; i++) {
      float r = sqrt(float(i) / 28.) * uBlur.y, a = float(i) * 2.39996 + spin;
      vec2 q = u + vec2(cos(a), sin(a)) * r / uFull;
      float d = depthAt(q), c = circle(d), size = abs(c);
      if (c > own) size = min(size, max(abs(own), 0.) * 2. + 1.);
      float w = smoothstep(r - 1.5, r + 1.5, size + .8);
      vec4 s = texture(uColor, min(q, uPart / uFull - .5 / uFull));
      sum += s * w * (1. + 1.5 * max(0., s.g - .7) * step(3., size)); total += w * (1. + 1.5 * max(0., s.g - .7) * step(3., size));
    }
    sum /= total;
  } else sum = texture(uColor, u);
  float shade = 0., near = 0.;
  // under the seed itself nobody sees its shadow
  if (uShade.w > 0. && sum.a < .995) {
    float spin = hash(px + 3.1) * 6.28;
    for (int i = 0; i < 16; i++) {
      float r = sqrt((float(i) + .5) / 16.), a = float(i) * 2.39996 + spin;
      vec2 k = vec2(cos(a), sin(a)) * r;
      shade += texture(uColor, u + (k * uShade.z - uShade.xy) / uFull).a;
      near += texture(uColor, u + (k * uShade.z * .30 - uShade.xy * .22) / uFull).a;
    }
    shade = shade / 16.; near /= 16.;
  }
  float dark = 1. - (1. - shade * .62) * (1. - near * .55);
  dark *= uShade.w;
  vec3 c = sum.a > .001 ? agx(sum.rgb / max(sum.a, .001)) : vec3(0.);
  vec3 fallen = vec3(.10, .135, .13);
  float a = sum.a + (1. - sum.a) * dark;
  o = vec4(c * sum.a + fallen * (1. - sum.a) * dark, a);
}`;

/** Lays the finished photograph over the drawing, at whatever size it was taken. */
const PRINT = /* glsl */ `
precision highp float;
uniform sampler2D uPhoto; uniform vec2 uFit, uRes;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
${HUSH}
out vec4 o;
void main() { o = texture(uPhoto, gl_FragCoord.xy * uFit) * hush(gl_FragCoord.xy); }`;

/** Pixels per CSS pixel: a photograph is soft at the edges anyway, the engraving needs a little more. */
const PHOTO = 1.5;
const PLATE = 1.75;

export interface SeedPose {
  readonly view: { x: number; y: number; height: number; roll: number };
  /** Seeds in sheet units: place, height above the sheet, scale. */
  readonly engrave: number;
  readonly lift: number;
  readonly focus: number;
  readonly blur: number;
  readonly rime: number;
  readonly crack: number;
  /** Where the hand is and how far its warmth has gone, sheet units. */
  readonly warmth: { x: number; y: number; reach: number };
}

/** The real seed, photographed under a macro lens and laid over the drawing. */
export class SeedView {
  readonly quad: Mesh<BufferGeometry, RawShaderMaterial>;
  readonly spin = new Object3D();
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(20, 1, 0.1, 100);
  private readonly lamp = new DirectionalLight(0xfff0de, 4.1);
  private readonly material: MeshPhysicalMaterial;
  private readonly env: Texture;
  private target: WebGLRenderTarget;
  private mesh: InstancedMesh | undefined;
  private readonly frost: Frost;
  private readonly own: Record<string, IUniform>;
  /** The photograph after the lens and with its shadow, and the pass that takes it. */
  private photo: WebGLRenderTarget;
  private readonly darkroom = new Scene();
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly pen: Record<string, IUniform> = {
    uEngrave: { value: 0 },
    uCell: { value: 1 },
    uTinted: { value: 1 },
    uClear: { value: 0 },
    uFront: { value: new Vector4() },
    uGrit: { value: null },
    /** Rime on the coat, and where a warm hand has already melted it: centre in sheet units, reach. */
    uRime: { value: 0 },
    uHandAt: { value: new Vector4() },
    uCrack: { value: 0 },
    /** Across the crack, and along it towards the root. */
    uAcross: { value: new Vector3(1, 0, 0) },
    uAlong: { value: new Vector3(0, -1, 0) },
  };
  private readonly print: Record<string, IUniform> = {
    uPhoto: { value: null },
    uFit: { value: new Vector2(1, 1) },
  };
  private readonly lens: Mesh<BufferGeometry, RawShaderMaterial>;
  reach = 2;
  private relief = 1;

  constructor(
    private readonly renderer: WebGLRenderer,
    shared: Record<string, IUniform>,
    private readonly samples: number,
  ) {
    this.env = studio(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.target = this.makeTarget(4, 4);
    this.photo = this.makePhoto(4, 4);
    this.own = {
      uColor: { value: this.target.texture },
      uDepth: { value: this.target.depthTexture },
      uLens: { value: new Vector4() },
      uShade: { value: new Vector4() },
      uBlur: { value: new Vector4() },
      uFull: { value: new Vector2(4, 4) },
      uPart: { value: new Vector2(4, 4) },
    };
    const lens = new Mesh(
      triangle(),
      new RawShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...shared, ...this.own },
        vertexShader: FULL,
        fragmentShader: COMPOSITE,
      }),
    );
    lens.frustumCulled = false;
    this.darkroom.add(lens);
    this.lens = lens;
    this.quad = new Mesh(
      triangle(),
      new RawShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { ...shared, ...this.print },
        vertexShader: FULL,
        fragmentShader: PRINT,
      }),
    );
    this.quad.frustumCulled = false;
    this.quad.renderOrder = 2;
    this.material = new MeshPhysicalMaterial({
      vertexColors: true,
      metalness: 0,
      envMap: this.env,
      envMapIntensity: 0.72,
      clearcoatRoughness: 0.16,
    });
    this.pen.uGrit = shared.uFibre as IUniform;
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.pen);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vCoat; varying vec3 vCoatN; varying vec3 vForm; varying vec3 vSplit; varying vec2 vAt; uniform float uCrack; uniform vec3 uAcross, uAlong;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nfloat q = dot(position, uAcross), down = smoothstep(-.35, .8, dot(position, uAlong)); transformed += uAcross * q / (abs(q) + .05) * uCrack * .055 * down; vAt = (instanceMatrix * vec4(position, 1.)).xy; vCoat = position; vCoatN = normal; vForm = normalMatrix * mat3(instanceMatrix) * normalize(position); vSplit = normalMatrix * mat3(instanceMatrix) * uAcross;',
        )
        // the file stores the square root of the colour
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= vColor.rgb;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCoat; varying vec3 vCoatN; varying vec3 vForm; varying vec3 vSplit; varying vec2 vAt;
uniform float uRime, uCrack; uniform vec4 uHandAt; uniform vec3 uAcross, uAlong;
uniform float uEngrave, uCell, uTinted, uClear; uniform vec4 uFront; uniform sampler2D uGrit;
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 grit(vec3 p) {
  vec3 n = abs(vCoatN); n /= n.x + n.y + n.z;
  return (texture2D(uGrit, p.yz).xyz * n.x + texture2D(uGrit, p.zx).xyz * n.y + texture2D(uGrit, p.xy).xyz * n.z);
}
float rule(float x, float w) { float fw = max(fwidth(x), 1e-5); float d = abs(fract(x) - .5) / fw; float h = w * .5 / fw; return 1. - smoothstep(h - .5, h + .5, d); }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
vec3 g1 = grit(vCoat * 1.7);
float cavity = vColor.a, patchy = n3(vCoat * 3.1), cells = n3(vCoat * 62.), grain = n3(vCoat * 25. + 7.);
// raised parts have been rubbed smooth, hollows keep their dust
roughnessFactor = clamp(roughnessFactor * (.72 + .5 * patchy + .3 * cells) + (1. - cavity) * .35, .1, 1.);
// a dry coat is never one colour: slow stains, then freckles, then the net of its own cells
float stain = n3(vCoat * 1.7 + 21.), freckle;
vec3 loose = vCoat + .05 * vec3(n3(vCoat * 23.), n3(vCoat * 23. + 9.), n3(vCoat * 23. + 17.));
freckle = smoothstep(.54, .80, n3(loose * 29. + 2.) * .62 + n3(loose.zxy * 61.) * .16 + n3(vCoat * 7.) * .22);
diffuseColor.rgb *= .66 + .62 * patchy + .18 * (grain - .5) + .22 * (cells - .5);
diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(1e-4)), vec3(1. + (stain - .5) * .22, 1., 1. - (stain - .5) * .30));
diffuseColor.rgb *= 1. - freckle * .42 * vec3(.7, .9, 1.);
float dust = smoothstep(.62, .86, n3(vCoat * 19. + 3.) * .6 + n3(vCoat * 5. + 11.) * .5) * (1.15 - cavity * .55) * (.08 + .92 * smoothstep(.1, .8, uFront.y * 45.));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .38, .32), dust * .17);
roughnessFactor = mix(roughnessFactor, .95, dust * .7);
// It has just come out of minus eighteen. Rime grows on whatever stands up, and the hand melts it from the middle outwards
float rime = 0., wetness = 0.;
if (uRime > 0.) {
  float cold = smoothstep(uHandAt.z - .55, uHandAt.z + .25, distance(vAt, uHandAt.xy) + (patchy - .5) * .9);
  // noise lives on a grid, and a grid that lies straight shows as squares: each size is turned its own way
  const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
  vec3 askew = TURN * vCoat;
  float feather = n3(askew * 41. + 5.) * .36 + n3(TURN * askew * 79.) * .50 + (g1.x - .5) * .5 + n3(askew * 5.) * .5 + .02;
  rime = uRime * cold * smoothstep(.80, 1.10, feather + (cavity - .72) * .80 + dot(normalize(vNormal), vec3(-.22, .5, .1)) * .30);
  wetness = uRime * (1. - cold) * smoothstep(.0, .5, uHandAt.z);
  // one crystal in thirty faces the lamp, and it is a point, not a cube
  vec3 bed = TURN * askew * 118., nest = floor(bed);
  float ice = step(.966, h3(nest)) * smoothstep(.5, .1, length(bed - nest - .5));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .89, .94) * (.70 + .5 * g1.y) + ice * .9, rime * .86);
  roughnessFactor = mix(mix(roughnessFactor, .9, rime), roughnessFactor * .55, wetness);
}
// The coat splits towards the root: a ragged seam. The husk beside it is dry, has let go of the body and curls up
float seam = 0., lip = 0., off = 0., wide = 0.;
if (uCrack > 0.) {
  off = dot(vCoat, uAcross) + (n3(vCoat * 3.4) - .5) * .20 + (n3(vCoat * 9.) - .5) * .11 + (n3(vCoat * 31.) - .5) * .035;
  float way = dot(vCoat, uAlong);
  wide = uCrack * .066 * smoothstep(1.05 - uCrack * 1.45, 1.2 - uCrack * 1.45, way) * (.30 + .85 * smoothstep(-.2, .95, way));
  seam = (1. - smoothstep(wide * .86, wide + .010, abs(off))) * step(.001, wide);
  lip = smoothstep(wide + .11 + .05 * patchy, wide + .010, abs(off)) * (1. - seam) * smoothstep(.0, .03, wide);
  roughnessFactor = mix(roughnessFactor, .82, lip);
}`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  // the relief of single coat cells, too fine for the mesh
  float bump = (cells * .5 + grain + patchy * 1.4 + rime * .4) * uFront.y + lip * lip * .034;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), rx = cross(dy, normal), ry = cross(normal, dx);
  float det = dot(dx, rx);
  vec3 worn = abs(det) * normal - sign(det) * (dFdx(bump) * rx + dFdy(bump) * ry);
  // seen exactly from the side a point has no slope, and no direction to give back
  if (dot(worn, worn) > 0.) normal = normalize(worn);
  // the frost has a grain of its own, finer than a pixel can measure from its neighbour
  if (rime > 0.) normal = normalize(normal + (viewMatrix * vec4(g1 - .5, 0.)).xyz * rime * 1.1);
}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
outgoingLight *= mix(.45, 1., smoothstep(.1, .9, cavity));
float facing = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
outgoingLight += vColor.rgb * pow(1. - facing, 3.) * .5;
// light that went in through the coat comes out again warmer: past the edge of the shadow, and where the seed is thin
float wrap = saturate(dot(normalize(vNormal), normalize(vec3(-.5, .62, .6))) * .5 + .5);
vec3 inner = pow(max(vColor.rgb, vec3(1e-4)), vec3(.62, .95, 1.25));
outgoingLight += inner * uClear * (.34 * wrap * wrap + .62 * pow(1. - facing, 1.6) * (.35 + .65 * wrap)) * (.75 + .5 * patchy);
if (uCrack > 0.) {
  // dry husk is thin where it lifts, so the lamp shows through it, and its torn edge is pale and nowhere equally thick
  float torn = smoothstep(.016 + .020 * grain, .0, abs(off) - wide) * (1. - seam) * step(.004, wide);
  outgoingLight += lip * lip * vec3(.46, .20, .065) * (.25 + 1.1 * wrap) * (.55 + .9 * cells);
  outgoingLight = mix(outgoingLight, vec3(.50, .35, .20) * (.25 + .95 * wrap) * (.7 + .6 * cells), torn * .85);
  // The food store under it is a body of its own: round, damp, made of grains of starch, whiter where the root will leave
  float t = clamp(off / max(wide, .001), -1., 1.);
  vec3 body = normalize(normalize(vNormal) * sqrt(1. - t * t * .82) + normalize(vSplit) * t * .9), lampward = normalize(vec3(-.5, .62, .6));
  float lit = saturate(dot(body, lampward) * .62 + .38), starch = n3(vCoat * 88.) * .6 + n3(vCoat * 37.) * .4;
  vec3 inside = mix(vec3(.66, .52, .33), vec3(.86, .80, .66), smoothstep(-.1, .9, dot(vCoat, uAlong))) * (.10 + 1.02 * lit * lit) * (.78 + .44 * starch);
  inside += vec3(1., .97, .9) * .55 * pow(saturate(dot(body, normalize(lampward + normalize(vViewPosition)))), 46.) * (.4 + starch);
  // the husk on the side of the lamp throws its shadow into the gap
  inside *= mix(.10, 1., smoothstep(-1., -.35, t)) * mix(.16, 1., smoothstep(1., .72, abs(t)));
  outgoingLight = mix(outgoingLight, inside, seam);
}
if (uEngrave > 0.) {
  // the same light, answered by a burin. A line swells where the coat turns from the lamp, breaks into dots
  // where the light lies on it, and rides up and over every bump, because the hand followed the form.
  vec3 lampward = normalize(vec3(-.52, .60, .60));
  float relief = dot(normalize(vNormal), lampward);
  float form = dot(normalize(vForm), lampward);
  float tone = saturate(.30 + .46 * relief + .34 * form) * mix(.38, 1., smoothstep(.2, .95, cavity));
  float shade = 1. - smoothstep(.04, .92, tone);
  vec3 from = vCoat + vec3(0., .62, 0.);
  float hand = n3(vCoat * 2.3 + 5.) - .5, press = n3(vCoat * 9.) - .5;
  float ring = length(from * vec3(1., 1., .62)) * uCell + cavity * 1.15 + hand * 1.5;
  float lane = floor(ring), run = atan(from.x, from.y + .001) * uCell * 1.7 + lane * 2.4;
  float ink = rule(ring, .05 + .80 * shade * (1. + press * .35));
  // on the lit side the point is lifted: dashes, then dots, then bare paper
  float lifted = smoothstep(.34, .12, shade);
  ink *= 1. - lifted * smoothstep(.12, .30, abs(fract(run * .5) - .5) + (h3(vec3(lane, floor(run * .5), 3.)) - .5) * .35 - .10);
  ink *= smoothstep(.015, .07, shade);
  // a second set of lines crosses the first only in real shadow, and a third in the deepest
  float over = dot(from, vec3(-.62, .70, .30)) * uCell * 1.06 + hand;
  ink = max(ink, rule(over, .72 * smoothstep(.56, 1., shade)));
  ink = max(ink, rule(dot(from, vec3(.86, .34, .2)) * uCell * 1.12, .60 * smoothstep(.80, 1., shade)));
  ink = max(ink, 1. - smoothstep(.15, .15 + fwidth(facing) * 1.6 + .02, facing + press * .10));
  // then somebody coloured the print by hand, wet, and left the light bare
  // on the very edge of a triangle a colour can come out a hair below nothing, and a power of that is no number
  vec3 hue = max(vColor.rgb, 0.) / max(.001, max(vColor.r, max(vColor.g, vColor.b)));
  // the paint soaks in: thin on the light side, twice as thick where the form turns away
  vec3 paint = pow(hue, vec3(1.4)) * vec3(.52, .40, .29);
  float wet = uTinted * (.72 + .28 * smoothstep(.05, .7, shade)) * (.82 + .36 * patchy);
  vec3 wash = vec3(.80, .85, .795) * mix(vec3(1.), paint, min(1., wet)) * (1. - .46 * uTinted * shade);
  vec3 cut = mix(mix(wash, vec3(.80, .85, .795), seam * .7), vec3(.022, .030, .026), max(ink * (1. - seam), seam * step(.5, 1. - abs(seam * 2. - 1.))));
  float front = uFront.x - length(vCoat - vec3(0., -.35, 0.)) + (g1.z - .5) * .7;
  outgoingLight = mix(outgoingLight, cut, smoothstep(-.05, .05, front));
}
if (any(equal(floatBitsToUint(outgoingLight) & 0x7f800000u, uvec3(0x7f800000u)))) outgoingLight = vec3(.02);
#include <opaque_fragment>`,
        );
    };
    this.frost = new Frost(this.env, this.pen);
    this.scene.add(this.frost.mesh);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(1024, 1024);
    this.lamp.shadow.normalBias = 0.015;
    this.lamp.shadow.bias = -0.0006;
    this.lamp.shadow.radius = 3;
    this.scene.add(this.lamp, this.lamp.target);
  }

  private makeTarget(w: number, h: number): WebGLRenderTarget {
    return new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      colorSpace: LinearSRGBColorSpace,
      samples: this.samples,
      depthTexture: new DepthTexture(w, h),
    });
  }

  private makePhoto(w: number, h: number): WebGLRenderTarget {
    return new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      colorSpace: LinearSRGBColorSpace,
      depthBuffer: false,
    });
  }

  load(seed: SeedData, rime?: Rime): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
    }
    this.last = [];
    this.reach = seed.reach;
    this.relief = RELIEF[seed.name];
    (this.pen.uClear as IUniform).value = CLEAR[seed.name] ?? 0;
    this.material.roughness = seed.roughness;
    this.material.clearcoat = seed.roughness < 0.35 ? 0.55 : seed.roughness < 0.46 ? 0.25 : 0;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(seed.position, 4, true));
    geometry.setAttribute('normal', new BufferAttribute(seed.normal, 4, true));
    geometry.setAttribute('color', new BufferAttribute(seed.color, 4, true));
    geometry.setIndex(new BufferAttribute(seed.index, 1));
    this.mesh = new InstancedMesh(geometry, this.material, 14);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 1;
    this.scene.add(this.mesh);
    if (rime) this.frost.grow(rime);
  }

  /** Ends of a few ice needles on the side that is seen, after the seed has been put in its place. */
  tips(count: number, placed: Matrix4): Vector3[] {
    return this.frost.tips(count, placed);
  }

  /** Takes the size of the sheet, and keeps no more pixels than a photograph needs. */
  resize(sheetW: number, sheetH: number, tall: number): void {
    this.last = [];
    const most = Math.min(1, (tall * PLATE) / sheetH);
    const [w, h] = [Math.ceil(sheetW * most), Math.ceil(sheetH * most)];
    if (this.target.width === w && this.target.height === h) return;
    this.target.dispose();
    this.target.depthTexture?.dispose();
    this.target = this.makeTarget(w, h);
    this.photo.dispose();
    this.photo = this.makePhoto(w, h);
    (this.print.uPhoto as IUniform).value = this.photo.texture;
    (this.own.uFull as IUniform<Vector2>).value.set(w, h);
    (this.own.uColor as IUniform).value = this.target.texture;
    (this.own.uDepth as IUniform).value = this.target.depthTexture;
  }

  /** Says how the seed lies: the crack opens across the view and runs down to where the root leaves. */
  lay(turned: Quaternion): void {
    const back = turned.clone().invert();
    (this.pen.uAcross as IUniform<Vector3>).value.set(1, 0, 0).applyQuaternion(back);
    (this.pen.uAlong as IUniform<Vector3>).value.set(0, -1, 0.35).normalize().applyQuaternion(back);
  }

  /** `seeds` lie in sheet units. */
  render(
    pose: SeedPose,
    seeds: readonly Object3D[],
    sheet: Vector2,
    lamp: Vector2,
    tall: number,
  ): void {
    const { mesh, camera } = this;
    if (!mesh) return;
    const share = Math.min(1, (tall * (pose.engrave > 0 ? PLATE : PHOTO)) / sheet.y);
    const res = (this.own.uPart as IUniform<Vector2>).value;
    res.set(Math.round(sheet.x * share), Math.round(sheet.y * share));
    (this.print.uFit as IUniform<Vector2>).value.set(
      res.x / sheet.x / this.photo.width,
      res.y / sheet.y / this.photo.height,
    );
    if (!this.changed(pose, seeds, res, lamp)) return;
    mesh.count = seeds.length;
    let top = 0;
    seeds.forEach((s, i) => {
      s.updateMatrix();
      mesh.setMatrixAt(i, s.matrix);
      top = Math.max(top, s.position.z);
    });
    mesh.instanceMatrix.needsUpdate = true;
    const { mesh: ice } = this.frost;
    ice.visible = pose.rime > 0.01 && seeds.length === 1;
    if (ice.visible && seeds[0]) ice.matrix.copy(seeds[0].matrix);
    const D = pose.view.height * 2.5;
    camera.fov = (2 * Math.atan(0.2) * 180) / Math.PI;
    camera.aspect = res.x / res.y;
    camera.near = D * 0.12;
    camera.far = D * 1.7;
    camera.position.set(pose.view.x, pose.view.y, D);
    camera.rotation.set(0, 0, pose.view.roll);
    camera.updateProjectionMatrix();
    const reach = pose.view.height * 0.55;
    this.lamp.position.set(
      pose.view.x - reach * (1.1 - lamp.x),
      pose.view.y + reach * (1.3 + lamp.y),
      reach * 1.5,
    );
    this.lamp.target.position.set(pose.view.x, pose.view.y, 0);
    const s = this.lamp.shadow.camera;
    s.left = s.bottom = -reach;
    s.right = s.top = reach;
    s.near = 0.01;
    s.far = reach * 6;
    s.updateProjectionMatrix();
    const px = res.y / pose.view.height;
    (this.pen.uEngrave as IUniform).value = pose.engrave;
    (this.pen.uFront as IUniform<Vector4>).value.set(
      pose.engrave * 2.6 - 0.35,
      this.relief * 0.022,
      0,
      0,
    );
    (this.pen.uRime as IUniform).value = pose.rime;
    (this.pen.uCrack as IUniform).value = pose.crack;
    const { x, y, reach: melted } = pose.warmth;
    (this.pen.uHandAt as IUniform<Vector4>).value.set(x, y, melted, 0);
    // about nine device pixels between lines, whatever the zoom
    (this.pen.uCell as IUniform).value = Math.min(
      46,
      Math.max(5, (this.reach * px) / (res.y / 105)),
    );
    const own = this.own;
    (own.uLens as IUniform<Vector4>).value.set(camera.near, camera.far, D - pose.focus, D);
    (own.uBlur as IUniform<Vector4>).value.set(
      pose.blur * res.y * 0.42,
      Math.min(34, res.y * 0.02) * (pose.blur > 0 ? 1 + pose.lift * 0.6 : 0),
      0,
      0,
    );
    const soft = this.reach * px;
    (own.uShade as IUniform<Vector4>).value.set(
      soft * (0.17 + pose.lift * 0.3),
      -soft * (0.2 + pose.lift * 0.35),
      soft * (0.34 + pose.lift * 0.35),
      (1 - pose.engrave) / (1 + pose.lift * 0.7),
    );
    const keep = this.renderer.toneMapping;
    this.renderer.setClearColor(0, 0);
    const { x: X, y: Y, z: W, w: H } = this.reachOnScreen(pose, seeds, res);
    for (const t of [this.target, this.photo]) {
      t.viewport.set(0, 0, res.x, res.y);
      t.scissor.set(0, 0, res.x, res.y);
      t.scissorTest = true;
      this.renderer.setRenderTarget(t);
      this.renderer.clear();
    }
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, camera);
    this.photo.scissor.set(X, Y, W, H);
    this.renderer.setRenderTarget(this.photo);
    this.renderer.render(this.darkroom, this.flat);
    this.renderer.setRenderTarget(null);
    this.renderer.toneMapping = keep;
  }

  /** At rest the photograph already taken is good enough: only a change is worth another one. */
  private changed(
    { view, engrave, lift, focus, blur, rime, crack, warmth }: SeedPose,
    seeds: readonly Object3D[],
    res: Vector2,
    lamp: Vector2,
  ): boolean {
    const now = [view.x, view.y, view.height, view.roll, engrave, lift, focus, blur, rime, crack];
    now.push(warmth.x, warmth.y, warmth.reach, res.x, res.y, lamp.x, lamp.y);
    for (const { position: p, quaternion: q, scale } of seeds)
      now.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, scale.x);
    const { last } = this;
    if (now.length === last.length && now.every((v, i) => Math.abs(v - (last[i] ?? 0)) < 2e-4))
      return false;
    this.last = now;
    return true;
  }
  private last: number[] = [];

  /** The part of the frame the seeds and their shadows can touch: nothing else is worth a pixel shader. */
  private reachOnScreen(pose: SeedPose, seeds: readonly Object3D[], res: Vector2): Vector4 {
    const { x, y, height, roll } = pose.view;
    const px = res.y / height;
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const cast = this.reach * px * (1 + pose.lift);
    let [l, b, r, t] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { position: p, scale } of seeds) {
      const near = 1 / (1 - Math.min(0.8, Math.max(0, p.z) / (height * 2.5)));
      const [dx, dy] = [(p.x - x) * px * near, (p.y - y) * px * near];
      const X = res.x / 2 + c * dx + s * dy;
      const Y = res.y / 2 - s * dx + c * dy;
      const body = scale.x * px * near * 1.22 + 8;
      l = Math.min(l, X - body - cast * 0.3);
      r = Math.max(r, X + body + cast * 0.6);
      b = Math.min(b, Y - body - cast * 0.65);
      t = Math.max(t, Y + body + cast * 0.3);
    }
    l = Math.floor(Math.max(0, l));
    b = Math.floor(Math.max(0, b));
    return this.bounds.set(
      l,
      b,
      Math.max(1, Math.ceil(Math.min(res.x, r)) - l),
      Math.max(1, Math.ceil(Math.min(res.y, t)) - b),
    );
  }
  private readonly bounds = new Vector4();

  /** Builds the shaders before the first frame that needs them. */
  async warm(): Promise<void> {
    await Promise.all([
      this.renderer.compileAsync(this.scene, this.camera),
      this.renderer.compileAsync(this.darkroom, this.flat),
    ]);
  }

  dispose(): void {
    this.target.dispose();
    this.target.depthTexture?.dispose();
    this.mesh?.geometry.dispose();
    this.mesh?.dispose();
    this.frost.dispose();
    this.material.dispose();
    this.env.dispose();
    this.photo.dispose();
    this.lens.geometry.dispose();
    this.lens.material.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
