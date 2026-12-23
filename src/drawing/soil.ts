import { at, Kind, type Point, type Sheet, sweep } from './pen';

/** Everything already in the ground when the seed arrives. It appears as the wash spreads. */
const LAID = { from: 1.25, to: 1.9 };
const GOUACHE = { ...LAID, kind: Kind.Scratch };

/** A clod or a pebble cut the engraver's way: flat faces, each with lines in its own direction. */
function stone(s: Sheet, x: number, y: number, rx: number, ry: number, fine: number): void {
  const r = s.random;
  const n = rx < 0.6 ? 6 : 7 + Math.floor(r() * 3);
  const turn = r() * 6.28;
  const corners = Array.from({ length: n }, (_, i) => {
    const a = turn - ((i + (r() - 0.5) * 0.5) / n) * 6.283;
    const q = 0.84 + r() * 0.2;
    return [x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q] as Point;
  });
  const corner = (i: number): Point => corners[((i % n) + n) % n] as Point;
  // every corner is worn: the outline cuts across it
  const ring: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const p = corner(i);
    for (const [o, k] of [
      [corner(i - 1), 0.2],
      [corner(i - 1), 0.07],
      [corner(i + 1), 0.07],
      [corner(i + 1), 0.2],
    ] as const)
      ring.push([p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k]);
  }
  const half = Math.floor(ring.length / 2);
  s.fill(ring.slice(0, half + 1), ring.slice(half).reverse(), { ...LAID, kind: Kind.Stone });
  const peak: Point = [x + (r() - 0.7) * rx * 0.4, y + (r() - 0.1) * ry * 0.4];
  const w = Math.min(0.15, 0.03 + rx * 0.022);
  for (let i = 0; i < n; i++) {
    const a = corner(i);
    const b = corner(i + 1);
    const out = Math.atan2((a[1] + b[1]) / 2 - y, (a[0] + b[0]) / 2 - x);
    // the lamp stands to the upper left
    const lit = Math.max(0, 0.5 + 0.5 * Math.cos(out - 2.3));
    s.stroke([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], w * (0.5 + 1.3 * lit), GOUACHE, 0.5);
    if (i % 2 && fine > 1)
      s.stroke([a, [(a[0] + peak[0]) / 2, (a[1] + peak[1]) / 2], peak], w * 0.7, GOUACHE, 0.15);
    if (lit < 0.3 || rx < 0.25) continue;
    const lines = Math.round(fine * (0.5 + lit));
    for (let j = 1; j < lines; j++) {
      const t = (j / lines) * (0.55 + 0.4 * lit);
      const q = (e: Point, k: number): Point => [
        e[0] + (peak[0] - e[0]) * k,
        e[1] + (peak[1] - e[1]) * k,
      ];
      const c = q(a, t + 0.02);
      const d = q(b, t + r() * 0.05);
      const cut = 0.06 + r() * 0.14;
      s.stroke(
        [at([c, d], cut), at([c, d], 0.5), at([c, d], 1 - cut)],
        w * (0.35 + 0.5 * lit),
        GOUACHE,
        0.12,
      );
    }
  }
}

function thread(
  s: Sheet,
  x: number,
  y: number,
  angle: number,
  length: number,
  depth: number,
): void {
  const r = s.random;
  const line = sweep(x, y, angle, length, (r() - 0.5) * 1.5, 18);
  s.stroke(
    line,
    0.075 + depth * 0.03,
    { from: 1.3, to: 9, kind: Kind.Thread, phase: r() * 6.28 },
    0.6,
  );
  if (!depth) return;
  const forks = 2 + Math.floor(r() * 2);
  for (let i = 0; i < forks; i++) {
    const p = at(line, 0.3 + r() * 0.7);
    thread(s, p[0], p[1], angle + (r() - 0.5) * 1.9, length * (0.45 + r() * 0.3), depth - 1);
  }
}

const STONES: readonly (readonly [number, number, number, number])[] = [
  [-27, -7, 6.5, 4.4],
  [31, -15, 5, 4],
  [-14, -30, 3.4, 2.5],
  [24, -41, 10, 7],
  [-34, -64, 11, 7.5],
  [16, -66, 5, 3.4],
  [-15, -78, 6.4, 5],
  [35, -86, 12, 8.4],
  [-37, -98, 9, 7],
  [11, -108, 6, 4.4],
  [54, -28, 7, 5],
  [-57, -24, 6, 5],
  [62, -60, 9, 7],
  [-66, -76, 12, 8],
  [72, -104, 14, 9],
];

