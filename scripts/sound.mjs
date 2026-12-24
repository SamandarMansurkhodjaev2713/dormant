/**
 * Plays the whole score into a file, faster than it would sound, and listens to it with a ruler:
 * the loudest sample, and every place where the wave jumps.
 * node scripts/sound.mjs <folder for the recordings>
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const out = process.argv[2] ?? 'recordings';
mkdirSync(out, { recursive: true });
const made = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'src/audio/sound.ts', formats: ['iife'], name: 'made' },
  },
});
const code = (Array.isArray(made) ? made[0] : made).output[0].code;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.addScriptTag({ content: code.replace(/^var made/, 'window.made') });

/** Each track: seconds, and what happens in it. */
const TRACKS = {
  vault: [12, 'S.place(11,0,0); S.drip(3); S.drip(7.4)'],
  soil: [12, 'S.place(3,0,0); for (let t=1;t<11;t+=1.7) S.crumb(t); S.drip(4); S.drip(9)'],
  shoot: [6, 'S.place(5,0,0); S.creak(1); S.creak(3.2)'],
  rain: [10, 'S.place(8,0,0); for (let t=.5;t<9;t+=.08+Math.random()*.2) S.patter(t)'],
  flower: [12, 'S.place(9,0,0); S.petals(1); S.place(9,1,2); S.place(9.9,0,9)'],
  answers: [
    14,
    'S.place(11,0,0); S.drawer(.5,true); S.drawer(2,false); S.peel(3.4); S.stamp(4.6); S.crack(5.4); S.refuse(6.8); S.tap(8); S.done(9.2)',
  ],
  everything: [
    6,
    'S.place(8,1,0); for (let t=1;t<4;t+=.25){S.drawer(t,false);S.stamp(t);S.crack(t);S.done(t);S.creak(t);S.write(1,t)}',
  ],
};
let bad = 0;
for (const [name, [seconds, what]] of Object.entries(TRACKS)) {
  const { data, peak, loud, jumps, tail } = await page.evaluate(
    async ([seconds, what]) => {
      const c = new OfflineAudioContext(1, seconds * 48000, 48000);
      const S = new window.made.Score(c, 0);
      S.volume(1, 0.05);
      new Function('S', what)(S);
      S.volume(0, seconds - 0.7, 0.06);
      const d = (await c.startRendering()).getChannelData(0);
      let peak = 0;
      let sum = 0;
      const jumps = [];
      for (let i = 2; i < d.length; i++) {
        peak = Math.max(peak, Math.abs(d[i]));
        sum += d[i] * d[i];
        // a cut in the wave: the slope breaks far more than its neighbourhood does
        const bend = Math.abs(d[i] - 2 * d[i - 1] + d[i - 2]);
        if (bend > 0.35) jumps.push(+(i / 48000).toFixed(3));
      }
      const tail = Math.max(...d.slice(-480).map(Math.abs));
      const pcm = new Int16Array(d.length);
      for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-1, Math.min(1, d[i])) * 32767;
      let s = '';
      const bytes = new Uint8Array(pcm.buffer);
      for (let i = 0; i < bytes.length; i += 8192)
        s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return { data: btoa(s), peak, loud: Math.sqrt(sum / d.length), jumps, tail };
    },
    [seconds, what],
  );
  const body = Buffer.from(data, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + body.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(48000, 24);
  head.writeUInt32LE(96000, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(body.length, 40);
  writeFileSync(`${out}/${name}.wav`, Buffer.concat([head, body]));
  const dB = (v) => (20 * Math.log10(v || 1e-9)).toFixed(1);
  const wrong = peak > 0.355 || jumps.length > 0 || tail > 0.0006;
  if (wrong) bad++;
  console.log(
    `${wrong ? 'BAD ' : 'ok  '}${name}: peak ${dB(peak)} dB, average ${dB(loud)} dB, cuts ${jumps.length}${jumps.length ? ` at ${jumps.slice(0, 5)}` : ''}, end ${dB(tail)} dB`,
  );
}
await browser.close();
if (bad) process.exitCode = 1;
if (process.argv[2] === undefined) rmSync(out, { recursive: true });
