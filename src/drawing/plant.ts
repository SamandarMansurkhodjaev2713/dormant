import type { Accession } from '../content/accessions';
import { bud, calyx, flower } from './flowers';
import { type BladeShape, blade, leaf } from './leaves';
import { at, type Drawing, Kind, type Point, random, Sheet, sweep } from './pen';
import { soil } from './soil';

/** Height of the soil line above the seed. */
export const GROUND = 13;
const DEPTH: readonly (readonly [number, number])[] = [
  [1.02, 0.9],
  // on the second day it is about as long as the seed, then it runs
  [2, 4.2],
  [2.4, 8.4],
  [4, 16],
  [6, 25],
  [9, 37],
  [39, 60],
  [69, 79],
  [99, 95],
  [129, 109],
  [189, 116],
];
/** Day at which the main root has reached this depth. */
const dayAt = (depth: number): number => {
  for (let i = 1; i < DEPTH.length; i++) {
    const [d1, y1] = DEPTH[i] as readonly [number, number];
    const [d0, y0] = DEPTH[i - 1] as readonly [number, number];
    if (depth <= y1) return d0 + ((d1 - d0) * Math.max(0, depth - y0)) / (y1 - y0);
  }
  return 189;
};

function roots(s: Sheet): { tip: Point; angle: number } {
  const r = s.random;
  const line: Point[] = [[0, -0.9]];
  const turns = [r() * 6.28, r() * 6.28, r() * 6.28] as const;
  for (let d = 0.9; d < 118; d += 0.5) {
    // it feels its way round grains: slow bends deep down, small ones near the seed
    const a =
      -1.57 +
      0.4 * Math.sin(d * 0.23 + turns[0]) * Math.min(1, d / 14) +
      0.2 * Math.sin(d * 0.71 + turns[1]) * Math.min(1, d / 5) +
      0.09 * Math.sin(d * 1.9 + turns[2]);
    const p = line[line.length - 1] as Point;
    line.push([p[0] + Math.cos(a) * 0.5, p[1] + Math.sin(a) * 0.5]);
  }
  const share = (y: number): number => Math.min(1, Math.max(0, (-y - 0.9) / 115));

  const lateral = (
    p: Point,
    day: number,
    side: number,
    length: number,
    depth: number,
    until: number,
  ): void => {
    const line2 = sweep(
      p[0],
      p[1],
      -1.57 + side * (0.75 + r() * 0.55),
      length,
      -side * (0.35 + r() * 0.6),
      14,
    );
    s.body(line2, (t) => (depth ? 0.5 : 0.26) * (1 - t * 0.7), {
      from: day,
      to: until,
      kind: Kind.Root,
    });
    const fine = Math.floor(length * (depth ? 1.5 : 0.8));
    for (let i = 0; i < fine; i++) {
      const t = 0.15 + r() * 0.8;
      const q = at(line2, t);
      const born = day + (until - day) * t;
      s.stroke(
        sweep(
          q[0],
          q[1],
          -1.57 + (r() < 0.5 ? 1.2 : -1.2) * (0.6 + r()),
          0.7 + r() * 1.6,
          (r() - 0.5) * 1.2,
          4,
        ),
        0.09,
        { from: born, to: born + 1, kind: Kind.Scratch },
        0.4,
      );
    }
    if (depth)
      for (let i = 0; i < 3 + length / 7; i++) {
        const t = 0.2 + r() * 0.75;
        const born = day + (until - day) * t;
        lateral(
          at(line2, t),
          born,
          r() < 0.5 ? 1 : -1,
          length * (0.2 + r() * 0.25),
          depth - 1,
          Math.min(189, born + (until - day) * 0.6 + 1),
        );
      }
  };
  for (let i = 0; i < 40; i++) {
    const y = -(7 + (i / 40) * 100 + r() * 2);
    const p = at(line, share(y));
    const born = dayAt(-y) + 1.5;
    lateral(
      p,
      born,
      i % 2 ? 1 : -1,
      9 + r() * 21 * (1 - share(y) * 0.5),
      1,
      Math.min(189, born + 12 + r() * 40),
    );
  }

  // the one under the lens: a side root that stops where the camera can find it
  const start = at(line, share(-8.5));
  const side = sweep(start[0], start[1], -0.62, 15, -0.5, 60);
  const tip = at(side, 1);
  const q = at(side, 0.95);
  for (let i = 0; i < 900; i++) {
    const t = 0.3 + r() * 0.56;
    const p = at(side, t);
    const b = at(side, Math.min(1, t + 0.02));
    const way = Math.atan2(b[1] - p[1], b[0] - p[0]);
    const sgn = r() < 0.5 ? 1 : -1;
    const ripe = Math.min(1, (0.88 - t) / 0.16);
    const born = 2.2 + t * 1.4;
    s.stroke(
      sweep(
        p[0] - Math.sin(way) * 0.4 * sgn,
        p[1] + Math.cos(way) * 0.4 * sgn,
        way + sgn * (1.25 + r() * 0.5),
        0.3 + ripe * (0.9 + r() * 2.7),
        (r() - 0.5) * 2.2,
        11,
      ),
      0.028,
      { from: born, to: born + 0.5, kind: Kind.Scratch },
      0.55,
    );
  }
  s.body(
    side,
    (t) =>
      0.98 *
      (t > 0.9 ? Math.sqrt(Math.max(0, 1 - ((t - 0.9) / 0.1) ** 2)) : 1) *
      (0.86 + 0.14 * Math.sin(Math.min(1, t) * 2.6)),
    { from: 2.4, to: 3.7, kind: Kind.Root },
  );

  // cut finely, or the growing tip has a corner
  const pieces = (line.length - 1) * 4;
  const main = Array.from({ length: pieces + 1 }, (_, i) => at(line, i / pieces));
  s.body(
    main,
    // thicker only where it leaves the coat
    (t) => Math.max(0.22, 1.02 * (1 - t) ** 0.6 + 0.34 * Math.exp(-t * 90)),
    { from: 1, to: 189, kind: Kind.Root },
    (t) => dayAt(0.9 + t * 115),
  );
  return { tip, angle: Math.atan2(tip[1] - q[1], tip[0] - q[0]) };
}

