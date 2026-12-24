import { ACCESSIONS, FIRST } from '../content/accessions';
import type { Content } from '../content/en';
import { numeral } from '../drawing/numerals';
import layers from '../content/layers.json' with { type: 'json' };
import { ORDER } from '../motion/acts';

export type Page = 'home' | 'catalogue' | 'adopt' | 'vault' | 'letters' | 'lost';
type ActId = (typeof ORDER)[number];
const FILES: Record<Page, string> = {
  home: './',
  catalogue: 'catalogue.html',
  adopt: 'adopt.html',
  vault: 'vault.html',
  letters: 'letters.html',
  lost: '404.html',
};

interface Context {
  readonly t: Content;
  readonly page: Page;
  /** From this file to the site root: './' or '../'. */
  readonly root: string;
}
const put = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));

const seal = (href: string, text: string, extra = ''): string =>
  `<a class="seal" href="${href}"${extra}><i aria-hidden="true"></i><span>${text}</span></a>`;
const other = ({ t, page }: Context): string =>
  `${t.lang === 'ru' ? '../' : 'ru/'}${page === 'home' ? '' : FILES[page]}`;

const header = (c: Context): string => {
  const { t } = c;
  return `<header class="top">
<a class="skip" href="${FILES.adopt}">${t.skip}</a>
<a class="word" href="./">Dormant</a>
<a class="lang" href="${other(c)}" lang="${t.other.lang}" hreflang="${t.other.lang}" data-lang="${t.other.lang}">${t.other.label}</a>
<button type="button" class="pull" data-menu aria-haspopup="dialog" aria-expanded="false" aria-controls="drawer"><span>${t.menu.open}</span></button>
</header>`;
};

const PACKETS: readonly (readonly [
  Page,
  'sheet' | 'catalogue' | 'adopt' | 'vault' | 'letters',
  number,
])[] = [
  ['home', 'sheet', 0],
  ['catalogue', 'catalogue', 1],
  ['adopt', 'adopt', 2],
  ['vault', 'vault', 3],
  ['letters', 'letters', 4],
];
const LAYERS: Record<string, number[]> = layers;
type LayerName = 'inside' | 'front' | `packet${0 | 1 | 2 | 3 | 4}`;
/** One real seed gummed to each packet, as collectors do. */
const STUCK = ['agrostemma', 'faba', 'campanula', 'linum', 'triticum'] as const;
/** The menu is one open drawer. Every packet in it is a page. */
const drawer = ({ t, page }: Context): string => {
  const picture = (name: LayerName): string => {
    // a layer is cut to its edges, and put back where the lens saw it
    const at = (size: 'w' | 't'): string => {
      const [x = 0, y = 0, w = 100, h = 60] = LAYERS[`${name}-${size}`] ?? [];
      return [y, 100 - x - w, (size === 'w' ? 62.5 : 166.667) - y - h, x]
        .map((v) => `${v.toFixed(2)}cqw`)
        .join(' ');
    };
    return `<picture class="layer" style="--w:${at('w')};--t:${at('t')}"><source media="(max-width: 760px)" data-srcset="img/${name}-t.webp"><img data-src="img/${name}-w.webp" alt="" decoding="async"></picture>`;
  };
  return `<dialog class="drawer" id="drawer" inert aria-label="${t.menu.label}"><div class="box">${picture('inside')}
<nav aria-label="${t.menu.label}"><ul>${PACKETS.map(([to, key, i]) => `<li style="--n:${i}"><a class="packet" href="${FILES[to]}"${to === page ? ' aria-current="page"' : ''}>${picture(`packet${i as 0}`)}<img class="stuck" data-src="img/seed-${STUCK[i]}.webp" alt="" decoding="async"><span>${t.menu[key]}</span></a></li>`).join('')}</ul></nav>
<div class="face">${picture('front')}<button type="button" class="shut"><span>${t.menu.close}<span class="far">${t.menu.closeWhat}</span></span></button>
<button type="button" class="sound plain" aria-pressed="false" data-on="${t.menu.on}" data-off="${t.menu.off}">${t.menu.sound}: <span>${t.menu.off}</span></button></div>
</div></dialog>`;
};

/** How many screens tall each act is. */
const LENGTH: Record<ActId, number> = {
  seed: 1.5,
  root: 1.9,
  hair: 1.6,
  soil: 2.1,
  stem: 1.7,
  today: 1.9,
  leaf: 1.6,
  wait: 1.4,
  bud: 1.4,
  flower: 2.7,
  again: 2,
};

