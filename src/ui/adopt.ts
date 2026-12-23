import { accession } from '../content/accessions';
import { care, choose, current, inkedDay, keep, release } from '../state/sheet';
import { read } from '../state/store';
import { Cabinet, clear, complain } from './cabinet';
import { calm, one, put } from './dom';

type Errors = Record<'seed' | 'name' | 'mail' | 'to' | 'pay', string>;

/** Taking a seed into care. Everything happens in this browser, and the page says so. */
export function adopt(knock: (open: boolean) => void): () => void {
  const form = one<HTMLFormElement>('form.adopt');
  const done = one('.done');
  const cabinet = new Cabinet();
  const field = (name: string): HTMLInputElement => one<HTMLInputElement>(`[name=${name}]`, form);
  const send = one<HTMLButtonElement>('button[type=submit]', form);
  let finished: { id: string; name: string; to: string } | undefined;

  field('seed').value = current().id;
  field('name').value = read('name', '');
  cabinet.name(field('name').value);
  const chosen = one<HTMLImageElement>('.chosen', form);
  const show = (): void => {
    chosen.src = chosen.src.replace(/seed-\w+/, `seed-${accession(field('seed').value).seed}`);
  };
  show();
  field('seed').addEventListener('change', show);
  field('name').addEventListener('input', () => cabinet.name(field('name').value));
  field('gift').addEventListener(
    'change',
    () => (one('.for', form).hidden = !field('gift').checked),
  );

  const describe = (): void => {
    if (!finished) return;
    const a = accession(finished.id);
    const line = one('.lead', done);
    line.textContent = put((finished.to ? line.dataset.gift : line.dataset.self) ?? '', {
      ...finished,
      latin: a.latin,
      day: inkedDay(a),
    });
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clear(form);
    const errors = JSON.parse(form.dataset.errors ?? '{}') as Errors;
    const a = accession(field('seed').value);
    const name = field('name').value.trim();
    const wrong: (keyof Errors)[] = [];
    if (a.state !== 'free' && !care(a)) wrong.push('seed');
    if (!name) wrong.push('name');
    if (!/^\S+@\S+\.\S{2,}$/.test(field('mail').value.trim())) wrong.push('mail');
    if (field('gift').checked && !field('to').value.trim()) wrong.push('to');
    for (const w of wrong) complain(form, w, errors[w]);
    if (wrong[0]) {
      one<HTMLElement>(`#${wrong[0]}`, form).focus();
      return;
    }
    const label = one('span', send);
    const words = label.textContent;
    label.textContent = send.dataset.busy ?? '';
    send.setAttribute('aria-disabled', 'true');
    form.classList.add('busy');
    setTimeout(
      () => {
        label.textContent = words;
        send.removeAttribute('aria-disabled');
        form.classList.remove('busy');
        if (field('decline').checked) {
          field('decline').checked = false;
          complain(form, 'pay', errors.pay);
          one<HTMLElement>('#pay-error', form).focus();
          return;
        }
        finished = { id: a.id, name, to: field('gift').checked ? field('to').value.trim() : '' };
        choose(a);
        keep(a, name);
        describe();
        form.hidden = true;
        done.hidden = false;
        done.focus({ preventScroll: true });
        one('.care h1').scrollIntoView({
          behavior: calm.matches ? 'auto' : 'smooth',
          block: 'center',
        });
        knock(false);
        void cabinet.shut(true);
      },
      calm.matches ? 0 : 1100,
    );
  });
  one('.undo', done).addEventListener('click', () => {
    if (finished) release(accession(finished.id));
    finished = undefined;
    form.hidden = false;
    done.hidden = true;
    void cabinet.shut(false);
    field('name').focus();
  });
  return () => {
    describe();
    show();
    cabinet.name(field('name').value);
  };
}
