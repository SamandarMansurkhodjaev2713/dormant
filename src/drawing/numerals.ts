import { at, type Point } from './pen';

/** One or two movements of the hand for each figure, in a box 100 wide and 140 high. */
const HAND: Record<string, readonly (readonly Point[])[]> = {
  '-': [
    [
      [14, 82],
      [40, 74],
      [66, 80],
    ],
  ],
  0: [
    [
      [60, 13],
      [34, 20],
      [16, 62],
      [20, 110],
      [44, 132],
      [72, 112],
      [84, 66],
      [74, 24],
      [54, 12],
      [42, 24],
    ],
  ],
  1: [
    [
      [28, 44],
      [50, 26],
      [63, 9],
      [58, 50],
      [50, 100],
      [46, 133],
    ],
  ],
  2: [
    [
      [24, 44],
      [30, 19],
      [56, 10],
      [76, 28],
      [68, 60],
      [42, 92],
      [15, 127],
      [32, 119],
      [56, 126],
      [76, 131],
      [92, 112],
    ],
  ],
  3: [
    [
      [24, 32],
      [44, 11],
      [70, 17],
      [71, 42],
      [46, 62],
      [71, 71],
      [80, 98],
      [62, 128],
      [34, 133],
      [15, 112],
    ],
  ],
  4: [
    [
      [60, 8],
      [40, 50],
      [13, 93],
      [50, 89],
      [92, 84],
    ],
    [
      [70, 52],
      [63, 96],
      [56, 136],
    ],
  ],
  5: [
    [
      [84, 12],
      [58, 17],
      [41, 14],
      [32, 62],
      [56, 54],
      [78, 74],
      [74, 110],
      [48, 133],
      [17, 120],
    ],
  ],
  6: [
    [
      [78, 12],
      [46, 34],
      [22, 80],
      [24, 116],
      [48, 133],
      [74, 112],
      [75, 84],
      [54, 72],
      [29, 94],
    ],
  ],
  7: [
    [
      [16, 30],
      [28, 14],
      [52, 20],
      [88, 13],
      [67, 50],
      [49, 92],
      [42, 136],
    ],
  ],
  8: [
    [
      [75, 26],
      [52, 10],
      [30, 24],
      [38, 50],
      [66, 76],
      [72, 110],
      [48, 133],
      [22, 114],
      [32, 82],
      [64, 54],
      [76, 24],
    ],
  ],
  9: [
    [
      [77, 34],
      [58, 12],
      [32, 20],
      [24, 48],
      [42, 66],
      [68, 52],
      [79, 24],
      [75, 70],
      [63, 112],
      [38, 136],
    ],
  ],
};

const curve = (p: readonly Point[], per = 16): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [
      p[Math.max(0, i - 1)],
      p[i],
      p[i + 1],
      p[Math.min(p.length - 1, i + 2)],
    ] as [Point, Point, Point, Point];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const f = (k: 0 | 1): number =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p[p.length - 1] as Point);
  return out;
};
const n = (v: number): string => (Math.round(v * 10) / 10).toString();
const path = (p: readonly Point[]): string => `M${p.map((q) => `${n(q[0])} ${n(q[1])}`).join('L')}`;

/** A pointed nib spreads on the way down and closes on the way up. */
function inked(line: readonly Point[]): string {
  const left: string[] = [];
  const right: string[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 3)] as Point;
    const b = line[Math.min(line.length - 1, i + 3)] as Point;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = i / (line.length - 1);
    const press = 2.1 + 8 * Math.max(0, (b[1] - a[1]) / l) ** 1.7;
    const half =
      (press * Math.min(1, 0.35 + t * 5, 0.3 + (1 - t) * 6)) / 2 + Math.sin(i * 1.3) * 0.06;
    const [x, y] = [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half];
    left.push(`${n(p[0] + x)} ${n(p[1] + y)}`);
    right.unshift(`${n(p[0] - x)} ${n(p[1] - y)}`);
  });
  return `M${left.join('L')}L${right.join('L')}Z`;
}

let serial = 0;
/** The number as a hand would write it. The mask lets the page write it again, stroke by stroke. */
export function numeral(value: number | string): string {
  const id = `n${serial++}`;
  let x = 0;
  let ink = '';
  let trail = '';
  let order = 0;
  for (const digit of String(value)) {
    for (const move of HAND[digit] ?? []) {
      const line = curve(move).map((p): Point => [p[0] + x - (p[1] - 140) * 0.2, p[1]]);
      ink += inked(line);
      const thin = Array.from({ length: 40 }, (_, i) => at(line, i / 39));
      trail += `<path pathLength="1" style="--i:${order++}" d="${path(thin)}"/>`;
    }
    x += digit === '1' ? 62 : 90;
  }
  return `<svg class="figure" viewBox="6 0 ${x + 34} 142" aria-hidden="true" focusable="false"><mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="${x + 90}" height="190"><g fill="none" stroke="#fff" stroke-width="21" stroke-linecap="round" stroke-linejoin="round">${trail}</g></mask><path mask="url(#${id})" d="${ink}"/></svg>`;
}
