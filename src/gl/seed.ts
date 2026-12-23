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
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { SeedName } from '../content/accessions';
import { FULL, PAPER } from './chunks';
import { triangle } from './paper';

export interface SeedMesh {
  readonly geometry: BufferGeometry;
  readonly reach: number;
  readonly roughness: number;
}

/** Reads the file written by scripts/pack-seeds.mjs. */
export async function loadSeed(root: string, name: SeedName, light: boolean): Promise<SeedMesh> {
  const answer = await fetch(`${root}models/${name}${light ? '-s' : ''}.seed`);
  if (!answer.ok) throw new Error(`seed ${name}: ${answer.status}`);
  const buffer = await answer.arrayBuffer();
  await MeshoptDecoder.ready;
  const head = new DataView(buffer, 0, 32);
  const vertices = head.getUint32(0, true);
  const indices = head.getUint32(4, true);
  let offset = 32;
  const part = (
    i: number,
    count: number,
    size: number,
    mode: 'ATTRIBUTES' | 'TRIANGLES',
  ): Uint8Array => {
    const length = head.getUint32(16 + i * 4, true);
    const out = new Uint8Array(count * size);
    MeshoptDecoder.decodeGltfBuffer(out, count, size, new Uint8Array(buffer, offset, length), mode);
    offset += length;
    return out;
  };
  const position = part(0, vertices, 8, 'ATTRIBUTES');
  const normal = part(1, vertices, 4, 'ATTRIBUTES');
  const color = part(2, vertices, 4, 'ATTRIBUTES');
  const index = part(3, indices, 4, 'TRIANGLES');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Int16Array(position.buffer), 4, true));
  geometry.setAttribute('normal', new BufferAttribute(new Int8Array(normal.buffer), 4, true));
  geometry.setAttribute('color', new BufferAttribute(color, 4, true));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index.buffer), 1));
  geometry.computeBoundingSphere();
  return { geometry, reach: head.getFloat32(8, true), roughness: head.getFloat32(12, true) };
}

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
  panel(7, 3.4, -4, 5, 5, 9.5, 9.2, 8.6);
  panel(2, 7, 7.5, -1.5, 3, 1.5, 1.9, 2.2);
  panel(8, 1.2, 1, -7, 2, 0.8, 0.95, 1);
  panel(1.2, 1.2, 1.5, 3.2, 8, 7, 7, 7);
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
uniform float uEngrave, uFocus;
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
  return pow(c, vec3(1. / 2.2));
}
void main() {
  vec2 px = gl_FragCoord.xy, u = px / uRes;
  vec4 sum = vec4(0.); float total = 0.;
  if (uBlur.x > 0.) {
    float own = circle(depthAt(u)), spin = hash(px) * 6.28;
    sum = texture(uColor, u); total = 1.;
    for (int i = 1; i < 44; i++) {
      float r = sqrt(float(i) / 44.) * uBlur.y, a = float(i) * 2.39996 + spin;
      vec2 q = u + vec2(cos(a), sin(a)) * r / uRes;
      float d = depthAt(q), c = circle(d), size = abs(c);
      if (c > own) size = min(size, max(abs(own), 0.) * 2. + 1.);
      float w = smoothstep(r - 1.5, r + 1.5, size + .8);
      vec4 s = texture(uColor, q);
      sum += s * w * (1. + 1.5 * max(0., s.g - .7) * step(3., size)); total += w * (1. + 1.5 * max(0., s.g - .7) * step(3., size));
    }
    sum /= total;
  } else sum = texture(uColor, u);
  float shade = 0., near = 0.;
  if (uShade.w > 0.) {
    float spin = hash(px + 3.1) * 6.28;
    for (int i = 0; i < 22; i++) {
      float r = sqrt((float(i) + .5) / 22.), a = float(i) * 2.39996 + spin;
      vec2 k = vec2(cos(a), sin(a)) * r;
      shade += texture(uColor, u + (k * uShade.z - uShade.xy) / uRes).a;
      near += texture(uColor, u + (k * uShade.z * .30 - uShade.xy * .22) / uRes).a;
    }
    shade = shade / 22.; near /= 22.;
  }
  float dark = 1. - (1. - shade * .62) * (1. - near * .55);
  dark *= uShade.w;
  vec3 c = sum.a > .001 ? agx(sum.rgb / max(sum.a, .001)) : vec3(0.);
  vec3 fallen = vec3(.10, .135, .13);
  float a = sum.a + (1. - sum.a) * dark;
  o = vec4(c * sum.a + fallen * (1. - sum.a) * dark, a);
}`;

export interface SeedPose {
  readonly view: { x: number; y: number; height: number; roll: number };
  /** Seeds in sheet units: place, height above the sheet, scale. */
  readonly engrave: number;
  readonly lift: number;
  readonly focus: number;
  readonly blur: number;
}

/** The real seed, photographed under a macro lens and laid over the drawing. */
export class SeedView {
  readonly quad: Mesh<BufferGeometry, RawShaderMaterial>;
  readonly spin = new Object3D();
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(20, 1, 0.1, 100);
  private readonly lamp = new DirectionalLight(0xfff4e6, 2.6);
  private readonly material: MeshPhysicalMaterial;
  private readonly env: Texture;
  private target: WebGLRenderTarget;
  private mesh: InstancedMesh | undefined;
  private readonly own: Record<string, IUniform>;
  private readonly pen: Record<string, IUniform> = {
    uEngrave: { value: 0 },
    uCell: { value: 1 },
    uFront: { value: new Vector4() },
    uGrit: { value: null },
  };
  reach = 2;

  constructor(
    private readonly renderer: WebGLRenderer,
    shared: Record<string, IUniform>,
    private readonly samples: number,
  ) {
    this.env = studio(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.target = this.makeTarget(4, 4);
    this.own = {
      uColor: { value: this.target.texture },
      uDepth: { value: this.target.depthTexture },
      uLens: { value: new Vector4() },
      uShade: { value: new Vector4() },
      uBlur: { value: new Vector4() },
      uEngrave: { value: 0 },
      uFocus: { value: 0 },
    };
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
        uniforms: { ...shared, ...this.own },
        vertexShader: FULL,
        fragmentShader: COMPOSITE,
      }),
    );
    this.quad.frustumCulled = false;
    this.quad.renderOrder = 2;
    this.material = new MeshPhysicalMaterial({
      vertexColors: true,
      metalness: 0,
      envMap: this.env,
      envMapIntensity: 0.85,
      clearcoatRoughness: 0.28,
    });
    this.pen.uGrit = shared.uFibre as IUniform;
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.pen);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCoat; varying vec3 vCoatN;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvCoat = position; vCoatN = normal;',
        )
        // the file stores the square root of the colour
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= vColor.rgb;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCoat; varying vec3 vCoatN;
uniform float uEngrave, uCell; uniform vec4 uFront; uniform sampler2D uGrit;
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
diffuseColor.rgb *= .74 + .5 * patchy + .16 * (grain - .5);
float dust = smoothstep(.62, .86, n3(vCoat * 19. + 3.) * .6 + n3(vCoat * 5. + 11.) * .5) * (1.15 - cavity * .55);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .39, .34), dust * .34);
roughnessFactor = mix(roughnessFactor, .95, dust * .7);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  // the relief of single coat cells, too fine for the mesh
  float bump = (cells * .5 + grain + patchy * 1.4) * uFront.y;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), rx = cross(dy, normal), ry = cross(normal, dx);
  float det = dot(dx, rx);
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(bump) * rx + dFdy(bump) * ry));
}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
outgoingLight *= mix(.45, 1., smoothstep(.1, .9, cavity));
float facing = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
outgoingLight += vColor.rgb * pow(1. - facing, 3.) * .5;
if (uEngrave > 0.) {
  // the same light, answered by a burin: a line gets wider where the coat gets darker
  float tone = dot(normalize(vNormal), normalize(vec3(-.5, .62, .6)));
  tone = saturate(tone * .72 + .34) * mix(.45, 1., smoothstep(.2, .95, cavity));
  float shade = 1. - smoothstep(.02, .95, tone);
  float ring = length(vCoat.xy + vec2(.0, .62)) * uCell + (g1.z - .5) * .5;
  float cross_ = (vCoat.y * .8 - vCoat.x * .55 + vCoat.z * .3) * uCell;
  float ink = rule(ring, .06 + .74 * shade);
  ink = max(ink, rule(cross_, .8 * smoothstep(.55, 1., shade)));
  ink = max(ink, 1. - smoothstep(.16, .27, facing));
  vec3 cut = mix(vec3(.72, .79, .73), vec3(.006, .012, .010), ink);
  float front = uFront.x - length(vCoat - vec3(0., -.35, 0.)) + (g1.z - .5) * .7;
  outgoingLight = mix(outgoingLight, cut, smoothstep(-.05, .05, front));
}
#include <opaque_fragment>`,
        );
    };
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

  load(seed: SeedMesh): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
    }
    this.reach = seed.reach;
    this.material.roughness = seed.roughness;
    this.material.clearcoat = seed.roughness < 0.35 ? 0.55 : seed.roughness < 0.46 ? 0.25 : 0;
    this.mesh = new InstancedMesh(seed.geometry, this.material, 14);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 1;
    this.scene.add(this.mesh);
  }

  resize(w: number, h: number): void {
    if (this.target.width === w && this.target.height === h) return;
    this.target.dispose();
    this.target.depthTexture?.dispose();
    this.target = this.makeTarget(w, h);
    (this.own.uColor as IUniform).value = this.target.texture;
    (this.own.uDepth as IUniform).value = this.target.depthTexture;
  }

  /** `seeds` are matrices in sheet units, the first `count` of them are drawn. */
  render(pose: SeedPose, seeds: readonly Object3D[], res: Vector2, lamp: Vector2): void {
    const { mesh, camera } = this;
    if (!mesh) return;
    mesh.count = seeds.length;
    let top = 0;
    seeds.forEach((s, i) => {
      s.updateMatrix();
      mesh.setMatrixAt(i, s.matrix);
      top = Math.max(top, s.position.z);
    });
    mesh.instanceMatrix.needsUpdate = true;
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
      this.reach * 0.02,
      0,
      0,
    );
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
    this.renderer.setRenderTarget(this.target);
    this.renderer.setClearColor(0, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.toneMapping = keep;
  }

  dispose(): void {
    this.target.dispose();
    this.target.depthTexture?.dispose();
    this.mesh?.geometry.dispose();
    this.mesh?.dispose();
    this.material.dispose();
    this.env.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
