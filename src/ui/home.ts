import { VAULT, type Sound } from '../audio/sound';
import { ACCESSIONS, type Accession } from '../content/accessions';
import { numeral } from '../drawing/numerals';
import { type ActId, farther, ORDER } from '../motion/acts';
import type { Input, Stage } from '../gl/stage';
import { dateOf } from '../state/days';
import { care, choose, current, firstDay, inkedDay } from '../state/sheet';
import { read, write } from '../state/store';
import { Cabinet, clear, complain, retell } from './cabinet';
import { all, calm, file, one, put, words } from './dom';
import type { Place } from './pass';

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

/** How long the lens is waited for, ms, and how short a touch is still a tap. */
const PATIENCE = 10_000;
const TAP = 350;

/** The sheet itself: ties scroll, hand and calendar to the drawing. */
export class Home {
  private readonly canvas = one<HTMLCanvasElement>('canvas.sheet');
  private readonly acts = all('.act');
  private readonly heat = one('.heat');
  private readonly warm = one<HTMLButtonElement>('.warm');
  private readonly blossom = one('.act-flower');
  private readonly shade = one('.shade');
  private dimmed = 0;
  private walk = 0;
  /** Where the page has just put itself, so that a scroll that came from elsewhere is told from its own. */
  private put = 0;
  private degrees = -18;
  private awake = false;
  private plant = current();
  private stage: Stage | undefined;
  private tops: number[] = [];
  private heights: number[] = [];
  private screen = { w: innerWidth, h: innerHeight };
  /** The same question the style sheet asks: is the picture above the words, or beside them? */
  private readonly upright = matchMedia('(max-aspect-ratio: 1/1)');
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
  /** Nobody has scrolled for a moment. */
  private rests = false;
  private stop = 0;
  /** How far the last scroll event moved the page. */
  private pace = 0;
  /** Warms the seed to the end by itself. */
  private begin: () => void = () => undefined;
  private readonly input: Input = {
    time: 0,
    inked: inkedDay(this.plant),
    hand: { x: 0, y: 0, speed: 0, on: false },
    words: { x: 0, y: 0, w: 0, h: 0, on: false },
    hold: undefined,
    led: false,
    reduced: calm.matches,
  };

  private readonly cabinet = new Cabinet();

