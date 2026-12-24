/** Off until asked for. Everything is made from filtered noise and two tones: a pen, a drop, a compressor, steel. */
export class Sound {
  private context: AudioContext | undefined;
  private out: GainNode | undefined;
  private pen: GainNode | undefined;
  private noise: AudioBuffer | undefined;
  private drip = 0;

  toggle(on: boolean): void {
    if (on && !this.context) this.build();
    if (!this.context || !this.out) return;
    void this.context.resume();
    this.out.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, 0.12);
    clearInterval(this.drip);
    if (on) this.drip = window.setInterval(() => this.drop(), 6400);
  }

  private build(): void {
    const c = new AudioContext();
    this.context = c;
    const out = c.createGain();
    out.gain.value = 0;
    out.connect(c.destination);
    this.out = out;
    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const loop = (
      type: BiquadFilterType,
      frequency: number,
      q: number,
      level: number,
    ): GainNode => {
      const source = c.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = c.createGain();
      gain.gain.value = level;
      source.connect(filter).connect(gain).connect(out);
      source.start();
      return gain;
    };
    loop('lowpass', 110, 0.8, 0.16);
    this.pen = loop('bandpass', 3400, 1.1, 0);
    for (const [f, level] of [
      [50, 0.03],
      [100.4, 0.012],
    ] as const) {
      const hum = c.createOscillator();
      hum.frequency.value = f;
      const gain = c.createGain();
      gain.gain.value = level;
      hum.connect(gain).connect(out);
      hum.start();
    }
  }

  /** How fast the pen is drawing right now, 0 to 1. */
  scratch(speed: number): void {
    if (this.context && this.pen)
      this.pen.gain.setTargetAtTime(
        Math.min(0.12, speed * 0.12) * (0.6 + Math.random() * 0.4),
        this.context.currentTime,
        0.03,
      );
  }

  private burst(frequency: number, q: number, level: number, length: number, delay = 0): void {
    const { context: c, out, noise } = this;
    if (!c || !out || !noise || out.gain.value < 0.01) return;
    const t = c.currentTime + delay;
    const source = c.createBufferSource();
    source.buffer = noise;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = c.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t, Math.random(), length + 0.05);
  }
  /** Steel runners, then the stop at the end of them. */
  knock(open: boolean): void {
    this.burst(open ? 900 : 700, 0.7, 0.12, 0.45);
    this.burst(150, 2, 0.9, 0.22, open ? 0.5 : 0.36);
    this.burst(1900, 9, 0.12, 0.3, open ? 0.5 : 0.36);
  }
  /** The coat of a dry seed giving way: two ticks and a creak. */
  crack(): void {
    this.burst(2900, 6, 0.35, 0.04);
    this.burst(1700, 5, 0.4, 0.06, 0.07);
    this.burst(420, 3, 0.35, 0.16, 0.08);
  }
  /** Five petals coming away from each other, one after another. */
  open(): void {
    for (let i = 0; i < 5; i++) this.burst(1300 + i * 260, 1.2, 0.05 + i * 0.008, 0.34, i * 0.46);
  }
  tap(): void {
    this.burst(2300, 3, 0.3, 0.05);
    this.burst(320, 2, 0.4, 0.09);
  }
  private drop(): void {
    const { context: c, out } = this;
    if (!c || !out || document.hidden || out.gain.value < 0.01) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime;
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(1350, t + 0.07);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.2);
  }
}
