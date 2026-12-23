import type { LeafKind } from '../content/accessions';
import { at, Kind, type Point, type Sheet, sweep } from './pen';

type Blade =
  | 'oval'
  | 'round'
  | 'thin'
  | 'linear'
  | 'lance'
  | 'ovate'
  | 'grass'
  | 'heart'
  | 'leaflet'
  | 'lobe'
  | 'tooth';

const bulge = (t: number, lean: number, power: number): number =>
  Math.max(0, Math.sin(Math.PI * t ** lean)) ** power;

/** Half width as a share of length, from the stem to the tip. */
const WIDTH: Record<Blade, (t: number) => number> = {
  oval: (t) => 0.25 * bulge(t, 0.9, 0.75),
  round: (t) => 0.44 * bulge(t, 0.8, 0.6),
  thin: (t) => 0.05 * bulge(t, 1, 0.5),
  tooth: (t) => 0.026 * bulge(t, 0.7, 0.6),
  linear: (t) => 0.062 * bulge(Math.min(1, t * 0.97 + 0.03), 0.62, 0.62),
  lance: (t) => 0.1 * bulge(t, 0.72, 0.9),
  ovate: (t) => 0.23 * bulge(t, 0.62, 0.9) * (1 + 0.05 * Math.sin(t * 46)),
  grass: (t) => 0.034 * (1 - t) ** 0.55 * Math.min(1, 0.5 + t * 5),
  heart: (t) => 0.5 * (1 - t) ** 0.8 * Math.min(1, 0.3 + t * 7),
  leaflet: (t) => 0.25 * bulge(t, 0.8, 0.8),
  lobe: (t) => 0.13 * bulge(t, 1.25, 0.7),
};
const PARALLEL: ReadonlySet<Blade> = new Set(['thin', 'linear', 'grass', 'tooth']);

export interface Growth {
  readonly from: number;
  readonly to: number;
  /** Drawn for a lens: every vein, and the hairs. */
  readonly close?: boolean;
  /** Stands next to a leaf drawn for a lens, so it needs the same thin nib. */
  readonly fine?: boolean;
}
export interface BladeShape {
  readonly mid: Point[];
  readonly half: number;
}

