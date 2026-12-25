import {
  Color,
  Object3D,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  GLSL3,
  LinearFilter,
  Mesh,
  RawShaderMaterial,
  WebGLRenderTarget,
  type IUniform,
} from 'three';
import type { Accession, SeedName } from '../content/accessions';
import type { Drawing } from '../drawing/pen';
import { GROUND } from '../drawing/plant';
import { type Act, moment, ORDER, type Room, stage } from '../motion/acts';
import { Ink } from './ink';
import { FULL } from './chunks';
import { Nursery, type Plant } from './nursery';
import { background, layCrumbs, layFibres, triangle } from './paper';
import { SeedView } from './seed';

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Input {
  /** Position on the path, counted in acts. */
  time: number;
  /** Day of growth that is already ink. */
  inked: number;
  /** Pointer in CSS pixels, and how fast it moves across, px/s. */
  hand: { x: number; y: number; speed: number; on: boolean };
  /** Where the words are now, CSS pixels: centre and half size. The drawing stays off them. */
  words: { x: number; y: number; w: number; h: number; on: boolean };
  /** The hand is held still on the seed, or on the bud. */
  hold: 'seed' | 'bud' | undefined;
  /** The page has moved down by itself, and the drawing follows at the pace of a root, not of the page. */
  led: boolean;
  reduced: boolean;
}

const MAX_RATIO = 2;
/** Frames without a change after which the first sheet is drawn once more at full sharpness. */
const SETTLED = 12;
const TIP_DOWN: ReadonlySet<SeedName> = new Set(['linum', 'fagopyrum', 'adonis']);
/** Seeds whose brush or awn makes them longer than they look. */
const CLOSER: Partial<Record<SeedName, number>> = { centaurea: 0.74, triticum: 0.9 };
/** Days on which the big flower opens, the same as in the drawing. */
const OPENS = { from: 147.5, span: 8 };
const FLOWER = ORDER.indexOf('flower');
/** The new seeds are a little larger than the one that slept for so long. */
const GROWN = 1.12;
/** Where the others come to lie around the first one, in seeds, and how far they are turned. */
const LANDING = [
  [0, 0, 0],
  [-0.95, 2.5, 1.9],
  [2.15, 1.5, 4.1],
  [2.75, -0.95, 0.9],
  [1.9, 3.6, 5.2],
] as const;
const TUMBLE = new Vector3(0.35, 0.25, 1).normalize();
const TURNED = new Quaternion();
const AXIS = new Vector3(-0.86, 0.42, 0.29).normalize();