function act({ t }: Context, id: ActId): string {
  const a = t.acts[id];
  const day = 'day' in a ? a.day : 0;
  const open = `<section class="act act-${id}" id="${id}" style="--len:${LENGTH[id]}"${day ? ` data-day="${day}"` : ''}>`;
  if (id === 'seed') {
    const s = t.species[FIRST.seed];
    return `${open}<div class="say"><h1>${put(t.acts.seed.title, { year: `<span class="year" data-live><b class="vh"><i>${FIRST.year}</i></b>${numeral(FIRST.year)}</span>` })}</h1>
<p class="lead">${t.acts.seed.text}</p>
<p class="go">${seal(FILES.adopt, t.care)}</p><p class="hint"><b class="heat" aria-hidden="true">−18 °C</b> ${t.acts.seed.turn}</p></div>
<button type="button" class="hand" aria-label="${t.acts.seed.turnLabel}"></button>
<div class="tag"><p class="latin" lang="la" data-f="latin">${FIRST.latin}</p>
<p><span data-f="name">${s.name}</span>, <span data-f="place">${s.place}</span></p>
<p>${t.label.number} <span data-f="id">${FIRST.id}</span>, <span data-f="viable">${FIRST.viable}</span>% ${t.label.viable}</p>
<p><button type="button" class="plain another">${t.acts.seed.another}</button></p></div></section>`;
  }
  const figure = day
    ? `<p class="day"><span>${t.day}</span> <b class="vh"><i>${day}</i></b>${numeral(day)}</p>`
    : '';
  const flower =
    id === 'flower'
      ? `<button type="button" class="bud" aria-label="${t.acts.flower.budLabel}"></button>`
      : '';
  // the invitation stands where the ink ends, and nowhere else between the first screen and the drawer
  const go = id === 'today' ? `<p class="go">${seal(FILES.adopt, t.care)}</p>` : '';
  return `${open}<div class="say">${figure}<h2>${a.title}</h2><p class="told"${id === 'again' ? ` data-live data-text="${a.text}"` : ''}>${put(a.text, { date: t.locale === 'ru-RU' ? 'через полгода' : 'next summer' })}</p>${day && id !== 'again' ? '<p class="when" data-live></p>' : ''}${go}${id === 'flower' ? `<p class="hint ask">${t.acts.flower.hold}</p>` : ''}</div>${flower}</section>`;
}

/**
 * Names on the other drawers, written by different hands. They belong to the picture, so they are drawn by
 * CSS and stay out of the text. Columns and rows count from the open one.
 */
const NEIGHBOURS = [
  [-1, 2, 0],
  [0, 2, 1],
  [1, 2, 2],
  [-1, 1, 3],
  [0, 1, 4],
  [1, 1, 5],
  [-1, 0, 6],
  [1, 0, 7],
  [-1, -1, 8],
  [0, -1, 9],
  [1, -1, 10],
  [0, -2, 11],
] as const;
const neighbours = NEIGHBOURS.map(([x, y, i]) => {
  const a = ACCESSIONS[i] ?? FIRST;
  return `<s style="--x:${x};--y:${y};--r:${((i * 37) % 5) - 2}" class="hand${i % 3}" data-t="${i % 4 === 1 ? a.latin : i % 4 === 3 ? `${a.viable}%` : `${a.id}${a.keeper ? ` ${a.keeper}` : ''}`}">${i % 4 === 3 ? `<del data-t="${a.id}"></del>` : ''}</s>`;
}).join('');
/** The front is cut to its edges too: this puts it back over the open slot. */
const PLATE = ((): string => {
  const [x = 0, y = 0, w = 100, h = 62.5] = LAYERS.front ?? [];
  return [y, 100 - x - w, 62.5 - y - h, x].map((v) => `${v.toFixed(2)}cqw`).join(' ');
})();
const cabinet = (nobody: string): string =>
  `<div class="cabinet" aria-hidden="true"><div class="wall">${neighbours}<u></u><div class="front"><em style="inset:${PLATE}"></em><b data-live data-nobody="${nobody}">${nobody}</b><i></i></div></div></div>`;

/** The sheet ends at the vault wall: one drawer is still open. */
function closing({ t }: Context): string {
  const a = t.acts.again;
  return `<section class="closing">${cabinet(a.nobody)}<form class="sign" novalidate><h2>${a.ask}</h2><label for="drawer-name">${a.name}</label><input id="drawer-name" name="name" maxlength="18" autocomplete="off" aria-describedby="drawer-hint"><p class="small" id="drawer-hint">${a.hint}</p>
<button type="submit" class="seal"><i aria-hidden="true"></i><span>${a.close}</span></button><p class="shut-line" role="status" data-live data-text="${a.shut}"></p><p class="after" hidden>${seal(FILES.adopt, t.care)}</p></form></section>`;
}

