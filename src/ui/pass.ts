import type { SeedName } from '../content/accessions';
import { write } from '../state/store';
import { all, file, one } from './dom';

/** Where the seed is seen on the screen now, CSS pixels. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  readonly seed: SeedName;
}
/** Half of the seed's portrait is this much larger than the seed in it. */
const FRAME = 1 / 0.68;

/**
 * From page to page a new sheet is laid over the old one, and the seed that was being looked at stays on top
 * of both. The browser does the moving: here the seed only gets its name, and a picture to travel as.
 */
export function pass(seen: () => Place | undefined): void {
  let twin: HTMLImageElement | undefined;
  const ready = (e: Event): void => {
    if (!(e.target instanceof Element) || !e.target.closest('a.seal')) return;
    const place = seen();
    if (!place) return;
    twin ??= document.body.appendChild(new Image());
    twin.className = 'twin';
    twin.alt = '';
    const from = file(`img/seed-${place.seed}.webp`);
    if (twin.src !== from) twin.src = from;
  };
  for (const e of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(e, ready);

  addEventListener('pageswap', (e) => {
    // the next page may turn the move down, and that is no fault
    e.viewTransition?.ready.catch(() => undefined);
    const place = seen();
    const to = e.activation?.entry?.url ?? '';
    const travels = Boolean(e.viewTransition && place && twin?.complete && /adopt/.test(to));
    write('twin', travels, 'sessionStorage');
    if (!travels || !twin || !place) return;
    const size = place.reach * FRAME * 2;
    twin.style.cssText = `opacity:1;view-transition-name:seed;width:${size}px;left:${place.x - size / 2}px;top:${place.y - size / 2}px`;
  });
  // brought back from the browser's memory, the page has its own seed again
  addEventListener('pageshow', () => {
    twin?.remove();
    twin = undefined;
  });

  // a seed taken from the bench goes up to the lens, and falls on the sheet from there
  for (const link of all('.bench a'))
    link.addEventListener('click', () => {
      write('lifted', true, 'sessionStorage');
      one('img', link).style.setProperty('view-transition-name', 'seed');
    });
}
