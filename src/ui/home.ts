import { ACCESSIONS, type Accession } from '../content/accessions';
import { numeral } from '../drawing/numerals';
import type { Input, Stage } from '../gl/stage';
import { dateOf } from '../state/days';
import { choose, current, firstDay, inkedDay } from '../state/sheet';
import { read, write } from '../state/store';
import { Cabinet } from './cabinet';
import { all, calm, one, put, root, words } from './dom';

interface Room {
  l: number;
  t: number;
  r: number;
  b: number;
  /** Written in chalk, so it needs the dark wash behind it. */
  chalk: boolean;
}

/** Whether dark words stand better than white ones on a sheet full of this colour. */
const bright = (hex: string): boolean => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
    (i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2,
  );
  return 0.21 * r + 0.72 * g + 0.07 * b > 0.24;
};

/** The sheet itself: ties scroll, hand and calendar to the drawing. */
export class Home {
  private readonly canvas = one<HTMLCanvasElement>('canvas.sheet');
  private readonly acts = all('.act');
  private readonly heat = one('.heat');
  private readonly blossom = one('.act-flower');
  private walk = 0;
  private degrees = -18;
  private awake = false;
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
  private rooms: Room[] = [];
  private seen = 0;
  /** How far the last scroll event moved the page. */
  private pace = 0;
  private readonly input: Input = {
    time: 0,
    inked: inkedDay(this.plant),
    hand: { x: 0, y: 0, speed: 0, on: false },
    words: { x: 0, y: 0, w: 0, h: 0, on: false },
    hold: undefined,
    reduced: calm.matches,
  };

  private readonly cabinet = new Cabinet();

