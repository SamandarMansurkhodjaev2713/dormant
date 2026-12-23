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
  'soil',
  'stem',
  'today',
  'leaf',
  'wait',
  'bud',
  'flower',
  'again',
] as const;

const DRY = 5;
const SOAKED = -900;
const shot = (x: number, y: number, h: number, roll = 0): Shot => ({ x, y, h, roll });

/**
 * The whole path as a list of camera set-ups. A phone gets its own set-ups, not a crop:
 * the subject takes the full width above and the words keep the lower third.
 */
export function stage(m: Landmarks, reach: number, wide: number): readonly Act[] {
  const phone = wide < 0.8;
  const [tx, ty] = m.tip;
  const [lx, ly] = m.leaf;
  const [bx, by] = m.bud;
  const [fx, fy] = m.flower;
  const [hx, hy] = m.head;
  const k = reach / 1.91;
  const petal = m.flowerSize;
  const w = m.leafWidth;
  const half = m.top * 0.52;
  const seed = phone
    ? shot(0, -1.75 * k, Math.max(8.4, 3.95 / wide) * k)
    : shot(-0.98 * wide * k, -0.05, 5.3 * k);
  const root = phone ? shot(0, -2.5 * k, seed.h) : shot(seed.x * 1.1, -1.15 * k, 6.2 * k);

  const act = (id: string, grown: Pair, desk: Pair2, hand: Pair2, more: Partial<Act> = {}): Act => {
    const [from, to] = phone ? hand : desk;
    return {
      id,
      grown,
      from,
      to: to ?? from,
      flood: [SOAKED, SOAKED],
      engrave: [1, 1],
      air: [0, 0],
      tone: [0.845, 0.878, 0.85],
      ...more,
    };
  };
  return [
    act('seed', [1, 1], [seed], [seed], { flood: [DRY, DRY], engrave: [0, 0] }),
    act('root', [1, 2.35], [seed, root], [seed, root], { flood: [DRY, -6.5 * k], engrave: [0, 1] }),
    act(
      'hair',
      [2.4, 4],
      [shot(tx - 1, ty + 2, 9.6, -0.12), shot(tx + 2.3, ty + 0.2, 8.6, 0.04)],
      [shot(tx - 3, ty - 1, 11), shot(tx - 0.6, ty - 2.6, 12)],
    ),
    act(
      'soil',
      [30, 36],
      [shot(24, -74, 62), shot(22, -18, 62)],
      [shot(2, -60, 88), shot(0, -34, 84)],
    ),
    act(
      'stem',
      [4, 6],
      [shot(-12, m.ground + 11, 40), shot(-13, m.ground + 14, 48)],
      [shot(0, 14, 50), shot(0, 16, 64)],
      { tone: [0.83, 0.872, 0.858] },
    ),
    act(
      'today',
      [6.4, 9],
      [shot(-26, 40, 92), shot(-27, 42, 98)],
      [shot(0, 14, 104), shot(0, 14, 108)],
    ),
    act(
      'leaf',
      [24, 39],
      [
        shot(lx + w * 0.2, ly - w * 0.3, w * 2.3, m.leafAngle - 0.62),
        shot(lx + w * 0.2, ly - w * 0.3, w * 2.1, m.leafAngle - 0.5),
      ],
      [shot(lx, ly - 2, w * 3.4, m.leafAngle - 1.1), shot(lx, ly - 2, w * 3.1, m.leafAngle - 1)],
      { tone: [0.862, 0.888, 0.848] },
    ),
    act('wait', [60, 69], [shot(-10, half + 36, 88)], [shot(0, half + 42, 92)], {
      air: [0.12, 0],
      tone: [0.868, 0.89, 0.872],
    }),
    act(
      'bud',
      [112, 129],
      [shot(bx + 17, by - 2, 50), shot(bx + 17, by + 2, 46)],
      [shot(bx, by - 8, 58)],
      { air: [0.42, 0.5], tone: [0.775, 0.815, 0.8] },
    ),
    act(
      'flower',
      [146, 160.5],
      [
        shot(fx - petal * 0.72, fy + 1, petal * 2.25),
        shot(fx - petal * 0.62, fy + 1, petal * 1.95),
      ],
      [shot(fx, fy - petal * 0.7, petal * 3.9), shot(fx, fy - petal * 0.62, petal * 3.5)],
      { tone: [0.885, 0.905, 0.878] },
    ),
    act('again', [170, 189], [shot(hx + 26, hy - 14, 64)], [shot(hx, hy - 22, 74)], {
      tone: [0.84, 0.868, 0.85],
    }),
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
  return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), h, roll: mix(a.roll, b.roll, t) };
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
      flood: mix(act.flood[0], act.flood[1], inside),
      engrave: mix(act.engrave[0], act.engrave[1], Math.min(1, inside * 1.7)),
      air: act.air,
      tone: act.tone,
    };
  const [a, b, t] =
    step > 0
      ? [act, other, (local - 1 + EDGE) / (2 * EDGE)]
      : [other, act, 0.5 + local / (2 * EDGE)];
  const k = ease(t);
  // once the sheet is soaked the wash has no front left to show
  const soaked = b.flood[0] === SOAKED && t > 0.02;
  return {
    shot: travel(a.to, b.from, k),
    grown: mix(a.grown[1], b.grown[0], t),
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
