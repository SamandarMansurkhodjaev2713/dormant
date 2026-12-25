import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const PAGES = ['', 'catalogue.html', 'adopt.html', 'vault.html', 'letters.html', '404.html'];
const SIZES = [
  [1920, 1080],
  [1440, 900],
  [1280, 720],
  [1200, 550],
  [768, 1024],
  [390, 844],
  [360, 740],
  [320, 640],
] as const;

/** Every test fails on an error in the console, wherever it was looking. */
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

const alive = (page: Page) =>
  expect(page.locator('html')).toHaveClass(/live|flat/, { timeout: 20_000 });
const fill = async (page: Page): Promise<void> => {
  await page.fill('#name', 'Maren');
  await page.fill('#mail', 'maren@example.com');
};

test('the way to a drawer by mouse', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  await page.locator('.act-seed .seal').click();
  await expect(page).toHaveURL(/adopt/);
  await fill(page);
  await expect(page.locator('.front b')).toHaveText('Maren');
  await page.locator('form.adopt .seal').click();
  await expect(page.locator('.done')).toBeVisible();
  await expect(page.locator('.done .lead')).toContainText('Maren');
  await expect(page.locator('.cabinet')).toHaveClass(/closed/);
  // whoever keeps a seed is not asked to take it again: not after a reload, not in the other language
  await page.reload();
  await expect(page.locator('form.adopt')).toBeHidden();
  await expect(page.locator('.done .lead')).toContainText('Maren');
  await page.locator('.done .seal').click();
  await alive(page);
  await expect(page.locator('.act-seed .go')).toBeHidden();
  await expect(page.locator('.tied .owner')).toHaveText('Maren');
  await page.locator('[data-lang]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('main .tied')).toContainText('Maren');
  await expect(page.locator('.sign')).toContainText('Maren');
  await expect(page.locator('.sign input')).toBeHidden();
  await page.goto('./ru/adopt.html');
  await page.locator('.undo').click();
  await expect(page.locator('form.adopt')).toBeVisible();
});

test('the last drawer asks for a name in words, and closes on it', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const close = page.locator('.asks .seal');
  await close.click();
  await expect(page.locator('#drawer-name-error')).toHaveText(/still blank/);
  await expect(page.locator('#drawer-name')).toBeFocused();
  await page.fill('#drawer-name', 'Anna B.');
  await expect(page.locator('#drawer-name-error')).toBeEmpty();
  await close.click();
  await expect(page.locator('.rests .shut-line')).toHaveText('Closed. The label says Anna B.');
  await expect(page.locator('.asks')).toBeHidden();
  await page.locator('.rename').click();
  await expect(page.locator('#drawer-name')).toBeFocused();
});

test('the way to a drawer by keyboard', async ({ page, isMobile, browserName }) => {
  test.skip(
    isMobile || browserName === 'webkit',
    'Safari leaves links out of the Tab order by default',
  );
  await page.goto('./');
  await alive(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/adopt/);
  await page.locator('#name').focus();
  await page.keyboard.type('Ada');
  await page.keyboard.press('Tab');
  await page.keyboard.type('ada@example.com');
  await page.keyboard.press('Enter');
  await expect(page.locator('.done')).toBeFocused();
});

test('the form says what is wrong next to the field', async ({ page }) => {
  await page.goto('./adopt.html');
  await page.locator('form.adopt .seal').click();
  await expect(page.locator('#name-error')).toHaveText(/needs a name/);
  await expect(page.locator('#mail-error')).toHaveText(/address/);
  await expect(page.locator('#name')).toBeFocused();
  await expect(page.locator('#name')).toHaveAttribute('aria-invalid', 'true');
  await fill(page);
  await page.selectOption('#seed', { index: 1 });
  await page.locator('[name=decline]').check();
  await page.locator('form.adopt .seal').click();
  await expect(page.locator('form.adopt .error:not(:empty)')).toHaveCount(1);
  await expect(page.locator('#name')).toHaveValue('Maren');
});

