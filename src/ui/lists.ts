import { accession } from '../content/accessions';
import { dateOf } from '../state/days';
import { care, current, firstDay, inkedDay } from '../state/sheet';
import { all, one, words } from './dom';

/** Marks the seeds this visitor looks after. */
export function catalogue(): void {
  for (const link of all('.bench a')) {
    const state = one('.state', link);
    if (care(accession(link.dataset.id))) state.textContent = state.dataset.yours ?? '';
  }
}

/** The log of one sheet: real dates, ink for what has happened and one line of pencil after it. */
export function letters(): void {
  const a = current();
  const inked = inkedDay(a);
  const facts = words().facts[a.id];
  const label = {
    latin: a.latin,
    name: facts?.name,
    place: facts?.place,
    id: a.id,
    year: String(a.year),
  };
  for (const [key, text] of Object.entries(label)) one(`[data-f=${key}]`).textContent = text ?? '';
  const plant = one<HTMLImageElement>('.mounted img');
  // only the first accession has a pressed plant to show, the rest have their portrait in ink
  const real = a.seed === 'agrostemma';
  plant.src = plant.src.replace(
    /(herbarium|plant-\w+)\.webp/,
    `${real ? 'herbarium' : `plant-${a.seed}`}.webp`,
  );
  one('.mounted').classList.toggle('pressed', real);
  const format = new Intl.DateTimeFormat(words().locale, { day: 'numeric', month: 'long' });
  let ahead = 0;
  for (const li of all('.log li')) {
    const day = Number(li.dataset.day);
    const grown = day <= inked;
    if (!grown) ahead++;
    li.hidden = ahead > 1;
    li.classList.toggle('penned', !grown);
    one('.date', li).textContent = format.format(dateOf(firstDay(a), day));
  }
}
