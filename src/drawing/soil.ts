import { at, Kind, type Point, type Sheet, sweep } from './pen';

/** Everything already in the ground when the seed arrives. It appears as the wash spreads. */
const LAID = { from: 1.25, to: 1.9 };

function outline(r: () => number, x: number, y: number, rx: number, ry: number): Point[] {
  const corners = 9;
  const reach = Array.from({ length: corners }, () => 0.8 + r() * 0.28);
  const turn = r() * 6.28;
  return Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const k = (((a + turn) / (Math.PI * 2)) * corners) % corners;
    const j = Math.floor(k);
    const f = (k - j) ** 2 * (3 - 2 * (k - j));
    const q = (reach[j] ?? 1) * (1 - f) + (reach[(j + 1) % corners] ?? 1) * f;
    return [x + Math.sin(a) * rx * q, y + Math.cos(a) * ry * q] as Point;
  });
}

function stone(s: Sheet, x: number, y: number, rx: number, ry: number, lines: number): void {
  const r = s.random;
  const ring = outline(r, x, y, rx, ry);
  const right = ring.slice(0, 21);
  const left = ring.slice(20).reverse();
  s.fill(left, right, { ...LAID, kind: Kind.Stone });
  s.stroke(ring, Math.min(0.42, rx * 0.09), { ...LAID, kind: Kind.Scratch }, 0.6);
  // light comes from the upper left, so the scratches gather there and leave the far side dark
  for (let i = 1; i < lines; i++) {
    const t = i / lines;
    const a = at(left, t * 0.92);
    const b = at(right, t * 0.92 + 0.04);
    const reach = (0.62 - t * 0.42) * (0.75 + r() * 0.5);
    const p = (k: number): Point => [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * ry * 0.13,
    ];
    if (reach > 0.08)
      s.stroke(
        [p(0.05), p(0.05 + reach * 0.35), p(0.05 + reach * 0.7), p(0.05 + reach)],
        Math.min(0.24, rx * 0.05),
        { ...LAID, kind: Kind.Scratch },
      );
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
  for (const [x, y, rx, ry] of STONES) stone(s, x, y, rx, ry, Math.round(8 + rx * 1.7));
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 170;
    if (Math.abs(x) < 6) continue;
    const q = 0.4 + r() * 1.3;
    stone(s, x, ground - 3 - r() * 118, q, q * 0.75, 4);
  }
  // grit round the root tip, where the lens goes
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.28;
    const d = 2.6 + r() * 8;
    const q = 0.12 + r() ** 2 * 0.75;
    stone(s, tip[0] + Math.cos(a) * d * 1.4, tip[1] + Math.sin(a) * d, q, q * 0.8, q > 0.3 ? 7 : 4);
  }
  for (let i = 0; i < 900; i++) {
    const x = (r() - 0.5) * 190;
    const y = ground - 1.2 - r() ** 1.4 * 122;
    const l = 0.4 + r() * 1.5;
    s.stroke(
      [
        [x, y],
        [x + l * 0.5, y + (r() - 0.5) * 0.5],
        [x + l, y + (r() - 0.5) * 0.8],
      ],
      0.13 + r() * 0.14,
      { ...LAID, kind: Kind.Scratch },
    );
  }
  // the turf above lets down its own fine roots
  for (let i = 0; i < 70; i++) {
    const x = (r() - 0.5) * 180;
    if (Math.abs(x) < 7) continue;
    const l = 5 + r() * 18;
    s.stroke(
      sweep(x, ground - 0.4, -1.57 + (r() - 0.5) * 0.7, l, (r() - 0.5) * 1.4, 8),
      0.2,
      { ...LAID, kind: Kind.Scratch },
      0.4,
    );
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

  for (let i = 0; i < 520; i++) {
    const x = (i / 520 - 0.5) * 230 + r() * 0.4;
    const y = ground + Math.sin(x * 0.3) * 0.5 + (r() - 0.6) * 0.8;
    s.stroke(
      [
        [x, y],
        [x + 0.6 + r(), y + r() * 0.5],
        [x + 1.4 + r() * 1.8, y - r() * 0.3],
      ],
      0.3,
      { ...LAID, kind: Kind.Ink },
    );
  }
}