  constructor(private readonly sound: Sound) {
    this.describe();
    this.measure();
    new ResizeObserver(() => {
      const back = this.place();
      this.measure();
      this.stage?.resize();
      back();
      this.wake();
    }).observe(document.body);
    // the page comes back from the browser's memory after a drawer has been signed on another one
    addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      this.input.inked = inkedDay(this.plant);
      this.describe();
      this.measure();
      this.wake();
    });
    addEventListener('scroll', () => this.scroll(), { passive: true });
    addEventListener('pointermove', (e) => this.point(e), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (this.input.hand.on = false));
    document.addEventListener('visibilitychange', () => this.wake());
    // whatever the page is doing by itself, a hand ends it at once
    for (const e of ['pointerdown', 'wheel', 'touchmove', 'keydown'])
      addEventListener(e, () => this.free(), { capture: true, passive: true });
    calm.addEventListener('change', () => {
      this.input.reduced = calm.matches;
      this.wake();
    });
    this.hand();
    this.bud();
    one('.another').addEventListener('click', () => void this.another(this.next()));
    for (const e of all('.free'))
      e.addEventListener('click', () => {
        // it lies on the first sheet, wherever this was asked
        scrollTo({ top: 0, behavior: 'instant' });
        void this.another(this.next(true));
        one('.another').focus({ preventScroll: true });
      });
    this.sign();
    this.vault();
    // the button was pressed before this script had come
    window.onclick = null;
    if (document.documentElement.classList.contains('warming')) this.begin();
    this.scroll();
  }

  /**
   * The seed lies there as a photograph from the first paint, and the lens takes its place. When the line is so
   * slow that somebody has begun to read, or after ten seconds, the whole sheet is photographs.
   */
  async open(): Promise<void> {
    const late = setTimeout(() => this.swap('flat'), PATIENCE);
    await this.light().catch(() => this.swap('flat'));
    clearTimeout(late);
  }
  /** Drawn live, or photographs: the two are not equally long, and the visitor stays in the same scene. */
  private swap(to: 'live' | 'flat'): void {
    const { classList } = document.documentElement;
    if (classList.contains(to)) return;
    const back = this.place(true);
    classList.remove('live', 'flat');
    classList.add(to);
    this.measure();
    back();
    // nothing will melt on a photograph, but whoever asked for it still gets to see the root
    if (to === 'flat' && this.input.hold === 'seed') {
      this.free();
      classList.remove('warming');
      this.go(1);
    }
  }
  private async light(): Promise<void> {
    const { Stage } = await import('../gl/stage');
    const stage = new Stage(this.canvas, file(''));
    // a laptop that wakes up, or a card with too much to do, can lose the picture at any moment
    this.canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        // without this the browser never gives it back
        e.preventDefault();
        this.stage = undefined;
        stage.dispose();
        this.swap('flat');
      },
      { once: true },
    );
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => void this.light().catch(() => undefined),
      { once: true },
    );
    this.arrange(stage);
    await stage.load(this.plant);
    // one frame drawn while nobody can see it: buffers and shadow shaders go to the card now
    stage.frame(0, this.input);
    this.stage = stage;
    write('seen', true, 'sessionStorage');
    write('lifted', false, 'sessionStorage');
    this.swap('live');
    if (this.input.hold === 'seed') this.begin();
    this.wake();
    setTimeout(() => stage.prepare(this.next()), 2600);
  }
  /** Where the seed lies on the screen, for as long as the first sheet is the one that is seen. */
  seed(): Place | undefined {
    const at = this.stage?.seedAt();
    return at && !this.held ? { ...at, seed: this.plant.seed } : undefined;
  }
  /** The seeds anybody can still take come first, and those of other keepers after them. */
  private next(free = false): Accession {
    const open = ACCESSIONS.filter((a) => a.state === 'free');
    const row = free ? open : [...open, ...ACCESSIONS.filter((a) => a.state !== 'free')];
    const i = row.findIndex((a) => a.id === this.plant.id);
    return row[(i + 1) % row.length] ?? this.plant;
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
      this.sound.play('tap');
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
    if (this.stage) this.arrange(this.stage);
    // the photograph of the seed stands as far away as the lens will
    else this.acts[0]?.style.setProperty('--back', farther(this.below()).toFixed(3));
    this.clear(this.shown);
    this.scroll();
  }
  /** A tablet turned on its side, or a window made taller, still shows the scene it was showing. */
  private place(always = false): () => void {
    const { time } = this.input;
    const { h } = this.screen;
    const from = this.seen;
    const past = from - this.wall;
    return () => {
      if ((!always && Math.abs(this.screen.h - h) < h * 0.04) || from < 8) return;
      const i = Math.min(this.acts.length - 1, Math.floor(time));
      const top =
        past > -h * 0.4
          ? this.wall + (past * this.screen.h) / h
          : (this.tops[i] ?? 0) + (time - i) * (this.heights[i] ?? 0) - this.screen.h * 0.5;
      scrollTo({ top, behavior: 'instant' });
    };
  }
  /** Tells the lens how much of the window the words have taken. */
  private arrange(stage: Stage): void {
    const { w, h } = this.screen;
    const upright = this.upright.matches;
    const over = ['stem', 'today'].map((id) => this.rooms[ORDER.indexOf(id as ActId)]?.b ?? 0);
    stage.arrange({
      wide: w / h,
      upright,
      below: this.below(),
      above: (Math.max(...over) + 34) / h,
    });
  }

  /** Share of an upright window that belongs to the words. */
  private below(): number {
    const { w, h } = this.screen;
    // every phone has the same words at the same size, and its pictures were drawn for that
    return w < 760 ? 330 / h : 1 - Math.min(...this.rooms.slice(1).map((r) => r.t)) / h;
  }

  /** Where the words of an act stand once they are pinned. Read here, so scrolling never has to ask the page. */
  private room(act: HTMLElement): Room {
    let [l, t, r, b] = [Infinity, Infinity, 0, 0];
    const say = one('.say', act);
    const from = say.getBoundingClientRect();
    for (const e of all('.say > :not(.hint)', act)) {
      const q = e.getBoundingClientRect();
      if (!q.width) continue;
      l = Math.min(l, q.left);
      t = Math.min(t, q.top - from.top);
      r = Math.max(r, q.right);
      b = Math.max(b, q.bottom - from.top);
    }
    // on a phone the words own the whole lower part of the sheet
    if (this.upright.matches) [l, r] = [-40, this.screen.w + 40];
    const chalk = getComputedStyle(act).getPropertyValue('--on-wash').trim() === '1';
    return { l, t, r, b, chalk };
  }

  private scroll(): void {
    if (!this.stage && scrollY > this.screen.h * 0.3 && performance.now() > PATIENCE * 0.3)
      this.swap('flat');
    // the scroll bar was dragged, or the page was found by its address: nobody is led any more
    if (this.input.led && Math.abs(scrollY - this.put) > 3) this.free();
    const y = scrollY + this.screen.h * 0.5;
    this.covered = scrollY >= this.wall;
    if (this.covered) this.sound.follow(VAULT, 0, 0);
    const { classList } = document.documentElement;
    classList.toggle('steel', scrollY > this.wall - 60);
    this.pace = scrollY - this.seen;
    if (this.pace) {
      this.rests = false;
      clearTimeout(this.stop);
      this.stop = window.setTimeout(() => {
        this.rests = true;
        this.cue();
      }, 320);
    }
    this.seen = scrollY;
    let i = this.acts.length - 1;
    while (i > 0 && y < (this.tops[i] ?? 0)) i--;
    const local = Math.min(1, (y - (this.tops[i] ?? 0)) / (this.heights[i] ?? 1));
    // the first act starts in the middle of its hold: nothing to arrive from
    this.input.time = i + local;
    this.cue();
    this.wake();
  }

  /**
   * Which words are up. An act has its own part of the scroll, and its words also wait for the ground they
   * are written for: chalk needs the wash behind it, ink needs paper.
   */
  private cue(): void {
    // the label of the seed is out of the way when it sets off, and back if the walk was stopped
    this.acts[0]?.classList.toggle(
      'late',
      (this.awake && this.input.led) || this.seen > this.screen.h * 0.06,
    );
    const i = Math.min(this.acts.length - 1, Math.floor(this.input.time));
    const local = this.input.time - i;
    const till = i === 0 ? 2 : 0.98;
    let on = local < till && (i === 0 || local >= 0.02) ? i : -1;
    // no words while the lamp is out
    if (this.stage && this.stage.dark > 0.3) on = -1;
    // the wall of drawers comes up over the sheet: the words are gone before it touches them
    if (this.wall - this.seen < (this.rooms[on]?.b ?? 0) + 24) on = -1;
    if (on !== 1 && i === 1) on = 0;
    if (on > 0 && !this.fits(on)) on = i === 1 && this.fits(0) ? 0 : -1;
    else if (on === 0 && i === 1 && !this.fits(0)) on = -1;
    // the first words are gone before the sheet carries them up over the seed
    if (on === 0 && this.seen > (this.heights[0] ?? 0) - this.screen.h * 0.04) on = -1;
    // and they are gone at once when the seed sets off by itself
    if (on === 0 && this.input.led) on = -1;
    // the hand has stopped between two scenes: the nearer words that can be read on this ground come up
    if (on < 0 && this.rests && (this.stage?.dark ?? 0) < 0.3)
      on =
        (local < 0.5 ? [i, i - 1] : [i, i + 1]).find(
          (k) =>
            k > 0 &&
            k < this.acts.length &&
            this.wall - this.seen > (this.rooms[k]?.b ?? 0) + 24 &&
            this.fits(k),
        ) ?? -1;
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
    // only the words of the flower can stand on its colour, and nobody's on the edge of it
    const colour = stage.stained(room);
    if (colour === 'edge' || (colour === 'wet' && this.acts[act] !== this.blossom)) return false;
    return stage.washed(room.t - 12) === room.chalk && stage.washed(room.b + 12) === room.chalk;
  }

  /** Tells the drawing where the words of this act stand. It has to be drawn once more for that. */
  private clear(on: number): void {
    this.moved = true;
    this.wake();
    const { words } = this.input;
    const room = this.rooms[on];
    words.on = on > 0 && Boolean(room);
    if (!room || on < 1) return;
    const phone = this.upright.matches;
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

  /**
   * Dragging turns the seed. Held still, it takes the warmth of the hand until the coat splits. Most people
   * only tap it: that is enough too, and so is the button beside the thermometer.
   */
  private hand(): void {
    const button = one<HTMLButtonElement>('.hand');
    let from: { x: number; y: number; moved: number } | undefined;
    let since = 0;
    button.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      since = e.timeStamp;
      from = { x: e.clientX, y: e.clientY, moved: 0 };
      button.setPointerCapture(e.pointerId);
      this.point(e);
      this.input.hold = 'seed';
      // the breath of the hand is on the ice with the next picture, whatever the card is busy with
      button.style.cssText = `--px:${e.offsetX}px;--py:${e.offsetY}px`;
      document.documentElement.classList.add('warming');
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
    const end = (goes: boolean): void => {
      from = undefined;
      if (!goes) this.input.hold = undefined;
      this.stage?.release();
      this.wake();
    };
    button.addEventListener('pointerup', (e) => {
      const tapped = e.timeStamp - since < TAP;
      if (this.awake && tapped && (from?.moved ?? 0) < 6) this.go(1);
      end(tapped || (this.stage?.warm ?? 0) > 0.45);
    });
    button.addEventListener('pointercancel', () => end(false));
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    const whole = (): void => {
      const at = this.stage?.seedAt();
      if (this.stage && !at) return;
      // it has woken already and somebody stopped it on the way: the root is still to be seen
      if (this.awake) {
        this.go(1);
        return;
      }
      if (at) Object.assign(this.input.hand, { x: at.x, y: at.y });
      this.input.hold = 'seed';
      // pressed while the lens was still on its way: the page says it has heard, and begins as soon as it can
      document.documentElement.classList.add('warming');
      this.wake();
    };
    this.begin = whole;
    // a key cannot be warm, so one press is enough
    button.addEventListener('click', (e) => {
      if (e.detail === 0) whole();
    });
    this.warm.addEventListener('click', whole);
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

  /** The bud opens under the hand: a mouse only has to be there, a finger stays or just taps it. */
  private bud(): void {
    const button = one<HTMLButtonElement>('.bud');
    const hold = (on: boolean): void => {
      this.input.hold = on ? 'bud' : undefined;
      this.wake();
    };
    let since = 0;
    let tapped = false;
    button.addEventListener('pointerdown', (e) => {
      since = e.timeStamp;
      tapped = false;
      hold(true);
      // open already, it still gives under the finger and rustles
      this.input.hand.on = true;
      this.input.hand.speed = e.offsetX < button.clientWidth / 2 ? 1500 : -1500;
      if (this.blossom.classList.contains('open')) this.sound.play('petals');
    });
    button.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') hold(true);
    });
    button.addEventListener('pointerup', (e) => {
      tapped = e.pointerType !== 'mouse' && e.timeStamp - since < TAP;
      if (e.pointerType !== 'mouse' && !tapped) hold(false);
    });
    for (const e of ['pointerleave', 'pointercancel'])
      button.addEventListener(e, () => {
        if (!tapped) hold(false);
      });
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    button.addEventListener('click', (e) => {
      if (e.detail === 0) hold(true);
    });
    one('.ask').addEventListener('click', () => hold(true));
    button.addEventListener('blur', () => {
      if (!tapped) hold(false);
    });
  }

  private free(): void {
    cancelAnimationFrame(this.walk);
    this.walk = 0;
    this.input.led = false;
    this.input.hold = undefined;
  }

  /** One short move down to an act. The drawing takes its time after it, so that what happens on the way is seen. */
  private go(act: number, seconds = 0.85): void {
    const { h } = this.screen;
    const there = (this.tops[act] ?? 0) + (this.heights[act] ?? 0) * 0.56 - h * 0.5;
    // the sheet is walked only as far as the eye can follow
    const top = Math.min(there, scrollY + h * 1.45);
    cancelAnimationFrame(this.walk);
    if (calm.matches) {
      scrollTo({ top, behavior: 'instant' });
      return;
    }
    const from = scrollY;
    const start = performance.now();
    this.input.led = true;
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / (seconds * 1000));
      const k = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      this.put = from + (top - from) * k;
      scrollTo({ top: this.put, behavior: 'instant' });
      this.walk = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.walk = requestAnimationFrame(step);
  }

  /**
   * While the first sheet lies still the card has nothing to draw, but the seed is at minus eighteen: cold air
   * rolls off it and its ice catches the lamp. Both are moved by the compositor alone.
   */
  private frost(stage: Stage): void {
    const still = stage.still && !this.input.reduced;
    if (still === this.cold.classList.contains('on')) return;
    this.cold.classList.toggle('on', still);
    const at = still ? stage.seedAt() : undefined;
    if (!at) return;
    this.cold.style.cssText = `left:${at.x - at.reach}px;top:${at.y - at.reach}px;width:${at.reach * 2}px;height:${at.reach * 2}px`;
    for (const b of all('b', this.cold)) b.remove();
    this.cold.append(
      ...stage.glints(26).map(({ x, y }, i) => {
        const b = document.createElement('b');
        b.style.cssText = `left:${x - at.x + at.reach}px;top:${y - at.y + at.reach}px;--n:${i};--s:${0.6 + ((i * 7) % 5) * 0.22}`;
        return b;
      }),
    );
  }
  private readonly cold = one('.cold');

  /** What the drawing has just done, told to the page: degrees, the crack, the colour under the words. */
  private follow(stage: Stage): void {
    // the answer to a touch is on the page before the ice has had time to melt
    document.documentElement.classList.toggle('warming', this.input.hold === 'seed');
    // the drawing has caught up with the page: from here on nobody is led
    if (this.input.led && !this.walk && Math.abs(stage.time - this.input.time) < 0.02)
      this.input.led = false;
    this.cue();
    this.frost(stage);
    const degrees = Math.round(-18 + 38 * stage.warm);
    if (degrees !== this.degrees) {
      this.degrees = degrees;
      one('s', this.heat).textContent = degrees < 0 ? '\u2212' : '';
      one('span', this.heat).textContent = `${degrees < 0 ? '' : '+'}${Math.abs(degrees)} °C`;
      this.warm.style.setProperty('--warm', stage.warm.toFixed(3));
    }
    const awake = stage.warm >= 1;
    if (awake && !this.awake) {
      this.input.hold = undefined;
      this.sound.play('crack');
      navigator.vibrate?.([14, 40, 22]);
      this.go(1);
    }
    if (awake !== this.awake) {
      this.awake = awake;
      this.scroll();
    }
    if (stage.dark !== this.dimmed) {
      this.dimmed = stage.dark;
      this.shade.style.opacity = String(this.dimmed * 0.94);
    }
    const open = stage.bloom > 0.06;
    if (open !== this.blossom.classList.contains('open')) {
      this.blossom.classList.toggle('open', open);
      if (open) this.sound.play('petals');
    }
    const last = this.rooms[this.acts.indexOf(this.blossom)];
    if (last) document.documentElement.classList.toggle('flood', stage.stained(last) === 'wet');
  }

  private async another(to: Accession): Promise<void> {
    const { stage } = this;
    this.plant = to;
    choose(this.plant);
    this.input.inked = inkedDay(this.plant);
    // another drawer, and nobody has closed that one yet
    this.turn(false);
    this.cabinet.put(1);
    this.describe();
    this.measure();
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

  /**
   * The last drawer comes out when somebody stands in front of it, and is home again when they have left.
   * One that has a keeper stays shut under its seal.
   */
  private vault(): void {
    const { cabinet } = this;
    const last = one('.closing');
    new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) cabinet.near(this.plant.seed);
      },
      { rootMargin: '170% 0px' },
    ).observe(last);
    new IntersectionObserver(
      ([e]) => {
        if (!e || this.signed) return;
        const kept = this.taken || Boolean(care(this.plant));
        if (e.intersectionRatio > 0.5) {
          cabinet.seal(kept);
          if (kept) return;
          void cabinet.shut(false);
          this.sound.drawer(true);
        } else if (!e.isIntersecting) {
          cabinet.put(1);
          cabinet.seal(false);
        }
      },
      { threshold: [0, 0.52] },
    ).observe(last);
  }
  private signed = false;
  /** Somebody else looks after this one. */
  private taken = false;
  /** One thing at a time: the drawer is named and closed first, then it can be taken into care. */
  private turn(shut: boolean): void {
    this.signed = shut;
    one('.sign .asks').hidden = shut;
    one('.sign .rests').hidden = !shut;
  }

  /** The last thing on the sheet: a name typed here is on the drawer when it closes. */
  private sign(): void {
    const form = one<HTMLFormElement>('.sign');
    const input = one<HTMLInputElement>('input', form);
    input.value = read('name', '');
    input.addEventListener('input', () => {
      this.cabinet.name(input.value);
      clear(form);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.signed) return;
      const name = input.value.trim();
      if (!name) {
        const errors = JSON.parse(form.dataset.errors ?? '{}') as Record<string, string>;
        complain(form, input.id, errors[input.id] ?? '');
        this.sound.play('refuse');
        input.focus();
        return;
      }
      write('name', name);
      this.signed = true;
      this.sound.drawer(false);
      void this.cabinet.shut(true).then(() => {
        this.describe();
        this.turn(true);
        one('.rests', form).focus({ preventScroll: true });
        this.sound.play('done');
      });
    });
    one('.rename', form).addEventListener('click', () => {
      this.turn(false);
      this.sound.drawer(true);
      void this.cabinet.shut(false);
      input.focus({ preventScroll: true });
      input.select();
    });
    // a keeper goes straight to the last day that is in ink
    one('.tied a').addEventListener('click', (e) => {
      e.preventDefault();
      const act = this.acts.findLastIndex(
        (a) => Number(a.dataset.day) > 0 && Number(a.dataset.day) <= this.input.inked,
      );
      const top = (this.tops[act] ?? 0) + (this.heights[act] ?? 0) * 0.5 - this.screen.h * 0.5;
      scrollTo({ top, behavior: 'instant' });
    });
  }

  /** The language has changed: other words, of another length. */
  reword(): void {
    this.describe();
    retell(one<HTMLFormElement>('.sign'));
    this.measure();
    this.wake();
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
      if (told.dataset.text) told.textContent = put(told.dataset.text, { date });
    }
    const kept = care(a);
    document.documentElement.classList.toggle('kept', Boolean(kept));
    this.taken = a.state !== 'free' && !kept;
    document.documentElement.classList.toggle('taken', this.taken);
    for (const e of all('.who'))
      e.textContent = put((a.state === 'kept' ? e.dataset.kept : e.dataset.busy) ?? '', {
        by: a.keeper,
      });
    const known = {
      name: kept?.name ?? '',
      day: inked,
      date: kept ? format.format(new Date(kept.since)).replaceAll(' ', '\u00a0') : '',
    };
    // the labels that are being peeled off keep the words of the old language
    const sheet = one('main');
    for (const e of all('[data-kept]:not(.who)', sheet)) {
      const turned = e.closest('.act-today') ? inked > 9 : Boolean(kept);
      e.textContent = put((turned ? e.dataset.kept : e.dataset.text) ?? '', known);
    }
    for (const e of all('.since, .grown, .keeps .shut-line', sheet))
      e.textContent = put(e.dataset.text ?? '', known);
    one('.owner').textContent = known.name;
    const typed = one<HTMLInputElement>('.sign input').value || read('name', '');
    const line = one('.rests .shut-line');
    line.textContent = put(line.dataset.text ?? '', { name: typed.trim() });
    this.cabinet.name(kept?.name ?? (this.taken ? a.keeper : typed));
  }

  /** Stops the sheet while the drawer is over it, so the drawer has the whole frame to itself. */
  hold(on: boolean): void {
    this.held = on;
    this.wake();
  }

  private moved = false;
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
    this.moved = false;
    const more = this.stage?.frame(dt, this.input) ?? false;
    this.drawn = this.stage?.drawn ?? 0;
    if (this.stage) this.follow(this.stage);
    const pen = Math.min(1, Math.abs(this.drawn - before) * 6);
    this.sound.follow(this.stage?.time ?? 0, this.stage?.bloom ?? 0, pen);
    this.input.hand.speed *= Math.exp(-dt * 7);
    this.running = (more || this.moved) && !document.hidden && !this.covered && !this.held;
    if (this.running) requestAnimationFrame(this.tick);
  };
}
