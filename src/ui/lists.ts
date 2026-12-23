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
