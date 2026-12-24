import type { FlowerKind } from '../content/accessions';
import { blade } from './leaves';
import { at, Kind, type Point, type Sheet, sweep } from './pen';

export interface Bloom {
  readonly from: number;
  readonly to: number;
  /** Veins drawn for a full-screen petal. */
  readonly close: boolean;
}

interface Corolla {
  readonly count: number;
  readonly reach: number;
  /** Half width across the petal at u, as a share of its length. */
  readonly half: (u: number) => number;
  /** How deep the tip is cut, as a share of length. */
  readonly notch: number;
  readonly ripple: number;
  /** Height of the rim above the throat, as a share of length. */
  readonly rise: number;
  readonly tilt: number;
  readonly guides?: boolean;
}

const COROLLAS: Partial<Record<FlowerKind, Corolla>> = {
  cockle: {
    count: 5,
    reach: 17.5,
    half: (u) => 0.05 + 0.55 * Math.sin(Math.PI * 0.62 * u) ** 1.35,
    notch: 0.07,
    ripple: 0.05,
    rise: 0.42,
    tilt: 0.88,
    guides: true,
  },
  cup: {
    count: 5,
    reach: 14,
    half: (u) => 0.05 + 0.56 * Math.sin(Math.PI * 0.72 * u) ** 1.4,
    notch: 0.03,
    ripple: 0.04,
    rise: 0.5,
    tilt: 0.95,
  },
  poppy: {
    count: 4,
    reach: 17,
    half: (u) => 0.1 + 0.72 * Math.sin(Math.PI * 0.64 * u),
    notch: 0,
    ripple: 0.08,
    rise: 0.55,
    tilt: 0.95,
  },
  adonis: {
    count: 8,
    reach: 12,
    half: (u) => 0.06 + 0.3 * Math.sin(Math.PI * 0.78 * u),
    notch: 0,
    ripple: 0.02,
    rise: 0.4,
    tilt: 0.85,
  },
  cluster: {
    count: 5,
    reach: 3.4,
    half: (u) => 0.1 + 0.36 * Math.sin(Math.PI * 0.82 * u),
    notch: 0,
    ripple: 0,
    rise: 0.4,
    tilt: 0.8,
  },
};

