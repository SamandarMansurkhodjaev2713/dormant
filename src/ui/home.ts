import { ACCESSIONS, type Accession } from '../content/accessions';
import { numeral } from '../drawing/numerals';
import type { Input, Stage } from '../gl/stage';
import { dateOf } from '../state/days';
import { choose, current, firstDay, inkedDay } from '../state/sheet';
import { read, write } from '../state/store';
import { Cabinet } from './cabinet';
import { all, calm, one, put, root, words } from './dom';

/** The sheet itself: ties scroll, hand and calendar to the drawing. */
export class Home {
  private readonly canvas = one<HTMLCanvasElement>('canvas.sheet');
  private readonly acts = all('.act');
  private plant = current();
  private stage: Stage | undefined;
  private tops: number[] = [];
  private heights: number[] = [];
  private screen = { w: innerWidth, h: innerHeight };
  private shown = -1;
  private last = 0;
  private drawn = 0;
  private running = false;
  /** The vault wall stands over the whole sheet, or the drawer does: nothing to draw. */
  private covered = false;
  private held = false;
  private wall = Infinity;
  private readonly input: Input = {
    time: 0,
    inked: inkedDay(this.plant),
    hand: { x: 0, y: 0, speed: 0, on: false },
    words: { x: 0, y: 0, w: 0, h: 0, on: false },
    reduced: calm.matches,
  };

  private readonly cabinet = new Cabinet();

  constructor(
    private readonly sound: {
      scratch(speed: number): void;
      knock(open: boolean): void;
      tap(): void;
    },
  ) {
    this.describe();
    this.measure();
    new ResizeObserver(() => {
      this.measure();
      this.stage?.resize();
      this.wake();
    }).observe(document.body);
    addEventListener('scroll', () => this.scroll(), { passive: true });
    addEventListener('pointermove', (e) => this.point(e), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (this.input.hand.on = false));
    document.addEventListener('visibilitychange', () => this.wake());
    calm.addEventListener('change', () => {
      this.input.reduced = calm.matches;
      this.wake();
    });
    this.hand();
    one('.another').addEventListener('click', () => void this.another());
    this.sign();
    this.scroll();
  }

  async open(): Promise<void> {
    const { Stage } = await import('../gl/stage');
    const stage = new Stage(this.canvas, new URL(root(), location.href).href);
    await stage.load(this.plant);
    // one frame drawn while nobody can see it: buffers and shadow shaders go to the card now
    stage.frame(0, this.input);
    this.stage = stage;
    if (!read('seen', false, 'sessionStorage') && !calm.matches && scrollY < 40) this.fall(stage);
    write('seen', true, 'sessionStorage');
    document.documentElement.classList.add('live');
    this.wake();
    setTimeout(() => stage.prepare(this.next()), 2600);
  }
  private next(): Accession {
    const i = ACCESSIONS.findIndex((a) => a.id === this.plant.id);
    return ACCESSIONS[(i + 1) % ACCESSIONS.length] ?? this.plant;
  }

  private fall(stage: Stage): void {
    stage.fall();
    const done = new AbortController();
    const land = (): void => {
      done.abort();
      clearTimeout(knock);
      stage.land();
    };
    const knock = window.setTimeout(() => {
      this.sound.tap();
      done.abort();
    }, 930);
    for (const e of ['pointerdown', 'wheel', 'touchstart', 'keydown'])
      addEventListener(e, land, { passive: true, signal: done.signal });
  }

  private measure(): void {
    this.screen = { w: innerWidth, h: this.canvas.clientHeight || innerHeight };
    this.tops = this.acts.map((a) => a.offsetTop);
    this.heights = this.acts.map((a) => a.offsetHeight);
    this.wall = one('.closing').offsetTop;
    this.scroll();
  }

  private scroll(): void {
    const y = scrollY + this.screen.h * 0.5;
    this.covered = scrollY >= this.wall;
    document.documentElement.classList.toggle('steel', scrollY > this.wall - 60);
    let i = this.acts.length - 1;
    while (i > 0 && y < (this.tops[i] ?? 0)) i--;
    const local = Math.min(1, (y - (this.tops[i] ?? 0)) / (this.heights[i] ?? 1));
    // the first act starts in the middle of its hold: nothing to arrive from
    this.input.time = i + local;
    // the first root is written about once the wash has reached the words
    const from = i === 0 ? 0 : i === 1 ? (this.screen.w < 760 ? 0.36 : 0.45) : 0.1;
    // the last words leave before their line runs into the name at the top
    const till = i === 0 ? 2 : i === this.acts.length - 1 ? 0.78 : 0.9;
    const on = local >= from && local < till ? i : i === 1 && local < 0.24 ? 0 : -1;
    this.acts[0]?.classList.toggle('late', i > 0 || local > 0.8);
    // the page corners sit on the wash for a while
    document.documentElement.classList.toggle(
      'deep',
      (this.input.time > 1.36 && this.input.time < 3) ||
        (this.input.time > 5.98 && this.input.time < 6.98),
    );
    if (on !== this.shown) {
      this.acts.forEach((a, k) => a.classList.toggle('on', k === on));
      this.shown = on;
      this.clear(on);
    }
    this.wake();
  }

  /** Tells the drawing where the words of this act stand. They are pinned, so once is enough. */
  private clear(on: number): void {
    const { words } = this.input;
    words.on = on > 0;
    if (!words.on) return;
    let [l, t, r, b] = [Infinity, Infinity, 0, 0];
    for (const e of this.acts[on]?.querySelectorAll('.say > *') ?? []) {
      const q = e.getBoundingClientRect();
      if (!q.width) continue;
      l = Math.min(l, q.left);
      t = Math.min(t, q.top);
      r = Math.max(r, q.right);
      b = Math.max(b, q.bottom);
    }
    // on a phone the words own the whole lower part of the sheet
    if (this.screen.w < 760) [l, r, b] = [-40, this.screen.w + 40, this.screen.h + 60];
    const y = this.acts[on]?.querySelector('.say')?.getBoundingClientRect().top ?? 0;
    Object.assign(words, { x: (l + r) / 2, y: (t + b) / 2 - y, w: (r - l) / 2, h: (b - t) / 2 });
  }

