/** Off until asked for. Nothing here is a recording: noise, a few sines, and the way things give way. */

/** The places the sheet goes through, and how loud each of them is while the lens is there. */
type Place = 'vault' | 'soil' | 'air' | 'rain' | 'flower';
type Mix = Partial<Record<Place, number>>;

/** Which places are heard in each act, in the order of the sheet. */
const HEARD: readonly Mix[] = [
  { vault: 1 },
  { vault: 0.35, soil: 0.7 },
  { soil: 1 },
  { soil: 1 },
  { soil: 0.35, air: 0.35 },
  { air: 0.55 },
  { air: 0.8 },
  { air: 1 },
  { air: 0.35, rain: 1 },
  { air: 0.6, flower: 1 },
  { air: 0.45, vault: 0.4 },
  { vault: 1 },
];
/** The room every page but the sheet is in, and the end of the sheet too. */
export const VAULT = HEARD.length - 1;

export class Score {
  private readonly out: GainNode;
  private readonly beds: Record<Place, GainNode>;
  private readonly pen: GainNode;
  private readonly noise: AudioBuffer;

  constructor(
    private readonly c: BaseAudioContext,
    level: number,
  ) {
    // everything goes through one ceiling, so ten things at once are no louder than three
    const ceiling = c.createDynamicsCompressor();
    ceiling.threshold.value = -20;
    ceiling.knee.value = 8;
    ceiling.ratio.value = 14;
    ceiling.attack.value = 0.003;
    ceiling.release.value = 0.16;
    const last = c.createGain();
    last.gain.value = 0.58;
    ceiling.connect(last).connect(c.destination);
    this.out = c.createGain();
    this.out.gain.value = level;
    this.out.connect(ceiling);

    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // the loop has to close on itself, or it knocks once in four seconds
    const seam = Math.round(c.sampleRate * 0.05);
    for (let i = 0; i < seam; i++) {
      const k = i / seam;
      const j = data.length - seam + i;
      data[j] = (data[j] ?? 0) * Math.cos(k * 1.5708) + (data[i] ?? 0) * Math.sin(k * 1.5708);
    }

    const bed = (): GainNode => {
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(this.out);
      return g;
    };
    this.beds = { vault: bed(), soil: bed(), air: bed(), rain: bed(), flower: bed() };
    const { vault, soil, air, rain, flower } = this.beds;

    // a cold room in winter: a compressor two walls away, and air that has nowhere to go
    this.hiss('lowpass', 118, 0.7, 0.34, vault, 0.07, 0.25);
    this.hiss('bandpass', 410, 0.8, 0.018, vault, 0.05, 0.4);
    this.hum(50, 0.05, vault, 0.11);
    this.hum(100.3, 0.018, vault, 0.07);
    this.hum(151.1, 0.006, vault, 0.05);
    // under the ground: only the lowest part of the world comes through
    this.hiss('lowpass', 210, 0.6, 0.3, soil, 0.06, 0.35);
    this.hiss('bandpass', 86, 1.4, 0.36, soil, 0.09, 0.4);
    // over the ground: wind that has come through a field
    this.hiss('bandpass', 520, 0.5, 0.075, air, 0.09, 0.75);
    this.hiss('bandpass', 2300, 0.6, 0.012, air, 0.13, 0.8);
    // rain on leaves, further away than the drops that are heard one by one
    this.hiss('highpass', 2600, 0.4, 0.018, rain, 0.17, 0.3);
    this.hiss('bandpass', 900, 0.5, 0.04, rain, 0.11, 0.35);
    // the one thing in tune on the whole sheet, heard while the colour is there
    for (const [f, v] of [
      [98, 0.05],
      [146.8, 0.045],
      [220, 0.03],
      [246.9, 0.016],
      [329.6, 0.012],
      [440.6, 0.007],
    ] as const)
      this.hum(f, v, flower, 0.09 + (f % 7) * 0.011);

    this.pen = c.createGain();
    this.pen.gain.value = 0;
    this.pen.connect(this.out);
    this.hiss('bandpass', 3300, 1.1, 1, this.pen, 3.1, 0.4);
  }

  /** Noise through one filter that breathes slowly. */
  private hiss(
    type: BiquadFilterType,
    frequency: number,
    q: number,
    level: number,
    to: AudioNode,
    rate: number,
    depth: number,
  ): void {
    const { c } = this;
    const source = c.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = c.createGain();
    gain.gain.value = level * (1 - depth / 2);
    const slow = c.createOscillator();
    slow.frequency.value = rate;
    const by = c.createGain();
    by.gain.value = (level * depth) / 2;
    slow.connect(by).connect(gain.gain);
    slow.start();
    source.connect(filter).connect(gain).connect(to);
    source.start(0, Math.random() * 3);
  }
  private hum(frequency: number, level: number, to: AudioNode, rate: number): void {
    const { c } = this;
    const o = c.createOscillator();
    o.frequency.value = frequency;
    const g = c.createGain();
    g.gain.value = level * 0.8;
    const slow = c.createOscillator();
    slow.frequency.value = rate;
    const by = c.createGain();
    by.gain.value = level * 0.2;
    slow.connect(by).connect(g.gain);
    slow.start();
    o.connect(g).connect(to);
    o.start();
  }

