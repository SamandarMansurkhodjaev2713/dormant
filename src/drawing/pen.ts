import type { SeedName } from '../content/accessions';

export type Point = readonly [number, number];

/** What the shader does with a piece of the drawing. */
export const Kind = {
  /** Dark ink on paper. */
  Ink: 0,
  /** Bare paper: hides what is behind a leaf or a petal. */
  Paper: 1,
  /** The flower's own colour. */
  Pigment: 2,
  /** Ink above the soil line, scratched white inside the wash below it. */
  Scratch: 3,
  /** A root: paper body with its own edges, shading and cells. */
  Root: 4,
  /** A stem: the same idea with ribs and nodes. */
  Stem: 5,
  /** A stone or a clod: a lighter wash inside the dark one. */
  Stone: 6,
  /** A living thread of fungus, light travels along it. */
  Thread: 7,
  /** The worm: moves a little inside its burrow. */
  Worm: 8,
  /** A dab of paint beside the drawing: the colour is being mixed. */
  Dab: 9,
  /** Rain water hanging from the bud. */
  Drop: 10,
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface Mark {
  readonly from: number;
  readonly to: number;
  readonly kind?: Kind;
  /** How far the end of the piece may swing in the wind, sheet units. */
  readonly flex?: number;
  readonly phase?: number;
  /** Where on the leaf this stroke starts, 0 at the stem and 1 at the tip. */
  readonly root?: number;
  /** And where it ends. */
  readonly tip?: number;
}

export const FLOATS = 11;

/** Small, repeatable generator: the accession number alone decides every line. */
export function random(seed: number): () => number {
  let a = Math.imul(seed, 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Walk `length` from a point, turning by `bend` radians on the way. */
export function sweep(x: number, y: number, angle: number, length: number, bend: number, n = 8) {
  const out: Point[] = [[x, y]];
  let a = angle;
  for (let i = 1; i <= n; i++) {
    a += bend / n;
    x += (Math.cos(a) * length) / n;
    y += (Math.sin(a) * length) / n;
    out.push([x, y]);
  }
  return out;
}

export const at = (line: readonly Point[], t: number): Point => {
  const k = Math.min(line.length - 1.0001, Math.max(0, t * (line.length - 1)));
  const i = Math.floor(k);
  const a = line[i] as Point;
  const b = line[i + 1] ?? a;
  return [a[0] + (b[0] - a[0]) * (k - i), a[1] + (b[1] - a[1]) * (k - i)];
};

const direction = (line: readonly Point[], i: number): Point => {
  const a = line[Math.max(0, i - 1)] as Point;
  const b = line[Math.min(line.length - 1, i + 1)] as Point;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};

/**
 * Collects the whole drawing into one vertex buffer. Every vertex knows the day it appears,
 * so growing the plant is a single number in the shader and never a new upload.
 */
export class Sheet {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];
  constructor(readonly random: () => number) {}

  private put(
    p: Point,
    n: Point,
    half: number,
    side: number,
    day: number,
    along: number,
    m: Mark,
    t: number,
  ): void {
    const base = m.root ?? 0;
    const reach = base + ((m.tip ?? 1) - base) * t;
    this.vertices.push(
      p[0],
      p[1],
      n[0],
      n[1],
      half,
      side,
      day,
      along,
      (m.flex ?? 0) * reach * reach,
      m.phase ?? 0,
      m.kind ?? Kind.Ink,
    );
  }

  private strip(count: number): void {
    const base = this.vertices.length / FLOATS - count * 2;
    for (let i = 0; i < count - 1; i++) {
      const k = base + i * 2;
      this.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }

  /**
   * One stroke of a flexible nib. It is thin where it lands and leaves, heavy on the way down,
   * and heavier still in a bend, because a hand slows there and the ink keeps coming.
   */
  stroke(line: readonly Point[], width: number, m: Mark, keep = 0.22): void {
    const n = line.length;
    const wobble = 0.9 + this.random() * 0.2;
    let along = 0;
    for (let i = 0; i < n; i++) {
      const p = line[i] as Point;
      const d = direction(line, i);
      const before = direction(line, i - 1);
      const t = i / (n - 1);
      const turn = Math.min(1, Math.abs(d[0] * before[1] - d[1] * before[0]) * 3);
      const swell = keep + (1 - keep) * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)) ** 0.62;
      const down = 0.86 + 0.24 * Math.max(0, -d[1]) + 0.22 * turn;
      const half = (width / 2) * swell * down * wobble;
      if (i)
        along += Math.hypot(p[0] - (line[i - 1] as Point)[0], p[1] - (line[i - 1] as Point)[1]);
      const day = m.from + (m.to - m.from) * t;
      const normal: Point = [-d[1], d[0]];
      this.put(p, normal, half, -1, day, along, m, t);
      this.put(p, normal, half, 1, day, along, m, t);
    }
    this.strip(n);
  }

  /** A body of varying width: roots and stems. Width is given in sheet units at each point. */
  body(
    line: readonly Point[],
    widths: (t: number) => number,
    m: Mark,
    days?: (t: number) => number,
  ) {
    const n = line.length;
    let along = 0;
    for (let i = 0; i < n; i++) {
      const p = line[i] as Point;
      const d = direction(line, i);
      const t = i / (n - 1);
      if (i)
        along += Math.hypot(p[0] - (line[i - 1] as Point)[0], p[1] - (line[i - 1] as Point)[1]);
      const day = days ? days(t) : m.from + (m.to - m.from) * t;
      this.put(p, [-d[1], d[0]], widths(t) / 2, -1, day, along, m, t);
      this.put(p, [-d[1], d[0]], widths(t) / 2, 1, day, along, m, t);
    }
    this.strip(n);
  }

  /** The area between two edges, filled as one piece. */
  fill(left: readonly Point[], right: readonly Point[], m: Mark, sides: Point = [-1, 1]): void {
    const n = Math.min(left.length, right.length);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const day = m.from + (m.to - m.from) * t;
      this.put(left[i] as Point, [0, 0], 0, sides[0], day, t, m, t);
      this.put(right[i] as Point, [0, 0], 0, sides[1], day, t, m, t);
    }
    this.strip(n);
  }

  /** A round of wet paint. `close` says how near it came to the right colour, 0 to 1. */
  /** A drop hangs at x, y, fills up, lets go and is replaced by the next one. */
  drop(x: number, y: number, r: number, from: number): void {
    const phase = this.random();
    const base = this.vertices.length / FLOATS;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const)
      this.vertices.push(x, y, a * r, b * r, 0, a, from, b, 1.4, phase, Kind.Drop);
    this.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  dab(x: number, y: number, r: number, close: number, from: number): void {
    const phase = this.random() * 6.28;
    const base = this.vertices.length / FLOATS;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const)
      this.vertices.push(x + a * r, y + b * r, 0, 0, 0, a, from, b, close, phase, Kind.Dab);
    this.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
}

export interface Drawing {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
  readonly marks: Landmarks;
  readonly seed: SeedName;
}

/** Places on the plant the camera needs to find. */
export interface Landmarks {
  readonly ground: number;
  readonly top: number;
  readonly tip: Point;
  readonly tipAngle: number;
  readonly cotyledon: Point;
  readonly leaf: Point;
  readonly leafAngle: number;
  readonly leafWidth: number;
  readonly bud: Point;
  readonly flower: Point;
  readonly flowerSize: number;
  readonly head: Point;
  readonly rest: Point;
}