/** Petals are small curved sheets in space, turned towards us and then drawn flat. */
function corolla(s: Sheet, x: number, y: number, k: number, c: Corolla, g: Bloom, turn = 0): void {
  const r = s.random;
  const R = c.reach * k;
  const span = g.to - g.from;
  const order = Array.from(
    { length: c.count },
    (_, i) => Math.PI / 2 + turn + (i / c.count) * Math.PI * 2,
  ).sort((a, b) => Math.sin(b) - Math.sin(a));
  const cos = Math.cos(c.tilt);
  const sin = Math.sin(c.tilt);
  order.forEach((azimuth, index) => {
    const wave = r() * 6.28;
    const lean = (r() - 0.5) * 0.12;
    const place = (u: number, v: number): Point => {
      const tip = 1 - c.notch * Math.exp(-((v / 0.22) ** 2)) - 0.17 * Math.abs(v) ** 3.2;
      const l = (0.1 + u * tip) * R;
      const across = c.half(u) * R * v + lean * u * R;
      const X = Math.cos(azimuth) * l - Math.sin(azimuth) * across;
      const Y = Math.sin(azimuth) * l + Math.cos(azimuth) * across;
      const z =
        R *
        (c.rise * Math.sin(Math.min(1, u * 1.15) * 1.9) * 0.62 -
          0.12 * u ** 3 +
          c.ripple * u * Math.sin(v * 6 + wave) +
          0.1 * v * v * u);
      return [x + X, y + Y * cos + z * sin];
    };
    // the big one opens under the hand, so its petals follow one another. The shader knows the same order
    const turnOf = 0.5 - 0.4 * Math.sin(azimuth) + 0.1 * Math.cos(azimuth);
    const start = g.from + (g.close ? span * 0.5 * turnOf : (span * 0.3 * index) / c.count);
    const end = start + span * (g.close ? 0.3 : 0.5);
    const phase = g.close ? 100 + azimuth : azimuth;
    const flex = 2.2 * k;
    const bands = 10;
    const rail = (v: number): Point[] => Array.from({ length: 15 }, (_, i) => place(i / 14, v));
    for (const kind of [Kind.Paper, Kind.Pigment])
      for (let b = 0; b < bands; b++) {
        const v0 = -1 + (2 * b) / bands;
        const v1 = v0 + 2 / bands;
        s.fill(
          rail(v0),
          rail(v1),
          kind === Kind.Paper
            ? { from: start, to: start + span * (g.close ? 0.1 : 0.2), kind, flex, phase }
            : {
                from: start + (g.close ? 0.02 : span * 0.15),
                to: g.close ? start + span * 0.1 + 0.02 : end,
                kind,
                flex,
                phase,
              },
          [v0, v1],
        );
      }
    const veins = (g.close ? 34 : 12) * (c.count > 6 ? 0.5 : 1);
    for (let i = 0; i < veins; i++) {
      const v = -0.93 + (1.86 * (i + 0.5)) / veins;
      const a = 0.06 + r() * 0.12;
      const b = i % 3 ? 0.55 + r() * 0.4 : 0.93;
      const sway = (r() - 0.5) * 0.03;
      const line = Array.from({ length: 9 }, (_, j) => {
        const u = a + ((b - a) * j) / 8;
        return place(u, v * (0.8 + 0.2 * u) + sway * Math.sin(j));
      });
      s.stroke(
        line,
        (g.close ? 0.085 : 0.13) * Math.sqrt(k),
        { from: start + span * 0.12, to: end, flex, phase, root: a, tip: b },
        0.1,
      );
      if (g.close && i % 2) {
        const p = 0.6 + r() * 0.2;
        s.stroke(
          [0, 1, 2, 3].map((j) => place(p + j * 0.09, v + j * 0.018 * (i % 4 ? 1 : -1))),
          0.09,
          {
            from: start + span * 0.2,
            to: end + span * 0.1,
            flex,
            phase,
            root: p,
            tip: p + 0.27,
          },
          0.1,
        );
      }
    }
    if (c.guides)
      for (const v of [-0.42, 0, 0.42])
        for (let i = 0; i < 9; i++) {
          const u = 0.2 + i * 0.055;
          s.stroke(
            [place(u, v), place(u + 0.016, v), place(u + 0.032, v)],
            0.42 * (1 - i * 0.05),
            {
              from: end - span * 0.05,
              to: end + span * 0.1,
              flex,
              phase,
              root: u,
              tip: u + 0.03,
            },
            0.6,
          );
        }
    // the side turned from the light
    const side = Math.cos(azimuth) > 0 ? -1 : 1;
    for (let i = 0; i < (g.close ? 30 : 10); i++) {
      const u = 0.12 + (0.84 * i) / (g.close ? 30 : 10);
      s.stroke(
        [
          place(u, side * 0.99),
          place(u + 0.01, side * 0.85),
          place(u + 0.015, side * (0.6 + r() * 0.2)),
        ],
        0.14 * Math.sqrt(k),
        { from: start + span * 0.2, to: end + span * 0.05, flex, phase, root: u, tip: u },
        0.1,
      );
    }
    const rim = Array.from({ length: 27 }, (_, i) => place(1, -1 + (2 * i) / 26));
    const outline = [...rail(-1), ...rim.slice(1), ...rail(1).reverse().slice(1)];
    s.stroke(
      outline,
      0.2 * Math.sqrt(k),
      { from: start, to: g.close ? start + span * 0.1 : end, flex, phase, root: 0.6, tip: 1 },
      0.5,
    );
  });
}