  /** Never the same twice: a tenth up or down. */
  private about(v: number, by = 0.1): number {
    return v * (1 + (Math.random() * 2 - 1) * by);
  }
  /** One short piece of filtered noise. It always begins and ends in silence. */
  private grain(
    at: number,
    frequency: number,
    q: number,
    level: number,
    length: number,
    attack = 0.002,
    glide = 1,
    type: BiquadFilterType = 'bandpass',
  ): void {
    const { c } = this;
    const source = c.createBufferSource();
    source.buffer = this.noise;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    const f = this.about(frequency, 0.07);
    filter.frequency.setValueAtTime(f, at);
    if (glide !== 1) filter.frequency.exponentialRampToValueAtTime(f * glide, at + length);
    const g = c.createGain();
    const top = this.about(level);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(top, at + attack);
    g.gain.setTargetAtTime(0, at + attack, (length - attack) / 5);
    g.gain.linearRampToValueAtTime(0, at + length + 0.03);
    source.connect(filter).connect(g).connect(this.out);
    source.start(at, Math.random() * 3);
    source.stop(at + length + 0.05);
  }
  /** Something that rings: steel, glass, water. */
  private ring(at: number, frequency: number, level: number, length: number, glide = 1): void {
    const { c } = this;
    const o = c.createOscillator();
    const g = c.createGain();
    const f = this.about(frequency, 0.05);
    o.frequency.setValueAtTime(f, at);
    if (glide !== 1)
      o.frequency.exponentialRampToValueAtTime(f * glide, at + Math.min(0.08, length));
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(this.about(level), at + 0.002);
    g.gain.setTargetAtTime(0, at + 0.002, length / 5);
    g.gain.linearRampToValueAtTime(0, at + length + 0.03);
    o.connect(g).connect(this.out);
    o.start(at);
    o.stop(at + length + 0.05);
  }

  volume(level: number, at: number, slow = 0.09): void {
    this.out.gain.setTargetAtTime(level, at, slow);
  }
  /** `time` counts acts, `colour` is how much of the flower is open. */
  place(time: number, colour: number, at: number): void {
    const i = Math.min(HEARD.length - 1, Math.max(0, Math.floor(time)));
    const k = Math.min(1, Math.max(0, (time - i - 0.75) * 4));
    for (const name of Object.keys(this.beds) as Place[]) {
      const a = HEARD[i]?.[name] ?? 0;
      const b = HEARD[i + 1]?.[name] ?? a;
      const v = (a + (b - a) * k) * (name === 'flower' ? colour : 1);
      this.beds[name].gain.setTargetAtTime(v, at, 0.35);
    }
  }
  write(speed: number, at: number): void {
    this.pen.gain.setTargetAtTime(Math.min(0.1, speed * 0.1) * this.about(0.8, 0.3), at, 0.03);
  }

  /** Meltwater: a drop falls into a drop. */
  drip(at: number, level = 1): void {
    this.ring(at, 640, 0.07 * level, 0.13, 2.1);
    this.ring(at + 0.055, 1180, 0.03 * level, 0.09, 1.5);
  }
  /** A crumb of soil is pushed aside. */
  crumb(at: number): void {
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++)
      this.grain(at + i * this.about(0.028, 0.6), 640 + Math.random() * 900, 2.4, 0.13, 0.035);
  }
  /** Fibres of a stem that is straightening: it sticks, and slips, and sticks. */
  creak(at: number): void {
    let t = at;
    const n = 9 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      this.grain(t, 560 + 460 * k, 13, 0.34 * Math.sin(Math.PI * (k * 0.9 + 0.08)), 0.03);
      this.grain(t, 1700 + 500 * k, 9, 0.08 * Math.sin(Math.PI * k), 0.02);
      t += this.about(0.052 - 0.03 * Math.sin(Math.PI * k), 0.22);
    }
  }
  patter(at: number): void {
    this.grain(at, 2100 + Math.random() * 2600, 3.5, 0.05 + Math.random() * 0.05, 0.03);
  }
  /** Steel runners, then the stop at the end of them. */
  drawer(at: number, open: boolean): void {
    const way = open ? 0.62 : 0.4;
    this.grain(at, open ? 700 : 1050, 0.7, 0.17, way, 0.05, open ? 1.6 : 0.6);
    this.grain(at, 180, 1.2, 0.2, way, 0.06);
    this.grain(at + way, 140, 1.8, 0.95, 0.16);
    this.ring(at + way, 311, 0.09, 0.32);
    this.ring(at + way, 838, 0.045, 0.22);
    this.ring(at + way + 0.045, 1240, 0.02, 0.12);
  }
  /** A gummed label lets go of the sheet, from one corner to the other. */
  peel(at: number): void {
    for (let i = 0; i < 12; i++)
      this.grain(at + i * 0.021, 2600 + i * 190, 1.6, 0.05 + 0.006 * i, 0.03);
    this.grain(at + 0.27, 760, 0.8, 0.13, 0.16, 0.02, 0.5);
  }
  /** A seal pressed into warm wax. */
  stamp(at: number): void {
    this.grain(at, 175, 1.6, 0.7, 0.11);
    this.grain(at + 0.012, 1300, 2, 0.07, 0.05);
  }
  /** The coat of a dry seed giving way: two ticks and a tear. */
  crack(at: number): void {
    this.grain(at, 2900, 6, 0.5, 0.04);
    this.grain(at + 0.075, 1700, 5, 0.6, 0.06);
    for (let i = 0; i < 7; i++)
      this.grain(at + 0.12 + i * this.about(0.024, 0.4), 900 + i * 130, 7, 0.24 - i * 0.02, 0.04);
  }
  /** Cold wax breaks when it is pressed too soon. */
  refuse(at: number): void {
    this.grain(at, 2300, 5, 0.3, 0.035);
    this.grain(at + 0.05, 1500, 4, 0.34, 0.05);
    this.grain(at + 0.05, 210, 2, 0.4, 0.09);
  }
  /** Five petals coming away from each other, one after another. */
  petals(at: number): void {
    for (let i = 0; i < 5; i++)
      this.grain(
        at + i * this.about(0.46, 0.08),
        900 + i * 210,
        0.9,
        0.07 + i * 0.01,
        0.36,
        0.1,
        1.5,
      );
  }
  /** The drawer is home, and the frost on it rings a little. */
  done(at: number): void {
    this.stamp(at);
    for (const [f, d] of [
      [1568, 0.09],
      [2093, 0.17],
      [2637, 0.24],
    ] as const)
      this.ring(at + d, f, 0.022, 0.5);
  }
  tap(at: number): void {
    this.grain(at, 2300, 3, 0.36, 0.05);
    this.grain(at, 320, 2, 0.5, 0.09);
  }
}