test('the language changes in place and Back undoes it', async ({ page }) => {
  await page.goto('./adopt.html');
  await page.fill('#name', 'Maren');
  const link = page.locator('[data-lang]');
  // by keyboard: Safari gives no focus to a link that was clicked
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveURL(/\/ru\/adopt/);
  await expect(page.locator('main h1')).toHaveText('Подпишите ящик.');
  await expect(page.locator('#name')).toHaveValue('Maren');
  expect(await link.evaluate((e) => e === document.activeElement)).toBe(true);
  await expect(page).toHaveTitle(/опеку/);
  await page.goBack();
  await expect(page.locator('main h1')).toHaveText('Put your name on a drawer.');
  await page.goForward();
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('Подпишите ящик.');
});

test('a Russian browser starts in Russian, once', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'ru-RU', baseURL });
  const page = await context.newPage();
  await page.goto('./');
  await expect(page).toHaveURL(/\/ru\//);
  await page.locator('[data-lang]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();
});

test('the menu opens, holds the focus and gives it back', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  const pull = page.locator('[data-menu]');
  await pull.click();
  await expect(pull).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.packet')).toHaveCount(5);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog')))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.drawer')).not.toHaveAttribute('open');
  await expect(pull).toBeFocused();
  await pull.click();
  await page.locator('.packet span').nth(1).click();
  await expect(page).toHaveURL(/catalogue/);
});

test('a double click does not shut the menu again', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  await page.locator('[data-menu]').dblclick();
  await expect(page.locator('dialog.drawer')).toHaveClass(/out/);
  await page.waitForTimeout(700);
  await expect(page.locator('dialog.drawer')).toHaveAttribute('open');
});

/** Everything there is to read, hidden or not, without the two places that are always in the other language. */
const read = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const body = document.body.cloneNode(true) as HTMLElement;
    for (const e of body.querySelectorAll('script, style, svg, .labels, [data-lang], #spoken'))
      e.remove();
    const words = [...body.querySelectorAll('*')].flatMap((e) => [
      ...[...e.childNodes].map((n) => (n.nodeType === 3 ? (n.nodeValue ?? '') : '')),
      ...['aria-label', 'alt', 'placeholder'].map((n) => e.getAttribute(n) ?? ''),
    ]);
    return words
      .map((w) => w.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  });

for (const from of ['', 'ru/'])
  test(`no word of ${from ? 'Russian' : 'English'} is left after the other language is asked for`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const to = from ? '' : 'ru/';
    for (const path of ['catalogue.html', 'adopt.html', 'vault.html', 'letters.html', '']) {
      await page.goto(`./${from}${path}`);
      if (!path) await alive(page);
      // the faults in the forms are words too
      const form = page.locator('form:has(.error)');
      if (await form.count()) await form.evaluate((f: HTMLFormElement) => f.requestSubmit());
      await page.locator('[data-lang]').click();
      await expect(page.locator('html')).toHaveAttribute('lang', from ? 'en' : 'ru');
      const after = await read(page);
      if (from) expect(after, path).not.toMatch(/[а-яё]/i);
      await page.goto(`./${to}${path}`);
      if (!path) await alive(page);
      if (await form.count()) await form.evaluate((f: HTMLFormElement) => f.requestSubmit());
      expect(after.split('\n'), path).toEqual((await read(page)).split('\n'));
    }
  });