function stamens(
  s: Sheet,
  x: number,
  y: number,
  k: number,
  count: number,
  reach: number,
  g: Bloom,
): void {
  const r = s.random;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r() * 0.3;
    const l = reach * k * (0.7 + r() * 0.4);
    const line = sweep(
      x + Math.cos(a) * k,
      y + Math.sin(a) * 0.6 * k,
      1.57 + Math.cos(a) * 0.9,
      l,
      Math.cos(a) * -0.5,
      6,
    );
    const m = { from: g.to - 1.4, to: g.to - 0.2, flex: 1.6 * k, phase: a };
    s.stroke(line, 0.2 * k, m, 0.6);
    const end = at(line, 1);
    // two pollen sacs side by side, each stamen holding them its own way
    const way = r() * 3.14;
    const [ox, oy] = [Math.cos(way) * k, Math.sin(way) * k];
    for (const side of [-0.17, 0.17])
      s.stroke(
        [-0.5, -0.2, 0.15, 0.5].map(
          (q) => [end[0] + ox * q - oy * side, end[1] + oy * q + ox * side] as Point,
        ),
        0.3 * k,
        m,
        0.35,
      );
  }
}

/** The tube under a corn cockle: ten ribs, silk, and five long teeth that outreach the petals. */
export function calyx(
  s: Sheet,
  x: number,
  y: number,
  k: number,
  from: number,
  to: number,
  open: number,
): void {
  const h = 11 * k;
  s.body(
    Array.from({ length: 12 }, (_, i) => [x, y + (h * i) / 11] as Point),
    (t) => k * (1.5 + 5.4 * Math.sin(Math.PI * (0.02 + t * 0.8)) ** 1.15),
    { from, to, kind: Kind.Stem, flex: 1.2 * k },
  );
  const r = s.random;
  const wide = (t: number): number =>
    (k / 2) * (1.5 + 5.4 * Math.sin(Math.PI * (0.02 + t * 0.8)) ** 1.15);
  // ten ribs, five of them on this side
  for (const v of [-0.62, -0.2, 0.24, 0.62, 0.86])
    s.stroke(
      Array.from({ length: 11 }, (_, i) => [x + v * wide(i / 10), y + (h * i) / 10] as Point),
      0.17 * k,
      { from, to: to - 1, flex: 1.2 * k },
      0.35,
    );
  for (let i = 0; i < 34; i++) {
    const v = 0.1 + r() * 0.85;
    const t = 0.08 + r() * 0.8;
    s.stroke(
      [0, 0.03, 0.06].map((d) => [x + v * wide(t + d), y + h * (t + d)] as Point),
      0.08 * k,
      { from: to - 1, to, flex: 1.2 * k },
      0.2,
    );
  }
  // the petals are rolled up inside, and a little of them shows
  if (open < 0.3) {
    const tip = (side: number): Point[] =>
      Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        const w = 1.9 * Math.sin(Math.PI * (0.32 + t * 0.66)) * (1 + 0.12 * Math.sin(t * 9));
        return [x + side * w * k + t * 0.5, y + h * 0.93 + t * 6.4 * k];
      });
    s.fill(tip(-1), tip(1), { from: to - 2, to: to - 1, kind: Kind.Paper, flex: 1.4 * k });
    s.fill(tip(-1), tip(1), { from: to - 1, to, kind: Kind.Pigment, flex: 1.4 * k });
    for (const v of [-0.95, -0.35, 0.3, 0.95]) {
      const [a, b] = [tip(-1), tip(1)];
      s.stroke(
        a.map((p, i) => {
          const q = b[i] ?? p;
          const m = (v + 1) / 2 + 0.16 * Math.sin((i / 8) * 3 + v);
          return [p[0] + (q[0] - p[0]) * Math.min(1, Math.max(0, m)), p[1]] as Point;
        }),
        0.12 * k,
        { from: to - 1, to, flex: 1.4 * k },
        0.2,
      );
    }
  }
  for (let i = 0; i < 60; i++) {
    const t = r();
    const side = r() < 0.5 ? 1 : -1;
    const w = k * (1.2 + 2.2 * Math.sin(Math.PI * (0.12 + t * 0.7)) ** 1.2);
    s.stroke(
      sweep(
        x + side * w,
        y + h * t,
        1.57 - side * (0.7 + r() * 0.4),
        1 + r() * 1.6,
        side * 0.55,
        9,
      ),
      0.07,
      { from: to - 1, to, flex: 1.2 * k },
      0.1,
    );
  }
  for (let i = 0; i < 5; i++) {
    const a = 1.57 + (i - 2) * open + (i % 2 ? 0.07 : -0.05);
    blade(
      s,
      x + (i - 2) * 1.3 * k,
      y + h * 0.94,
      a,
      (open > 0.3 ? 31 : 17) * k,
      'tooth',
      { from: to - (to - from) * 0.4, to },
      0.5,
    );
  }
}