  constructor(
    private readonly sound: {
      scratch(speed: number): void;
      knock(open: boolean): void;
      tap(): void;
      crack(): void;
      open(): void;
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
    this.bud();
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
    this.rooms = this.acts.map((a) => this.room(a));
    this.clear(this.shown);
    this.scroll();
  }

  /** Where the words of an act stand once they are pinned. Read here, so scrolling never has to ask the page. */
  private room(act: HTMLElement): Room {
    let [l, t, r, b] = [Infinity, Infinity, 0, 0];
    const say = one('.say', act);
    const from = say.getBoundingClientRect();
    for (const e of all('.say > *', act)) {
      const q = e.getBoundingClientRect();
      if (!q.width) continue;
      l = Math.min(l, q.left);
      t = Math.min(t, q.top - from.top);
      r = Math.max(r, q.right);
      b = Math.max(b, q.bottom - from.top);
    }
    // on a phone the words own the whole lower part of the sheet
    if (this.screen.w < 760) [l, r] = [-40, this.screen.w + 40];
    const chalk = getComputedStyle(act).getPropertyValue('--on-wash').trim() === '1';
    return { l, t, r, b, chalk };
  }

  private scroll(): void {
    const y = scrollY + this.screen.h * 0.5;
    this.covered = scrollY >= this.wall;
    const { classList } = document.documentElement;
    classList.toggle('steel', scrollY > this.wall - 60);
    // on a phone the bar gets out of the way of the last form, and is back as soon as the page is pulled down
    classList.toggle('parked', scrollY > this.wall + this.screen.h * 0.2 && scrollY >= this.seen);
    this.pace = scrollY - this.seen;
    this.seen = scrollY;
    let i = this.acts.length - 1;
    while (i > 0 && y < (this.tops[i] ?? 0)) i--;
    const local = Math.min(1, (y - (this.tops[i] ?? 0)) / (this.heights[i] ?? 1));
    // the first act starts in the middle of its hold: nothing to arrive from
    this.input.time = i + local;
    this.acts[0]?.classList.toggle('late', i > 0 || local > 0.8);
    this.cue();
    this.wake();
  }

  /**
   * Which words are up. An act has its own part of the scroll, and its words also wait for the ground they
   * are written for: chalk needs the wash behind it, ink needs paper.
   */
  private cue(): void {
    const i = Math.min(this.acts.length - 1, Math.floor(this.input.time));
    const local = this.input.time - i;
    // the last words leave before their line runs into the name at the top
    const till = i === 0 ? 2 : i === this.acts.length - 1 ? 0.78 : 0.9;
    let on = local < till && (i === 0 || local >= 0.1) ? i : -1;
    // the wall of drawers comes up over the sheet: the words are gone before it touches them
    if (this.wall - this.seen < (this.rooms[on]?.b ?? 0) + 24) on = -1;
    if (on !== 1 && i === 1) on = 0;
    if (on > 0 && !this.fits(on)) on = i === 1 && this.fits(0) ? 0 : -1;
    else if (on === 0 && i === 1 && !this.fits(0)) on = -1;
    // the first words are let go as soon as they start to rise over the seed
    const slack = this.screen.h * (this.screen.w < 760 ? 0.03 : 0.25);
    if (on === 0 && this.seen + this.screen.h > (this.heights[0] ?? 0) + slack) on = -1;
    if (on === this.shown) return;
    this.acts.forEach((a, k) => a.classList.toggle('on', k === on));
    // somebody in a hurry gets the number already written
    this.acts[on]?.classList.toggle('swift', Math.abs(this.pace) > this.screen.h * 0.06);
    this.shown = on;
    this.clear(on);
  }
  private fits(act: number): boolean {
    const { stage } = this;
    const room = this.rooms[act];
    if (!stage || !room) return true;
    return stage.washed(room.t - 12) === room.chalk && stage.washed(room.b + 12) === room.chalk;
  }

  /** Tells the drawing where the words of this act stand. */
  private clear(on: number): void {
    const { words } = this.input;
    const room = this.rooms[on];
    words.on = on > 0 && Boolean(room);
    if (!room || on < 1) return;
    const phone = this.screen.w < 760;
    const b = phone ? this.screen.h + 60 : room.b;
    const t = phone ? room.t - 26 : room.t;
    Object.assign(words, {
      x: (room.l + room.r) / 2,
      y: (t + b) / 2,
      w: (room.r - room.l) / 2,
      h: (b - t) / 2,
    });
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

  /** Dragging turns the seed. Held still, it takes the warmth of the hand until the coat splits. */
  private hand(): void {
    const button = one<HTMLButtonElement>('.hand');
    let from: { x: number; y: number; moved: number } | undefined;
    button.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      from = { x: e.clientX, y: e.clientY, moved: 0 };
      button.setPointerCapture(e.pointerId);
      this.point(e);
      this.input.hold = 'seed';
    });
    button.addEventListener('pointermove', (e) => {
      if (!from) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      from = { x: e.clientX, y: e.clientY, moved: from.moved + Math.abs(dx) + Math.abs(dy) };
      if (from.moved > 14) this.input.hold = undefined;
      if (from.moved < 6) return;
      this.stage?.turn(dx, dy);
      this.wake();
    });
    const end = (): void => {
      from = undefined;
      this.input.hold = undefined;
      this.stage?.release();
    };
    button.addEventListener('pointerup', end);
    button.addEventListener('pointercancel', end);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    // a key cannot be warm, so one press is enough
    button.addEventListener('click', (e) => {
      if (e.detail === 0) this.go(1);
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

  /** The bud opens while the hand is over it. A finger has to stay, a mouse only has to be there. */
  private bud(): void {
    const button = one<HTMLButtonElement>('.bud');
    const hold = (on: boolean): void => {
      this.input.hold = on ? 'bud' : undefined;
      this.wake();
    };
    button.addEventListener('pointerdown', () => hold(true));
    button.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') hold(true);
    });
    for (const e of ['pointerup', 'pointerleave', 'pointercancel'])
      button.addEventListener(e, (at) => {
        if (e !== 'pointerup' || (at as PointerEvent).pointerType !== 'mouse') hold(false);
      });
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    button.addEventListener('click', (e) => {
      if (e.detail === 0) hold(true);
    });
    button.addEventListener('blur', () => hold(false));
  }

  /** One slow move down to an act, so that what happens on the way is seen. Any scroll of the visitor's ends it. */
  private go(act: number, seconds = 2.8): void {
    const top = (this.tops[act] ?? 0) + (this.heights[act] ?? 0) * 0.56 - this.screen.h * 0.5;
    cancelAnimationFrame(this.walk);
    if (calm.matches) {
      scrollTo({ top, behavior: 'instant' });
      return;
    }
    const from = scrollY;
    const start = performance.now();
    const stop = new AbortController();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / (seconds * 1000));
      const k = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      scrollTo({ top: from + (top - from) * k, behavior: 'instant' });
      if (t < 1) this.walk = requestAnimationFrame(step);
      else stop.abort();
    };
    for (const e of ['wheel', 'touchmove', 'keydown'])
      addEventListener(
        e,
        () => {
          cancelAnimationFrame(this.walk);
          stop.abort();
        },
        { passive: true, signal: stop.signal },
      );
    this.walk = requestAnimationFrame(step);
  }

  /** What the drawing has just done, told to the page: degrees, the crack, the colour under the words. */
  private follow(stage: Stage): void {
    this.cue();
    const degrees = Math.round(-18 + 38 * stage.warm);
    if (degrees !== this.degrees) {
      this.degrees = degrees;
      this.heat.textContent = `${degrees < 0 ? '\u2212' : '+'}${Math.abs(degrees)} °C`;
    }
    const awake = stage.warm >= 1;
    if (awake && !this.awake) {
      this.input.hold = undefined;
      this.sound.crack();
      navigator.vibrate?.([14, 40, 22]);
      this.go(1);
    }
    this.awake = awake;
    const open = stage.bloom > 0.06;
    if (open !== this.blossom.classList.contains('open')) {
      this.blossom.classList.toggle('open', open);
      if (open) this.sound.open();
    }
    document.documentElement.classList.toggle('flood', stage.flooded);
    document.documentElement.classList.toggle('deep', stage.deep);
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
    document.documentElement.classList.toggle('pale', bright(a.pigment));
    one('.year').innerHTML = `<b class="vh"><i>${a.year}</i></b>${numeral(a.year)}`;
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
    if (this.stage) this.follow(this.stage);
    this.sound.scratch(Math.min(1, Math.abs(this.drawn - before) * 6));
    this.input.hand.speed *= Math.exp(-dt * 7);
    this.running = more && !document.hidden && !this.covered && !this.held;
    if (this.running) requestAnimationFrame(this.tick);
  };
}
