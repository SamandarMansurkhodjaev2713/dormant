import { at, Kind, type Point, type Sheet, sweep } from './pen';

/** Everything already in the ground when the seed arrives. It appears as the wash spreads. */
const LAID = { from: 1.25, to: 1.9 };
const GOUACHE = { ...LAID, kind: Kind.Scratch };

/**
 * A pebble the engraver's way: lines follow its outline inwards, close together on the lit side
 * and gone in the shade.
 */
function stone(s: Sheet, x: number, y: number, rx: number, ry: number, fine: number): void {
  const r = s.random;
  const small = rx < 0.6;
  const n = small ? 12 : 40;
  const lumps = [2, 3, 5, 8].map(
    (k) => [k, r() * 6.28, (0.16 * (0.6 + r() * 0.8)) / k ** 0.8] as const,
  );
  const flat = r() * 6.28;
  const radius = (a: number): number => {
    let q = 0.93;
    for (const [k, p, h] of lumps) q += h * Math.sin(k * a + p);
    // one side was broken off and has worn since
    return Math.min(q, 0.78 / Math.max(0.3, Math.cos(a - flat)));
  };
  const peak: Point = [x - rx * (0.1 + r() * 0.2), y + ry * (0.1 + r() * 0.2)];
  const edge = (a: number, k: number): Point => {
    const q = radius(a);
    const px = x + Math.cos(a) * rx * q;
    const py = y + Math.sin(a) * ry * q;
    return [px + (peak[0] - px) * k, py + (peak[1] - py) * k];
  };
  const arc = (from: number, to: number, k: number, m: number): Point[] =>
    Array.from({ length: m + 1 }, (_, i) => edge(from + ((to - from) * i) / m, k));
  s.fill(arc(1.57, 1.57 + Math.PI, 0, n / 2), arc(1.57, 1.57 - Math.PI, 0, n / 2), {
    ...LAID,
    kind: Kind.Stone,
  });
  const w = Math.min(0.13, 0.028 + rx * 0.018);
  // the lamp stands to the upper left: the outline swells there and almost dies on the far side
  s.stroke(arc(2.3 - 2.5, 2.3 + 2.5, 0, n), w * 1.9, GOUACHE, 0.12);
  s.stroke(arc(2.3 + 2.4, 2.3 + 3.9, 0, 8), w * 0.6, GOUACHE, 0.5);
  if (rx < 0.2) return;
  const lines = fine + Math.round(rx * 1.4);
  for (let j = 1; j <= lines; j++) {
    const k = (j / (lines + 1)) ** 0.9 * 0.92;
    const reach = (1.75 - k * 0.8) * (0.7 + r() * 0.4);
    const mid = 2.3 + (r() - 0.5) * 0.7;
    // an engraver lifts the burin now and then
    const gap = mid + (r() - 0.5) * reach;
    for (const [from, to] of [
      [mid - reach, gap - 0.05],
      [gap + 0.05, mid + reach],
    ] as const)
      if (to - from > 0.15)
        s.stroke(arc(from, to, k, small ? 4 : 10), w * (0.95 - k * 0.45), GOUACHE, 0.1);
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
  [26, -22, 5, 4],
  [-14, -30, 3.4, 2.5],
  [37, -31, 9, 6.2],
  [-34, -64, 11, 7.5],
  [27, -70, 4.4, 3.2],
  [-15, -78, 6.4, 5],
  [35, -86, 12, 8.4],
  [-37, -98, 9, 7],
  [11, -108, 6, 4.4],
  [57, -33, 7, 5],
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
    if (Math.abs(x) < 12) continue;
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
  const tunnel = sweep(43, -45, 3.62, 47, -0.98, 34);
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