export function bud(
  s: Sheet,
  kind: FlowerKind,
  x: number,
  y: number,
  k: number,
  from: number,
  to: number,
): void {
  if (kind === 'cockle') {
    calyx(s, x, y, k * 0.86, from, to, 0.13);
    return;
  }
  if (kind === 'ear') {
    for (let i = 0; i < 6; i++)
      s.stroke(
        [
          [x - 1.8, y - 6 + i * 4],
          [x, y - 1 + i * 4],
          [x + 1.8, y - 6 + i * 4],
        ],
        0.4,
        { from, to },
      );
    return;
  }
  const line = Array.from({ length: 12 }, (_, i) => [x, y + (i / 11) * 10 * k] as Point);
  s.body(line, (t) => k * (0.7 + 6 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.03)) ** 0.9), {
    from,
    to,
    kind: Kind.Stem,
    flex: k,
  });
}

/** Opens one flower with its throat at x, y. */
export function flower(
  s: Sheet,
  kind: FlowerKind,
  x: number,
  y: number,
  k: number,
  g: Bloom,
): void {
  const r = s.random;
  const span = g.to - g.from;
  const plain = COROLLAS[kind];
  if (kind === 'cluster' && plain) {
    for (let i = 0; i < 16; i++) {
      const a = 1.57 + (i - 7.5) * 0.17;
      const line = sweep(x, y - 8 * k, a, (9 + (i % 4) * 4.4) * k, (i - 7.5) * -0.04, 6);
      s.stroke(line, 0.24, { from: g.from, to: g.from + span * 0.3, flex: 1.4 }, 0.6);
      const e = at(line, 1);
      corolla(s, e[0], e[1], k * (0.8 + r() * 0.35), plain, { ...g, close: false }, r());
    }
    return;
  }
  if (plain) {
    corolla(s, x, y, k, plain, g, kind === 'poppy' ? 0.4 : 0);
    if (kind === 'poppy') stamens(s, x, y + 2 * k, k, 34, 5, g);
    else if (kind === 'adonis') stamens(s, x, y + 1.5 * k, k, 30, 3, g);
    else
      stamens(
        s,
        x,
        y + (kind === 'cockle' ? 1 : 2) * k,
        k,
        kind === 'cockle' ? 8 : 14,
        kind === 'cockle' ? 5 : 6,
        g,
      );
    if (kind === 'poppy')
      s.body(
        Array.from({ length: 9 }, (_, i) => [x, y + (0.6 + i * 0.8) * k] as Point),
        (t) => k * (1.8 + 3.4 * Math.sin(Math.PI * (0.1 + t * 0.6))),
        { from: g.to - 1.5, to: g.to - 0.3, kind: Kind.Stem, flex: 1.6 * k },
      );
    return;
  }
  const area = (left: Point[], right: Point[], flex: number, delay = 0): void => {
    const phase = r() * 6.28;
    s.fill(left, right, {
      from: g.from + delay,
      to: g.from + delay + span * 0.2,
      kind: Kind.Paper,
      flex,
      phase,
    });
    s.fill(left, right, {
      from: g.from + span * 0.35 + delay,
      to: g.to - span * 0.25 + delay,
      kind: Kind.Pigment,
      flex,
      phase,
    });
    for (let i = 1; i < 9; i++) {
      const q = i / 9;
      s.stroke(
        left.map((p, j) => {
          const o = right[j] ?? p;
          return [p[0] + (o[0] - p[0]) * q, p[1] + (o[1] - p[1]) * q] as Point;
        }),
        0.13,
        { from: g.from + delay + span * 0.2, to: g.from + delay + span * 0.7, flex, phase },
        0.1,
      );
    }
    for (const e of [left, right])
      s.stroke(
        e,
        0.36,
        { from: g.from + delay, to: g.from + delay + span * 0.5, flex, phase },
        0.4,
      );
  };
  if (kind === 'bell') {
    for (const [i, lean] of [
      [0, -0.9],
      [1, 0.95],
      [2, 0.02],
    ] as const) {
      const petal = (side: number): Point[] =>
        Array.from({ length: 13 }, (_, j) => {
          const t = j / 12;
          const w = 2 + 5 * t ** 0.6 + 6 * Math.max(0, t - 0.62) ** 1.2 * 2.2;
          const c = lean * 4 * t;
          return [
            x + (c + side * w * (0.55 + 0.45 * Math.abs(side)) * (1 - Math.abs(lean) * 0.35)) * k,
            y + (t * 21 - Math.abs(lean) * t * 2) * k,
          ] as Point;
        });
      area(petal(-1), petal(1), 1.6, i * span * 0.05);
    }
  } else if (kind === 'daisy') {
    for (let i = 0; i < 13; i++) {
      const q = i % 2 ? i : 12 - i;
      const a = 1.57 + (q - 6) * 0.3;
      const l = (16 + r() * 3) * k;
      const mid = sweep(x, y, a, l * 0.62, (q - 6) * -0.05, 6);
      const e = at(mid, 1);
      for (const j of [-2, 2, -1, 1, 0]) {
        const b = a + j * 0.33;
        const tip = sweep(e[0], e[1], b, l * 0.42, 0, 6);
        const w = (side: number): Point[] =>
          tip.map((p, n) => {
            const h = 1.7 * k * Math.sin(Math.PI * (0.1 + (n / 6) * 0.9)) * side;
            return [p[0] - Math.sin(b) * h, p[1] + Math.cos(b) * h] as Point;
          });
        area(w(1), w(-1), 2.4, (i / 13) * span * 0.2);
      }
      s.stroke(mid, 0.8, { from: g.from, to: g.from + span * 0.4, flex: 1.4 }, 0.5);
    }
    s.body(
      Array.from({ length: 12 }, (_, i) => [x, y - 13 * k + i * 1.25 * k] as Point),
      (t) => k * (1.8 + 9 * Math.sin(Math.PI * (0.08 + t * 0.66))),
      { from: g.from - 2, to: g.from, kind: Kind.Stem, flex: 1 },
    );
  } else if (kind === 'ear') {
    for (let i = 0; i < 13; i++)
      for (const side of [-1, 1]) {
        const Y = y - 14 + i * 4.2;
        const grain = (q: number): Point[] =>
          Array.from({ length: 9 }, (_, j) => {
            const t = j / 8;
            const w = 2 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.04)) * q;
            return [x + side * (1.6 + t * 1.6) + w, Y + t * 8.4] as Point;
          });
        area(grain(-1), grain(1), 1.6, (i / 13) * span * 0.2);
        s.stroke(
          sweep(x + side * 3, Y + 8, 1.57 - side * 0.17, 36 - i, side * -0.12, 8),
          0.2,
          { from: g.from + span * 0.3, to: g.to - 1, flex: 3 },
          0.3,
        );
      }
  } else {
    for (const [i, dy] of [
      [1, -19],
      [-1, -9],
      [1, 1],
    ] as const) {
      const X = x + i * 6.5 * k;
      const Y = y + dy * k;
      const T = (u: number, v: number): Point => [X + u * i * k, Y + v * k];
      s.stroke(
        [[x, Y - 6 * k], [x + i * 2 * k, Y - 2 * k], T(0, 0)],
        0.5,
        { from: g.from - 1, to: g.from },
        0.5,
      );
      const banner = (q: number): Point[] =>
        Array.from({ length: 11 }, (_, j) => {
          const t = j / 10;
          return T(1 + t * 4 + q * (1 + 7.6 * Math.sin(Math.PI * t * 0.86) ** 0.8), t * 15);
        });
      area(banner(-1), banner(1), 1.8, i * 0.2 + 0.3);
      const wing = (q: number): Point[] =>
        Array.from({ length: 9 }, (_, j) => {
          const t = j / 8;
          return T(
            1 + t * 12,
            0.5 + t * 2.4 + q * 3.4 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)),
          );
        });
      area(wing(1), wing(-1), 1.8, 1.2);
    }
  }
}
