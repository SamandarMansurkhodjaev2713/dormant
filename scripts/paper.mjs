// Draws the tile of herbarium paper the page lies on: node scripts/paper.mjs
// Chromium is the encoder because it is already here for the tests.
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage();
const tile = await page.evaluate(async () => {
  // the same loose fibres as on the sheet, laid on a tile that repeats
  const size = 840;
  const canvas = new OffscreenCanvas(size, size);
  const c = canvas.getContext('2d');
  c.fillStyle = '#d3dcd5';
  c.fillRect(0, 0, size, size);
  let seed = 8;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 2300; i++) {
    const line = [[r() * size, r() * size]];
    let a = r() * 6.28;
    const bend = (r() - 0.5) * 0.5;
    const step = (30 + r() * 190) / 12;
    for (let j = 0; j < 12; j++) {
      a += bend + (r() - 0.5) * 0.35;
      const [x, y] = line[j];
      line.push([x + Math.cos(a) * step, y + Math.sin(a) * step]);
    }
    const width = 0.6 + r() ** 2 * 2.4;
    const strength = 0.05 + r() * 0.13;
    for (const [dx, dy, tone] of [
      [0.8, 0.9, '60,80,74'],
      [0, 0, '236,243,238'],
    ])
      for (const ox of [-size, 0, size])
        for (const oy of [-size, 0, size]) {
          c.beginPath();
          line.forEach(([x, y], j) => (j ? c.lineTo : c.moveTo).call(c, x + ox + dx, y + oy + dy));
          c.lineWidth = width;
          c.strokeStyle = `rgba(${tone},${strength * (dx ? 0.45 : 1)})`;
          c.stroke();
        }
  }
  const bytes = new Uint8Array(
    await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.5 })).arrayBuffer(),
  );
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
});
writeFileSync('public/img/paper.webp', Buffer.from(tile, 'base64'));
console.log('paper', Math.round((tile.length * 0.75) / 1024), 'KB');
await browser.close();
