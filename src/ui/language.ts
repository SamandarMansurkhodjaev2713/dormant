import { write } from '../state/store';
import { all, calm, file, one } from './dom';

const cache = new Map<string, Promise<Document>>();
const fetchPage = (href: string): Promise<Document> => {
  let page = cache.get(href);
  if (!page) {
    // a line that has gone quiet is not waited for: the click then opens the page the usual way
    page = fetch(href, { signal: AbortSignal.timeout(5000) }).then(async (r) => {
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
  'alt',
  'src',
  'href',
  'hreflang',
  'lang',
  'data-lang',
  'data-on',
  'data-off',
  'data-text',
  'data-kept',
  'data-nobody',
  'data-errors',
  'data-busy',
  'data-self',
  'data-gift',
  'data-yours',
];

/** Pictures keep the address they had: a relative one would be looked for in the folder of the other language. */
function pin(from: ParentNode): void {
  for (const i of all<HTMLImageElement>('img[src]', from))
    if (i.getAttribute('src') !== i.src) i.src = i.src.slice();
  for (const s of all<HTMLSourceElement>('source[srcset]', from))
    s.srcset = new URL(s.srcset, document.baseURI).href;
}

/** Both pages come from one template, so the second language is laid over the first node by node. */
function lay(over: Node, under: Node): void {
  if (over.nodeType === Node.TEXT_NODE) {
    if (over.nodeValue !== under.nodeValue) over.nodeValue = under.nodeValue;
    return;
  }
  if (!(over instanceof Element) || !(under instanceof Element) || over instanceof SVGElement)
    return;
  if (over.classList.contains('pose')) return;
  for (const name of CARRIED) {
    const raw = under.getAttribute(name);
    const value = name === 'src' && raw !== null ? new URL(raw, document.baseURI).href : raw;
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
          { duration: 540, delay: i * 18, easing: 'cubic-bezier(.35,0,.6,1)', fill: 'both' },
        );
      });
      setTimeout(() => layer.remove(), 560 + labels.length * 18);
    },
  ];
}

/** Changes the language in place: the plant, the scroll and the half-filled form stay as they are. */
export function language(redescribe: () => void, peeled: () => void): void {
  const link = one<HTMLAnchorElement>('[data-lang]');
  // a relative icon would be looked for in the other folder after the first change
  const icon = one<HTMLLinkElement>('link[rel=icon]');
  icon.href = icon.href.slice();
  const early = (): void => void fetchPage(link.href).catch(() => undefined);
  link.addEventListener('pointerenter', early);
  link.addEventListener('focus', early);

  let asked = '';
  const change = async (href: string, push: boolean, quiet = false): Promise<void> => {
    // pressed twice before the first answer: one change is enough, and the last wish wins
    if (asked === href) return;
    asked = href;
    const page = await fetchPage(href).catch((e: unknown) => {
      asked = '';
      throw e;
    });
    if (asked !== href) return;
    asked = '';
    pin(document);
    const loosen = calm.matches || quiet ? [] : peel();
    const { documentElement: html } = document;
    const next = page.documentElement;
    // links are relative, so the address has to change before they do
    if (push) history.pushState({ lang: next.lang }, '', href);
    html.lang = next.lang;
    // at a wrong address the links are counted from the folder of the language, not from the address
    const start = document.querySelector('base');
    const top = file('');
    html.dataset.root = next.dataset.root;
    if (start) start.href = html.lang === 'ru' ? `${top}ru/` : top;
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
    if (!quiet) peeled();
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
  const { classList } = document.documentElement;
  if (classList.contains('turning'))
    void change(link.href, false, true)
      .catch(() => undefined)
      .then(() => classList.remove('turning'));
  history.replaceState({ lang: document.documentElement.lang }, '');
  addEventListener('popstate', (e) => {
    const lang = (e.state as { lang?: string } | null)?.lang;
    if (lang && lang !== document.documentElement.lang)
      change(location.href, false).catch(() => location.reload());
  });
}