/** Places on the bench, per cent of its width and height, by hand: seeds poured out, then nudged apart. */
const BENCH: readonly (readonly [number, number])[] = [
  [12, 30],
  [37, 33],
  [63, 2],
  [88, 0],
  [27, 52],
  [62, 35],
  [87, 38],
  [45, 50],
  [11, 68],
  [67, 59],
  [41, 75],
  [86, 72],
];
const catalogue = ({ t, root }: Context): string => {
  const c = t.catalogue;
  return `<section class="page seeds"><h1>${c.title}</h1><p class="lead">${c.text}</p>
<ul class="bench">${ACCESSIONS.map((a, i) => {
    const s = t.species[a.seed];
    const [x, y] = BENCH[i] ?? [50, 50];
    const state = put(a.state === 'free' ? c.free : a.state === 'kept' ? c.kept : c.waking, {
      by: a.keeper,
    });
    return `<li style="--x:${x};--y:${y};--mm:${a.size}"><a href="./?no=${a.id}" data-id="${a.id}"><img src="${root}img/seed-${a.seed}.webp" width="640" height="640" alt="" loading="lazy" decoding="async"><span class="what"><i lang="la">${a.latin}</i><b>${s.name}</b><span>${s.place}, ${a.year}</span><span><span class="state" data-live data-yours="${c.yours}">${state}</span></span><span class="note">${s.note}</span></span></a></li>`;
  }).join('')}</ul><p class="bar" aria-hidden="true"><i></i>${c.bar}</p></section>`;
};

const adopt = ({ t, root }: Context): string => {
  const f = t.adopt;
  const free = ACCESSIONS.filter((a) => a.state === 'free')
    .map((a) => a.id)
    .join(', ');
  const errors = { ...f.errors, seed: put(f.errors.seed, { free }) };
  const field = (id: string, label: string, input: string, hint = ''): string =>
    `<div class="field"><label for="${id}">${label}</label>${input}${hint ? `<p class="small" id="${id}-hint">${hint}</p>` : ''}<p class="error" id="${id}-error" role="alert" data-live></p></div>`;
  return `<section class="page care"><div class="words"><h1>${f.title}</h1><p class="lead">${f.text}</p>
<form class="adopt" novalidate data-errors="${JSON.stringify(errors).replaceAll('"', '&quot;')}">
<img class="chosen" src="${root}img/seed-${FIRST.seed}.webp" width="720" height="720" alt="">
${field('seed', f.seed, `<select id="seed" name="seed" aria-describedby="seed-error">${ACCESSIONS.map((a) => `<option value="${a.id}">${a.id}, ${t.species[a.seed].name}</option>`).join('')}</select>`)}
${field('name', f.name, '<input id="name" name="name" maxlength="18" autocomplete="off" required aria-describedby="name-hint name-error">', f.nameHint)}
${field('mail', f.mail, '<input id="mail" name="mail" type="email" autocomplete="email" inputmode="email" required aria-describedby="mail-error">')}
<label class="check"><input type="checkbox" id="gift" name="gift"><span>${f.gift}</span></label>
<div class="for" hidden>${field('to', f.to, '<input id="to" name="to" autocomplete="off" aria-describedby="to-error">')}</div>
<p>${f.terms}</p>
<p class="error" id="pay-error" role="alert" tabindex="-1" data-live></p>
<button type="submit" class="seal" data-busy="${f.busy}"><i aria-hidden="true"></i><span>${f.send}</span></button>
<p class="demo">${f.demo}</p>
<label class="check"><input type="checkbox" name="decline"><span>${f.decline}</span></label></form>
<div class="done" tabindex="-1" hidden><h2>${f.doneTitle}</h2><p class="lead" data-live data-self="${f.done}" data-gift="${f.doneGift}"></p><p class="go">${seal('./', f.see)}</p><p><button type="button" class="plain undo">${f.undo}</button></p></div></div>
${cabinet(f.nobody)}</section>`;
};

const vault = ({ t, root }: Context): string => {
  const v = t.vault;
  return `<section class="page aisle"><figure><img src="${root}img/aisle.webp" width="1920" height="1200" alt="" fetchpriority="high"></figure><div class="over"><h1>${v.title}</h1><p class="lead">${v.text}</p></div>
<ul class="facts">${v.facts.map((f, i) => `<li><div class="amount"><p class="big"><b class="vh"><i>${f.figure} ${f.unit}</i></b>${numeral(f.figure)}<span aria-hidden="true">${f.unit}</span></p><p>${f.text}</p></div>${i ? `<img src="${root}img/seed-${i === 1 ? 'faba' : 'campanula'}.webp" width="560" height="560" alt="" loading="lazy">` : ''}</li>`).join('')}</ul><p class="small">${v.source}</p></section>`;
};