/** Draws the sheet. Owns every buffer and texture on the page's one canvas. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly fibre: WebGLRenderTarget;
  private readonly crumb: WebGLRenderTarget;
  private readonly ink: Ink;
  private readonly seed: SeedView;
  private readonly hero = new Object3D();
  private readonly falling: Object3D[] = [];
  private readonly rest = new Quaternion();
  private readonly tumble = new Quaternion();
  private readonly spin = { velocity: new Vector3(0, 0, 0), held: false };
  private readonly u = {
    uFibre: { value: null } as IUniform,
    uCrumb: { value: null } as IUniform,
    uRes: { value: new Vector2(1, 1) },
    uView: { value: new Vector4(0, 0, 1, 0) },
    uTone: { value: new Color() },
    uLamp: { value: new Vector2(0, 0) },
    uGround: { value: GROUND },
    uFlood: { value: 5 },
    uSoft: { value: 0 },
    uTime: { value: 0 },
    uAir: { value: new Vector3() },
    uTop: { value: 200 },
    uGrown: { value: 1 },
    uInked: { value: 9 },
    uWind: { value: 0 },
    uHand: { value: new Vector4(0, 0, 10, 0) },
    uPigment: { value: new Color() },
    uCot: { value: new Vector2() },
    /** Where the green is tried on a leaf, and how far the dab reaches. */
    uTrial: { value: new Vector4() },
    uTip: { value: new Vector2() },
    uQuiet: { value: new Vector4() },
    uHush: { value: 0 },
    uOpen: { value: new Vector4() },
    uBloom: { value: new Vector4() },
    uDrain: { value: 999 },
  };
  private drawing: Drawing | undefined;
  /** Position on the path that is on screen now. */
  get drawn(): number {
    return this.time;
  }
  private acts: readonly Act[] = [];
  /** Where the lens is, in acts. */
  time = 0;
  private started = false;
  private clock = 0;
  private wind = { now: 0, speed: 0 };
  private push = { now: 0, speed: 0 };
  private drop = { t: 1, turn: 0 };
  /** How warm the seed has got in the hand, and how far the flower has opened. Both 0 to 1. */
  warm = 0;
  bloom = 0;
  /** The colour lies under the words now. */
  private readonly nursery: Nursery;
  /** Share of full sharpness the picture is drawn at. The canvas itself never changes size for it. */
  private share = { now: 1, goal: 1, since: 0, act: 0, most: 1 };
  private readonly costs = new Float32Array(90);
  private frames = 0;
  private away = 0;
  private readonly small: WebGLRenderTarget;
  private readonly spread: {
    scene: Scene;
    mesh: Mesh<ReturnType<typeof triangle>, RawShaderMaterial>;
    part: Vector2;
  };
  private readonly next = new Vector4();
  private readonly phone: boolean;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    root: string,
  ) {
    this.phone = matchMedia('(max-width: 760px)').matches;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    // asking for the log of a shader stops the page until the card has answered
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.nursery = new Nursery(root, this.phone);
    this.small = new WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: LinearFilter });
    const part = new Vector2(1, 1);
    const mesh = new Mesh(
      triangle(),
      new RawShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: { uFrom: { value: this.small.texture }, uPart: { value: part } },
        vertexShader: FULL,
        fragmentShader:
          'precision highp float; uniform sampler2D uFrom; uniform vec2 uPart; out vec4 o; void main() { o = texture(uFrom, gl_FragCoord.xy * uPart); }',
      }),
    );
    mesh.frustumCulled = false;
    this.spread = { scene: new Scene().add(mesh), mesh, part };
    this.fibre = layFibres(this.renderer, this.phone ? 768 : 1024);
    this.u.uFibre.value = this.fibre.texture;
    this.crumb = layCrumbs(this.renderer, this.phone ? 512 : 1024);
    this.u.uCrumb.value = this.crumb.texture;
    const uniforms = this.u as unknown as Record<string, IUniform>;
    this.ink = new Ink(uniforms);
    this.seed = new SeedView(this.renderer, uniforms, this.phone ? 2 : 4);
    this.scene.add(background(uniforms), this.ink.mesh, this.seed.quad);
    for (let i = 0; i < LANDING.length; i++) this.falling.push(new Object3D());
    this.resize();
  }

  /** Grows the plant on another thread, then builds its shaders. Nothing is shown until both are done. */
  async load(a: Accession): Promise<void> {
    const plant = await this.nursery.get(a);
    this.put(plant, a);
    await Promise.all([
      this.renderer.compileAsync(this.scene, this.camera),
      this.renderer.compileAsync(this.spread.scene, this.camera),
      this.seed.warm(),
    ]);
  }
  /** Gets the next plant ready while nothing else is happening. */
  prepare(a: Accession): void {
    void this.nursery.get(a).catch(() => undefined);
  }
  private put({ seed, drawing, rime }: Plant, a: Accession): void {
    this.drawing = drawing;
    this.shown = [];
    this.ink.load(drawing);
    this.seed.load(seed, rime);
    this.u.uTop.value = drawing.marks.top;
    this.u.uCot.value.set(...drawing.marks.cotyledon);
    const { leaf, leafWidth, leafAngle, tip } = drawing.marks;
    this.u.uTip.value.set(...tip);
    this.u.uTrial.value.set(
      leaf[0] + Math.cos(leafAngle) * leafWidth * 0.5,
      leaf[1] + Math.sin(leafAngle) * leafWidth * 0.5,
      leafWidth * 0.56,
      leafAngle,
    );
    // raw shaders work in display values, so the pigment is not converted
    this.u.uPigment.value.setStyle(a.pigment, 'srgb-linear');
    this.hero.scale.setScalar(seed.reach);
    // the root comes out by the scar where the seed hung, so that side lies down
    this.hero.rotation.set(-1.18, 0.22, TIP_DOWN.has(seed.name) ? 0.1 : 0.1 + Math.PI, 'ZXY');
    this.rest.copy(this.hero.quaternion);
    this.seed.lay(this.rest);
    const { flower, flowerSize } = drawing.marks;
    this.u.uOpen.value.set(flower[0], flower[1] - 3, OPENS.from, OPENS.span);
    this.u.uBloom.value.set(flower[0], flower[1], flowerSize, 0);
    this.warm = 0;
    this.compose();
  }
  /** Sweeps the seed off the sheet, and answers when it is out of sight. */
  sweep(): Promise<void> {
    this.away = 0.001;
    return new Promise((done) => setTimeout(done, 340));
  }

  /** Scenes a second, while the drawing is led. */
  private pace = 0;
  /** How dark it is over the sheet, 0 to 1. */
  dark = 0;
  private lamp: 'on' | 'going' | 'off' = 'on';
  private asked = 0;
  /**
   * Somebody who jumps over several scenes is not shown all of them in a blur. The lamp goes out, the sheet
   * is moved while nobody sees it, and the light comes back over the right place. True while it is dark.
   */
  private leap(step: number, to: number, led: boolean): boolean {
    const pace = Math.abs(to - this.asked) / Math.max(step, 0.004);
    this.asked = to;
    if (this.lamp === 'on' && !led && Math.abs(to - this.time) > 0.9) this.lamp = 'going';
    if (this.lamp === 'going') {
      this.dark = Math.min(1, this.dark + step / 0.11);
      if (this.dark >= 1) this.lamp = 'off';
    } else if (this.lamp === 'off') {
      // it waits for the hand to stop throwing the page about
      if (pace < 3) this.lamp = 'on';
    } else if (this.dark > 0) this.dark = Math.max(0, this.dark - step / 0.34);
    return this.lamp === 'off';
  }

  /** Lets the seed fall on the sheet from the height of the lens. */
  fall(): void {
    this.away = 0;
    this.drop = { t: 0, turn: 2.3 };
  }

  /** Any touch, key or scroll ends the fall at once. */
  land(): void {
    this.drop.t = 1;
    this.hero.quaternion.copy(this.rest);
  }

  resize(): void {
    this.shown = [];
    const { clientWidth: w, clientHeight: h } = this.canvas;
    // past five million points nobody sees the difference, and the card does
    const ratio = Math.min(MAX_RATIO, devicePixelRatio, Math.sqrt(5.3e6 / (w * h)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    const [W, H] = [this.canvas.width, this.canvas.height];
    this.small.setSize(W, H);
    this.seed.resize(W, H, h);
    this.compose();
  }

  private room: Room = { wide: 1.6, upright: false, below: 0.39, above: 0 };
  /** The words have been laid out: the picture is staged around them. */
  arrange(room: Room): void {
    this.room = room;
    this.shown = [];
    this.compose();
  }
  private compose(): void {
    if (this.drawing)
      this.acts = stage(
        this.drawing.marks,
        this.seed.reach * (CLOSER[this.drawing.seed] ?? 1),
        this.room,
      );
  }

  /** Where the first seed is on the screen now, CSS pixels. Nothing once the lens has left it. */
  seedAt(): { x: number; y: number; reach: number } | undefined {
    if (!this.acts.length || this.time > 0.95) return undefined;
    const { shot } = moment(this.acts, this.time);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const k = h / shot.h;
    return { x: w / 2 - shot.x * k, y: h / 2 + shot.y * k, reach: this.seed.reach * k };
  }

  /** The first sheet has come to rest, and the seed on it is still frozen. */
  get still(): boolean {
    return this.lying >= SETTLED && this.warm < 0.02 && this.time < 0.7;
  }
  /** Tips of ice that face the lens and the lamp, CSS pixels: only these can flash. */
  glints(count: number): { x: number; y: number }[] {
    const at = this.seedAt();
    if (!at) return [];
    const { shot } = moment(this.acts, this.time);
    const k = this.canvas.clientHeight / shot.h;
    this.hero.updateMatrix();
    return this.seed.tips(count, this.hero.matrix).map((p) => {
      const near = k / (1 - p.z / (shot.h * 2.5));
      return {
        x: this.canvas.clientWidth / 2 + (p.x - shot.x) * near,
        y: this.canvas.clientHeight / 2 - (p.y - shot.y) * near,
      };
    });
  }

  /** Turns the seed under the finger, dx and dy in CSS pixels. */
  turn(dx: number, dy: number): void {
    const k = 3.2 / this.canvas.clientHeight;
    this.rotate(dy * k * 1.6, dx * k * 1.6);
    this.spin.velocity.set(dy * k * 60, dx * k * 60, 0);
    this.spin.held = true;
  }
  release(): void {
    this.spin.held = false;
  }
  private rotate(x: number, y: number): void {
    const q = new Quaternion()
      .setFromAxisAngle(new Vector3(1, 0, 0), x)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), y));
    this.hero.quaternion.premultiply(q);
  }

  /** Draws one frame. Returns false when nothing on the sheet would change by drawing another. */
  frame(dt: number, input: Input): boolean {
    if (!this.acts.length) return true;
    const step = Math.min(dt, 0.05);
    this.clock += input.reduced ? 0 : step;
    this.pace = input.led ? Math.min(0.85, this.pace + step * 1.8) : 0;
    const most = input.led ? this.pace * step : Infinity;
    const next = (input.time - this.time) * (1 - Math.exp(-step * 9));
    this.time =
      !this.started || input.reduced || this.leap(step, input.time, input.led)
        ? input.time
        : this.time + Math.max(-most, Math.min(most, next));
    if (Math.abs(this.time - input.time) < 1e-4) this.time = input.time;
    this.started = true;
    const plan = moment(this.acts, input.reduced ? Math.floor(this.time) + 0.79 : this.time);
    const { shot } = plan;
    this.wake(step, input);
    const now = { ...plan, grown: this.unfold(step, plan.grown, shot, input) };
    if (!this.idle) this.soften(step, dt, input);
    const share = this.idle >= SETTLED ? 1 : this.share.now;
    const res = this.u.uRes.value.set(
      Math.round(this.canvas.width * share),
      Math.round(this.canvas.height * share),
    );
    const px = res.y / shot.h;
    const scale = res.y / this.canvas.clientHeight;
    this.u.uView.value.set(shot.x, shot.y, px, shot.roll);
    this.u.uTone.value.setRGB(...now.tone);
    this.u.uFlood.value = now.flood;
    this.sky = { x: shot.x, y: shot.y, h: shot.h, flood: now.flood };
    this.u.uAir.value.set(now.air[0], input.reduced ? 0 : now.air[1], 0);
    this.u.uGrown.value = now.grown;
    this.u.uInked.value = input.inked;
    this.u.uTime.value = this.clock;
    this.hush(step, scale, input);

    // the pointer is a breath of air: it pushes, the stem swings back and settles
    const { hand } = input;
    const X = hand.x / this.canvas.clientWidth - 0.5;
    const Y = 0.5 - hand.y / this.canvas.clientHeight;
    const lamp = this.u.uLamp.value;
    const lean = 1 - Math.exp(-step * 5);
    lamp.x += ((hand.on ? X : 0) - lamp.x) * lean;
    lamp.y += ((hand.on ? Y : 0) - lamp.y) * lean;
    if (!input.reduced) {
      const gust = Math.max(-1, Math.min(1, hand.speed / 1800));
      const spring = (
        s: { now: number; speed: number },
        to: number,
        k: number,
        c: number,
      ): void => {
        s.speed += ((to - s.now) * k - s.speed * c) * step;
        s.now += s.speed * step;
      };
      spring(
        this.wind,
        gust * 0.55 + Math.sin(this.clock * 0.41) * 0.07 + Math.sin(this.clock * 0.97) * 0.03,
        26,
        3.4,
      );
      spring(this.push, gust * shot.h * 0.1, 44, 3.6);
      const c = Math.cos(shot.roll);
      const s = Math.sin(shot.roll);
      const wx = X * shot.h * (res.x / res.y);
      const wy = Y * shot.h;
      this.u.uWind.value = this.wind.now;
      this.u.uHand.value.set(
        shot.x + c * wx - s * wy,
        shot.y + s * wx + c * wy,
        shot.h * 0.2,
        this.push.now,
      );
    }

    this.renderer.setRenderTarget(null);
    const seeds = this.seeds(step, now.grown, input);
    // the frame already on the screen is the next one too, but for the one that brings full sharpness
    if (this.rests(now.grown, [shot.x, shot.y, shot.h, now.flood]) && this.idle !== SETTLED)
      return true;
    this.seed.quad.visible = seeds.length > 0 && this.near(shot, seeds);
    const macro =
      Math.max(0, Math.min(1, (36 - shot.h) / 22)) * (1 - Math.min(1, now.engrave * 1.6));
    this.u.uSoft.value = macro * 1.4;
    if (this.seed.quad.visible) {
      const lift = this.lift();
      const reach = this.seed.reach;
      this.seed.render(
        {
          view: { x: shot.x, y: shot.y, height: shot.h, roll: shot.roll },
          engrave: this.time > 9 ? 0 : now.engrave,
          lift,
          focus: reach * (this.time > 9 ? GROWN : 1) * 0.98,
          blur: macro * 0.1,
          // the engraver drew the seed without its frost
          rime:
            this.time > 5
              ? 0
              : (1 - smooth(0.8, 1.3, this.time)) * (1 - Math.min(1, now.engrave * 2)),
          crack:
            this.time > 5
              ? 0
              : Math.max(smooth(0.72, 1, this.warm), smooth(1.02, 1.3, this.time), now.engrave),
          warmth: { ...this.palm, reach: this.warm ** 0.8 * this.seed.reach * 3.4 },
        },
        seeds,
        res,
        lamp,
        this.canvas.clientHeight,
      );
    }
    if (share > 0.999) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    } else {
      this.small.viewport.set(0, 0, res.x, res.y);
      this.renderer.setRenderTarget(this.small);
      this.renderer.render(this.scene, this.camera);
      const { scene, part } = this.spread;
      part.set(res.x / this.canvas.width ** 2, res.y / this.canvas.height ** 2);
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, this.camera);
    }
    return !input.reduced || this.time !== input.time;
  }

  /**
   * Until the seed is touched nothing on the first sheet moves by itself, and the card can rest.
   * Counts the frames for which that has been so.
   */
  private rests(grown: number, view: number[]): boolean {
    const { x, y } = this.u.uLamp.value;
    const { position: p, quaternion: q } = this.hero;
    view.push(this.warm, this.u.uHush.value, p.x, p.y, p.z, q.x, q.y, q.z, q.w, x, y);
    const near = view.map((v, i) => Math.abs(v - (this.shown[i] ?? NaN)) < 2e-4);
    const same = near.every(Boolean);
    // the lamp that leans after the pointer, last in the list, moves nothing but the light
    this.lying = near.slice(0, -2).every(Boolean) ? this.lying + 1 : 0;
    if (!same) this.shown = view;
    this.idle = same && grown <= 1 ? this.idle + 1 : 0;
    return this.idle > 0;
  }
  private shown: number[] = [];
  private idle = 0;
  /** The same, but for the light. */
  private lying = 0;

  private readonly palm = { x: 0, y: 0 };
  /** A seed held in the hand takes the warmth in, and gives it back slowly when it is let go. */
  private wake(step: number, input: Input): void {
    if (this.time > 1.2) this.warm = 0;
    else if (input.hold === 'seed') {
      if (this.warm < 0.02) {
        const { shot } = moment(this.acts, this.time);
        const k = shot.h / this.canvas.clientHeight;
        this.palm.x = shot.x + (input.hand.x - this.canvas.clientWidth / 2) * k;
        this.palm.y = shot.y - (input.hand.y - this.canvas.clientHeight / 2) * k;
      }
      this.warm = input.reduced ? 1 : Math.min(1, this.warm + step / 1.7);
      this.thawed = this.warm >= 1 ? 4 : 0;
    } else {
      // once it is awake it stays so for as long as the sheet needs to walk down after the root
      this.thawed = Math.max(0, this.thawed - step);
      if (!this.thawed) this.warm = Math.max(0, this.warm - step / 2.4);
    }
    // it breathes, faster as it warms, and shivers just before the coat gives
    const beat = this.warm * (0.012 + 0.016 * Math.sin(this.clock * (3 + this.warm * 4)));
    const shiver = smooth(0.6, 0.95, this.warm) * (1 - smooth(0.97, 1, this.warm));
    this.hero.scale.setScalar(this.seed.reach * (1 + beat));
    this.shake = shiver * Math.sin(this.clock * 61) * 0.012 * this.seed.reach;
  }
  private shake = 0;
  private thawed = 0;

  /**
   * The flower keeps its own time. The hand opens it, or the scroll does when nobody has touched it,
   * and it has always opened before it lets the petals go.
   */
  private unfold(
    step: number,
    grown: number,
    shot: { y: number; h: number },
    input: Input,
  ): number {
    const at = this.time - FLOWER;
    // with less motion the flower is simply open, and stays on its paper
    if (input.reduced) this.bloom = at >= 0 ? 1 : 0;
    else if (at < 0.12) this.bloom = Math.max(0, this.bloom - step / 0.5);
    else if (at > 0.8) this.bloom = Math.min(1, this.bloom + step / 1.1);
    else if (input.hold === 'bud' || at > 0.46 || this.bloom > 0.5)
      this.bloom = Math.min(1, this.bloom + step / 4.4);
    const { uBloom, uDrain } = this.u;
    if (this.lamp === 'off') this.bloom = at > 0.8 ? 1 : 0;
    const run = smooth(0.56, 1, this.bloom);
    const gone = smooth(0.84, 1.16, at);
    uBloom.value.z = run ** 1.4 * shot.h * 2.3 - 12;
    uBloom.value.w = run > 0 && gone < 1 && !input.reduced ? 1 : 0;
    uDrain.value = shot.y + shot.h * (0.62 - gone * 1.75);
    if (at < -0.2) return grown;
    const { bloom } = this;
    return at < 0.8 ? Math.min(grown, 146) + 13.5 * bloom : grown - 13.5 * (1 - bloom);
  }

  private sky = { x: 0, y: 0, h: 10, flood: 99 };
  /** Whether the dark wash is what lies behind this height of the window, in CSS pixels from its top. */
  washed(top: number): boolean {
    const { y, h, flood } = this.sky;
    const at = y + h * (0.5 - top / this.canvas.clientHeight);
    return at < GROUND - 0.4 && at > flood + 1.2;
  }

  /** What the running colour does to a piece of the screen: leaves it alone, covers it, or cuts through it. */
  stained(room: { l: number; r: number; t: number; b: number }): 'dry' | 'wet' | 'edge' {
    const { uBloom, uDrain } = this.u;
    if (!uBloom.value.w) return 'dry';
    const { x, y, h } = this.sky;
    const unit = h / this.canvas.clientHeight;
    const up = (px: number): number => y + h * 0.5 - px * unit;
    // on its way in it is quick: the words turn as it passes the middle of them
    const across = x + ((room.l + room.r) / 2 - this.canvas.clientWidth / 2) * unit;
    const down = up((room.t + room.b) / 2);
    const way = Math.hypot(across - uBloom.value.x, (down - uBloom.value.y) * 1.12);
    if (uBloom.value.z < way) return 'dry';
    // on its way out it goes as fast as the hand that scrolls, and may stop anywhere
    if (up(room.b) > uDrain.value + 14) return 'dry';
    return up(room.t) < uDrain.value ? 'wet' : 'edge';
  }

  /** Clears room for the words, and lets the old room fill up before it opens a new one. */
  private hush(step: number, scale: number, { words, reduced }: Input): void {
    const { uQuiet, uHush } = this.u;
    const next = this.next.set(
      words.x * scale,
      this.u.uRes.value.y - words.y * scale,
      words.w * scale,
      words.h * scale,
    );
    if (uHush.value < 0.02 || reduced) uQuiet.value.copy(next);
    // in the same column the room only changes its height, elsewhere it closes first
    const same = words.on && Math.abs(uQuiet.value.x - next.x) < 6 * scale;
    if (same) uQuiet.value.lerp(next, 1 - Math.exp(-step * 14));
    const to = same ? 1 : 0;
    uHush.value = reduced ? to : uHush.value + (to - uHush.value) * (1 - Math.exp(-step * 18));
  }

  private lift(): number {
    const { t } = this.drop;
    if (t >= 1) return 0;
    // a fall, one knock, and rest
    const land = 0.62;
    if (t < land) return 3.4 * (1 - (t / land) ** 2);
    const b = (t - land) / (1 - land);
    return 0.34 * 4 * b * (1 - b) * (1 - b * 0.4);
  }

  private seeds(step: number, grown: number, input: Input): Object3D[] {
    const { velocity } = this.spin;
    if (grown > 176 && this.drawing) {
      const { head, rest } = this.drawing.marks;
      const size = this.seed.reach * GROWN;
      // out of the open capsule one after another, down in a curve, one short roll, and there they stay
      return this.falling.filter((o, i) => {
        const t = (grown - 177.8 - i * 0.55) / 3.4;
        if (t <= 0) return false;
        const [dx, dy, turn] = LANDING[i] ?? LANDING[0];
        const [x, y] = [rest[0] + dx * size, rest[1] + dy * size];
        const fall = Math.min(1, t / 0.8);
        const roll = (1 - Math.min(1, t)) ** 2;
        const top = head[1] + 13;
        o.position.set(
          head[0] + (x - head[0]) * fall - roll * size * 0.6 * Math.sign(x - head[0]),
          top + (y - top) * fall * fall,
          size * (0.62 + 1.6 * fall * (1 - fall)),
        );
        TURNED.setFromAxisAngle(TUMBLE, roll * 9 + turn);
        o.quaternion.copy(this.rest).premultiply(TURNED);
        o.scale.setScalar(size * Math.min(1, t * 6));
        return true;
      });
    }
    if (this.drop.t < 1) {
      this.drop.t = input.reduced ? 1 : Math.min(1, this.drop.t + step / 1.5);
      // it tumbles on the way down and comes to rest on its flat side
      const left = Math.max(0, 1 - this.drop.t / 0.8) ** 1.6 * this.drop.turn;
      this.tumble.setFromAxisAngle(AXIS, left);
      this.hero.quaternion.copy(this.rest).premultiply(this.tumble);
    }
    if (!this.spin.held && velocity.lengthSq() > 1e-5) {
      this.rotate(velocity.x * step, velocity.y * step);
      velocity.multiplyScalar(Math.exp(-step * 2.6));
    }
    if (this.away > 0) this.away = Math.min(1, this.away + step / 0.32);
    const out = this.away ** 2 * this.seed.reach * 6;
    this.hero.position.set(
      out + this.shake,
      out * 0.35,
      this.seed.reach * 0.62 + this.lift() * this.seed.reach * 1.1,
    );
    return [this.hero];
  }

  private near(shot: { x: number; y: number; h: number }, seeds: readonly Object3D[]): boolean {
    const w = (shot.h * this.canvas.width) / this.canvas.height;
    const m = this.seed.reach * 2;
    return seeds.some(
      (s) =>
        Math.abs(s.position.x - shot.x) < Math.hypot(w, shot.h) / 2 + m &&
        Math.abs(s.position.y - shot.y) < Math.hypot(w, shot.h) / 2 + m,
    );
  }

  /**
   * Trades sharpness for time, in its own buffer and slowly enough not to be noticed. It looks at the
   * worst tenth of the last ninety frames, moves at most once in two seconds, and comes back at rest.
   * A card that is plainly too slow is not made to wait for that.
   */
  private slow = 0;
  /** One refresh of this screen, seconds: sixty frames are the best a sixty hertz screen can do. */
  private tick = 1 / 60;
  private soften(step: number, dt: number, input: Input): void {
    const { share } = this;
    share.since += step;
    this.costs[this.frames++ % 90] = dt;
    this.slow += (Math.min(dt, 0.05) - this.slow) * 0.08;
    this.tick = Math.min(this.tick * 1.002, Math.max(dt, 0.004));
    const { tick } = this;
    // a pen line has to stay a pen line: never below one and a quarter pixels to a point of the page
    const least = Math.max(0.6, Math.min(1, 1.25 / this.renderer.getPixelRatio()));
    const act = Math.floor(this.time);
    if (act !== share.act) Object.assign(share, { act, most: 1 });
    const lower = (by: number): void => {
      // what was too much for this scene is not tried again in it, or the sharpness would pump
      share.goal = share.most = Math.max(least, share.goal - by);
      share.since = 0;
    };
    if (
      share.goal > least &&
      share.since > 0.7 &&
      this.frames > 20 &&
      this.slow > Math.max(0.0155, tick * 1.25)
    )
      lower(this.slow > 0.027 ? 0.2 : 0.1);
    else if (share.since > 2 && this.frames >= 90) {
      const late = this.costs.toSorted()[80] ?? 0;
      const still = Math.abs(input.time - this.time) < 0.001;
      if (late > Math.max(0.0175, tick * 1.3) && late < 0.2 && share.goal > least) lower(0.1);
      else if (still && late < Math.max(0.0125, tick * 1.15) && share.goal < share.most) {
        share.goal = Math.min(share.most, share.goal + 0.05);
        share.since = 0;
      }
    }
    this.approach(step);
  }
  private approach(step: number): void {
    const { share } = this;
    share.now += (share.goal - share.now) * (1 - Math.exp(-step * 5));
    if (Math.abs(share.goal - share.now) < 0.002) share.now = share.goal;
  }

  dispose(): void {
    this.ink.dispose();
    this.seed.dispose();
    this.fibre.dispose();
    this.crumb.dispose();
    this.small.dispose();
    this.spread.mesh.geometry.dispose();
    this.spread.mesh.material.dispose();
    this.nursery.dispose();
    this.renderer.dispose();
  }
}