type Event = Exclude<
  { [K in keyof Score]: Score[K] extends (at: number) => void ? K : never }[keyof Score],
  undefined
>;

/** Holds the score and the visitor's choice. Costs nothing until the button is pressed for the first time. */
export class Sound {
  on = false;
  private context: AudioContext | undefined;
  private score: Score | undefined;
  private time = VAULT;
  private colour = 0;
  private odds = 0;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) this.quiet();
      else if (this.on) this.loud();
    });
  }

  toggle(on: boolean): void {
    this.on = on;
    if (on) this.loud();
    else this.quiet();
  }
  private loud(): void {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.score = new Score(this.context, 0);
    }
    void this.context.resume();
    this.score?.volume(1, this.context.currentTime);
    this.score?.place(this.time, this.colour, this.context.currentTime);
    clearInterval(this.odds);
    this.odds = window.setInterval(() => this.chance(), 180);
  }
  /** The page is being left: down to nothing before the next one is asked for. */
  leave(): void {
    if (this.context) this.score?.volume(0, this.context.currentTime, 0.02);
  }
  private quiet(): void {
    const { context } = this;
    if (!context) return;
    clearInterval(this.odds);
    this.score?.volume(0, context.currentTime, 0.06);
    setTimeout(() => {
      if (!this.on || document.hidden) void context.suspend();
    }, 420);
  }

  /** The small things that happen by themselves, more or less often, depending on where the lens is. */
  private chance(): void {
    const { context, score } = this;
    if (!context || !score) return;
    const at = context.currentTime + 0.02 + Math.random() * 0.15;
    const mix = HEARD[Math.floor(this.time)] ?? {};
    const luck = (perSecond: number): boolean => Math.random() < perSecond * 0.18;
    if (mix.vault && luck(0.14 * mix.vault)) score.drip(at, 0.7);
    if (mix.soil && luck(0.42 * mix.soil)) score.drip(at, 0.9);
    if (mix.soil && luck(0.3 * mix.soil)) score.crumb(at);
    if (mix.rain) for (let i = 0; i < 3; i++) if (luck(4)) score.patter(at + Math.random() * 0.15);
  }

  /** Where the lens is, how open the flower is, and how fast the pen runs. Called every frame. */
  follow(time: number, colour: number, pen: number): void {
    const before = this.time;
    this.time = time;
    const { context, score } = this;
    if (!context || !score || !this.on) return;
    const at = context.currentTime;
    if (Math.abs(time - before) > 1e-4 || colour !== this.colour) score.place(time, colour, at);
    this.colour = colour;
    score.write(pen, at);
    // the shoot straightens once on the way up, and the leaf once when it opens
    for (const when of [4.35, 5.2, 6.2]) if (before < when && time >= when) score.creak(at);
    if (before < 1.55 && time >= 1.55) score.crumb(at);
  }

  play(name: Event): void {
    if (this.on && this.context && this.score) this.score[name](this.context.currentTime + 0.002);
  }
  drawer(open: boolean): void {
    if (this.on && this.context) this.score?.drawer(this.context.currentTime + 0.002, open);
  }
}