/** The whole life of one accession, from the seed to the next seed. Pressed, it has no soil around it. */
export function draw(a: Accession, pressed = false): Drawing {
  const s = new Sheet(random(Number(a.id)));
  const r = s.random;
  const H = a.height;
  const lean = (r() < 0.5 ? -1 : 1) * (5 + r() * 5);
  const sx = (y: number): number => {
    const t = Math.max(0, y) / H;
    return lean * Math.sin(t * 2.4) + Math.sin(t * 7 + lean) * 1.3 * Math.min(1, t * 6);
  };
  const { tip, angle } = roots(s);
  const before = s.indices.length;
  soil(s, GROUND, tip);
  if (pressed) s.indices.length = before;
  else palette(s, H * 0.52 - 19);

  const grass = a.leaf === 'grass';
  const cot = grass ? GROUND : 33;
  const TOPS: readonly (readonly [number, number])[] = [
    [2.6, 0.8],
    // up to the first leaves it is all there from the start: the shader unbends and stretches it
    ...(grass ? ([[4, 20]] as const) : ([[3, cot - 0.01]] as const)),
    [6, cot],
    [9, 45],
    [39, 74],
    [69, H * 0.52],
    [99, H * 0.7],
    [121, H],
    [189, H],
  ];
  const risen = (y: number): number => {
    for (let i = 1; i < TOPS.length; i++) {
      const [d1, y1] = TOPS[i] as readonly [number, number];
      const [d0, y0] = TOPS[i - 1] as readonly [number, number];
      if (y <= y1 && y1 > y0) return d0 + ((d1 - d0) * Math.max(0, y - y0)) / (y1 - y0);
    }
    return 121;
  };

  const nodes: { x: number; y: number; side: number; day: number }[] = [];
  const stem: Point[] = [];
  // closer points where the seedling bends double, or the bend has corners
  for (let y = 0.8; y <= H; y += y > cot - 9 && y < cot + 1 ? 0.35 : 1.25) stem.push([sx(y), y]);
  // into the base of the flower, not up to it
  stem.push([sx(H), H + 0.9]);
  const drawStem = (): void => {
    s.body(
      stem,
      (t) => 1.75 * (0.8 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.1))) * (1 - 0.35 * t),
      { from: 2.6, to: 129, kind: Kind.Stem },
      (t) => risen(at(stem, t)[1]),
    );
    if (a.leaf === 'linear' || a.leaf === 'pinnate')
      for (let i = 0; i < H * 3.4; i++) {
        const y = GROUND + 2 + r() * (H - GROUND - 2);
        const side = r() < 0.5 ? 1 : -1;
        s.stroke(
          sweep(
            sx(y) + side * 0.7,
            y,
            1.57 - side * (0.9 + r() * 0.7),
            0.7 + r() * 1.5,
            side * r() * 0.9,
            9,
          ),
          0.075,
          { from: risen(y) + 0.4, to: risen(y) + 1 },
          0.1,
        );
      }
  };

  // leaves of one node: the pair behind the stem first, then the stem, then the pair in front
  const later: (() => void)[] = [];
  const side0 = r() < 0.5 ? 1 : -1;
  let hero: BladeShape | undefined;
  if (grass) {
    for (const [ang, len, from, to] of [
      [1.62, 34, 4, 6],
      [1.3, 58, 6, 9],
      [1.86, 52, 6.5, 9],
      [1.2, 86, 9, 30],
      [1.98, 92, 14, 39],
      [1.02, 102, 39, 69],
    ] as const) {
      const g = { from, to, close: to === 39 };
      const shape = leaf(s, 'grass', sx(GROUND), GROUND - 0.5, ang, len, g);
      if (to === 39) hero = shape;
    }
  } else if (a.cotyledon !== 'none') {
    for (const side of [1, -1])
      later.push(() => {
        blade(
          s,
          sx(cot),
          cot,
          1.57 - side * 1.12,
          a.cotyledon === 'thin' ? 20 : 15.5,
          a.cotyledon === 'none' ? 'oval' : a.cotyledon,
          { from: 2.6, to: 3 },
        );
      });
  }
  const plan: readonly (readonly [number, number, number])[] = [
    [9, 2, 45],
    [39, 2, 74],
    [69, 3, H * 0.52],
    [99, 3, H * 0.7],
    [129, 2, H * 0.9],
  ];
  let y = grass ? 40 : cot;
  let turn = side0;
  for (const [day, count, end] of plan) {
    for (let i = 0; i < count; i++) {
      const ny = y + ((end - y) * (i + 0.85)) / count;
      const t = ny / H;
      const full = grass ? 88 : a.leaf === 'linear' || a.leaf === 'lance' ? 56 : 46;
      const length = full * (day === 9 ? 0.62 : 1) * (1 - Math.max(0, t - 0.35) * 0.95);
      const born = Math.max(risen(ny), day === 9 ? 6.2 : 0);
      const g = {
        from: born,
        to: Math.min(day === 9 ? 9 : 158, born + (day === 9 ? 2.3 : 15)),
        close: false,
      };
      const put = (side: number, close: boolean): void => {
        const isHero = close && day === 39 && !hero && !grass;
        const draft = {
          ...g,
          close: isHero,
          fine: day === 39 || day === 69,
          to: day === 39 ? 39 : g.to,
          from: day === 39 ? Math.min(g.from, 24) : g.from,
        };
        const shape = leaf(s, a.leaf, sx(ny), ny, 1.57 - side * (0.72 + r() * 0.28), length, draft);
        if (isHero) hero = shape;
      };
      if (grass) {
        if (day >= 69 && i < 2) {
          turn = -turn;
          put(turn, false);
        }
      } else if (a.opposite) {
        put(-1, false);
        later.push(() => put(1, i === 1));
      } else {
        turn = -turn;
        const side = turn;
        if (side > 0) later.push(() => put(side, true));
        else put(side, true);
      }
      nodes.push({ x: sx(ny), y: ny, side: turn, day });
    }
    y = end;
  }

  // two side shoots: one flowers late, the other sets the seed we keep
  let head: Point = [sx(H) - 22, H - 22];
  const late = nodes.filter((n) => n.day === 99);
  const [first, second] = late;
  if (!grass && first && second) {
    const shoot = (x: number, y0: number, side: number, length: number): Point => {
      const line = sweep(x, y0, 1.57 - side * 0.78, length, side * 0.62, 22);
      s.body(line, (t) => 1.15 * (1 - 0.35 * t), { from: 84, to: 108, kind: Kind.Stem, flex: 1.5 });
      const p = at(line, 0.5);
      leaf(s, a.leaf, p[0], p[1], 1.57 - side * 1.15, 25, { from: 96, to: 116 });
      return at(line, 1);
    };
    head = shoot(first.x, first.y, -1, 62);
    const other = shoot(second.x, second.y, 1, 46);
    bud(s, a.flower, other[0], other[1], 0.7, 112, 129);
    flower(s, a.flower, other[0], other[1] + (a.flower === 'cockle' ? 9 : 3), 0.66, {
      from: 150,
      to: 158,
      close: false,
    });
  }
  capsule(s, a, head);
  if (!pressed && !grass) petal(s, head[0] + 9, head[1] - 11, 0.64, 15);

  drawStem();
  for (const f of later) f();

  const top: Point = [sx(H), H];
  const cockle = a.flower === 'cockle';
  if (cockle) calyx(s, top[0], top[1], 1, 112, 122, 0.13);
  else bud(s, a.flower, top[0], top[1], 1, 116, 129);
  for (const [dx, dy, r] of RAIN)
    if (cockle || dy < 10) s.drop(top[0] + dx, top[1] + dy, r, 124 + dy * 0.08);
  const throat: Point = [top[0], top[1] + (cockle ? 11.5 : a.flower === 'ear' ? 18 : 6)];
  if (cockle)
    for (let i = 0; i < 5; i++)
      blade(
        s,
        throat[0],
        throat[1] + 1,
        1.57 + 0.63 + i * 1.2566,
        29,
        'tooth',
        { from: 147, to: 151 },
        0.35,
      );
  flower(s, a.flower, throat[0], throat[1], 1.15, { from: 147.5, to: 155.5, close: true });

  const mid = hero?.mid ?? stem;
  const c = at(mid, 0.42);
  const d = at(mid, 0.5);
  return {
    vertices: new Float32Array(s.vertices),
    indices: new Uint32Array(s.indices),
    seed: a.seed,
    marks: {
      ground: GROUND,
      top: H,
      tip,
      tipAngle: angle,
      cotyledon: [sx(cot), cot],
      leaf: c,
      leafAngle: Math.atan2(d[1] - c[1], d[0] - c[0]),
      leafWidth: (hero?.half ?? 3) * 2,
      bud: [top[0], top[1] + 8],
      flower: [throat[0], throat[1] + 3],
      flowerSize: a.flower === 'cluster' ? 26 : a.flower === 'ear' ? 40 : 22,
      head,
      // where the first of the new seeds comes to lie: bare paper beside the capsule
      rest: [head[0] - 13.5, head[1] - 19.5],
    },
  };
}

