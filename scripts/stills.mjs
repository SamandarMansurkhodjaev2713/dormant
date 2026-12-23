// Photographs the drawing itself: whole plants for the letters page, and the scenes a browser without
// WebGL shows instead of the canvas. node scripts/stills.mjs [plants|scenes]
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
    // the shader leaves the head of the sheet bare for the site's name: shot with room to spare, then cut
    const HEAD = 160;
    for (const { name, seed, size, act, time, shot, day, inked, dry } of list) {
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${size[0]}px;height:${size[1] + (shot ? HEAD : 0)}px`;
      stage ??= new Stage(canvas, root);
      stage.resize();
      const a = ACCESSIONS.find((one) => one.seed === seed);
      await stage.load(a);
      // a pressed plant was washed first: no soil on it
      if (shot) stage.put({ seed: await readSeed(root, seed, false), drawing: draw(a, true) }, a);
      stage.land();
      if (shot) {
        const { marks } = stage.drawing;
        const [low, high] = [-140, marks.flower[1] + (seed === 'triticum' ? 66 : 34)];
        const h = ((high - low) * (size[1] + HEAD)) / size[1];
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
        words: { x: 0, y: 0, w: 0, h: 0, on: false },
        reduced: true,
      };
      for (let i = 0; i < 3; i++) stage.frame(0.016, input);
      const cut = document.createElement('canvas');
      cut.width = size[0];
      cut.height = size[1];
      const skip = shot ? HEAD : 0;
      cut.getContext('2d').drawImage(canvas, 0, skip, size[0], size[1], 0, 0, size[0], size[1]);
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
if (only !== 'scenes')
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
if (only !== 'plants')
  scenes.forEach((id, i) =>
    jobs.push({ name: `scene-${id}`, seed: 'agrostemma', size: [1280, 800], act: i }),
  );
for (const [name, data] of Object.entries(await shoot(jobs))) {
  writeFileSync(`public/img/${name}.webp`, Buffer.from(data, 'base64'));
  console.log(name, Math.round((data.length * 0.75) / 1024), 'KB');
}
await browser.close();
await server.close();