test('a change of language breaks no address', async ({ page }) => {
  test.setTimeout(120_000);
  const broken: string[] = [];
  page.on('response', (r) => r.status() >= 400 && broken.push(r.url()));
  for (const path of ['catalogue.html', '', 'vault.html', 'letters.html', 'ru/catalogue.html']) {
    await page.goto(`./${path}`);
    const from = await page.locator('html').getAttribute('lang');
    await page.locator('[data-lang]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', from === 'ru' ? 'en' : 'ru');
    await page.locator('[data-menu]').click();
    await expect(page.locator('dialog.drawer')).toHaveClass(/out/);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.drawer')).not.toHaveAttribute('open');
    // lazy pictures are asked for only when they come near
    for (let y = 0; y < 6; y++) {
      await page.evaluate((k) => scrollTo(0, (document.body.scrollHeight * k) / 5), y);
      await page.waitForTimeout(120);
    }
    const empty = await page.evaluate(() =>
      [...document.images].filter((i) => i.src && i.complete && !i.naturalWidth).map((i) => i.src),
    );
    expect(empty, path).toEqual([]);
    // and nothing that can still be pressed or asked for leads past the site
    const all = await page.evaluate(() => {
      const names = ['href', 'src', 'srcset'];
      const found = [...document.querySelectorAll(names.map((n) => `body [${n}]`).join())].flatMap(
        (e) =>
          names
            .map((n) => e.getAttribute(n) ?? '')
            .filter((v) => v && !/^(#|data:|mailto:)/.test(v)),
      );
      return [...new Set(found.map((v) => new URL(v, document.baseURI).href.split('#')[0] ?? ''))];
    });
    for (const to of all)
      expect((await page.request.head(to)).status(), `${path}: ${to}`).toBe(200);
  }
  expect(broken).toEqual([]);
});

test('the seed is there before the lens, and after ten seconds nobody waits for it', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.route('**/assets/stage-*.js', () => undefined);
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  const seed = page.locator('.pose img');
  await expect(seed).toBeVisible();
  await expect
    .poll(() => seed.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator('html')).toHaveClass(/flat/, { timeout: 20_000 });
  await expect(page.locator('.act-root h2')).toBeVisible();
});

test('one press on the button is enough to wake the seed', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  test.skip(await page.locator('html.flat').isVisible(), 'no graphics card, nothing to warm');
  await page.locator('.warm').click();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 30_000 }).toBeGreaterThan(300);
});

test('a press that comes before the lens is not lost', async ({ page }) => {
  await page.route('**/assets/stage-*.js', async (route) => {
    await new Promise((go) => setTimeout(go, 2500));
    await route.continue();
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.locator('.warm').click();
  await expect(page.locator('html')).toHaveClass(/warming/);
  await expect(page.locator('html')).not.toHaveClass(/live|flat/);
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 40_000 }).toBeGreaterThan(300);
});

test('the picture comes back after the card has lost it', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  const card = await page.evaluateHandle(() =>
    document
      .querySelector<HTMLCanvasElement>('canvas.sheet')
      ?.getContext('webgl2')
      ?.getExtension('WEBGL_lose_context'),
  );
  test.skip(!(await card.evaluate((e) => Boolean(e))), 'no graphics card to lose');
  await card.evaluate((e) => e?.loseContext());
  await expect(page.locator('html')).toHaveClass(/flat/);
  await expect(page.locator('h1')).toBeVisible();
  await page.waitForTimeout(300);
  await card.evaluate((e) => e?.restoreContext());
  await expect(page.locator('html')).toHaveClass(/live/, { timeout: 30_000 });
});

test('another seed changes the label, the year and the plant', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the label is on the catalogue page there');
  await page.goto('./');
  await alive(page);
  const latin = page.locator('.latin');
  const before = await latin.textContent();
  await page.locator('.another').click();
  await expect(latin).not.toHaveText(before ?? '');
});

test('a seed that is taken is not for sale, and leads to one that is free', async ({ page }) => {
  await page.goto('./?no=02208');
  await alive(page);
  const first = page.locator('.act-seed');
  await expect(first.locator('.go')).toBeHidden();
  await expect(first.locator('.held .who')).toHaveText('Taken. Kept by M.O.');
  // the form offers a free one instead of refusing this one at the end
  await page.goto('./adopt.html');
  await expect(page.locator('#seed')).toHaveValue('04417');
  await expect(page.locator('#seed option[value="02208"]')).toHaveText(/taken/);
  await page.goto('./?no=02208');
  await alive(page);
  await first.locator('.free').click();
  await expect(first.locator('.go')).toBeVisible();
  await expect(first.locator('.held')).toBeHidden();
});

