import { defineConfig, type Plugin } from 'vite';
import { en } from './src/content/en';
import { ru } from './src/content/ru';
import { type Page, render } from './src/pages/render';

const PAGES: Record<string, Page> = {
  index: 'home',
  catalogue: 'catalogue',
  adopt: 'adopt',
  vault: 'vault',
  letters: 'letters',
  404: 'lost',
};

/** Both languages are written into the HTML at build time, so the text is there before any script. */
const pages = (): Plugin => ({
  name: 'dormant-pages',
  transformIndexHtml: {
    order: 'pre',
    handler(html, { path }) {
      const page = PAGES[path.split('/').pop()?.replace('.html', '') || 'index'];
      return page ? render(html, path.includes('/ru/') ? ru : en, page) : html;
    },
  },
});

/** The style sheet travels inside the page: one road less before the first paint. */
const inlined = (): Plugin => ({
  name: 'dormant-styles',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle, path }) {
      return html.replace(
        /<link rel="stylesheet"[^>]*href="[^"]*?([^/"]+\.css)">/,
        (link, name) => {
          const sheet = Object.values(bundle ?? {}).find((f) => f.fileName.endsWith(String(name)));
          if (sheet?.type !== 'asset') return String(link);
          const css = String(sheet.source).replaceAll(
            'url(../',
            `url(${path.includes('/ru/') ? '../' : './'}`,
          );
          return `<style>${css}</style>`;
        },
      );
    },
  },
});

export default defineConfig({
  base: './',
  appType: 'mpa',
  plugins: [pages(), inlined()],
  server: { port: 5108, strictPort: true },
  preview: { port: 5208, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: Object.fromEntries(
        Object.keys(PAGES).flatMap((name) => [
          [name, `${name}.html`],
          [`ru-${name}`, `ru/${name}.html`],
        ]),
      ),
    },
  },
});
