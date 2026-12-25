import { ACCESSIONS, FIRST } from '../content/accessions';
import type { Content } from '../content/en';
import { numeral } from '../drawing/numerals';
import far from '../content/far.json' with { type: 'json' };
import keep from '../content/keep.json' with { type: 'json' };
import layers from '../content/layers.json' with { type: 'json' };
import { type ActId, ORDER } from '../motion/acts';

export type Page = 'home' | 'catalogue' | 'adopt' | 'vault' | 'letters' | 'lost';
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
<button type="button" class="ear" data-sound aria-pressed="false" aria-label="${t.menu.sound}"><svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true"><path class="body" d="M3 10.2h4.4L13.6 5v16.2l-6.2-5.3H3z"/><path class="wave" d="M17 9.8c1.6 1.9 1.6 4.7 0 6.6"/><path class="wave" d="M20 7c3 3.5 3 8.7 0 12.2"/><path class="mute" d="M17.2 10.2l6 6M23.2 10.2l-6 6"/></svg><i aria-hidden="true"></i><span class="far" aria-hidden="true">${t.menu.sound}</span></button>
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
    return `<picture class="layer" style="--w:${at('w')};--t:${at('t')}"><source media="(max-aspect-ratio: 1/1)" data-srcset="img/${name}-t.webp"><img data-src="img/${name}-w.webp" alt="" decoding="async"></picture>`;
  };
  return `<dialog class="drawer" id="drawer" inert aria-label="${t.menu.label}"><div class="box">${picture('inside')}
<nav aria-label="${t.menu.label}"><ul>${PACKETS.map(([to, key, i]) => `<li style="--n:${i}"><a class="packet" href="${FILES[to]}"${to === page ? ' aria-current="page"' : ''}>${picture(`packet${i as 0}`)}<img class="stuck" data-src="img/seed-${STUCK[i]}.webp" alt="" decoding="async"><span>${t.menu[key]}</span></a></li>`).join('')}</ul></nav>
<div class="face">${picture('front')}<button type="button" class="shut"><span>${t.menu.close}<span class="far">${t.menu.closeWhat}</span></span></button></div>
</div></dialog>`;
};

/** How many screens tall each act is. */
const LENGTH: Record<ActId, number> = {
  seed: 1.2,
  root: 1.6,
  hair: 1.6,
  soil: 2.1,
  stem: 1.7,
  today: 1.9,
  leaf: 1.6,
  wait: 1.4,
  bud: 1.3,
  flower: 2.7,
  again: 2,
};

/**
 * The first seed as the lens will see it, so that there is something to look at from the first paint. Somebody who
 * has chosen another one gets that one. Written with scripts/stills.mjs poses. Until the file has come there are its
 * forty pixels, and those are in the page itself.
 */
const distant = (id: keyof typeof far): string => `url(data:image/webp;base64,${far[id]})`;
const pose = (root: string): string =>
  `<div class="pose" aria-hidden="true"><i style="background-image:${distant(FIRST.id as keyof typeof far)}"></i><picture><source media="(max-aspect-ratio: 1/1)" srcset="${root}img/pose-${FIRST.id}-t.webp"><img src="${root}img/pose-${FIRST.id}-w.webp" width="760" height="760" alt="" fetchpriority="high" onload="this.closest('.pose').classList.add('near')"></picture></div><script>onclick=function(e){if(e.target.closest('.warm'))document.documentElement.classList.add('warming')};(function(n,p){if(n&&n!=='${FIRST.id}'){p=document.querySelector('.pose');p.children[0].style.backgroundImage='url(data:image/webp;base64,'+${JSON.stringify(far).replaceAll('"', "'")}[n]+')';p=p.children[1];p.children[0].srcset=p.children[0].srcset.replace('${FIRST.id}',n);p.children[1].src=p.children[1].getAttribute('src').replace('${FIRST.id}',n)}})(document.documentElement.dataset.no)</script>`;