test('an address that does not exist', async ({ page }) => {
  await page.goto('./404.html');
  await expect(page.locator('h1')).toHaveText('Nothing came up.');
  await page.locator('.lost .seal').click();
  await expect(page.locator('.act-seed h1')).toBeVisible();
});

test('a wrong address under ru/ answers in Russian', async ({ page }) => {
  // the host serves the root file for any address it does not know
  await page.route('**/ru/nope/deep', async (route) =>
    route.fulfill({ response: await route.fetch({ url: new URL('/404.html', page.url()).href }) }),
  );
  await page.goto('./404.html');
  await page.goto('./ru/nope/deep');
  await expect(page.locator('h1')).toHaveText('Ничего не взошло.');
  await expect(page.locator('html')).not.toHaveClass(/turning/);
  await page.locator('.lost .seal').click();
  await expect(page).toHaveURL(/\/ru\/$/);
  // the browser guesses at the files before the page has told it where its root is
  errors.splice(0, errors.length, ...errors.filter((e) => !/status of 404/.test(e)));
});

test('without WebGL every word is still there', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('./');
  await expect(page.locator('html')).toHaveClass(/flat/);
  for (const h of await page.locator('.act h2').all()) {
    await h.scrollIntoViewIfNeeded();
    await expect(h).toBeVisible();
  }
  // three.js reports the missing context itself, that one is expected
  errors.length = 0;
});

test('with reduced motion nothing falls or slides', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL, locale: 'en-GB' });
  const page = await context.newPage();
  await page.goto('./');
  await alive(page);
  await page.locator('[data-menu]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.drawer')).not.toHaveAttribute('open');
  await context.close();
});

test('blocked storage changes nothing', async ({ page }) => {
  await page.addInitScript(() => {
    for (const s of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, s, {
        get: () => {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
  });
  await page.goto('./');
  await alive(page);
  await page.goto('./adopt.html');
  await fill(page);
  await page.locator('form.adopt .seal').click();
  await expect(page.locator('.done')).toBeVisible();
});

test('axe finds nothing on any page', async ({ page }) => {
  test.setTimeout(120_000);
  for (const path of [...PAGES, 'ru/', 'ru/adopt.html']) {
    await page.goto(`./${path}`);
    if (path === '' || path === 'ru/') await alive(page);
    await page.waitForTimeout(900);
    // the name on the drawer is written on a photograph of a card, and axe sees only what is behind it
    const { violations } = await new AxeBuilder({ page }).exclude('.cabinet').analyze();
    expect(
      violations.map(
        (v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
  }
});

test('the four labels at the top fit any phone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set by hand here');
  for (const path of ['./', './ru/'])
    for (const width of [320, 360, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 760 });
      await page.goto(path);
      const at = await page.evaluate(() =>
        [...document.querySelectorAll('.top .word, .top .ear, .top .lang, .top .pull')]
          .map((e) => e.getBoundingClientRect())
          .sort((a, b) => a.left - b.left)
          .map((r) => [r.left, r.right]),
      );
      expect(at).toHaveLength(4);
      const edges = at.flat();
      expect(edges[0], `${path} at ${width}`).toBeGreaterThanOrEqual(0);
      expect(edges.at(-1), `${path} at ${width}`).toBeLessThanOrEqual(width);
      expect(edges, `${path} at ${width}`).toEqual(edges.toSorted((a, b) => a - b));
    }
});

test('nothing is wider than the screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set by hand here');
  test.setTimeout(120_000);
  for (const path of [...PAGES, 'ru/', 'ru/adopt.html', 'ru/vault.html']) {
    await page.goto(`./${path}`);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test('a seed held in the hand wakes, and the sheet walks after its root', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  test.skip(await page.locator('html.flat').isVisible(), 'no graphics card, nothing to hold');
  await page.waitForTimeout(1500);
  const box = await page.locator('.hand').boundingBox();
  if (!box) throw new Error('nowhere to put the hand');
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 30_000 }).toBeGreaterThan(300);
  await page.mouse.up();
});

for (const [width, height] of [
  [1200, 550],
  [844, 390],
  [768, 1024],
] as const)
  test(`at ${width} by ${height} every headline is up for most of a screen`, async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(isMobile || browserName === 'webkit', 'sizes are set by hand here, once is enough');
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await alive(page);
    test.skip(
      await page.locator('html.flat').isVisible(),
      'pictures and words are one column then',
    );
    const seen = await page.evaluate(
      async (wait) => {
        const frame = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(done));
        const heads = [...document.querySelectorAll('.act h2')];
        const steps = heads.map(() => 0);
        const end = document.querySelector<HTMLElement>('.closing')?.offsetTop ?? 0;
        for (let y = 0; y < end; y += innerHeight * 0.2) {
          scrollTo({ top: y, behavior: 'instant' });
          await frame();
          await frame();
          await new Promise((done) => setTimeout(done, wait));
          heads.forEach((h, i) => {
            const r = h.getBoundingClientRect();
            const on = h.closest('.act')?.classList.contains('on');
            if (on && r.top >= 0 && r.bottom <= innerHeight) steps[i] = (steps[i] ?? 0) + 1;
          });
        }
        return heads.map((h, i) => [h.closest('.act')?.id, (steps[i] ?? 0) * 0.2] as const);
      },
      process.env.CI ? 0 : 400,
    );
    for (const [id, screens] of seen) expect(screens, `${id}`).toBeGreaterThanOrEqual(0.6);
  });

