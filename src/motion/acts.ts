import type { Landmarks } from '../drawing/pen';

/** Where the lens is: the point it looks at, how many sheet units fit its height, and its roll. */
export interface Shot {
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly roll: number;
}
type Pair = readonly [number, number];
type Tone = readonly [number, number, number];
export interface Act {
  readonly id: string;
  /** Day at the start and at the end of the hold. */
  readonly grown: Pair;
  readonly from: Shot;
  readonly to: Shot;
  /** Height the wash has run down to, at the start and at the end. */
  readonly flood: Pair;
  readonly engrave: Pair;
  /** Cloud, rain. */
  readonly air: Pair;
  readonly tone: Tone;
}

export const ORDER = [
  'seed',
  'root',
  'hair',
  'stem',
  'today',
  'leaf',
  'soil',
  'wait',
  'bud',
  'flower',
  'again',
] as const;
export type ActId = (typeof ORDER)[number];

const SOAKED = -900;
const shot = (x: number, y: number, h: number, roll = 0): Shot => ({ x, y, h, roll });

/** The window the path is staged for, and how much of its height the words need. */
export interface Room {
  /** Width over height. */
  readonly wide: number;
  /** Taller than wide: the picture stands above the words, not beside them. */
  readonly upright: boolean;
  /** Share of an upright window the words take at the bottom. */
  readonly below: number;
  /** In a wide one, the share above which the words written over the soil end. */
  readonly above: number;
}

/** How much farther the lens stands from an upright sheet when the words take this share of it. */
export const farther = (below: number): number => Math.min(1.45, Math.max(1, 0.61 / (1 - below)));

/**
 * The whole path as a list of camera set-ups. A phone gets its own set-ups, not a crop:
 * the subject takes the full width above and the words keep the lower third.
 */
export function stage(m: Landmarks, reach: number, room: Room): readonly Act[] {
  const { wide, upright: phone } = room;
  const [tx, ty] = m.tip;
  const [lx, ly] = m.leaf;
  const [bx, by] = m.bud;
  const [fx, fy] = m.flower;
  const [hx, hy] = m.head;
  const k = reach / 1.91;
  const petal = m.flowerSize;
  const w = m.leafWidth;
  const half = m.top * 0.52;
  // on a window that is not very wide the seed gets smaller, so it never comes near the headline
  const size = Math.max(5.8, 9.28 / wide) * k;
  const seed = phone
    ? shot(0, -1.78 * k, Math.max(8.8, 4.3 / wide) * k)
    : shot(-0.21 * wide * size, -0.048 * size, size);
  const root = phone
    ? shot(0, -3.5 * k, seed.h * 1.32)
    : shot(-0.188 * wide * size * 1.3, -0.24 * size * 1.3, size * 1.3);
  /** Looks at the plant so that the soil begins below the last of the words, however low the window is. */
  const above = (x: number, h: number, line: number): Shot =>
    shot(x, m.ground + h * (Math.min(0.93, Math.max(line, room.above)) - 0.5), h);

  /** Aims so that the point stands a sixth of the frame to the right of its middle, whatever the roll. */
  const beside = (x: number, y: number, h: number, roll: number): Shot => {
    const d = h * wide * 0.16;
    return shot(x - Math.cos(roll) * d, y - Math.sin(roll) * d, h, roll);
  };

  // where the words take more than their share of an upright window, the lens steps back and keeps the top of
  // the frame where it was, so the same picture fits into the room that is left
  const back = phone ? farther(room.below) : 1;
  const short = (s: Shot): Shot => ({ ...s, y: s.y - (s.h * (back - 1)) / 2, h: s.h * back });

  // no wash on the bare sheet: its edge waits above the frame
  const dry = 5.4 * k + 1;

  const act = (id: string, grown: Pair, desk: Pair2, hand: Pair2, more: Partial<Act> = {}): Act => {
    const [from, to] = phone ? hand : desk;
    return {
      id,
      grown,
      from: short(from),
      to: short(to ?? from),
      flood: [SOAKED, SOAKED],
      engrave: [1, 1],
      air: [0, 0],
      tone: [0.845, 0.878, 0.85],
      ...more,
    };
  };
  return [
    act('seed', [1, 1], [seed], [seed], { flood: [dry, dry], engrave: [0, 0] }),
    act('root', [1, 2], [seed, root], [seed, root], {
      flood: [dry, (phone ? -30 : -8.5) * k],
      engrave: [0, 1],
    }),
    act(
      'hair',
      [2.9, 4.4],
      [shot(tx - 5.7, ty + 1.7, 12.5, 0.28), shot(tx - 3.6, ty - 1.2, 11, 0.4)],
      [shot(tx - 1.8, ty + 0.2, 13), shot(tx - 0.6, ty - 0.9, 12)],
    ),
    act(
      'stem',
      [3.9, 5.6],
      [above(-12, 36, 0.833), above(-13, 46, 0.839)],
      [shot(0, m.ground - 15.6, 64), shot(0, m.ground - 16.2, 80)],
      { tone: [0.83, 0.872, 0.858] },
    ),
    act(
      'today',
      [6.6, 9],
      [above(-26, 92, 0.869), above(-27, 98, 0.872)],
      [shot(0, m.ground - 17.3, 108), shot(0, m.ground - 17.7, 118)],
    ),
    act(
      'leaf',
      [38.5, 39.6],
      [beside(lx, ly, w * 3.1, m.leafAngle - 1.05), beside(lx, ly, w * 2.6, m.leafAngle - 0.95)],
      [shot(lx, ly - 3, w * 4.4, m.leafAngle - 1.1), shot(lx, ly - 3, w * 3.8, m.leafAngle - 1)],
      { tone: [0.862, 0.888, 0.848] },
    ),
    act(
      'soil',
      [44, 58],
      [shot(-16, -18, 60), shot(-15, -66, 60)],
      [shot(1, -30, 92), shot(0, -74, 88)],
    ),
    act('wait', [67, 69], [shot(-16, half + 14, 84)], [shot(0, half - 34, 96)], {
      air: [0.12, 0],
      tone: [0.868, 0.89, 0.872],
    }),
    act(
      'bud',
      [126, 129],
      [shot(bx - 15, by - 4, 40), shot(bx - 13.5, by, 36)],
      [shot(bx, by - 13, 52)],
      { air: [0.3, 1], tone: [0.775, 0.815, 0.8] },
    ),
    act(
      'flower',
      [146, 159.5],
      [shot(fx - petal * 0.76, fy + 1, petal * 2.2), shot(fx - petal * 0.65, fy + 1, petal * 1.86)],
      [shot(fx, fy - petal * 0.55, petal * 3), shot(fx, fy - petal * 0.62, petal * 3.2)],
      { tone: [0.885, 0.905, 0.878] },
    ),
    // the lens goes down after the first of the new seeds and stays with it: the sheet ends where it began
    act(
      'again',
      [177.5, 190],
      [shot(hx - 15, hy - 8, 54), shot(m.rest[0] - 1.9 * k * wide, m.rest[1] + 0.5 * k, 9.5 * k)],
      [shot(hx, hy - 20, 68), shot(m.rest[0], m.rest[1] - (1.25 / wide) * k, (6.8 / wide) * k)],
      {
        tone: [0.84, 0.868, 0.85],
      },
    ),
  ];
}
type Pair2 = readonly [Shot, Shot?];