/** Where water gathers on the bud: under the swelling, on the ribs, between the teeth. */
const RAIN = [
  [-3.3, 4.6, 0.72],
  [3.2, 3.2, 0.8],
  [0.7, 0.2, 0.9],
  [-3.7, 8.6, 0.5],
  [3.7, 8.2, 0.62],
  [-0.9, 6.4, 0.42],
  [-2.6, 15.5, 0.55],
  [2.9, 17.6, 0.6],
  [-1.2, 21.4, 0.45],
] as const;

/** One petal of the finished flower, dry and curled, on its way down. */
function petal(s: Sheet, x: number, y: number, angle: number, length: number): void {
  const N = 36;
  const mid = sweep(x, y, angle, length, 0.9, N);
  const rail = (side: number): Point[] =>
    mid.map((p, i) => {
      const t = i / N;
      // the far edge is round, and a little torn
      const round = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2));
      const b = mid[Math.min(N, i + 1)] ?? p;
      const o = mid[Math.max(0, i - 1)] ?? p;
      const l = Math.hypot(b[0] - o[0], b[1] - o[1]) || 1;
      const w =
        (length * (0.05 + 0.36 * Math.sin(Math.PI * 0.68 * t) ** 1.5) * (side > 0 ? 1 : 0.7) +
          0.22 * Math.sin(t * 23 + side * 2)) *
        round;
      return [p[0] - ((b[1] - o[1]) / l) * w * side, p[1] + ((b[0] - o[0]) / l) * w * side];
    });
  const [a, b] = [rail(1), rail(-1)];
  // it is there, painted, before the lens comes down to it
  s.fill(a, b, { from: 160, to: 160.1, kind: Kind.Pigment });
  for (let i = 1; i < 12; i++)
    s.stroke(
      a.map((p, j) => {
        const q = b[j] ?? p;
        const k = 0.5 + (i / 12 - 0.5) * (0.4 + 0.6 * (j / N));
        return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k] as Point;
      }),
      0.13,
      { from: 160, to: 160.1 },
      0.1,
    );
  s.stroke([...a, ...[...b].reverse()], 0.16, { from: 160, to: 160.1 }, 0.5);
}

