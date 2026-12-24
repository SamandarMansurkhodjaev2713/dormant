import type { Species } from '../content/en';

export const one = <T extends Element = HTMLElement>(s: string, from: ParentNode = document): T => {
  const e = from.querySelector<T>(s);
  if (!e) throw new Error(`missing ${s}`);
  return e;
};
export const all = <T extends Element = HTMLElement>(
  s: string,
  from: ParentNode = document,
): T[] => [...from.querySelectorAll<T>(s)];
/** Fills the gaps in a sentence. Initials bring their own full stop, and one is enough. */
export const put = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? '')).replace(/\.\.(?!\.)/g, '.');
/** Address of a file of the site, from whatever folder the page was opened in. */
export const file = (path: string): string => new URL(root() + path, document.baseURI).href;

export const calm = matchMedia('(prefers-reduced-motion: reduce)');

export interface Words {
  readonly locale: string;
  readonly inked: string;
  readonly penned: string;
  readonly today: string;
  readonly facts: Record<string, Species>;
}
export const words = (): Words => JSON.parse(one('#words').textContent) as Words;
export const root = (): string => document.documentElement.dataset.root ?? './';
