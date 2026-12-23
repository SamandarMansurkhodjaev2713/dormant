import { write } from '../state/store';
import { all, calm, one } from './dom';

const cache = new Map<string, Promise<Document>>();
const fetchPage = (href: string): Promise<Document> => {
  let page = cache.get(href);
  if (!page) {
    page = fetch(href).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      return new DOMParser().parseFromString(await r.text(), 'text/html');
    });
    page.catch(() => cache.delete(href));
    cache.set(href, page);
  }
  return page;
};

const CARRIED = [
  'aria-label',
  'src',
  'href',
  'hreflang',
  'lang',
  'data-lang',
  'data-on',
  'data-off',
  'data-text',
  'data-nobody',
  'data-errors',
  'data-busy',
  'data-self',
  'data-gift',
  'data-yours',
];

/** Both pages come from one template, so the second language is laid over the first node by node. */
function lay(over: Node, under: Node): void {
  if (over.nodeType === Node.TEXT_NODE) {
    if (over.nodeValue !== under.nodeValue) over.nodeValue = under.nodeValue;
    return;
  }
  if (!(over instanceof Element) || !(under instanceof Element) || over instanceof SVGElement)
    return;
  for (const name of CARRIED) {
    const value = under.getAttribute(name);
    if (value !== null && value !== over.getAttribute(name)) over.setAttribute(name, value);
  }
  // facts of the chosen seed and real dates are written again by the page itself
  if (over.hasAttribute('data-live') || over.hasAttribute('data-f')) return;
  if (over.childNodes.length !== under.childNodes.length) {
    over.replaceChildren(...[...under.childNodes].map((n) => document.importNode(n, true)));
    return;
  }
  over.childNodes.forEach((n, i) => {
    const m = under.childNodes[i];
    if (m) lay(n, m);
  });
}

/**
 * Lifts the old words off the sheet as gummed labels, the new ones are already underneath.
 * A label never fades: it turns until its edge is all there is to see.
 */
function peel(): (() => void)[] {
  const H = innerHeight;
  const blocks = all(
    '.act.on .say > *, .act.on .tag, .page h1, .page .lead, .page li, .page .field, .page .words p, .top .pull',
  )
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < H && !e.closest('dialog, [hidden]');
    })
    .slice(0, 14);
  const layer = document.createElement('div');
  layer.className = 'labels';
  layer.setAttribute('aria-hidden', 'true');
  const labels = blocks.map((e) => {
    // as wide as the words, not as the box they stand in
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect();
    const style = getComputedStyle(e);
    const copy = document.createElement('div');
    copy.className = 'gummed';
    copy.style.cssText = `left:${r.left - 10}px;top:${r.top - 5}px;width:${r.width + 20}px;height:${r.height + 10}px;font:${style.font};letter-spacing:${style.letterSpacing};text-align:${style.textAlign}`;
    const inner = e.cloneNode(true) as HTMLElement;
    inner.removeAttribute('id');
    for (const n of all('[id]', inner)) if (!n.closest('svg')) n.removeAttribute('id');
    inner.style.cssText += ';margin:0;max-width:none;width:auto';
    copy.append(inner);
    layer.append(copy);
    return copy;
  });
  document.body.append(layer);
  return [
    () => {
      labels.forEach((l, i) => {
        const side = i % 2 ? 1 : -1;
        l.animate(
          [
            { transform: 'perspective(1500px) rotate3d(.5,-.8,.1,0deg)' },
            {
              transform: `perspective(1500px) translate3d(0,-4px,10px) rotate3d(.5,${-0.8 * side},.1,28deg)`,
              offset: 0.42,
              easing: 'cubic-bezier(.4,0,.8,.5)',
            },
            {
              transform: `perspective(1500px) translate3d(${20 * side}px,60px,0) rotate3d(.6,${-0.8 * side},0,91deg)`,
            },
          ],
          { duration: 560, delay: i * 26, easing: 'cubic-bezier(.35,0,.6,1)', fill: 'both' },
        );
      });
      setTimeout(() => layer.remove(), 600 + labels.length * 26);
    },
  ];
}

/** Changes the language in place: the plant, the scroll and the half-filled form stay as they are. */
export function language(redescribe: () => void): void {
  const link = one<HTMLAnchorElement>('[data-lang]');
  // a relative icon would be looked for in the other folder after the first change
  const icon = one<HTMLLinkElement>('link[rel=icon]');
  icon.href = icon.href.slice();
  const early = (): void => void fetchPage(link.href).catch(() => undefined);
  link.addEventListener('pointerenter', early);
  link.addEventListener('focus', early);

  const change = async (href: string, push: boolean): Promise<void> => {
    const page = await fetchPage(href);
    const loosen = calm.matches ? [] : peel();
    const { documentElement: html } = document;
    const next = page.documentElement;
    // links are relative, so the address has to change before they do
    if (push) history.pushState({ lang: next.lang }, '', href);
    html.lang = next.lang;
    html.dataset.root = next.dataset.root;
    document.title = page.title;
    for (const s of [
      'meta[name=description]',
      'meta[property="og:title"]',
      'meta[property="og:description"]',
    ])
      one(s).setAttribute('content', one(s, page).getAttribute('content') ?? '');
    one('link[rel=alternate]').setAttribute(
      'href',
      one('link[rel=alternate]', page).getAttribute('href') ?? '',
    );
    one('#words').textContent = one('#words', page).textContent;
    for (const s of ['.top', 'main', '.foot', 'dialog.drawer']) lay(one(s), one(s, page));
    redescribe();
    write('lang', html.lang);
    for (const go of loosen) go();
    one('#spoken').textContent =
      html.lang === 'ru' ? 'Страница на русском' : 'The page is in English';
  };
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const { href } = link;
    write('lang', link.dataset.lang);
    change(href + location.search, true).catch(() => location.assign(href));
  });
  history.replaceState({ lang: document.documentElement.lang }, '');
  addEventListener('popstate', (e) => {
    const lang = (e.state as { lang?: string } | null)?.lang;
    if (lang && lang !== document.documentElement.lang)
      change(location.href, false).catch(() => location.reload());
  });
}