/** While nothing happens, somebody mixes the colour of the flower on the empty part of the sheet. */
function palette(s: Sheet, y: number): void {
  const dabs = [
    [6, 55, 2.9, 0.1],
    [15.5, 56.5, 2.3, 0.4],
    [7, 47, 3.4, 0.66],
    [16.5, 47.5, 4, 0.86],
    [12, 39.2, 5, 1],
  ] as const;
  dabs.forEach(([dx, dy, r, close], i) => s.dab(dx, y + dy, r, close, 60 + i * 1.3));
  const m = { from: 67, to: 68 };
  // the last one is right, and gets a tick
  s.stroke(
    [
      [18.4, y + 38.2],
      [19.5, y + 36.4],
      [20.3, y + 37.4],
      [22.8, y + 42.6],
    ],
    0.5,
    m,
    0.3,
  );
  for (const [dx, dy, r] of dabs.slice(0, 2))
    s.stroke(sweep(dx - r * 1.2, y + dy - r * 0.7, 0.5, r * 2.8, 0.15, 6), 0.32, m, 0.2);
}

/** Ripe and open at the top. The seeds that fall from it are the real ones again. */
function capsule(s: Sheet, a: Accession, p: Point): void {
  const g = { from: 160, to: 178 };
  const pod = a.flower === 'pea';
  const h = pod ? 24 : 15;
  const line = Array.from(
    { length: 16 },
    (_, i) => [p[0] + (pod ? Math.sin(i / 8) * 3 : 0), p[1] - 1 + (h * i) / 15] as Point,
  );
  s.body(
    line,
    (t) =>
      (pod ? 5 : 1 + 10 * Math.sin(Math.PI * (0.02 + t * 0.78)) ** 0.75) *
      (pod ? Math.sin(Math.PI * (0.06 + t * 0.9)) ** 0.5 : 1),
    { ...g, kind: Kind.Stem, flex: 1 },
  );
  for (let i = -2; i <= 2; i++)
    blade(
      s,
      p[0] + i * 1.3,
      p[1] + h * 0.92,
      1.57 - i * 0.42,
      pod ? 4 : 9,
      'thin',
      { from: 172, to: 180 },
      0.3,
    );
}