export function soil(s: Sheet, ground: number, tip: Point): void {
  const r = s.random;
  for (const [x, y, rx, ry] of STONES) stone(s, x, y, rx, ry, Math.round(5 + rx * 0.9));
  const lens = (x: number, y: number, k: number): boolean =>
    Math.hypot(x, y * 0.8) < 9 * k || Math.hypot(x - tip[0], y - tip[1]) < 10 * k;
  for (let i = 0; i < 260; i++) {
    const x = (r() - 0.5) * 180;
    const y = ground - 2.5 - r() * 120;
    const q = 0.3 + r() ** 3 * 1.9;
    if (!lens(x, y, 1)) stone(s, x, y, q, q * (0.6 + r() * 0.3), q > 0.9 ? 4 : 1);
  }
  // under the lens the soil is grains of sand, sorted by nobody
  for (const [cx, cy, n] of [
    [0, -1, 150],
    [tip[0], tip[1], 230],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28;
      const d = 2.5 + r() ** 0.8 * 9.5;
      const x = cx + Math.cos(a) * d * 1.25;
      const y = cy + Math.sin(a) * d;
      const q = 0.07 + r() ** 4 * 0.62;
      if (y < ground - 3 && Math.abs(x) > 1.2)
        stone(s, x, y, q, q * (0.65 + r() * 0.3), q > 0.3 ? 6 : 2);
    }
  // stipple, in drifts
  for (let i = 0; i < 2600; i++) {
    const x = (r() - 0.5) * 190;
    const y = ground - 0.8 - r() ** 1.5 * 124;
    if (
      Math.sin(x * 0.21 + y * 0.13) + Math.sin(y * 0.31 - x * 0.07) + r() * 1.6 < 0.4 ||
      lens(x, y, 0.9)
    )
      continue;
    const l = 0.1 + r() * 0.32;
    const a = r() * 3.14;
    s.stroke(
      [
        [x, y],
        [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5],
        [x + Math.cos(a) * l, y + Math.sin(a) * l],
      ],
      0.1 + r() * 0.12,
      GOUACHE,
      0.7,
    );
  }
  // the turf above lets down its own fine roots
  for (let i = 0; i < 110; i++) {
    const x = (r() - 0.5) * 190;
    if (Math.abs(x) < 6) continue;
    const l = 4 + r() ** 2 * 22;
    const line = sweep(x, ground - 0.4, -1.57 + (r() - 0.5) * 0.9, l, (r() - 0.5) * 2.4, 14);
    s.stroke(line, 0.12, GOUACHE, 0.3);
    for (let j = 0; j < l / 4; j++) {
      const p = at(line, 0.2 + r() * 0.7);
      s.stroke(
        sweep(p[0], p[1], -1.57 + (r() - 0.5) * 2.4, 1 + r() * 3, r() - 0.5, 5),
        0.07,
        GOUACHE,
        0.3,
      );
    }
  }
  for (const [x, y, a] of [
    [-26, -56, 0.4],
    [18, -68, 2.2],
    [-9, -76, 0.2],
    [30, -84, 2.8],
  ] as const)
    thread(s, x, y, a, 17, 3);

  // a worm in its own tunnel
  const tunnel = sweep(-62, -39, 0.35, 47, -1.1, 34);
  const wall = (side: number): Point[] =>
    tunnel.map((p, i) => {
      const q = tunnel[Math.min(33, i + 1)] ?? p;
      const o = tunnel[Math.max(0, i - 1)] ?? p;
      const l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
      const w = 2.1 + Math.sin(i * 1.7) * 0.18;
      return [p[0] - ((q[1] - o[1]) / l) * w * side, p[1] + ((q[0] - o[0]) / l) * w * side];
    });
  for (const side of [1, -1]) s.stroke(wall(side), 0.3, { ...LAID, kind: Kind.Scratch }, 0.5);
  s.body(
    tunnel.slice(9, 31),
    (t) => 2.7 * Math.min(1, Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.02)) ** 0.35),
    { ...LAID, kind: Kind.Worm },
  );

  // the surface: crumbs, and what is left of last year's grass
  for (let i = 0; i < 420; i++) {
    const x = (r() - 0.5) * 210;
    const y = ground + Math.sin(x * 0.3) * 0.5 + Math.sin(x * 0.071 + 1) * 0.5;
    const q = 0.25 + r() ** 2 * 0.9;
    s.stroke(
      sweep(x - q, y + r() * 0.35, 0.5, q * 2, -1, 5),
      q * 1.1,
      { ...LAID, kind: Kind.Ink },
      0.5,
    );
  }
  for (let i = 0; i < 130; i++) {
    const x = (r() - 0.5) * 210;
    if (Math.abs(x) < 9) continue;
    s.stroke(
      sweep(x, ground - 0.2, 1.57 + (r() - 0.5) * 1.5, 0.8 + r() ** 3 * 6, (r() - 0.5) * 1.8, 7),
      0.13,
      { ...LAID, kind: Kind.Ink, flex: 0.5 },
      0.12,
    );
  }
}