test('the words of every scene are written once the scroll stops', async ({ page }) => {
  await page.goto('./');
  await alive(page);
  const ids = ['root', 'hair', 'stem', 'today', 'leaf', 'soil', 'wait', 'bud', 'flower', 'again'];
  for (const id of ids) {
    await page.evaluate((name) => {
      const act = document.querySelector<HTMLElement>(`#${name}`);
      if (act) scrollTo(0, act.offsetTop + act.offsetHeight * 0.55 - innerHeight / 2);
    }, id);
    await expect(page.locator(`#${id}`)).toHaveClass(/\bon\b/, { timeout: 15_000 });
  }
});

test('wherever the hand stops there is something to read', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('./');
  await alive(page);
  const end = await page.evaluate(
    () => (document.querySelector<HTMLElement>('.closing')?.offsetTop ?? 0) / innerHeight - 1,
  );
  const mute: string[] = [];
  for (let at = 1.3; at < end; at += 0.37) {
    await page.evaluate((s) => scrollTo(0, s * innerHeight), at);
    await page
      .locator('.act.on')
      .waitFor({ state: 'attached', timeout: 5000 })
      .catch(() => mute.push(at.toFixed(2)));
  }
  expect(mute).toEqual([]);
});

test('the button under the thermometer is pressed itself, not the seed behind it', async ({
  page,
}) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 390, height: 664 },
    { width: 360, height: 640 },
    { width: 1440, height: 780 },
  ]) {
    await page.setViewportSize(size);
    for (const at of ['./?lang=en', './ru/']) {
      await page.goto(at);
      const missed = await page.locator('.warm').evaluate((button) => {
        const r = button.getBoundingClientRect();
        return [0.1, 0.5, 0.9].filter(
          (k) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height * k) !== button,
        );
      });
      expect(missed, `${at} ${size.width}x${size.height}`).toEqual([]);
    }
  }
});

test('a picture the server dropped comes with the second request', async ({ page }) => {
  let asked = 0;
  // a phone takes the tall picture
  await page.route(/img\/packet3-[tw]\.webp/, (route) =>
    ++asked === 1 ? route.fulfill({ status: 503 }) : route.continue(),
  );
  await page.goto('./catalogue.html?lang=en');
  await page.locator('[data-menu]').click();
  await expect
    .poll(() =>
      page
        .locator('.layer img[src*="packet3-w"]')
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(asked).toBeGreaterThan(1);
  // the server is meant to fail here once, and the console says so
  expect(errors.splice(0).filter((e) => !e.includes('503'))).toEqual([]);
});
