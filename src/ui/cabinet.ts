import { all, calm, one } from './dom';

/** One drawer front in the vault wall. The card in its holder takes the name as it is typed. */
export class Cabinet {
  private readonly box: HTMLElement;
  private readonly card: HTMLElement;
  constructor(from: ParentNode = document) {
    this.box = one('.cabinet', from);
    this.card = one('b', this.box);
  }
  name(text: string): void {
    this.card.textContent = text.trim() || (this.card.dataset.nobody ?? '');
    this.box.classList.toggle('named', Boolean(text.trim()));
  }
  shut(on: boolean): Promise<void> {
    this.box.classList.toggle('closed', on);
    return new Promise((done) => setTimeout(done, calm.matches || !on ? 0 : 900));
  }
}

/** Marks a field as wrong, or clears it. The message sits next to the field it is about. */
export function complain(form: HTMLFormElement, id: string, text: string): void {
  const line = form.querySelector(`#${id}-error`);
  const input = form.querySelector(`#${id}`);
  if (line) line.textContent = text;
  // the wax on the button splits too, so the answer is where the hand still is
  form.classList.toggle('cracked', Boolean(text));
  if (text) input?.setAttribute('aria-invalid', 'true');
  else input?.removeAttribute('aria-invalid');
}
export const clear = (form: HTMLFormElement): void => {
  form.classList.remove('cracked');
  for (const e of all('.error', form)) e.textContent = '';
  for (const e of all('[aria-invalid]', form)) e.removeAttribute('aria-invalid');
};
