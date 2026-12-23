// Turns the renders in .work/art into what the page loads: node scripts/pack-art.mjs
// Chromium is the encoder because it is already here for the tests.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const from = '.work/art/';
const quality = (name) => (/^(wall|aisle)$/.test(name) ? 0.74 : /^seed/.test(name) ? 0.86 : 0.8);
const width = (name) => (/^seal/.test(name) ? 336 : /^seed/.test(name) ? 512 : 4000);
const names = process.argv.slice(2);
const files = readdirSync(from).filter(
  (f) => f.endsWith('.png') && (!names.length || names.includes(f.slice(0, -4))),
);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const file of files) {
  const name = file.slice(0, -4);
  const out = await page.evaluate(
    async ([data, q, w]) => {
      const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
      const picture = await createImageBitmap(blob);
      const k = Math.min(1, w / picture.width);
      const canvas = new OffscreenCanvas(
        Math.round(picture.width * k),
        Math.round(picture.height * k),
      );
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const bytes = new Uint8Array(
        await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer(),
      );
      let s = '';
      for (let i = 0; i < bytes.length; i += 8192)
        s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(s);
    },
    [readFileSync(from + file).toString('base64'), quality(name), width(name)],
  );
  writeFileSync(`public/img/${name}.webp`, Buffer.from(out, 'base64'));
  console.log(name, Math.round((out.length * 0.75) / 1024), 'KB');
}
await browser.close();
