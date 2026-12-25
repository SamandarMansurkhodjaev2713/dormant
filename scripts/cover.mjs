// The picture a messenger shows with a link to the site: the first sheet, without its buttons.
// npx vite preview, then node scripts/cover.mjs http://localhost:4173/
import { chromium } from '@playwright/test';

const at = process.argv[2] ?? 'http://localhost:4173/';
const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
for (const lang of ['en', 'ru']) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
  });
  await page.goto(`${at}${lang === 'ru' ? 'ru/' : '?lang=en'}`);
  await page.waitForSelector('html.live');
  await page.addStyleTag({
    content:
      '.top nav, .top .pull, .top .lang, .top .ear, .tag, .hint, .act-seed .go { visibility: hidden !important }',
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `public/img/cover-${lang}.jpg`, type: 'jpeg', quality: 84 });
  await page.close();
}
await browser.close();