  private point(e: PointerEvent): void {
    const { hand } = this.input;
    if (e.pointerType === 'mouse' || e.buttons) {
      hand.speed = hand.on ? e.movementX * 60 : 0;
      hand.on = true;
    }
    hand.x = e.clientX;
    hand.y = e.clientY;
    this.wake();
  }

  /** Dragging turns the seed. A click, which is a drag that went nowhere, wakes it. */
  private hand(): void {
    const button = one<HTMLButtonElement>('.hand');
    let from: { x: number; y: number; moved: number } | undefined;
    button.addEventListener('pointerdown', (e) => {
      from = { x: e.clientX, y: e.clientY, moved: 0 };
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener('pointermove', (e) => {
      if (!from) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      from = { x: e.clientX, y: e.clientY, moved: from.moved + Math.abs(dx) + Math.abs(dy) };
      this.stage?.turn(dx, dy);
      this.wake();
    });
    const end = (): void => this.stage?.release();
    button.addEventListener('pointerup', end);
    button.addEventListener('pointercancel', () => {
      from = undefined;
      end();
    });
    button.addEventListener('click', () => {
      const still = (from?.moved ?? 0) < 8;
      from = undefined;
      if (still) this.go(1);
    });
    button.addEventListener('keydown', (e) => {
      const way = {
        ArrowLeft: [-26, 0],
        ArrowRight: [26, 0],
        ArrowUp: [0, -26],
        ArrowDown: [0, 26],
      }[e.key];
      if (!way) return;
      e.preventDefault();
      this.stage?.turn(way[0] ?? 0, way[1] ?? 0);
      this.stage?.release();
      this.wake();
    });
  }

  private go(act: number): void {
    const top = (this.tops[act] ?? 0) + (this.heights[act] ?? 0) * 0.62 - this.screen.h * 0.5;
    scrollTo({ top, behavior: calm.matches ? 'auto' : 'smooth' });
  }

  private async another(): Promise<void> {
    const { stage } = this;
    this.plant = this.next();
    choose(this.plant);
    this.input.inked = inkedDay(this.plant);
    this.describe();
    history.replaceState(history.state, '', location.pathname);
    if (!stage) return;
    stage.prepare(this.plant);
    this.wake();
    if (!calm.matches) await stage.sweep();
    await stage.load(this.plant);
    if (calm.matches) stage.land();
    else this.fall(stage);
    this.wake();
    stage.prepare(this.next());
  }

  /** The last thing on the sheet: a name typed here is on the drawer when it closes. */
  private sign(): void {
    const form = one<HTMLFormElement>('.sign');
    const input = one<HTMLInputElement>('input', form);
    const line = one('.shut-line', form);
    input.value = read('name', '');
    this.cabinet.name(input.value);
    input.addEventListener('input', () => {
      this.cabinet.name(input.value);
      void this.cabinet.shut(false);
      line.textContent = '';
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) {
        input.focus();
        return;
      }
      write('name', name);
      this.sound.knock(false);
      void this.cabinet.shut(true).then(() => {
        line.textContent = put(line.dataset.text ?? '', { name });
        one('.after', form).hidden = false;
      });
    });
  }

  /** Writes the facts of the chosen seed, and the real dates, into the text. */
  describe(): void {
    const w = words();
    const a: Accession = this.plant;
    const facts = w.facts[a.id];
    const fact = (key: string, text: string): void => {
      one(`[data-f=${key}]`).textContent = text;
    };
    fact('latin', a.latin);
    fact('name', facts?.name ?? '');
    fact('place', facts?.place ?? '');
    fact('id', a.id);
    fact('viable', String(a.viable));
    one('.year').innerHTML = `<b class="vh">${a.year}</b>${numeral(a.year)}`;
    const first = firstDay(a);
    const inked = this.input.inked;
    const format = new Intl.DateTimeFormat(w.locale, { day: 'numeric', month: 'long' });
    for (const act of this.acts) {
      const day = Number(act.dataset.day);
      if (!day) continue;
      // a date is never broken over two lines
      const date = format.format(dateOf(first, day)).replaceAll(' ', '\u00a0');
      act.classList.toggle('penned', day > inked);
      const line = act.querySelector('.when');
      if (line)
        line.textContent = put(day === inked ? w.today : day < inked ? w.inked : w.penned, {
          date,
        });
      const told = one('.told', act);
      if (act.id === 'today' && inked > day) told.textContent = w.passed;
      if (told.dataset.text) told.textContent = put(told.dataset.text, { date });
    }
  }

  /** Stops the sheet while the drawer is over it, so the drawer has the whole frame to itself. */
  hold(on: boolean): void {
    this.held = on;
    this.wake();
  }

  private wake(): void {
    if (this.running || !this.stage || document.hidden || this.covered || this.held) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }
  private readonly tick = (now: number): void => {
    const dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const before = this.drawn;
    const more = this.stage?.frame(dt, this.input) ?? false;
    this.drawn = this.stage?.drawn ?? 0;
    this.sound.scratch(Math.min(1, Math.abs(this.drawn - before) * 6));
    this.input.hand.speed *= Math.exp(-dt * 7);
    this.running = more && !document.hidden && !this.covered && !this.held;
    if (this.running) requestAnimationFrame(this.tick);
  };
}
