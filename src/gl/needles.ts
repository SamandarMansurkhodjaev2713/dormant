import type { SeedData } from './seed-file';

export interface Rime {
  readonly position: Float32Array<ArrayBuffer>;
  readonly normal: Float32Array<ArrayBuffer>;
  readonly root: Float32Array<ArrayBuffer>;
}
type V = readonly [number, number, number];

/** The same number for the same place every time, so the frost does not change between visits. */
function dice(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = ([x, y, z]: V): V => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
/** a, and b taken k times. */
const add = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/**
 * Hoarfrost: needles of ice standing on the raised parts of the coat, in small sheaves, each one a pyramid
 * of three faces. A needle remembers where it is rooted and melts back into that point.
 * There are a hundred thousand corners in it, so it grows on the other thread with the plant.
 */
export function needles({ position, normal, color }: SeedData, sheaves: number): Rime {
  const total = position.length / 4;
  const place: number[] = [];
  const face: number[] = [];
  const root: number[] = [];
  const stride = Math.max(1, Math.floor(total / (sheaves * 4)));
  const read = (from: ArrayLike<number>, v: number): V => [
    from[v * 4] ?? 0,
    from[v * 4 + 1] ?? 0,
    from[v * 4 + 2] ?? 0,
  ];
  for (let v = 0; v < total; v += stride) {
    const raised = (color[v * 4 + 3] ?? 0) / 255;
    const [px, py, pz] = read(position, v);
    const at: V = [px / 32767, py / 32767, pz / 32767];
    // frost comes in drifts, thicker on what faces the cold air above
    const drift =
      Math.sin(at[0] * 5.1 + 1) * Math.sin(at[1] * 6.3 + 2) * Math.sin(at[2] * 5.7 + 4) * 0.5 + 0.5;
    if (raised < 0.55 || dice(v) > (raised - 0.4) * (0.35 + drift)) continue;
    const out = unit(read(normal, v));
    for (let k = 0; k < 4; k++) {
      const r = (n: number): number => (dice(v * 7 + k * 31 + n) - 0.5) * 1.5;
      const up = unit([out[0] + r(1), out[1] + r(2), out[2] + r(3)]);
      const side = unit(cross([-up[1], up[0] + 0.01, 0.3], up));
      const over = cross(up, side);
      const long = (0.013 + 0.05 * dice(v + k * 13) ** 3) * (0.6 + 0.8 * drift);
      const wide = 0.0034 + long * 0.045;
      const tip = add(at, up, long);
      const foot = (i: number): V => {
        const turn = (i * Math.PI * 2) / 3;
        const low = add(at, out, -0.006);
        return add(add(low, side, Math.cos(turn) * wide), over, Math.sin(turn) * wide);
      };
      const ring = [foot(0), foot(1), foot(2), foot(0)] as const;
      for (const i of [0, 1, 2] as const) {
        const a = ring[i];
        const b = ring[i + 1] ?? a;
        const n = unit(cross(add(tip, b, -1), add(a, b, -1)));
        for (const p of [a, b, tip]) {
          place.push(...p);
          face.push(...n);
          root.push(...at);
        }
      }
    }
  }
  return {
    position: new Float32Array(place),
    normal: new Float32Array(face),
    root: new Float32Array(root),
  };
}
