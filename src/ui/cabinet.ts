import type { SeedName } from '../content/accessions';
import keep from '../content/keep.json';
import { all, calm, file, one } from './dom';

/** Seconds a full pull or push takes. */
const WAY = 0.92;
/** Where in that time the runners meet the stop. */
const STOP = 0.74;

/** Steel on runners: it has to be got going, it coasts, it meets the stop, gives back a little and is still. */
function slide(u: number): number {
  if (u >= 1) return 1;
  if (u < STOP) {
    const x = u / STOP;
    return x * x * (2.1 - 1.1 * x);
  }
  const x = (u - STOP) / (1 - STOP);
  return 1 - 0.016 * Math.sin(Math.PI * Math.min(1, x * 1.7)) * (1 - x);
}

/**
 * One drawer of the vault wall. The pictures were taken square to the wall, so on its way in the front only
 * gets smaller towards the horizon, and the tray follows one matrix: both are moved by the compositor alone.
 */
export class Cabinet {
  private readonly box: HTMLElement;
  private readonly wall: HTMLElement;
  private readonly card: HTMLElement;
  /** 0 is pulled out, 1 is home in the wall. */
  private at = 1;
  private to = 1;
  private runs: Animation[] = [];
  private from = 1;
  private filled = '';
  private pictures: Promise<unknown> | undefined;

  constructor(from: ParentNode = document) {
    this.box = one('.cabinet', from);
    this.wall = one('.wall', this.box);
    this.card = one('b', this.box);
    this.put(1);
    void document.fonts.load('italic 20px Flora', 'Аa').then(() => this.fit());
    // the matrix is written in pixels of this wall
    new ResizeObserver(() => {
      if (!this.runs.length) this.pose(this.at);
    }).observe(this.wall);
  }

  /** Asks for the pictures. Nothing is shown before it can be drawn in one frame. */
  near(seed: SeedName): void {
    this.pictures ??= Promise.all(
      all('[data-pic]', this.box).map((e) => this.print(e, e.dataset.pic)),
    );
    if (seed === this.filled) return;
    this.filled = seed;
    void this.print(one('.tray em', this.box), `tray-${seed}`);
  }
  private async print(e: HTMLElement, name = ''): Promise<void> {
    const small = innerWidth <= 760 && !/front|lamp/.test(name) ? '-s' : '';
    const picture = new Image();
    picture.src = file(`img/keep-${name}${small}.webp`);
    await picture.decode().catch(() => undefined);
    e.style.backgroundImage = `url("${picture.src}")`;
  }

  /** The name is written as large as the card allows. Its own width is taken from the font, not guessed. */
  private fit(): void {
    const pen = document.createElement('canvas').getContext('2d');
    if (!pen) return;
    pen.font = 'italic 100px Flora, serif';
    const wide = pen.measureText(this.card.textContent).width / 100;
    this.card.style.setProperty('--wide', Math.max(1, wide).toFixed(3));
  }

  name(text: string): void {
    const name = text.trim();
    this.card.textContent = name || (this.card.dataset.nobody ?? '');
    this.fit();
    this.box.classList.toggle('named', Boolean(name));
  }

  /** Wax on the front: this drawer has a keeper. */
  seal(on: boolean): void {
    this.box.classList.toggle('waxed', on);
    this.light(on);
  }

  /** A drawer that is home and has a name on it is looked at: the lens goes nearer and a beam finds the label. */
  private light(on: boolean): void {
    const { classList } = this.box;
    classList.toggle('lit', on && classList.contains('closed') && classList.contains('named'));
  }

  /** Pulls the drawer out or pushes it home from wherever it is now. Resolves when it has stopped. */
  async shut(on: boolean): Promise<void> {
    const to = on ? 1 : 0;
    this.box.classList.toggle('closed', on);
    this.box.classList.toggle('out', !on);
    this.light(on);
    if (to === this.to) return;
    await this.pictures;
    this.from = this.now();
    this.to = to;
    for (const a of this.runs) a.cancel();
    this.runs = [];
    if (calm.matches) {
      this.at = to;
      this.pose(to);
      return;
    }
    const way = Math.abs(to - this.from);
    const steps = Array.from({ length: 27 }, (_, i) => this.look(this.place(i / 26)));
    const time = { duration: Math.max(260, WAY * 1000 * Math.sqrt(way)), easing: 'linear' };
    this.runs = this.parts().map((e, k) =>
      e.animate(
        steps.map((s) => s[k] ?? {}),
        time,
      ),
    );
    this.pose(to);
    const mine = this.runs;
    await Promise.allSettled(mine.map((a) => a.finished));
    if (mine !== this.runs) return;
    this.runs = [];
    this.at = to;
  }
  /** Puts it somewhere without anybody seeing it move. */
  put(at: number): void {
    for (const a of this.runs) a.cancel();
    this.runs = [];
    this.at = this.to = at;
    this.box.classList.toggle('closed', at === 1);
    this.box.classList.toggle('out', at === 0);
    this.light(false);
    this.pose(at);
  }

  private place(u: number): number {
    return this.from + (this.to - this.from) * slide(u);
  }
  private now(): number {
    const u = this.runs[0]?.effect?.getComputedTiming().progress;
    return typeof u === 'number' ? this.place(u) : this.at;
  }
  private parts(): HTMLElement[] {
    return ['.tray', '.front', '.cast', '.slot u'].map((s) => one(s, this.box));
  }
  private look(at: number): Keyframe[] {
    const far = keep.pull * at;
    const bend = far / (keep.plane * keep.f * (this.wall.offsetWidth || 1));
    return [
      { transform: `matrix3d(1,0,0,0,0,1,0,${bend.toFixed(9)},0,0,1,0,0,0,0,1)` },
      { transform: `scale(${(keep.near / (keep.near + far)).toFixed(5)})` },
      { opacity: String(1 - at) },
      { opacity: String(Math.min(1, at * 1.3)) },
    ];
  }
  private pose(at: number): void {
    const look = this.look(at);
    this.parts().forEach((e, i) => Object.assign(e.style, look[i]));
  }
}

/** Marks a field as wrong, or clears it. The message sits next to the field it is about. */
export function complain(form: HTMLFormElement, id: string, text: string): void {
  const line = form.querySelector(`#${id}-error`);
  const input = form.querySelector(`#${id}`);
  if (line) line.textContent = text;
  // the wax on the button splits too, so the answer is where the hand still is
  form.classList.toggle('cracked', Boolean(text));
  if (text) input?.setAttribute('aria-invalid', 'true');
  else input?.removeAttribute('aria-invalid');
}
/** The language has changed under a fault that was already written. */
export function retell(form: HTMLFormElement): void {
  const errors = JSON.parse(form.dataset.errors ?? '{}') as Record<string, string>;
  for (const e of all('.error:not(:empty)', form))
    e.textContent = errors[e.id.replace(/-error$/, '')] ?? '';
}
export const clear = (form: HTMLFormElement): void => {
  form.classList.remove('cracked');
  for (const e of all('.error', form)) e.textContent = '';
  for (const e of all('[aria-invalid]', form)) e.removeAttribute('aria-invalid');
};
