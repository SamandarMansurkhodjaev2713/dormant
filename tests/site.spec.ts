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
  await page.locator('.undo').click();
  await expect(page.locator('form.adopt')).toBeVisible();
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
  await link.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveURL(/\/ru\/adopt/);
  await expect(page.locator('main h1')).toHaveText('Подпишите ящик.');
  await expect(page.locator('#name')).toHaveValue('Maren');
  await expect(link).toBeFocused();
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
  await page.locator('.packet').nth(1).click();
  await expect(page).toHaveURL(/catalogue/);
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

test('an address that does not exist', async ({ page }) => {
  await page.goto('./404.html');
  await expect(page.locator('h1')).toHaveText('Nothing came up.');
  await page.locator('.lost .seal').click();
  await expect(page.locator('.act-seed h1')).toBeVisible();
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
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(
        (v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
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
  await expect(page.locator('.heat')).toHaveText('+20 °C', { timeout: 15_000 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 10_000 }).toBeGreaterThan(300);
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
