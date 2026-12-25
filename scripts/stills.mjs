// Photographs the drawing itself: whole plants for the letters page, and the scenes a browser without
// WebGL shows instead of the canvas, and every seed as the first screen has it before the lens is ready.
// node scripts/stills.mjs [plants|scenes|poses]
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const only = process.argv[2];
const server = await createServer({ server: { port: 5408, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({
  viewport: { width: 1600, height: 1600 },
  deviceScaleFactor: 1,
});
page.on('pageerror', (e) => console.error(e.message));
await page.goto('http://localhost:5408/letters.html');

const shoot = (jobs) =>
  page.evaluate(async (list) => {
    const { Stage } = await import('/src/gl/stage.ts');
    const { ACCESSIONS } = await import('/src/content/accessions.ts');
    const { draw } = await import('/src/drawing/plant.ts');
    const { readSeed } = await import('/src/gl/seed-file.ts');
    const root = new URL('./', location.href).href;
    const out = {};
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    let stage;
    for (const { name, seed, size, act, time, shot, day, inked, dry, pose } of list) {
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${size[0]}px;height:${size[1]}px`;
      stage ??= new Stage(canvas, root);
      stage.resize();
      const a = ACCESSIONS.find((one) => one.seed === seed);
      await stage.load(a);
      // a pressed plant was washed first: no soil on it
      if (shot) stage.put({ seed: await readSeed(root, seed, false), drawing: draw(a, true) }, a);
      const [w, h] = size;
      stage.arrange({ wide: w / h, upright: w < h, below: 0.39, above: 0 });
      stage.land();
      if (shot) {
        const { marks } = stage.drawing;
        const [low, high] = [-140, marks.flower[1] + (seed === 'triticum' ? 66 : 34)];
        const h = high - low;
        const at = { x: marks.flower[0] * 0.5, y: low + h / 2, h, roll: 0 };
        const still = {
          id: name,
          grown: [day, day],
          from: at,
          to: at,
          engrave: [1, 1],
          air: [0, 0],
        };
        stage.acts = [
          { ...still, flood: dry ? [900, 900] : [-900, -900], tone: [0.885, 0.915, 0.89] },
        ];
      }
      const input = {
        time: time ?? act,
        inked: inked ?? 9,
        hand: { x: 0, y: 0, speed: 0, on: false },
        // under the ground the pen keeps off the words on a picture too: white lines run through white letters
        words: {
          x: size[0] * 0.2,
          y: size[1] * 0.4,
          w: size[0] * 0.2,
          h: size[1] * 0.36,
          on: [1, 2, 6].includes(act) && !shot,
        },
        led: false,
        reduced: true,
      };
      for (let i = 0; i < 3; i++) stage.frame(0.016, input);
      if (pose) {
        // the square that .pose in main.css takes, with its edges melted into the sheet
        const [w, h] = size;
        const [x, y, side] = pose.map((v) => v * h);
        const N = 760;
        const c = document.createElement('canvas');
        c.width = c.height = N;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, x - side / 2, y - side / 2, side, side, 0, 0, N, N);
        const edge = g.createRadialGradient(N / 2, N / 2, N * 0.4, N / 2, N / 2, N / 2);
        edge.addColorStop(0, '#000');
        edge.addColorStop(0.5, '#0008');
        edge.addColorStop(1, '#0000');
        g.globalCompositeOperation = 'destination-in';
        g.fillStyle = edge;
        g.fillRect(0, 0, w, h);
        let data = '';
        for (let q = 0.72; q > 0.2; q -= 0.06) {
          data = c.toDataURL('image/webp', q).split(',')[1];
          if (data.length * 0.75 < 60_000) break;
        }
        out[name] = data;
        continue;
      }
      const cut = document.createElement('canvas');
      cut.width = size[0];
      cut.height = size[1];
      cut.getContext('2d').drawImage(canvas, 0, 0);
      out[name] = cut.toDataURL('image/webp', 0.8).split(',')[1];
    }
    return out;
  }, jobs);

const seeds = [
  'agrostemma',
  'papaver',
  'lathyrus',
  'triticum',
  'campanula',
  'adonis',
  'linum',
  'centaurea',
  'faba',
  'silene',
  'fagopyrum',
  'malva',
];
const scenes = [
  'seed',
  'root',
  'hair',
  'stem',
  'today',
  'leaf',
  'soil',
  'wait',
  'bud',
  'flower',
  'again',
];
const jobs = [];
const ids = await page.evaluate(async () => {
  const { ACCESSIONS } = await import('/src/content/accessions.ts');
  return ACCESSIONS.map((a) => [a.seed, a.id]);
});
if (!only || only === 'poses')
  for (const [seed, id] of ids) {
    const place = { seed, act: 0 };
    // centre and side of the square in heights of the window
    jobs.push({
      ...place,
      name: `pose-${id}-w`,
      size: [1620, 900],
      pose: [0.729 * 1.8, 0.448, 0.931],
    });
    jobs.push({ ...place, name: `pose-${id}-t`, size: [800, 1290], pose: [0.31, 0.286, 0.614] });
  }
if (!only || only === 'plants')
  for (const seed of seeds)
    jobs.push({
      name: `plant-${seed}`,
      seed,
      size: [1050, 1500],
      act: 0,
      shot: true,
      day: 160,
      inked: 999,
      dry: true,
    });
if (!only || only === 'scenes')
  scenes.forEach((id, i) =>
    jobs.push({ name: `scene-${id}`, seed: 'agrostemma', size: [1280, 800], act: i }),
  );
for (const [name, data] of Object.entries(await shoot(jobs))) {
  writeFileSync(`public/img/${name}.webp`, Buffer.from(data, 'base64'));
  console.log(name, Math.round((data.length * 0.75) / 1024), 'KB');
}
await browser.close();
await server.close();
