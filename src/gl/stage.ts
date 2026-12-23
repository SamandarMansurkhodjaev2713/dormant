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
  type IUniform,
  type WebGLRenderTarget,
} from 'three';
import type { Accession } from '../content/accessions';
import type { Drawing } from '../drawing/pen';
import { draw, GROUND } from '../drawing/plant';
import { type Act, moment, stage } from '../motion/acts';
import { Ink } from './ink';
import { background, layFibres } from './paper';
import { loadSeed, SeedView } from './seed';

export interface Input {
  /** Position on the path, counted in acts. */
  time: number;
  /** Day of growth that is already ink. */
  inked: number;
  /** Pointer in CSS pixels, and how fast it moves across, px/s. */
  hand: { x: number; y: number; speed: number; on: boolean };
  /** Where the words are now, CSS pixels: centre and half size. The drawing stays off them. */
  words: { x: number; y: number; w: number; h: number; on: boolean };
  reduced: boolean;
}

const MAX_RATIO = 2;

/** Draws the sheet. Owns every buffer and texture on the page's one canvas. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly fibre: WebGLRenderTarget;
  private readonly ink: Ink;
  private readonly seed: SeedView;
  private readonly hero = new Object3D();
  private readonly falling: Object3D[] = [];
  private readonly spin = { velocity: new Vector3(0, 0, 0), held: false };
  private readonly u = {
    uFibre: { value: null } as IUniform,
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
    uQuiet: { value: new Vector4() },
    uHush: { value: 0 },
  };
  private drawing: Drawing | undefined;
  /** Position on the path that is on screen now. */
  get drawn(): number {
    return this.time;
  }
  private acts: readonly Act[] = [];
  private time = 0;
  private started = false;
  private clock = 0;
  private wind = { now: 0, speed: 0 };
  private push = { now: 0, speed: 0 };
  private drop = { t: 1, turn: 0 };
  private ratio = Math.min(MAX_RATIO, devicePixelRatio);
  private costs: number[] = [];
  private readonly next = new Vector4();
  private readonly phone: boolean;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly root: string,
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
    this.fibre = layFibres(this.renderer, this.phone ? 768 : 1024);
    this.u.uFibre.value = this.fibre.texture;
    const uniforms = this.u as unknown as Record<string, IUniform>;
    this.ink = new Ink(uniforms);
    this.seed = new SeedView(this.renderer, uniforms, this.phone ? 2 : 4);
    this.scene.add(background(uniforms), this.ink.mesh, this.seed.quad);
    for (let i = 0; i < 9; i++) this.falling.push(new Object3D());
    this.resize();
  }

  async load(a: Accession): Promise<void> {
    const seed = await loadSeed(this.root, a.seed, this.phone);
    this.drawing = draw(a);
    this.ink.load(this.drawing);
    this.seed.load(seed);
    this.u.uTop.value = this.drawing.marks.top;
    this.u.uCot.value.set(...this.drawing.marks.cotyledon);
    // raw shaders work in display values, so the pigment is not converted
    this.u.uPigment.value.setStyle(a.pigment, 'srgb-linear');
    this.hero.scale.setScalar(seed.reach);
    this.hero.quaternion.identity();
    this.hero.rotation.set(-1.18, 0.22, 0.1, 'ZXY');
    this.compose();
  }

  /** Lets the seed fall on the sheet from the height of the lens. */
  fall(): void {
    this.drop = { t: 0, turn: 0.9 };
  }

  /** Any touch, key or scroll ends the fall at once. */
  land(): void {
    this.drop.t = 1;
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.u.uRes.value.set(this.canvas.width, this.canvas.height);
    this.seed.resize(this.canvas.width, this.canvas.height);
    this.compose();
  }

  private compose(): void {
    if (this.drawing)
      this.acts = stage(
        this.drawing.marks,
        this.seed.reach,
        this.canvas.clientWidth / this.canvas.clientHeight,
      );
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
    this.time =
      !this.started || input.reduced
        ? input.time
        : this.time + (input.time - this.time) * (1 - Math.exp(-step * 9));
    if (Math.abs(this.time - input.time) < 1e-4) this.time = input.time;
    this.started = true;
    const now = moment(this.acts, input.reduced ? Math.floor(this.time) + 0.79 : this.time);
    const { shot } = now;
    const res = this.u.uRes.value;
    const px = res.y / shot.h;
    const scale = res.y / this.canvas.clientHeight;
    this.u.uView.value.set(shot.x, shot.y, px, shot.roll);
    this.u.uTone.value.setRGB(...now.tone);
    this.u.uFlood.value = now.flood;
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
    lamp.lerp(hand.on ? new Vector2(X, Y) : new Vector2(0, 0), 1 - Math.exp(-step * 5));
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
          focus: reach * (0.98 + 0.1 * Math.sin(this.clock * 0.42)),
          blur: macro * 0.19,
        },
        seeds,
        res,
        lamp,
      );
    }
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
    this.canvas.dataset.px = scale.toFixed(2);
    this.judge(dt);
    return !input.reduced || this.time !== input.time;
  }

  /** Clears room for the words, and lets the old room fill up before it opens a new one. */
  private hush(step: number, scale: number, { words, reduced }: Input): void {
    const { uQuiet, uHush } = this.u;
    const next = this.next.set(
      words.x * scale,
      this.canvas.height - words.y * scale,
      words.w * scale,
      words.h * scale,
    );
    if (uHush.value < 0.02 || reduced) uQuiet.value.copy(next);
    const to =
      words.on && Math.abs(uQuiet.value.y - next.y) + Math.abs(uQuiet.value.x - next.x) < 6 ? 1 : 0;
    uHush.value = reduced ? to : uHush.value + (to - uHush.value) * (1 - Math.exp(-step * 9));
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
      const [hx, hy] = this.drawing.marks.head;
      const size = this.seed.reach * 1.5;
      return this.falling.filter((o, i) => {
        const t = (grown - 178 - i * 0.7) / 5.2;
        if (t <= 0) return false;
        const side = ((i * 37) % 10) / 10 - 0.5;
        o.position.set(hx + side * (6 + t * 22), hy + 13 - t * t * 78, 3);
        o.rotation.set(i * 1.7 + t * 7, i * 2.3 + t * 5, i + t * 3);
        o.scale.setScalar(size * Math.min(1, t * 6));
        return true;
      });
    }
    if (this.drop.t < 1) {
      this.drop.t = input.reduced ? 1 : Math.min(1, this.drop.t + step / 1.5);
      this.rotate(
        -this.drop.turn * step * 2.1 * (1 - this.drop.t),
        this.drop.turn * step * 1.2 * (1 - this.drop.t),
      );
    }
    if (!this.spin.held && velocity.lengthSq() > 1e-5) {
      this.rotate(velocity.x * step, velocity.y * step);
      velocity.multiplyScalar(Math.exp(-step * 2.6));
    }
    this.hero.position.set(0, 0, this.seed.reach * 0.62 + this.lift() * this.seed.reach * 1.1);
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

  /** Lowers the resolution when frames cost too much, and never raises it again in the same visit. */
  private judge(dt: number): void {
    this.costs.push(dt);
    if (this.costs.length < 40) return;
    const sorted = this.costs.sort((a, b) => a - b);
    const typical = sorted[20] ?? 0;
    this.costs = [];
    if (typical > 0.021 && typical < 0.2 && this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio - 0.35);
      this.resize();
    }
  }

  dispose(): void {
    this.ink.dispose();
    this.seed.dispose();
    this.fibre.dispose();
    this.renderer.dispose();
  }
}