/** One leaf blade: paper underneath, then shade, veins and the two edges. */
export function blade(
  s: Sheet,
  x: number,
  y: number,
  angle: number,
  length: number,
  kind: Blade,
  g: Growth,
  curl = 1,
): BladeShape {
  const r = s.random;
  const right = Math.cos(angle) > 0 ? 1 : -1;
  const n = g.close ? 56 : 20;
  const bend = -right * (0.3 + r() * 0.42) * (kind === 'grass' ? 1.7 : 1) * curl;
  const mid = sweep(x, y, angle, length, bend, n);
  const phase = r() * 6.28;
  const flex = length * 0.07;
  // one half is turned a little away from us, or the leaf looks pressed under glass
  const near = right > 0 ? 1.06 : 0.74;
  const far = right > 0 ? 0.74 : 1.06;
  const edge = (t: number, side: number, share = 1): Point => {
    const p = at(mid, t);
    const a = at(mid, Math.max(0, t - 0.03));
    const b = at(mid, Math.min(1, t + 0.03));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = WIDTH[kind](t) * length * share * (side > 0 ? far : near);
    return [p[0] - ((b[1] - a[1]) / l) * w * side, p[1] + ((b[0] - a[0]) / l) * w * side];
  };
  const line = (side: number, share: number, a: number, b: number, k = n): Point[] =>
    Array.from({ length: k + 1 }, (_, i) => edge(a + ((b - a) * i) / k, side, share));
  const span = g.to - g.from;
  const when = (t: number, last = 0.72): number => g.from + span * last * t;
  const mark = (t0: number, t1: number, lag = 0.12) => ({
    from: when(t0) + span * lag,
    to: when(t1) + span * lag + span * 0.04,
    flex,
    phase,
    root: t0,
    tip: t1,
  });

  s.fill(line(1, 1, 0, 1), line(-1, 1, 0, 1), {
    from: g.from,
    to: when(1),
    kind: Kind.Paper,
    flex,
    phase,
  });

  // under a lens the same nib leaves a finer line
  const w = g.close
    ? 0.17
    : g.fine
      ? 0.19
      : kind === 'tooth'
        ? 0.13
        : Math.min(0.5, 0.2 + length * 0.006);
  const lower = right > 0 ? -1 : 1;
  // shade lies on the lower half, in short curved strokes that follow the blade round
  const gap = g.close ? 0.2 : kind === 'thin' || length < 9 ? 1.6 : 1;
  const strokes = Math.floor(length / gap);
  for (let i = 1; i < strokes; i++) {
    const t = i / strokes;
    const deep = PARALLEL.has(kind) ? 0.75 : 0.55;
    const inner = 1 - deep * (0.45 + r() * 0.55);
    const t1 = Math.min(1, t + 0.02 + r() * 0.012);
    s.stroke(
      [edge(t, lower, 0.98), edge((t + t1) / 2, lower, (inner + 1) / 2), edge(t1, lower, inner)],
      w * (g.close ? 0.5 : 0.34),
      mark(t, t1, 0.24),
      0.1,
    );
  }

  if (PARALLEL.has(kind)) {
    const shares = g.close
      ? [0.09, 0.19, 0.28, 0.38, 0.47, 0.57, 0.66, 0.75, 0.84, 0.92]
      : g.fine
        ? [0.16, 0.34, 0.52, 0.7, 0.86]
        : kind === 'thin'
          ? []
          : [0.42];
    for (const q of shares)
      for (const side of [1, -1])
        s.stroke(
          line(side, q, 0.02, 0.97 - q * 0.12),
          w * (g.close ? ((q * 20) % 4 < 2 ? 0.55 : 0.28) : 0.26),
          mark(0.02, 0.97 - q * 0.12, 0.1),
          0.4,
        );
    if (g.close) crossVeins(s, edge, length, w, mark);
  } else {
    const count = g.close ? 13 : kind === 'lance' || kind === 'lobe' ? 5 : 7;
    for (let i = 1; i <= count; i++)
      for (const side of [1, -1]) {
        const t = (i - 0.4) / (count + 0.6);
        const t1 = Math.min(0.99, t + 0.2 * (1 - t) + 0.05);
        const vein = [0, 0.3, 0.6, 0.93].map((q) => edge(t + (t1 - t) * q ** 1.25, side, q));
        s.stroke(vein, w * 0.42, mark(t, t1), 0.18);
        if (g.close) netting(s, edge, t, side, 1 / (count + 0.6), w, mark);
      }
  }

  s.stroke(mid.slice(0, -1), w * 1.1, { ...mark(0, 1, 0), from: g.from }, 0.12);
  s.stroke(line(1, 1, 0, 1), w * (lower > 0 ? 1.25 : 0.8), mark(0, 1), 0.4);
  s.stroke(line(-1, 1, 0, 1), w * (lower < 0 ? 1.25 : 0.8), mark(0, 1), 0.4);

  const hairs = g.close ? Math.floor(length * 5) : kind === 'linear' ? Math.floor(length * 0.7) : 0;
  for (let i = 0; i < hairs; i++) {
    const t = 0.03 + 0.94 * r();
    const side = r() < 0.5 ? 1 : -1;
    const p = edge(t, side, 1);
    const q = edge(Math.min(1, t + 0.02), side, 1);
    const out = Math.atan2(q[1] - p[1], q[0] - p[0]) + side * (0.35 + r() * 0.5);
    s.stroke(
      sweep(p[0], p[1], out, 0.7 + r() * (g.close ? 1.5 : 0.9), (r() - 0.5) * 0.7, 4),
      g.close ? 0.045 : 0.06,
      mark(t, t, 0.26),
      0.12,
    );
  }
  return { mid, half: WIDTH[kind](0.4) * length };
}

type Edge = (t: number, side: number, share?: number) => Point;
type MarkAt = (t0: number, t1: number, lag?: number) => { from: number; to: number };

/** Short bridges between parallel veins, the way grass-like leaves carry water sideways. */
function crossVeins(s: Sheet, edge: Edge, length: number, w: number, mark: MarkAt): void {
  const r = s.random;
  for (let i = 0; i < length * 9; i++) {
    const t = 0.04 + 0.9 * r();
    const side = r() < 0.5 ? 1 : -1;
    const q = 0.02 + 0.8 * r();
    s.stroke(
      [edge(t, side, q), edge(t + 0.0015, side, q + 0.06), edge(t + 0.003, side, q + 0.13)],
      w * 0.16,
      mark(t, t, 0.2),
      0.5,
    );
  }
}