export interface Moment {
  readonly shot: Shot;
  readonly grown: number;
  readonly flood: number;
  readonly engrave: number;
  readonly air: Pair;
  readonly tone: Tone;
}

/** Share of an act spent arriving, and the same again leaving. The rest is held still enough to read. */
const EDGE = 0.2;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (t: number): number => Math.min(1, Math.max(0, t));
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** Zoom by equal ratios, and slide in step with it, so the thing we travel towards stays put. */
function travel(a: Shot, b: Shot, t: number): Shot {
  const h = Math.exp(mix(Math.log(a.h), Math.log(b.h), t));
  const share = Math.abs(a.h - b.h) / Math.max(a.h, b.h);
  const k = share > 0.02 ? mix(t, (h - a.h) / (b.h - a.h), Math.min(1, share * 1.6)) : t;
  // a long way between two details is seen from further back, so nobody asks what this is a part of
  const far = Math.hypot(b.x - a.x, b.y - a.y) / Math.sqrt(a.h * b.h);
  const rise = 1 + 0.95 * clamp((far - 0.35) / 0.5) * Math.sin(Math.PI * t) ** 2;
  return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), h: h * rise, roll: mix(a.roll, b.roll, t) };
}

/** `time` counts acts: 2.5 is the middle of the third one. */
export function moment(acts: readonly Act[], time: number): Moment {
  const i = Math.min(acts.length - 1, Math.max(0, Math.floor(time)));
  const local = clamp(time - i);
  const act = acts[i] as Act;
  const inside = clamp((local - EDGE) / (1 - 2 * EDGE));
  const step = local > 1 - EDGE ? 1 : local < EDGE ? -1 : 0;
  const other = acts[i + step];
  if (!step || !other)
    return {
      shot: travel(act.from, act.to, ease(inside)),
      grown: mix(act.grown[0], act.grown[1], inside),
      // the wash runs ahead of the lens, so there is dry chalk to write on sooner
      flood: mix(act.flood[0], act.flood[1], Math.min(1, inside * 1.6)),
      engrave: mix(act.engrave[0], act.engrave[1], Math.min(1, inside * 1.7)),
      air: act.air,
      tone: act.tone,
    };
  const [a, b, t] =
    step > 0
      ? [act, other, (local - 1 + EDGE) / (2 * EDGE)]
      : [other, act, 0.5 + local / (2 * EDGE)];
  const k = ease(t);
  // the plant runs ahead of the lens, so there is always something to follow
  const early = 1 - (1 - t) ** 2.6;
  // once the sheet is soaked the wash has no front left to show
  const soaked = b.flood[0] === SOAKED && t > 0.02;
  return {
    shot: travel(a.to, b.from, k),
    grown: mix(a.grown[1], b.grown[0], b.grown[0] > 12 && b.id !== 'again' ? early : t),
    flood: soaked ? SOAKED : mix(a.flood[1], b.flood[0] === SOAKED ? a.flood[1] : b.flood[0], k),
    engrave: mix(a.engrave[1], b.engrave[0], k),
    air: [mix(a.air[0], b.air[0], k), mix(a.air[1], b.air[1], k)],
    tone: [
      mix(a.tone[0], b.tone[0], k),
      mix(a.tone[1], b.tone[1], k),
      mix(a.tone[2], b.tone[2], k),
    ],
  };
}
