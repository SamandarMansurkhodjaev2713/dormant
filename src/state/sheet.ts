import { type Accession, accession } from '../content/accessions';
import { dayOf, GROWN_BEFORE, midnight, SOWN_BEFORE } from './days';
import { read, write } from './store';

/** What this browser remembers about the visitor's sheets. */
export interface Care {
  readonly name: string;
  readonly since: number;
}

const query = new URLSearchParams(location.search);
export const today = midnight(new Date());

export function current(): Accession {
  return accession(query.get('no') ?? read<string>('no', ''));
}
export function choose(a: Accession): void {
  write('no', a.id);
}
export function firstDay(a: Accession): number {
  const kept = care(a);
  const seen = opened(a);
  if (!kept) return seen;
  // with a keeper the sheet shows the bank's own plant, and that one was sown long before
  const back = new Date(kept.since);
  back.setDate(back.getDate() - (GROWN_BEFORE - SOWN_BEFORE));
  return Math.min(seen, back.getTime());
}
function opened(a: Accession): number {
  const all = read<Record<string, number>>('first', {});
  const known = all[a.id];
  if (known) return known;
  write('first', { ...all, [a.id]: today });
  return today;
}
export const care = (a: Accession): Care | undefined =>
  read<Record<string, Care>>('care', {})[a.id];

/** The day the ink has reached. `?day=` lets a keeper, or a test, look ahead. */
export function inkedDay(a: Accession): number {
  const asked = Number(query.get('day'));
  return asked > 0 ? Math.min(189, asked) : dayOf(firstDay(a), today, Boolean(care(a)));
}

const cares = (): Record<string, Care> => read<Record<string, Care>>('care', {});
export function keep(a: Accession, name: string): void {
  write('care', { ...cares(), [a.id]: { name, since: today } });
  write('name', name);
}
export function release(a: Accession): void {
  write('care', Object.fromEntries(Object.entries(cares()).filter(([id]) => id !== a.id)));
}