const letters = ({ t, root }: Context): string => {
  const l = t.letters;
  const s = t.species[FIRST.seed];
  return `<section class="page log"><div class="opening"><h1>${l.title}</h1><p class="lead">${l.text}</p></div>
<div class="lines"><ol>${Object.entries(l.stages)
    .map(
      ([day, text]) =>
        `<li data-day="${day}"><b>${t.day} ${day}</b><span class="date" data-live></span><span>${text}</span></li>`,
    )
    .join('')}</ol>
<div class="letter"><h2>${l.sampleTitle}</h2>${l.sample.map((p) => `<p>${p}</p>`).join('')}<p class="signed">${l.signed}</p><img src="${root}img/seal.webp" width="336" height="336" alt="" loading="lazy"></div></div>
<figure class="mounted pressed"><img src="${root}img/herbarium.webp" width="1660" height="2420" alt="${l.plant}">
<figcaption><i lang="la" data-f="latin">${FIRST.latin}</i><span data-f="name">${s.name}</span><span data-f="place">${s.place}</span><span>${t.label.number} <span data-f="id">${FIRST.id}</span>, <span data-f="year">${FIRST.year}</span></span></figcaption></figure></section>`;
};

const lost = ({ t, root }: Context): string =>
  `<section class="page lost"><div class="empty" aria-hidden="true"><img src="${root}img/packet4-w.webp" alt=""><img src="${root}img/seed-linum.webp" alt=""><b data-live>404</b></div><h1>${t.lost.title}</h1><p class="lead">${t.lost.text}</p><p class="go">${seal('./', t.lost.back)}</p></section>`;

const BODY: Record<Page, (c: Context) => string> = {
  home: (c) =>
    `<canvas class="sheet" aria-hidden="true"></canvas>\n<main id="main">${ORDER.map((id) => act(c, id)).join('\n')}\n${closing(c)}</main>`,
  catalogue: (c) => `<main id="main">${catalogue(c)}</main>`,
  adopt: (c) => `<main id="main">${adopt(c)}</main>`,
  vault: (c) => `<main id="main">${vault(c)}</main>`,
  letters: (c) => `<main id="main">${letters(c)}</main>`,
  lost: (c) => `<main id="main">${lost(c)}</main>`,
};

const footer = ({ t, page }: Context): string => {
  const rest = PACKETS.filter(([to]) => to !== page);
  return `<footer class="foot"><nav aria-label="Dormant">${rest.map(([to, key]) => `<a href="${FILES[to]}">${t.menu[key]}</a>`).join('')}</nav><p>${t.foot.line}</p><p><a href="mailto:${t.foot.mail}">${t.foot.mail}</a></p></footer>`;
};

/** Sends a first visit from a Russian browser to the Russian pages. A choice made by hand always wins. */
const LANGUAGE = `(function(){var d=document.documentElement;d.classList.add('js');var k='dormant:lang',s,c;try{s=localStorage;c=s.getItem(k)}catch(e){return}
if(!c&&d.lang==='en'&&d.dataset.page!=='lost'&&/^ru/i.test(navigator.language||'')&&!/[?&]lang=/.test(location.search)){try{s.setItem(k,'"ru"')}catch(e){}location.replace('ru/'+(location.pathname.split('/').pop()||'')+location.search+location.hash)}})()`;
/** GitHub Pages shows this file at any wrong address, however deep, so relative paths need a fixed start. */
const BASE = `(function(){var p=location.pathname.split('/'),b=location.hostname.endsWith('github.io')?'/'+p[1]+'/':'/';document.write('<base href="'+b+(document.documentElement.lang==='ru'?'ru/':'')+'">')})()`;

export function render(shell: string, t: Content, page: Page): string {
  const root = t.lang === 'ru' ? '../' : './';
  const c: Context = { t, page, root };
  const title = page === 'home' ? t.title : page === 'lost' ? t.lost.doc : t[page].doc;
  const head = `<title>${title}</title>
<meta name="description" content="${t.description}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${t.description}"><meta property="og:type" content="website">
<link vite-ignore rel="alternate" hreflang="${t.other.lang}" href="${other(c) || './'}">
<script>${LANGUAGE}</script>`;
  const words = {
    locale: t.locale,
    inked: t.inked,
    penned: t.penned,
    today: t.today,
    passed: t.acts.today.passed,
    facts: Object.fromEntries(ACCESSIONS.map((a) => [a.id, t.species[a.seed]])),
  };
  const body = `${header(c)}
${BODY[page](c)}
${footer(c)}
${drawer(c)}
<p class="vh" role="status" id="spoken"></p>
<script type="application/json" id="words">${JSON.stringify(words).replaceAll('<', '\\u003c')}</script>`;
  return shell
    .replace('<html>', `<html lang="${t.lang}" data-page="${page}" data-root="${root}">`)
    .replace(
      '<meta charset="utf-8">',
      (m) => m + (page === 'lost' ? `<script>${BASE}</script>` : ''),
    )
    .replace('<!--head-->', () => head)
    .replace('<!--body-->', () => body);
}