/** The fine net between two side veins. */
function netting(
  s: Sheet,
  edge: Edge,
  t: number,
  side: number,
  step: number,
  w: number,
  mark: MarkAt,
): void {
  const r = s.random;
  for (let i = 1; i < 15; i++) {
    const q = i / 15.5;
    const lift = 0.15 * q ** 1.25;
    const a = edge(Math.min(0.99, t + lift), side, q);
    const b = edge(Math.min(0.99, t + lift + step * 0.5), side, q + (r() - 0.5) * 0.06);
    const c = edge(Math.min(0.99, t + lift + step * 0.98), side, Math.min(0.96, q + 0.03));
    s.stroke([a, b, c], w * 0.2, mark(t, t, 0.2), 0.5);
    if (i % 2) {
      const d = edge(Math.min(0.99, t + lift + step * 0.55), side, Math.min(0.96, q + 0.09));
      s.stroke([b, d], w * 0.15, mark(t, t, 0.24), 0.6);
    }
  }
}

/** A whole leaf of the species, whatever it is made of. Returns the blade a lens would look at. */
export function leaf(
  s: Sheet,
  kind: LeafKind,
  x: number,
  y: number,
  angle: number,
  length: number,
  g: Growth,
): BladeShape {
  const right = Math.cos(angle) > 0 ? 1 : -1;
  const stalk = (share: number, bend: number): Point[] => {
    const line = sweep(x, y, angle, length * share, -right * bend, 14);
    s.stroke(line, 0.42, { from: g.from, to: g.from + (g.to - g.from) * 0.5 }, 0.5);
    return line;
  };
  const part = (i: number, n: number): Growth => {
    const span = g.to - g.from;
    const from = g.from + (span * 0.5 * i) / n;
    return { from, to: from + span * 0.5, close: g.close ?? false };
  };
  switch (kind) {
    case 'pair':
    case 'pinnate':
    case 'feather': {
      const line = stalk(1, 0.35);
      const pairs = kind === 'pair' ? 2 : kind === 'pinnate' ? 5 : 7;
      const size = kind === 'pair' ? 0.46 : kind === 'pinnate' ? 0.33 : 0.3;
      const shape = kind === 'pair' ? 'leaflet' : kind === 'pinnate' ? 'lobe' : 'thin';
      let best: BladeShape | undefined;
      for (let i = 0; i < pairs; i++) {
        const p = at(line, 0.24 + (0.66 * i) / pairs);
        const share = size * (1 - i / (pairs + 1.5));
        for (const side of [1, -1]) {
          const turned = blade(
            s,
            p[0],
            p[1],
            angle + side * 0.75,
            length * share,
            shape,
            part(i, pairs),
          );
          if (i === 0 && side === right) best = turned;
        }
      }
      const end = at(line, 1);
      if (kind === 'pair')
        s.stroke(sweep(end[0], end[1], angle - right * 0.3, length * 0.42, right * 6.5, 26), 0.24, {
          from: g.to - (g.to - g.from) * 0.3,
          to: g.to,
          flex: length * 0.05,
        });
      else blade(s, end[0], end[1], angle - right * 0.35, length * 0.26, shape, part(pairs, pairs));
      return best ?? { mid: line, half: 1 };
    }
    case 'palm': {
      const end = at(stalk(0.42, 0.1), 1);
      let best: BladeShape | undefined;
      for (const i of [-2, 2, -1, 1, 0]) {
        const lobe = blade(
          s,
          end[0],
          end[1],
          angle + i * 0.56,
          length * (0.62 - Math.abs(i) * 0.07),
          'lance',
          part(1, 2),
        );
        if (i === 0) best = lobe;
      }
      return best ?? { mid: [end, end], half: 1 };
    }
    case 'heart': {
      const end = at(stalk(0.36, 0.2), 1);
      return blade(s, end[0], end[1], angle - right * 0.3, length * 0.7, 'heart', part(1, 2));
    }
    default:
      return blade(s, x, y, angle, length, kind, g);
  }
}