function act({ t, root }: Context, id: ActId): string {
  const a = t.acts[id];
  const day = 'day' in a ? a.day : 0;
  const open = `<section class="act act-${id}" id="${id}" style="--len:${LENGTH[id]}"${day ? ` data-day="${day}"` : ''}>`;
  if (id === 'seed') {
    const s = t.species[FIRST.seed];
    return `${open}<div class="say"><h1>${put(t.acts.seed.title, { year: `<span class="year" data-live><b class="vh"><i>${FIRST.year}</i></b>${numeral(FIRST.year)}</span>` })}</h1>
<p class="lead"${turns(t.acts.seed.text, t.acts.seed.kept)}>${t.acts.seed.text}</p>
<p class="go">${seal(FILES.adopt, t.care)}</p>${held(t)}
<p class="tied"><a href="#leaf"><span>${t.acts.seed.keeper}</span><b data-live class="owner"></b><span data-live class="since" data-text="${t.acts.seed.since}"></span><em data-live class="grown" data-text="${t.acts.seed.see}"></em><i aria-hidden="true"></i></a></p><p class="hint"><b class="heat" aria-hidden="true"><s>−</s><span>18 °C</span></b> <button type="button" class="plain warm">${t.acts.seed.turn}</button></p></div>
${pose(root)}<div class="cold" aria-hidden="true"><i></i><i></i><i></i></div>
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
  const go = id === 'today' ? `<p class="go">${seal(FILES.adopt, t.care)}</p>${held(t)}` : '';
  const passed = 'passed' in a;
  const kept = 'kept' in a && id === 'leaf' ? turns(a.text, a.kept) : '';
  const told = passed
    ? turns(a.text, a.passed)
    : id === 'again'
      ? ` data-live data-text="${a.text}"`
      : kept;
  return `${open}<div class="say">${figure}<h2${passed ? turns(a.title, a.passedTitle) : ''}>${a.title}</h2><p class="told"${told}>${put(a.text, { date: t.locale === 'ru-RU' ? 'через полгода' : 'next summer' })}</p>${day && id !== 'again' ? '<p class="when" data-live></p>' : ''}${go}${id === 'flower' ? `<p class="hint"><button type="button" class="plain ask">${t.acts.flower.hold}</button></p>` : ''}</div>${flower}</section>`;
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
/** A layer of the last picture is cut to its edges, and put back where the lens saw it. */
const plate = (name: string): string => {
  const [x = 31, y = 14, w = 38, h = 24] = LAYERS[`keep-${name}`] ?? [];
  return [y, 100 - x - w, 62.5 - y - h, x].map((v) => `${v.toFixed(2)}cqw`).join(' ');
};
/** Places in the picture: across in widths of it from the middle, down from its top edge. */
const down = (v: number): string => ((v - keep.centre + 0.3125) * 100).toFixed(3);
const VAULT_PLACES = [
  `--slot-top:${down(keep.slot[1] ?? 0)}cqw`,
  `--slot-low:${down(keep.slot[2] ?? 0)}cqw`,
  `--slot-side:${((keep.slot[0] ?? 0) * 100).toFixed(3)}cqw`,
  `--card-side:${((keep.card[0] ?? 0) * 100).toFixed(3)}cqw`,
  `--card-top:${down(keep.card[1] ?? 0)}cqw`,
  `--card-low:${down(keep.card[2] ?? 0)}cqw`,
  `--label:${down(keep.label[1] ?? 0)}cqw`,
  `--label-side:${((keep.label[0] ?? 0) * 100).toFixed(3)}cqw`,
  `--step-x:${((keep.pitch[0] ?? 0) * 100).toFixed(3)}cqw`,
  `--step-y:${((keep.pitch[1] ?? 0) * 100).toFixed(3)}cqw`,
  `--horizon:${down(0)}cqw`,
].join(';');
const cabinet = (nobody: string): string =>
  `<div class="cabinet" aria-hidden="true"><div class="wall" data-pic="wall" style="${VAULT_PLACES}">${neighbours}<div class="cast" data-pic="shade"></div><div class="slot"><div class="tray"><em style="inset:${plate('tray')}"></em></div><u></u></div><div class="front"><em data-pic="front" style="inset:${plate('front')}"></em><em class="lamp" data-pic="lamp" style="inset:${plate('front')}"></em><b data-live data-nobody="${nobody}">${nobody}</b><i></i></div><div class="night"><u></u><u></u><u></u><u></u><u></u></div></div><div class="breath"><i></i><i></i></div></div>`;

/** A sentence that reads differently once the drawer has a keeper, or the ink has gone past it. */
const turns = (before: string, after: string): string =>
  ` data-live data-text="${before}" data-kept="${after}"`;

/** Said instead of the offer when somebody else has this seed, with a way to one that is free. */
const held = ({ catalogue: c }: Content): string =>
  `<div class="held"><p class="who" data-live data-kept="${c.heldKept}" data-busy="${c.heldWaking}"></p><p><button type="button" class="plain free">${c.showFree}</button></p></div>`;

/** The sheet ends at the vault wall: one drawer is still open. */
function closing({ t }: Context): string {
  const a = t.acts.again;
  return `<section class="closing">${cabinet(a.nobody)}<form class="sign" novalidate data-errors="${JSON.stringify({ 'drawer-name': a.empty }).replaceAll('"', '&quot;')}">
<div class="asks"><h2>${a.ask}</h2><label for="drawer-name">${a.name}</label><input id="drawer-name" name="name" maxlength="18" autocomplete="off" aria-describedby="drawer-hint drawer-name-error"><p class="small" id="drawer-hint">${a.hint}</p><p class="error" id="drawer-name-error" role="alert" data-live></p>
<button type="submit" class="seal"><i aria-hidden="true"></i><span>${a.close}</span></button></div>
<div class="rests" tabindex="-1" hidden><h2>${a.shutTitle}</h2><p class="shut-line" data-live data-text="${a.shut}"></p><p class="after">${seal(FILES.adopt, t.care)}</p><p><button type="button" class="plain rename">${a.rename}</button></p></div>
<div class="others"><h2>${a.keptTitle}</h2>${held(t)}</div>
<div class="keeps"><h2>${a.keptTitle}</h2><p class="shut-line" data-live data-text="${a.kept}"></p><p>${seal(FILES.letters, a.letters)}</p><p><a class="plain" href="${FILES.catalogue}">${a.more}</a></p></div></form></section>`;
}

/** Places on the bench, per cent of its width and height, by hand: seeds poured out, then nudged apart. */
const BENCH: readonly (readonly [number, number])[] = [
  [12, 30],
  [37, 33],
  [63, 2],
  [88, 0],
  [23, 53],
  [62, 35],
  [87, 38],
  [46, 51],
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
    return `<li style="--x:${x};--y:${y};--mm:${a.size}"><a href="./?no=${a.id}" data-id="${a.id}"><img src="${root}img/seed-${a.seed}.webp" width="640" height="640" alt="" loading="lazy" decoding="async"><span class="what"><i lang="la">${a.latin}</i><b>${s.name}</b><span>${s.place}, ${a.year}</span><span><span class="state" data-yours="${c.yours}">${state}</span></span><span class="note">${s.note}</span></span></a></li>`;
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
${field('seed', f.seed, `<select id="seed" name="seed" aria-describedby="seed-error">${ACCESSIONS.map((a) => `<option value="${a.id}">${a.id}, ${t.species[a.seed].name}${a.state === 'free' ? '' : `, ${t.catalogue.taken}`}</option>`).join('')}</select>`)}
${field('name', f.name, '<input id="name" name="name" maxlength="18" autocomplete="off" required aria-describedby="name-hint name-error">', f.nameHint)}
${field('mail', f.mail, '<input id="mail" name="mail" type="email" autocomplete="email" inputmode="email" required aria-describedby="mail-hint mail-error">', f.mailHint)}
<label class="check"><input type="checkbox" id="gift" name="gift"><span>${f.gift}</span></label>
<div class="for" hidden>${field('to', f.to, '<input id="to" name="to" autocomplete="off" aria-describedby="to-error">')}</div>
<p>${f.terms}</p>
<p class="error" id="pay-error" role="alert" tabindex="-1" data-live></p>
<button type="submit" class="seal" data-busy="${f.busy}"><i aria-hidden="true"></i><span>${f.send}</span></button>
<p class="demo">${f.demo}</p>
<label class="check"><input type="checkbox" name="decline"><span>${f.decline}</span></label></form>
<div class="done" tabindex="-1" hidden><h2>${f.doneTitle}</h2><p class="lead" data-live data-self="${f.done}" data-gift="${f.doneGift}"></p><p class="go">${seal('./', f.see)}</p><p class="ways"><button type="button" class="plain more">${f.more}</button> <button type="button" class="plain undo">${f.undo}</button></p></div></div>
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
    `<canvas class="sheet" aria-hidden="true"></canvas><div class="shade" aria-hidden="true"></div>\n<main id="main">${ORDER.map((id) => act(c, id)).join('\n')}\n${closing(c)}</main>`,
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

/**
 * Sends a first visit from a Russian browser to the Russian pages. A choice made by hand always wins.
 * And somebody who keeps this seed never sees the offer to take it, not even for one frame.
 */
const LANGUAGE = `(function(){var d=document.documentElement;d.classList.add('js');var k='dormant:lang',s,c;try{s=localStorage;c=s.getItem(k)}catch(e){return}
try{var n=new URLSearchParams(location.search).get('no')||JSON.parse(s.getItem('dormant:no')||'""')||'${FIRST.id}';if(/^(${ACCESSIONS.map((a) => a.id).join('|')})$/.test(n))d.dataset.no=n;if(sessionStorage.getItem('dormant:lifted')==='true')d.classList.add('lifted');if((JSON.parse(s.getItem('dormant:care')||'{}')||{})[n]){if(d.dataset.page!=='lost')d.classList.add('kept')}else if(/^(${ACCESSIONS.filter(
  (a) => a.state !== 'free',
)
  .map((a) => a.id)
  .join('|')})$/.test(n))d.classList.add('taken')}catch(e){}
if(!c&&d.lang==='en'&&d.dataset.page!=='lost'&&/^ru/i.test(navigator.language||'')&&!/[?&]lang=/.test(location.search)){try{s.setItem(k,'"ru"')}catch(e){}location.replace('ru/'+(location.pathname.split('/').pop()||'')+location.search+location.hash)}})()`;
/**
 * Between pages: back to the first sheet the others are lifted off it, and any touch ends the move at once.
 * It has to be here, because the browser asks before the module has run.
 */
const ARRIVE = `addEventListener('pagereveal',function(e){var v=e.viewTransition,c=document.documentElement.classList;if(!v)return;if(document.documentElement.dataset.page==='home')c.add('lift');try{if(sessionStorage.getItem('dormant:twin')==='true')c.add('twinned')}catch(x){}function end(){v.skipTransition()}function quiet(){}v.ready.catch(quiet);addEventListener('pointerdown',end,{once:true});addEventListener('wheel',end,{once:true,passive:true});v.finished.finally(function(){c.remove('lift','twinned');removeEventListener('pointerdown',end);removeEventListener('wheel',end)}).catch(quiet)})`;
/** A page is fetched while the hand is still on its way to the link. Not in Safari: there it can hang half way. */
const AHEAD = `if(!window.GestureEvent){var s=document.createElement('script');s.type='speculationrules';s.textContent='{"prefetch":[{"where":{"selector_matches":".packet,.seal,.foot a,.bench a,.word"},"eagerness":"moderate"}]}';document.head.append(s)}`;
/** A picture the network has dropped is asked for once more, a second later. */
const AGAIN = `addEventListener('error',function(e){var i=e.target;if(i.tagName!=='IMG'||i.again)return;i.again=1;setTimeout(function(){var p=i.parentNode;if(p&&p.tagName==='PICTURE')p.querySelectorAll('source').forEach(function(s){if(s.srcset)s.srcset+='?2'});if(i.src)i.src+='?2'},1000)},true)`;
/**
 * GitHub Pages shows this file at any wrong address, however deep, so relative paths need a fixed start.
 * Under ru/ it is the English file too: the sheet stays blank until the Russian words are on it.
 */
const BASE = `(function(){var d=document.documentElement,p=location.pathname,b=location.hostname.endsWith('github.io')?'/'+p.split('/')[1]+'/':'/';document.write('<base href="'+b+(d.lang==='ru'?'ru/':'')+'">');if(d.lang==='en'&&p.indexOf(b+'ru/')===0){d.classList.add('turning');setTimeout(function(){d.classList.remove('turning')},1800)}})()`;

/** Messengers fetch the picture of a link by its full address. */
const SITE = 'https://samandarmansurkhodjaev2713.github.io/dormant/';

export function render(shell: string, t: Content, page: Page): string {
  const root = t.lang === 'ru' ? '../' : './';
  const c: Context = { t, page, root };
  const title = page === 'home' ? t.title : page === 'lost' ? t.lost.doc : t[page].doc;
  const head = `<title>${title}</title>
<meta name="description" content="${t.description}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${t.description}"><meta property="og:type" content="website"><meta property="og:locale" content="${t.lang === 'ru' ? 'ru_RU' : 'en_GB'}">
<meta property="og:url" content="${SITE}${t.lang === 'ru' ? 'ru/' : ''}${page === 'home' ? '' : FILES[page].replace('./', '')}">
<meta property="og:image" content="${SITE}img/cover-${t.lang}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t.cover}">
<meta name="twitter:card" content="summary_large_image">
<link vite-ignore rel="alternate" hreflang="${t.other.lang}" href="${other(c) || './'}">
<script>${LANGUAGE};${ARRIVE};${AGAIN};${AHEAD}</script>`;
  const words = {
    locale: t.locale,
    inked: t.inked,
    penned: t.penned,
    today: t.today,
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
      '<meta charset="utf-8" />',
      (m) => m + (page === 'lost' ? `<script>${BASE}</script>` : ''),
    )
    .replace('<!--head-->', () => head)
    .replace('<!--body-->', () => body);
}
